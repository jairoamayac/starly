/**
 * The agent's key is stolen, on the real testnet: npm run theft:e2e
 *
 * The thief has the key and wants all the money. First we write down the most that the rules
 * should let out (`worstCase`), then the thief tries everything, and at the end we compare.
 * Results are saved in artifacts/theft-e2e.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { createTreasury, toHex, worstCase } from "./core.ts";
import { STELLAR, createCrosschain, walletBytes } from "./crosschain.ts";
import { createPayer } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  payer = createPayer(t, createCrosschain(t));
const began = Date.now();
let failed = 0;
const log: { step: string; ok: boolean; result: string; code?: string; tx?: string }[] = [];
const note = (step: string, ok: boolean, result: string, tx?: string, code?: string) => {
  if (!ok) failed++;
  log.push({ step, ok, result, code, tx });
  console.log(`${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}`);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

const [owner, agent, supplier, thief] = [0, 1, 2, 3].map(() => Keypair.random());
await Promise.all([owner, agent, supplier, thief].map((k) => t.fund(k.publicKey())));
const dollar = new Asset(cfg.asset.code, cfg.asset.issuer);
const [cash, { id, hash }] = (await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...cfg.policy, cap: 250 }),
  ...[supplier, thief].map((k) => t.send(k, Operation.changeTrust({ asset: dollar }))),
])) as any;
note("Create the treasury", true, id, hash);
await t.deposit(owner, id, cash.amount);
await payer.approve(owner, id, STELLAR, supplier.publicKey(), "Supplier");

const before = await t.state(id),
  most = worstCase(before);
note(
  "What the rules say can leave today",
  most.out === 250,
  `${most.out} of ${before.total}, and only to the supplier`,
);

/** Sent to the network on purpose. The code is read back from what the network recorded. */
const refused = async (step: string, code: string, run: () => Promise<{ hash: string; refused: boolean }>) => {
  const r = await run(),
    seen = await t.refusedWith(r.hash);
  note(step, r.refused && seen === code, `refused, ${seen}`, r.hash, seen ?? undefined);
};
const stranger = { domain: STELLAR.domain, wallet: toHex(walletBytes(STELLAR, thief.publicKey())) };
await refused("Take the money out", "NotOwner", () => t.attemptTake(agent, id, 100));
await refused("Pay themselves", "PayeeNotApproved", () => t.attemptDirect(agent, id, thief.publicKey(), 100));
await refused("Approve themselves", "NotOwner", () => payer.attemptApprove(agent, id, stranger));
await refused("Pay it all to the supplier at once", "OverMaxPayment", () =>
  t.attemptDirect(agent, id, supplier.publicKey(), 450),
);
for (const [i, amount] of [100, 100, 50].entries()) {
  const r = await t.payDirect(agent, id, supplier.publicKey(), amount, `FAKE-${i + 1}`);
  note(`Pay the supplier a made-up bill of ${amount}`, true, "went through: the owner did approve them", r.hash);
}
await refused("One dollar more", "OverCap", () => t.attemptDirect(agent, id, supplier.publicKey(), 1));

const after = await t.state(id),
  [got, stolen] = await Promise.all([t.dollarsOf(supplier.publicKey()), t.dollarsOf(thief.publicKey())]);
note(
  "What left is exactly what the rules said",
  near(before.total - after.total, most.out) && near(got, most.out),
  `${before.total - after.total} left, ${got} reached the supplier`,
);
note("What the thief has", stolen === 0, `${stolen}`);
note(
  "The owner pauses the agent",
  true,
  "from now on that key moves nothing",
  (await t.setPaused(owner, id, true)).hash,
);
note("What can leave now", worstCase(await t.state(id)).out === 0, "0");
await refused("Try again", "Paused", () => t.attemptDirect(agent, id, supplier.publicKey(), 1));
const w = await t.withdraw(owner, id, owner.publicKey(), after.idle);
note("The owner takes out the rest", near(await t.dollarsOf(owner.publicKey()), after.idle), `${after.idle}`, w.hash);

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/theft-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, treasury: id, started: before.total, most: most.out, left: before.total - after.total, stolen, log }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
