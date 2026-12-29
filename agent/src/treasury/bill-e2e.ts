/**
 * The same stolen key as in theft-e2e.ts, in a treasury that only pays bills signed by the
 * supplier, on the real testnet: npm run bill:e2e (about a minute)
 *
 * There, the thief could send up to the daily limit to an approved supplier with made-up bills.
 * Here nothing leaves without the supplier's own signature. The supplier signs with viem, the way
 * any Ethereum wallet would. Results are saved in artifacts/bill-e2e.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { GATE_REFUSALS, createGate, typedBill, type BillToPay, type SignedBill } from "./bill.ts";
import { createTreasury, toHex } from "./core.ts";
import { createCrosschain, networkOf, walletBytes } from "./crosschain.ts";
import { createPayer } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  x = createCrosschain(t),
  payer = createPayer(t, x),
  gates = createGate(t, x);
const began = Date.now(),
  base = networkOf("base");
let failed = 0;
const log: { step: string; ok: boolean; result: string; tx?: string; arrival?: string }[] = [];
const note = (step: string, ok: boolean, result: string, tx?: string, arrival?: string) => {
  if (!ok) failed++;
  log.push({ step, ok, result, tx, arrival });
  console.log(
    `${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}${arrival ? `\n     ${arrival}` : ""}`,
  );
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

const [owner, agent] = [Keypair.random(), Keypair.random()],
  [supplier, thief] = [0, 1].map(() => privateKeyToAccount(generatePrivateKey()));
await Promise.all([owner, agent].map((k) => t.fund(k.publicKey())));
const [cash, { id, hash }] = await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...cfg.policy, cap: 500 }),
]);
note("Create the treasury", true, id, hash);
const gate = await gates.deploy(agent, id);
note("Create its gate", true, gate.id, gate.hash);
note("The owner names the gate as the agent", true, "", (await t.setAgent(owner, id, gate.id)).hash);
await t.deposit(owner, id, cash.amount);
await payer.approve(owner, id, base, supplier.address, "Design studio");
const wallet = walletBytes(base, supplier.address);

const start = await t.state(id);
note(
  "The agent still puts idle money to work",
  true,
  "100 in Blend v2.1",
  (await gates.move(agent, gate.id, "allocate", "blend_v21", 100, "Best allowed rate")).hash,
);
note(
  "And brings it back",
  true,
  "50 to the treasury",
  (await gates.move(agent, gate.id, "recall", "blend_v21", 50, "A bill needs it")).hash,
);

const hour = Math.floor(Date.now() / 1000) + 3600;
const sign = async (who: typeof supplier, b: BillToPay, treasury = id): Promise<SignedBill> => ({
  ...b,
  signature: await who.signTypedData(typedBill(treasury, b)),
});
const real = await sign(supplier, { network: base, amount: 40, number: "INV-301", due: hour });
const paid = await gates.pay(agent, gate.id, real);
note("The supplier signs a bill of 40 and the agent pays it", true, supplier.address, paid.hash);

/** Sent to the network on purpose. The code is read back from what the network recorded. */
const refused = async (step: string, code: string, run: () => Promise<{ hash: string; refused: boolean }>) => {
  const r = await run(),
    seen = (await t.refusedWith(r.hash)) ?? "",
    name = GATE_REFUSALS[seen] ?? seen;
  note(step, r.refused && name === code, `refused, ${name}`, r.hash);
};
const hands = (b: SignedBill) => () => gates.attemptPay(agent, gate.id, id, b, wallet);
const next = { ...real, number: "INV-302" };
await refused("Go around the gate, straight to the treasury", "NotOwner", () =>
  payer.attemptPay(agent, id, { domain: base.domain, wallet: toHex(wallet), amount: 100, reference: "FAKE-1" }),
);
await refused(
  "Invent a bill and sign it themselves",
  "PayeeNotApproved",
  hands(await sign(thief, { ...next, amount: 100 })),
);
await refused("Raise a real bill from 40 to 100", "PayeeNotApproved", hands({ ...real, amount: 100 }));
await refused("Collect the same bill twice", "AlreadyPaid", hands(real));
await refused("Use a bill whose last day went by", "BillExpired", hands(await sign(supplier, { ...next, due: 1 })));
await refused(
  "Use a bill that the supplier signed for another treasury",
  "PayeeNotApproved",
  hands(await sign(supplier, next, cfg.showcase.id)),
);

const end = await t.state(id);
note(
  "What left is the one bill that the supplier signed",
  near(start.total - end.total, 40) && end.used === 140,
  `${(start.total - end.total).toFixed(2)} of ${start.total}`,
);
for (let n = 0, there = false; n < 40 && !there; n++) {
  const a = await x.arrival(paid.hash).catch(() => null);
  there = a?.state === "arrived";
  if (there || a?.state === "failed" || n === 39)
    note("It arrived on Base", there, supplier.address, paid.hash, a?.tx && base.tx(a.tx));
  if (a?.state === "failed") break;
  if (!there) await new Promise((r) => setTimeout(r, 3000));
}

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/bill-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, billGate: cfg.billGate, treasury: id, gate: gate.id, log }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
