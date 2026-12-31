/**
 * The lock of signed bills with a supplier on Stellar, on the real testnet: npm run desk:e2e
 * (about a minute)
 *
 * The same stolen key as in bill-e2e.ts. There the supplier signs with an Ethereum wallet. Here
 * they authorize the payment with their own Stellar account, and the network checks it. Results
 * are saved in artifacts/desk-e2e.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { GATE_REFUSALS, lock, openDesk, signedBy, type SignedBill } from "./bill.ts";
import { createTreasury, worstCase } from "./core.ts";
import { STELLAR, createCrosschain } from "./crosschain.ts";
import { DESK, signSlip, toSign, type Slip } from "./desk.ts";
import { createPayer } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  payer = createPayer(t, createCrosschain(t));
const began = Date.now();
let failed = 0;
const log: { step: string; ok: boolean; result: string; tx?: string }[] = [];
const note = (step: string, ok: boolean, result: string, tx?: string) => {
  if (!ok) failed++;
  log.push({ step, ok, result, tx });
  console.log(`${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}`);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

const [owner, agent, supplier, thief] = [0, 1, 2, 3].map(() => Keypair.random());
const dollar = Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) });
await Promise.all([owner, agent, supplier, thief].map((k) => t.fund(k.publicKey())));
const [cash, { id, hash }] = await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...cfg.policy, cap: 500, minIdle: 10 }),
  ...[supplier, thief].map((k) => t.send(k, dollar)), // both can receive it
]);
note("Create the treasury", true, id, hash);
await t.deposit(owner, id, cash.amount);
await payer.approve(owner, id, STELLAR, supplier.publicKey(), "Design studio");
note("Before, a thief could send out", worstCase(await t.state(id)).out > 0, "up to the daily limit");

const { desk, made, hash: allowed } = await openDesk(t, owner, agent, id);
note("Create its desk", !!made, desk, made);
note("The owner allows it as one more place", !!allowed, DESK, allowed);
const gate = await lock(t, owner, agent, id);
note("The owner names the gate as the agent", true, gate.gate, gate.hash);
const start = await t.state(id);
note(
  "Now, with the agent's key alone",
  worstCase(start).out === 0 && start.gate === gate.gate && start.desk?.address === desk,
  "0",
);
const work = await t.step(agent, id);
note(
  "The agent still puts idle money to work",
  work.plan.do === "allocate" && work.plan.venue !== DESK && !!work.hash,
  work.plan.do === "allocate" ? `${work.plan.amount} in ${work.plan.name}` : work.plan.reason,
  work.hash,
);

const hour = Math.floor(Date.now() / 1000) + 3600;
/** As the supplier's wallet does it: it sees the call, the four things in it, and signs. */
const sign = async (who: Keypair, b: Slip, at = desk): Promise<SignedBill> => {
  const { sequence } = await t.server.getLatestLedger();
  const signature = signSlip(who, toSign(at, who.publicKey(), b, cfg.passphrase, sequence));
  return { network: STELLAR, ...b, signature, by: who.publicKey(), desk: at };
};
const real = await sign(supplier, { amount: 60, number: "INV-501", due: hour });
const bill = signedBy(supplier.publicKey(), real);
const typed = await payer.settle(agent, id, { ...bill, signature: undefined });
note("Without a signature the agent does not even try", typed.plan.code === "not_signed", typed.plan.reason);
const edited = await payer.settle(agent, id, { ...bill, amount: 61 });
note("Nor with one that was made for another amount", edited.plan.code === "not_signed", edited.plan.reason);
const paid = await payer.settle(agent, id, bill, (plan, hash) => {
  if (plan.do === "recall") note("It brings back what the bill needs", true, `${plan.amount} from ${plan.name}`, hash);
});
if (!paid.hash) throw new Error(paid.plan.reason);
note("The supplier authorizes a bill of 60 and the agent pays it", true, supplier.publicKey(), paid.hash);
note("The dollars are in the supplier's account", near(await t.dollarsOf(supplier.publicKey()), 60), "60");
note("The bill is marked as paid", await payer.isPaid(id, bill), real.number);

// The thief has the agent's key. They can order money onto the desk, but not off it.
const put = await t.agentMove(agent, gate.gate, {
  do: "allocate",
  venue: DESK,
  name: DESK,
  code: "",
  amount: 30,
  reason: "Order with a stolen key",
});
note("The thief moves to the desk 30 of the money at hand", true, "it still belongs to the treasury", put.hash);

/** Sent to the network on purpose. The code is read back from what the network recorded. */
const refused = async (step: string, code: string, run: () => Promise<{ hash: string; refused: boolean }>) => {
  const r = await run(),
    seen = (await t.refusedWith(r.hash)) ?? "",
    name = GATE_REFUSALS[seen] ?? seen;
  note(step, r.refused && name === code, `refused, ${name}`, r.hash);
};
const hands = (b: SignedBill) => () => t.attemptAtDesk(agent, id, desk, b.by!, b);
const next = { amount: 40, number: "INV-502", due: hour };
// "NotOwner" is how the network's own no is read: that account did not authorize that order.
await refused("Go around the desk, straight from the treasury", "NotAPayment", () =>
  payer.attemptPay(agent, id, { ...bill, amount: 100, reference: "FAKE-1" }),
);
await refused(
  "Invent a bill and sign it with their own account",
  "SupplierNotApproved",
  hands(await sign(thief, { ...next, amount: 100 })),
);
await refused("Raise a real bill from 40 to 100", "NotOwner", hands({ ...(await sign(supplier, next)), amount: 100 }));
await refused("Hand in the paid bill again, signed again", "BillAlreadyPaid", hands(await sign(supplier, { ...real })));
await refused(
  "Use a bill whose last day went by",
  "BillExpired",
  hands(await sign(supplier, { ...next, due: Math.floor(Date.now() / 1000) - 60 })),
);
await refused(
  "Use a bill that the supplier signed for another desk",
  "NotOwner",
  hands(await sign(supplier, next, gate.gate)),
);
note("The thief got", (await t.dollarsOf(thief.publicKey())) === 0, "0");

const home = await t.step(agent, id);
note("The agent brings back what no signed bill took", home.plan.code === "not_used", home.plan.reason, home.hash);
const end = await t.state(id);
note(
  "What left is the one bill that the supplier signed",
  near(start.total - end.total, 60) && near(end.desk!.waiting, 0),
  `${(start.total - end.total).toFixed(2)} of ${start.total}`,
);
note("And it is not counted as a loss", end.earned > -0.01, `earned ${end.earned.toFixed(4)}`);
const told = (await t.history(id)).find((m) => m.kind === "paid");
note(
  "The record says who, how much and which bill",
  told?.reference === real.number && told?.amount === 60,
  "",
  told?.tx,
);

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/desk-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, billGate: cfg.billGate, billDesk: cfg.billDesk, treasury: id, gate: gate.gate, desk, log }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
