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
import { GATE_REFUSALS, createGate, lock, signedBy, typedBill, type BillToPay, type SignedBill } from "./bill.ts";
import { createTreasury, toHex, worstCase } from "./core.ts";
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
await t.deposit(owner, id, cash.amount);
await payer.approve(owner, id, base, supplier.address, "Design studio");
const wallet = walletBytes(base, supplier.address);

const start = await t.state(id);
note("Before, a thief could send out", worstCase(start).out > 0, `up to ${worstCase(start).out}, to that supplier`);
const gate = await lock(t, owner, agent, id);
note("Create its gate", true, gate.gate, gate.made);
note("The owner names the gate as the agent", true, "", gate.hash);
const locked = await t.state(id);
note("Now, with the agent's key alone", worstCase(locked).out === 0 && locked.gate === gate.gate, "0");

const work = await t.step(agent, id);
note(
  "The agent still puts idle money to work",
  work.plan.do === "allocate" && !!work.hash,
  work.plan.do === "allocate" ? `${work.plan.amount} in ${work.plan.name}` : work.plan.reason,
  work.hash,
);

const hour = Math.floor(Date.now() / 1000) + 3600;
const sign = async (who: typeof supplier, b: BillToPay, treasury = id): Promise<SignedBill> => ({
  ...b,
  signature: await who.signTypedData(typedBill(treasury, b)),
});
const real = await sign(supplier, { network: base, amount: 60, number: "INV-301", due: hour });
const typed = await payer.settle(agent, id, { ...signedBy(supplier.address, real), signature: undefined });
note("Without a signature the agent does not even try", typed.plan.code === "not_signed", typed.plan.reason);
const paid = await payer.settle(agent, id, signedBy(supplier.address, real), (plan, hash) => {
  if (plan.do === "recall") note("It brings back what the bill needs", true, `${plan.amount} from ${plan.name}`, hash);
});
if (!paid.hash) throw new Error(paid.plan.reason);
note("The supplier signs a bill of 60 and the agent pays it", true, supplier.address, paid.hash);
/** Its dollars travel while the thief tries. */
const arrives = (async () => {
  for (let n = 0; n < 40; n++) {
    const a = await x.arrival(paid.hash!).catch(() => null);
    if (a?.state === "arrived") return a.tx;
    if (a?.state === "failed") return;
    await new Promise((r) => setTimeout(r, 3000));
  }
})();

/** Sent to the network on purpose. The code is read back from what the network recorded. */
const refused = async (step: string, code: string, run: () => Promise<{ hash: string; refused: boolean }>) => {
  const r = await run(),
    seen = (await t.refusedWith(r.hash)) ?? "",
    name = GATE_REFUSALS[seen] ?? seen;
  note(step, r.refused && name === code, `refused, ${name}`, r.hash);
};
const hands = (b: SignedBill) => () => gates.attemptPay(agent, gate.gate, id, b, wallet);
const next = { ...real, number: "INV-302" };
await refused("Go around the gate, straight to the treasury", "NotOwner", () =>
  payer.attemptPay(agent, id, { domain: base.domain, wallet: toHex(wallet), amount: 100, reference: "FAKE-1" }),
);
await refused(
  "Invent a bill and sign it themselves",
  "PayeeNotApproved",
  hands(await sign(thief, { ...next, amount: 100 })),
);
await refused("Raise a real bill from 60 to 100", "PayeeNotApproved", hands({ ...real, amount: 100 }));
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
  near(start.total - end.total, 60),
  `${(start.total - end.total).toFixed(2)} of ${start.total}`,
);
const landed = await arrives;
note("It arrived on Base", !!landed, supplier.address, paid.hash, landed && base.tx(landed));

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/bill-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, billGate: cfg.billGate, treasury: id, gate: gate.gate, log }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
