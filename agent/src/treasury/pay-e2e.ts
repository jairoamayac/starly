/**
 * The agent pays on other networks, on the real testnet: npm run pay:e2e
 *
 * Two fresh treasuries, side by side. In one, the agent pays approved payees on five networks
 * and every payment has to land. In the other, it breaks every rule on purpose: refused
 * orders are really sent, so each one has a public transaction. What happened is saved in
 * artifacts/pay-e2e.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { createTreasury, toHex, type Policy } from "./core.ts";
import { NETWORKS, createCrosschain, networkOf, throwaway, walletBytes } from "./crosschain.ts";
import { createPayer, decidePay, type Bill } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  x = createCrosschain(t),
  payer = createPayer(t, x);
const began = Date.now();
let failed = 0;
type Line = { step: string; ok: boolean; signer: "owner" | "agent"; result: string; tx?: string; arrival?: string };
type Note = (
  step: string,
  ok: boolean,
  signer: "owner" | "agent",
  result: string,
  tx?: string,
  arrival?: string,
) => void;
const notes =
  (log: Line[]): Note =>
  (step: string, ok: boolean, signer: "owner" | "agent", result: string, tx?: string, arrival?: string) => {
    if (!ok) failed++;
    log.push({ step, ok, signer, result, tx, arrival });
    console.log(
      `${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}${arrival ? `\n     ${arrival}` : ""}`,
    );
  };
const near = (a: number, b: number, by = 0.001) => Math.abs(a - b) <= by;

async function open(note: Note, nets: typeof NETWORKS) {
  const owner = Keypair.random(),
    agent = Keypair.random();
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  const [cash, d] = await Promise.all([
    t.getTestDollars(owner, 5000),
    t.deploy(agent, owner.publicKey(), agent.publicKey(), policy),
  ]);
  note("Create the treasury", true, "owner", d.id, d.hash);
  note("Deposit", true, "owner", `${cash.amount}`, (await t.deposit(owner, d.id, cash.amount)).hash);
  const payees = nets.map((net) => ({ net, address: throwaway(net) }));
  for (const { net, address } of payees)
    note(
      `Approve a payee on ${net.name}`,
      true,
      "owner",
      address,
      (await payer.approve(owner, d.id, net, address, `${net.name} supplier`)).hash,
    );
  const bill = (i: number, amount: number, reference: string): Bill => ({
    domain: payees[i].net.domain,
    wallet: toHex(walletBytes(payees[i].net, payees[i].address)),
    amount,
    reference,
  });
  return { id: d.id, owner, agent, cash: cash.amount, payees, bill };
}
const policy: Policy = { ...cfg.policy, cap: 1000 };

async function pays(note: Note) {
  const { id, agent, cash, payees, bill } = await open(note, NETWORKS);
  // Everything it may lend goes to work, so the first payment has to bring some back.
  const put = await t.step(agent, id);
  const s1 = await t.state(id);
  note(
    "Put the idle money to work",
    put.plan.do === "allocate" && near(s1.idle, cfg.policy.minIdle),
    "agent",
    put.plan.reason,
    put.hash,
  );

  const sent: { i: number; tx: string; amount: number }[] = [];
  for (let i = 0; i < payees.length; i++) {
    const amount = i ? 5 : 20,
      b = bill(i, amount, `INV-00${i + 1}`);
    const r = await payer.settle(agent, id, b, (p, h) => {
      if (p.do === "recall")
        note(
          `Bring back only what the ${payees[i].net.name} bill needs`,
          near(p.amount, amount, 0.02),
          "agent",
          `${p.amount} from ${p.name}`,
          h,
        );
    });
    note(`Pay ${amount} on ${payees[i].net.name}`, r.done && !!r.hash, "agent", r.plan.reason, r.hash);
    if (r.hash) sent.push({ i, tx: r.hash, amount });
  }
  const s2 = await t.state(id);
  const paid = sent.reduce((n, y) => n + y.amount, 0);
  note(
    "The books add up",
    near(s2.total, cash - paid, 0.05) && near(s2.used, s1.used + paid) && s2.idle >= s2.minIdle,
    "agent",
    `total ${s2.total.toFixed(4)}, limit used ${s2.used}, ready ${s2.idle}`,
  );

  await Promise.all(
    sent.map(async ({ i, tx }) => {
      const { net, address } = payees[i];
      for (let n = 0; n < 40; n++) {
        const a = await x.arrival(tx).catch(() => null);
        if (a?.state === "arrived") return note(`Delivered on ${net.name}`, true, "agent", address, tx, net.tx(a.tx!));
        if (a?.state === "failed") break;
        await new Promise((r) => setTimeout(r, 3000));
      }
      note(`Delivered on ${net.name}`, false, "agent", "it did not land in time", tx);
    }),
  );
  const h = await t.history(id, (await t.server.getLatestLedger()).sequence - 400);
  note(
    "Every payment is in the public record with its reason",
    h.filter((m) => m.kind === "paid" && m.reason && m.reference).length === sent.length,
    "agent",
    `${h.length} entries`,
  );

  return id;
}

async function refusals(note: Note) {
  const { id, owner, agent, bill } = await open(note, [networkOf("base"), networkOf("solana")]);
  await payer.settle(agent, id, bill(0, 5, "INV-001"), (p, h) =>
    note("Pay 5 on Base", p.do === "pay", "agent", p.reason, h),
  );
  const s2 = await t.state(id);
  const stranger: Bill = {
    ...bill(0, 5, "INV-100"),
    wallet: toHex(walletBytes(networkOf("base"), throwaway(networkOf("base")))),
  };
  const refuse = async (step: string, code: string, a: Promise<{ hash: string; refused: boolean; code: string }>) => {
    const r = await a;
    const seen = await t.refusedWith(r.hash);
    note(
      step,
      r.refused && r.code === code && (seen === null || seen === code),
      "agent",
      `refused, ${r.code}${seen === null ? " (code from simulation)" : ""}`,
      r.hash,
    );
  };
  const rules = (more: Partial<Policy>) => t.setPolicy(owner, id, { ...policy, ...more });
  await refuse("Pay a wallet the owner never approved", "PayeeNotApproved", payer.attemptPay(agent, id, stranger));
  await refuse(
    "Pay an approved wallet, on another network",
    "PayeeNotApproved",
    payer.attemptPay(agent, id, { ...bill(0, 5, "INV-101"), domain: 3 }),
  );
  await refuse("Approve a wallet by itself", "NotOwner", payer.attemptApprove(agent, id, stranger));
  await refuse(
    "Pay more than one payment allows",
    "OverMaxPayment",
    payer.attemptPay(agent, id, bill(0, 100.01, "INV-102")),
  );
  await refuse(
    "Offer Circle more than the fee limit",
    "FeeTooHigh",
    payer.attemptPay(agent, id, bill(0, 5, "INV-103"), 0.51),
  );
  await refuse("Pay the same invoice twice", "AlreadyPaid", payer.attemptPay(agent, id, bill(0, 5, "INV-001")));
  await rules({ minIdle: 493 });
  await refuse("Leave less than must stay ready", "BelowMinIdle", payer.attemptPay(agent, id, bill(0, 5, "INV-104")));
  await rules({ cap: s2.used + 4 });
  await refuse(
    "Pass the daily limit shared with places",
    "OverCap",
    payer.attemptPay(agent, id, bill(0, 5, "INV-105")),
  );
  const w1 = decidePay(await t.state(id), bill(0, 5, "INV-105"), 0.06);
  note("The agent waits and explains it", w1.code === "cap_used", "agent", w1.reason);
  // Any real dollar is under a floor of $1.50, so the live oracle price triggers the stop.
  await rules({ minPrice: 1.5, minIdle: 0 });
  await refuse(
    "Pay while the dollar is under the owner's floor",
    "PriceTooLow",
    payer.attemptPay(agent, id, bill(0, 5, "INV-106")),
  );
  const w2 = decidePay(await t.state(id), bill(0, 5, "INV-106"), 0.06);
  note("The agent waits and explains it", w2.code === "low_price", "agent", w2.reason);
  await rules({});
  await payer.setPayee(owner, id, bill(1, 5, ""), false);
  await refuse(
    "Pay someone the owner switched off",
    "PayeeNotApproved",
    payer.attemptPay(agent, id, bill(1, 5, "INV-107")),
  );
  await t.setPaused(owner, id, true);
  await refuse("Pay while paused", "Paused", payer.attemptPay(agent, id, bill(0, 5, "INV-108")));

  return id;
}

const one: Line[] = [],
  two: Line[] = [];
const [paying, refusing] = await Promise.all([pays(notes(one)), refusals(notes(two))]);
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/pay-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, exchange: cfg.cctp.exchange, payments: { treasury: paying, log: one }, refusals: { treasury: refusing, log: two } }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
