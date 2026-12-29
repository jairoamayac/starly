/**
 * There and back, on the real testnets: npm run orbit:e2e
 *
 * The agent pays an approved account on Arc from a treasury on Stellar. That account sends
 * part of it back with Circle's CCTP, straight to the treasury contract. Circle's service
 * does not deliver on Stellar, so the agent submits the arrival itself, and the treasury
 * books the money. No bridge holds anything on the way, in either direction.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Contract, Keypair, StrKey, xdr } from "@stellar/stellar-sdk";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createTreasury, fromHex, toHex } from "./core.ts";
import { createCrosschain, networkOf, walletBytes } from "./crosschain.ts";
import { createPayer } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  x = createCrosschain(t),
  payer = createPayer(t, x);
const began = Date.now(),
  seconds = () => Math.round((Date.now() - began) / 1000);
const log: { step: string; result: string; link?: string }[] = [];
const say = (step: string, result: string, link?: string) => {
  log.push({ step, result, link });
  console.log(`ok   ${step}: ${result}${link ? `  ${link}` : ""}`);
};
const until = async <T>(what: string, job: () => Promise<T | null | undefined | false>): Promise<T> => {
  for (let i = 0; i < 60; i++) {
    const r = await job().catch(() => null);
    if (r) return r;
    await new Promise((f) => setTimeout(f, 2000));
  }
  throw new Error(`${what} took too long`);
};

// Circle's contracts: the messenger is the same on every EVM test network.
const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const ARC_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
const ARC_USDC = "0x3600000000000000000000000000000000000000";
const abi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address who) view returns (uint256)",
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);
// On Arc the dollar itself pays the gas, so the account needs nothing else.
const arc = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.io"] } },
});
const account = privateKeyToAccount(generatePrivateKey());
const read = createPublicClient({ chain: arc, transport: http() });
const write = createWalletClient({ chain: arc, transport: http(), account });

const owner = Keypair.random(),
  agent = Keypair.random(),
  net = networkOf("arc");
await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
const [cash, { id }] = await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey()),
]);
await t.deposit(owner, id, cash.amount);
await payer.approve(owner, id, net, account.address, "Our office on Arc");
say("The treasury on Stellar", id, `${cfg.explorer}/contract/${id}`);

const out = await payer.settle(agent, id, {
  domain: net.domain,
  wallet: toHex(walletBytes(net, account.address)),
  amount: 10,
  reference: "ARC-1",
});
if (!out.hash) throw new Error(`the agent waited: ${out.plan.reason}`);
say("The agent pays 10 on Arc", out.plan.reason, t.link(out.hash));
const landed = await until("Circle's delivery", async () => {
  const a = await x.arrival(out.hash!);
  return a.state === "arrived" && a.tx;
});
const got = await until("the balance on Arc", async () => {
  const n = await read.readContract({ address: ARC_USDC, abi, functionName: "balanceOf", args: [account.address] });
  return n > 0n && n;
});
say("It arrives on Arc", `${Number(got) / 1e6}`, net.tx(landed));

const before = await t.state(id);
const back = 8_000_000n; // six decimals on Arc
const forwarder = `0x${toHex(StrKey.decodeContract(FORWARDER))}` as const;
// Zeros, a version, the length, and who receives: here, the treasury contract itself.
const hook = new Uint8Array(32 + id.length);
new DataView(hook.buffer).setUint32(28, id.length);
hook.set(new TextEncoder().encode(id), 32);
const done = async (hash: `0x${string}`) => {
  const r = await read.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`Arc refused ${hash}`);
  return hash;
};
await done(await write.writeContract({ address: ARC_USDC, abi, functionName: "approve", args: [ARC_MESSENGER, back] }));
const burn = await done(
  await write.writeContract({
    address: ARC_MESSENGER,
    abi,
    functionName: "depositForBurnWithHook",
    args: [back, 27, forwarder, ARC_USDC, forwarder, 0n, 2000, `0x${toHex(hook)}`],
  }),
);
say("The office sends 8 back", "to the treasury contract", net.tx(burn));

const signed = await until("Circle's signature", async () => {
  const m = (
    await (await fetch(`https://iris-api-sandbox.circle.com/v2/messages/${net.domain}?transactionHash=${burn}`)).json()
  ).messages?.[0];
  return m?.status === "complete" && m;
});
const bytes = (h: string) => xdr.ScVal.scvBytes(fromHex(h.slice(2)) as any);
const mint = await t.send(
  agent,
  new Contract(FORWARDER).call("mint_and_forward", bytes(signed.message), bytes(signed.attestation)),
);
say("The agent submits the arrival on Stellar", "Circle mints to the treasury", t.link(mint.hash));
const booked = await t.call(agent, id, "collect");
const after = await t.state(id);
const ok =
  Math.abs(after.idle - before.idle - 8) < 1e-6 &&
  Math.abs(after.principal - before.principal - 8) < 1e-6 &&
  Math.abs(after.earned - before.earned) < 1e-6;
say(
  "The treasury books it",
  `ready ${before.idle} -> ${after.idle}, and it does not count as interest`,
  t.link(booked.hash),
);

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/orbit-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), treasury: id, wasmHash: cfg.wasmHash, log }, null, 2)}\n`,
);
console.log(ok ? `there and back in ${seconds()} s` : "FAIL the books do not match");
process.exit(ok ? 0 : 1);
