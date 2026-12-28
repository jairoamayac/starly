/**
 * The HTTP API for real: a new treasury, the server on a free port, and every call through
 * fetch, as another company's backend would do it. Run: npm run api:e2e (about a minute)
 */
import { writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { serve } from "./api.ts";
import { createTreasury } from "./core.ts";
import { TESTNET, createUpbeat } from "./sdk.ts";

const began = Date.now(), checks: { check: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note = "") => { checks.push({ check: name, ok, note }); console.log(`${ok ? "ok  " : "FAIL"} ${name}  ${note}`); };

const upbeat = createUpbeat(), t = createTreasury(TESTNET);
const demo = await upbeat.openDemo();
const apiKey = "upbeat_only-for-this-end-to-end-run";
const server = serve({ upbeat, agents: { [demo.id]: demo.agent }, apiKey }, 0);
await once(server, "listening");
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, home = `/v1/treasuries/${demo.id}`;
const ask = async (method: string, path: string, body?: object, key = apiKey) => {
  const r = await fetch(base + path, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) });
  return { status: r.status, body: await r.json() as any };
};
const pay = (body: object) => ask("POST", `${home}/payments`, body);
/** What the owner's wallet does: signs what the API prepared. The API never sees this key. */
const ownerSigns = async (action: object, as = demo.owner) => {
  const u = await ask("POST", `${home}/owner-actions`, action);
  if (u.status !== 200) return u;
  const tx = TransactionBuilder.fromXDR(u.body.xdr, u.body.networkPassphrase);
  tx.sign(Keypair.fromSecret(as));
  return ask("POST", "/v1/transactions", { xdr: tx.toXDR() });
};
console.log(`treasury ${demo.id}`);

check("without the key nobody gets in", (await ask("GET", home, undefined, "wrong")).status === 401);
const s0 = (await ask("GET", home)).body;
check("reads the treasury", s0.balance.total === 500 && s0.recipients[0]?.name === "Design studio");
const w = (await ask("POST", `${home}/review`, {})).body;
check("puts idle money to work", w.do === "allocate" && !!w.tx, w.link);

const bill = { network: "base", to: demo.supplier.address, amount: 80, reference: "INV-001" };
const c = (await ask("POST", `${home}/payments/check`, bill)).body;
check("says yes before paying", c.allowed && c.fee > 0, c.reason);
const two = await Promise.all([pay(bill), pay(bill)]);
const paid = two.map((r) => r.body).find((r) => r.status === "paid");
check("the same bill sent twice at once is paid once", two.every((r) => r.status === 200) && !!paid && two.some((r) => r.body.status === "already_paid"), paid?.link);
check("it brought back only what was missing", paid.broughtBack.length === 1 && paid.broughtBack[0].amount < 80, `${paid.broughtBack[0]?.amount}`);
const s1 = (await ask("GET", home)).body;
check("the money that left is the bill, to the cent", Math.abs(s1.balance.total - 420) < 0.01, `${s1.balance.total}`);
check("says no to a bill already paid", (await ask("POST", `${home}/payments/check`, bill)).body.code === "already_paid");

const stranger = { ...bill, to: "0x8ba1f109551bD432803012645Ac136ddd64DBA72", reference: "INV-002", amount: 5 };
const no = await pay(stranger);
check("a stranger is not paid", no.status === 409 && no.body.code === "not_approved" && no.body.retry === false, no.body.reason);
const over = await pay({ ...bill, amount: 120, reference: "INV-003" });
check("over the limit is not paid", over.status === 409 && over.body.code === "over_payment", over.body.reason);

// Another app on Stellar: the owner approves it from their wallet, and the agent pays it.
const shop = Keypair.random();
await t.fund(shop.publicKey());
await t.send(shop, Operation.changeTrust({ asset: new Asset(TESTNET.asset.code, TESTNET.asset.issuer) }));
const approve = { do: "approve", to: shop.publicKey(), name: "Another app" };
const forged = await ownerSigns(approve, demo.agent);
check("the agent's key cannot approve anyone", forged.status !== 200, `${forged.body.error?.message}`.slice(0, 60));
const yes = await ownerSigns(approve);
check("the owner approves it in their own wallet", yes.status === 200, yes.body.link);
const local = await pay({ to: shop.publicKey(), amount: 5, reference: "ORDER-7" });
check("and it is paid on Stellar", local.body.status === "paid" && (await t.dollarsOf(shop.publicKey())) === 5, local.body.link);
const pause = await ownerSigns({ do: "pause", paused: true });
const stopped = await pay({ to: shop.publicKey(), amount: 1, reference: "ORDER-8" });
check("paused by the owner, nothing leaves", pause.status === 200 && stopped.status === 409 && stopped.body.code === "paused", pause.body.link);

let a: any;
for (let i = 0; i < 40; i++) { a = (await ask("GET", `/v1/arrivals/${paid.tx}?network=base`)).body; if (a.state === "arrived") break; await new Promise((r) => setTimeout(r, 3000)); }
check("the payment abroad arrived", a.state === "arrived", a.link);
const log = (await ask("GET", `${home}/activity`)).body as any[];
check("the record has both payments", ["INV-001"].every((r) => log.some((m) => m.reference === r)) && log.some((m) => m.kind === "paid" && m.to === shop.publicKey()), `${log.length} entries`);

server.close();
const failed = checks.filter((x) => !x.ok).length;
writeFileSync(new URL("../../artifacts/api-e2e.json", import.meta.url), JSON.stringify({ at: new Date().toISOString(), treasury: demo.id, checks }, null, 2) + "\n");
console.log(failed ? `${failed} checks failed` : `all checks passed in ${Math.round((Date.now() - began) / 1000)} s`);
process.exit(failed ? 1 : 0);
