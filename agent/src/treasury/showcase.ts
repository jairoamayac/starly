/**
 * Makes the treasury behind "See one already running": npm run showcase
 *
 * One treasury where the agent earns, pays on Stellar and on two other networks, and is refused, all on the real
 * testnet. The app reads it live; only the refused orders and the arrivals are written in
 * treasury.json, because the network keeps no events for a refused transaction.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { createTreasury, toHex } from "./core.ts";
import { createCrosschain, networkOf, throwaway, walletBytes, type NetworkId } from "./crosschain.ts";
import { createPayer, type Bill } from "./pay.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  x = createCrosschain(t),
  payer = createPayer(t, x);
const owner = Keypair.random(),
  agent = Keypair.random();
await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
const fromLedger = (await t.server.getLatestLedger()).sequence;
const [cash, { id }] = await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey()),
]);
await t.deposit(owner, id, cash.amount);
console.log(`treasury ${id}`);

const people = [
  { net: networkOf("base"), name: "Design studio", amount: 60, reference: "INV-001" },
  { net: networkOf("solana"), name: "Developer", amount: 25, reference: "INV-002" },
  { net: networkOf("stellar"), name: "Accountant", amount: 10, reference: "INV-003" },
].map((p) => ({ ...p, to: throwaway(p.net) }));
// On Stellar an account has to exist and accept the dollar before anyone can pay it.
const accountant = Keypair.random();
people[2].to = accountant.publicKey();
await t.fund(people[2].to);
await t.send(accountant, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) }));
for (const p of people) await payer.approve(owner, id, p.net, p.to, p.name);
const first = await t.step(agent, id);
console.log(first.plan.reason, first.hash);

const transfers: object[] = [];
for (const p of people) {
  const bill: Bill = {
    domain: p.net.domain,
    wallet: toHex(walletBytes(p.net, p.to)),
    amount: p.amount,
    reference: p.reference,
  };
  const r = await payer.settle(agent, id, bill, (plan, hash) => console.log(plan.reason, hash));
  if (!r.hash || r.plan.do !== "pay") throw new Error(r.plan.reason);
  const sentAt = Date.now();
  let a =
    p.net.kind === "stellar" ? { state: "arrived" as const, tx: r.hash } : await x.arrival(r.hash).catch(() => null);
  for (let i = 0; i < 40 && a?.state !== "arrived"; i++) {
    await new Promise((f) => setTimeout(f, 2000));
    a = await x.arrival(r.hash).catch(() => null);
  }
  if (a?.state !== "arrived") throw new Error("it did not land in time");
  transfers.unshift({
    id: r.hash,
    at: new Date(sentAt).toISOString(),
    net: p.net.id as NetworkId,
    to: p.to,
    amount: p.amount,
    fee: r.plan.fee,
    stage: "arrived",
    outTx: r.hash,
    tx: r.hash,
    landed: p.net.kind === "stellar" ? undefined : a.tx,
    seconds: Math.round((Date.now() - sentAt) / 1000),
    agent: { name: p.name, reference: p.reference },
  });
  console.log("arrived", a.tx);
}

const refusals: { rule: string; at: string; tx: string }[] = [];
const base = people[0],
  stranger = toHex(walletBytes(base.net, throwaway(base.net)));
const known = toHex(walletBytes(base.net, base.to));
for (const order of [
  () => t.attemptAllocate(agent, id, "blend_v21", cfg.policy.cap),
  () => t.attemptAllocate(agent, id, "blend_v2", 5),
  () => t.attemptTake(agent, id, 5),
  () => payer.attemptPay(agent, id, { domain: base.net.domain, wallet: known, amount: 60, reference: "INV-001" }),
  () => payer.attemptPay(agent, id, { domain: base.net.domain, wallet: stranger, amount: 5, reference: "INV-666" }),
]) {
  const r = await order();
  if (!r.refused) throw new Error("the contract allowed an order it had to refuse");
  refusals.unshift({ rule: r.code, at: new Date().toISOString(), tx: r.hash });
  console.log("refused", r.code, r.hash);
}
cfg.showcase = { id, fromLedger, refusals, transfers };
writeFileSync("treasury.json", `${JSON.stringify(cfg, null, 2)}\n`);
console.log("saved in treasury.json");
process.exit(0);
