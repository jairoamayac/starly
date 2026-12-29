/**
 * The HTTP API for real: a new treasury, the server on a free port, a key with limits, and every
 * call through fetch, as another company's backend would do it. Run: npm run api:e2e (about 2 min)
 */
import { writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { serve } from "./api.ts";
import { createGateway } from "./gateway.ts";
import type { Project } from "./keys.ts";
import { createTreasury } from "./core.ts";
import { TESTNET, createUpbeat } from "./sdk.ts";

const began = Date.now(),
  checks: { check: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note = "") => {
  checks.push({ check: name, ok, note });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}  ${note}`);
};

const upbeat = createUpbeat(),
  t = createTreasury(TESTNET);
const demo = await upbeat.openDemo();
const admin = "upbeat_admin_only-for-this-end-to-end-run",
  projects = new Map<string, Project>();
const store = {
  list: () => [...projects.keys()],
  load: (id: string) => structuredClone(projects.get(id) ?? null),
  save: (id: string, p: Project) => void projects.set(id, p),
};
const server = serve(createGateway({ upbeat, agents: { [demo.id]: demo.agent }, adminKey: admin, store }), 0);
let apiKey = "";
await once(server, "listening");
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  home = `/v1/treasuries/${demo.id}`;
const ask = async (method: string, path: string, body?: object, key = apiKey) => {
  const r = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: r.status, body: (await r.json()) as any };
};
const pay = (body: object) => ask("POST", `${home}/payments`, body);
/** What the owner's wallet does: signs what the API prepared. The API never sees this key. */
const ownerSigns = async (action: object, as = demo.owner) => {
  const u = await ask("POST", `${home}/owner-actions`, action, admin);
  if (u.status !== 200) return u;
  const tx = TransactionBuilder.fromXDR(u.body.xdr, u.body.networkPassphrase);
  tx.sign(Keypair.fromSecret(as));
  return ask("POST", `${home}/transactions`, { xdr: tx.toXDR() }, admin);
};
console.log(`treasury ${demo.id}`);

check("without a key nobody gets in", (await ask("GET", home, undefined, "wrong")).status === 401);
const key = (
  await ask(
    "POST",
    `${home}/keys`,
    {
      name: "Payroll",
      can: ["read", "check", "pay", "review"],
      networks: ["base", "stellar"],
      maxPayment: 90,
      daily: 100,
    },
    admin,
  )
).body;
apiKey = key.secret;
check("a key cannot give itself more", (await ask("PATCH", `${home}/keys/${key.id}`, { daily: 1e6 })).status === 403);
const s0 = (await ask("GET", home)).body;
check("reads the treasury", s0.balance.total === 500 && s0.recipients[0]?.name === "Design studio");
const w = (await ask("POST", `${home}/review`, {})).body;
check("puts idle money to work", w.do === "allocate" && !!w.tx, w.link);

const bill = { network: "base", to: demo.supplier.address, amount: 80, reference: "INV-001" };
const c = (await ask("POST", `${home}/payments/check`, bill)).body;
check("says yes before paying", c.allowed && c.fee > 0, c.reason);
const two = await Promise.all([pay(bill), pay(bill)]);
const paid = two.map((r) => r.body).find((r) => r.status === "paid");
check(
  "the same bill sent twice at once is paid once",
  two.every((r) => r.status === 200) && !!paid && two.some((r) => r.body.status === "already_paid"),
  paid?.link,
);
check(
  "it brought back only what was missing",
  paid.broughtBack.length === 1 && paid.broughtBack[0].amount < 80,
  `${paid.broughtBack[0]?.amount}`,
);
const s1 = (await ask("GET", home)).body;
check("the money that left is the bill, to the cent", Math.abs(s1.balance.total - 420) < 0.01, `${s1.balance.total}`);
check(
  "says no to a bill already paid",
  (await ask("POST", `${home}/payments/check`, bill)).body.code === "already_paid",
);

const stranger = { ...bill, to: "0x8ba1f109551bD432803012645Ac136ddd64DBA72", reference: "INV-002", amount: 5 };
const no = await pay(stranger);
check(
  "a stranger is not paid",
  no.status === 409 && no.body.code === "not_approved" && no.body.retry === false,
  no.body.reason,
);
const over = await ask("POST", `${home}/payments`, { ...bill, amount: 120, reference: "INV-003" }, admin);
check(
  "over the contract's limit is not paid, not even from the console",
  over.status === 409 && over.body.code === "over_payment",
  over.body.reason,
);
const big = await pay({ ...bill, amount: 95, reference: "INV-004" }),
  day = await pay({ ...bill, amount: 30, reference: "INV-005" });
check(
  "nor over the limits of the key",
  big.body.error?.code === "over_key_payment" && day.body.error?.code === "over_key_day",
  day.body.error?.message,
);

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
check(
  "and it is paid on Stellar",
  local.body.status === "paid" && (await t.dollarsOf(shop.publicKey())) === 5,
  local.body.link,
);
// An AI, through the official client: its own key, and the same treasury.
const forAi = (
  await ask(
    "POST",
    `${home}/keys`,
    { name: "Assistant", can: ["read", "check", "pay"], networks: ["stellar"], maxPayment: 4 },
    admin,
  )
).body.secret;
const ai = new Client({ name: "api-e2e", version: "1" });
await ai.connect(
  new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${forAi}` } },
  }),
);
const use = async (name: string, args = {}) => {
  const r = await ai.callTool({ name, arguments: args });
  return { wrong: !!r.isError, body: JSON.parse((r.content as { text: string }[])[0].text) };
};
const tools = (await ai.listTools()).tools.map((x) => x.name),
  seen = (await use("upbeat_get_treasury")).body;
