/**
 * The treasury buys from a service that is not ours, on the real testnet: npm run x402:stellar
 *
 * The seller is the public x402 demo of the Stellar Development Foundation, with its own
 * facilitator. It charges one cent, in Circle's test dollar, so this treasury keeps that one.
 * It can fail for reasons of theirs, so it is not part of the runs that have to be green.
 * The result is saved in artifacts/x402-stellar.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { createTreasury } from "./core.ts";
import { STELLAR, createCrosschain } from "./crosschain.ts";
import { createPayer } from "./pay.ts";
import { buy } from "./x402.ts";

const SHOP = "https://stellar.org/x402-demo/api/protected/testnet";
const base = JSON.parse(readFileSync("treasury.json", "utf8"));
const CIRCLE = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const t = createTreasury({
    ...base,
    asset: { code: CIRCLE.code, issuer: CIRCLE.issuer, contract: base.cctp.usdc },
    venues: [], // Blend's test pool takes another test dollar
  }),
  payer = createPayer(t, createCrosschain(t)),
  began = Date.now(),
  log: { step: string; ok: boolean; result: string; tx?: string }[] = [];
const note = (step: string, ok: boolean, result: string, tx?: string) => {
  log.push({ step, ok, result, tx });
  console.log(`${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}`);
};

const [owner, agent] = [Keypair.random(), Keypair.random()];
await Promise.all([owner, agent].map((k) => t.fund(k.publicKey())));
const [, { id, hash }] = await Promise.all([
  t.send(
    owner,
    Operation.changeTrust({ asset: CIRCLE }),
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: "1000",
      destination: owner.publicKey(),
      destAsset: CIRCLE,
      destAmount: "2",
    }),
  ),
  t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...base.policy, cap: 1, minIdle: 1, maxPayment: 0.05 }),
]);
note("A treasury that spends one dollar a day at most, and five cents at a time", true, id, hash);
await t.deposit(owner, id, 2);

const asked = await fetch(SHOP),
  { accepts } = JSON.parse(atob(asked.headers.get("payment-required")!)),
  seller: string = accepts[0].payTo;
note("The Foundation's service asks for money", asked.status === 402, `${Number(accepts[0].amount) / 1e7} dollars`);
const early = await buy(t, agent, id, SHOP);
note("The agent waits: the owner has not approved that seller", !early.paid, early.plan.reason);
const stolen = await t.attemptDirect(agent, id, seller, 0.01);
note(
  "And if the agent's key signs anyway, the contract refuses",
  (await t.refusedWith(stolen.hash)) === "PayeeNotApproved",
  "refused, PayeeNotApproved",
  stolen.hash,
);
const yes = await payer.approve(owner, id, STELLAR, seller, "Stellar's x402 demo");
note("The owner approves it, once", true, seller, yes.hash);
const got = await buy(t, agent, id, SHOP);
note(
  "The treasury buys from it",
  got.paid && !got.problem,
  got.problem ?? `${got.price} dollars, and the service answered`,
  got.tx,
);
if (got.tx) {
  const { envelopeXdr } = (await t.server.getTransaction(got.tx)) as any,
    sent: any = TransactionBuilder.fromXDR(envelopeXdr, base.passphrase),
    by: string = sent.feeSource ?? sent.source;
  note("Their facilitator sent it and paid the fee", ![owner, agent].some((k) => k.publicKey() === by), by);
}
const { used } = await t.state(id);
note("It counts toward the daily limit", Math.abs(used - 0.01) < 1e-6, `${used} dollars used`);

mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/x402-stellar.json",
  JSON.stringify({ at: new Date().toISOString(), service: SHOP, treasury: id, log }, null, 2) + "\n",
);
const failed = log.filter((x) => !x.ok).length;
console.log(failed ? `${failed} failed` : `All good in ${Math.round((Date.now() - began) / 1000)} s`);
process.exit(failed ? 1 : 0);