check(
  "an AI connects and sees only what its key may do",
  tools.includes("upbeat_pay_bill") && !tools.includes("upbeat_put_to_work"),
  `${tools.length} tools`,
);
const its = {
  network: "stellar",
  to: seen.recipients.find((r: any) => r.name === "Another app").to,
  amount: 3,
  reference: "ORDER-AI-1",
};
const asked = (await use("upbeat_check_payment", its)).body,
  aiPaid = (await use("upbeat_pay_bill", its)).body,
  aiAgain = (await use("upbeat_pay_bill", its)).body;
check(
  "it checks, pays, and the same bill is not paid twice",
  asked.allowed && aiPaid.status === "paid" && aiAgain.status === "already_paid",
  aiPaid.link,
);
const aiOver = await use("upbeat_pay_bill", { ...its, amount: 5, reference: "ORDER-AI-2" }),
  aiOther = await use("upbeat_pay_bill", { ...stranger, reference: "ORDER-AI-3", amount: 1 });
check(
  "its limits stop it",
  aiOver.wrong && aiOver.body.code === "over_key_payment" && aiOther.wrong && aiOther.body.code === "key_network",
  aiOver.body.message,
);
await ai.close();
const off = await ownerSigns({ do: "place", place: "blend_v21", allowed: false }),
  back = await ownerSigns({ do: "bring_back", place: "blend_v21" });
const s2 = (await ask("GET", home)).body,
  risk = (await ask("GET", `${home}/risk?cap=50`)).body;
check(
  "the owner switches a place off and brings the money back",
  off.status === 200 &&
    back.status === 200 &&
    s2.balance.working < 0.01 &&
    !s2.places.find((p: any) => p.id === "blend_v21").allowed,
  back.body.link,
);
const odd = await ask(
  "POST",
  `${home}/owner-actions`,
  { do: "add_place", kind: "Blend", address: TESTNET.asset.contract, name: "Not a pool" },
  admin,
);
check("a contract that is not a place for dollars is not added", odd.status === 400, odd.body.error?.message);
check(
  "risk with other limits is told before signing",
  risk.stolenNext <= 50 && risk.toStrangers === 0,
  `${risk.stolenNow} now, ${risk.stolenNext} after`,
);
const pause = await ownerSigns({ do: "pause", paused: true });
const stopped = await pay({ to: shop.publicKey(), amount: 1, reference: "ORDER-8" });
check(
  "paused by the owner, nothing leaves",
  pause.status === 200 && stopped.status === 409 && stopped.body.code === "paused",
  pause.body.link,
);

// The owner gives the work to the agent of another server. This one finds out, and says so instead of failing.
const next = Keypair.random();
await t.fund(next.publicKey());
const handed = await ownerSigns({ do: "agent", to: next.publicKey() }),
  asks = (await ask("POST", `${home}/payments/check`, { ...bill, reference: "INV-006", amount: 5 })).body,
  tries = await pay({ ...bill, reference: "INV-006", amount: 5 }),
  works = (await ask("POST", `${home}/review`, {})).body;
check(
  "the owner gives the work to another agent, and this server says it was replaced",
  handed.status === 200 &&
    (await t.state(demo.id)).agent === next.publicKey() &&
    [asks.code, tries.body.code, works.code].every((x) => x === "agent_replaced") &&
    tries.status === 409,
  handed.body.link,
);

let a: any;
for (let i = 0; i < 40; i++) {
  a = (await ask("GET", `${home}/arrivals/${paid.tx}?network=base`)).body;
  if (a.state === "arrived") break;
  await new Promise((r) => setTimeout(r, 3000));
}
check("the payment abroad arrived", a.state === "arrived", a.link);
const log = (await ask("GET", `${home}/activity`)).body as any[];
check(
  "the record has both payments",
  ["INV-001"].every((r) => log.some((m) => m.reference === r)) &&
    log.some((m) => m.kind === "paid" && m.to === shop.publicKey()),
  `${log.length} entries`,
);

const used = (await ask("GET", `${home}/usage`, undefined, admin)).body,
  mine = Object.values(used.days as Record<string, any>)
    .map((d) => d[key.id])
    .filter(Boolean);
check(
  "usage adds up",
  mine.reduce((n, d) => n + d.paid, 0) === 85 && used.calls.some((x: any) => x.code === "over_key_day"),
  `${mine.reduce((n, d) => n + d.calls, 0)} calls`,
);
await ask("PATCH", `${home}/keys/${key.id}`, { state: "revoked" }, admin);
check("a revoked key stops at once", (await ask("GET", home)).status === 401);
server.close();
const failed = checks.filter((x) => !x.ok).length;
writeFileSync(
  new URL("../../artifacts/api-e2e.json", import.meta.url),
  JSON.stringify({ at: new Date().toISOString(), treasury: demo.id, checks }, null, 2) + "\n",
);
console.log(failed ? `${failed} checks failed` : `all checks passed in ${Math.round((Date.now() - began) / 1000)} s`);
process.exit(failed ? 1 : 0);
