/**
 * The treasury buys from a paid service, on the real testnet: npm run x402:e2e
 *
 * Two x402 services run on this computer, made with the official server library and settled by
 * the public facilitator at x402.org, which knows nothing about us. The owner approved one of
 * them. Results are saved in artifacts/x402-e2e.json.
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { x402HTTPResourceServer } from "@x402/core/http";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { createTreasury, toHex, toUnits } from "./core.ts";
import { STELLAR, createCrosschain, walletBytes } from "./crosschain.ts";
import { createPayer, type PayPlan } from "./pay.ts";
import { buy } from "./x402.ts";

const FACILITATOR = "https://x402.org/facilitator";
const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg),
  x = createCrosschain(t),
  payer = createPayer(t, x);
const began = Date.now();
let failed = 0;
const log: { step: string; ok: boolean; result: string; tx?: string }[] = [];
const note = (step: string, ok: boolean, result: string, tx?: string) => {
  if (!ok) failed++;
  log.push({ step, ok, result, tx });
  console.log(`${ok ? "ok  " : "FAIL"} ${step}: ${result}${tx ? `  ${t.link(tx)}` : ""}`);
};

/** How a service can fail: after charging, without a receipt, or before charging. */
type Fault = "charges and breaks" | "charges without a receipt" | "breaks before charging";
/** A paid API: one price, one answer. */
async function service(payTo: string, price: number, answer: object, fault?: Fault) {
  const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR })).register(
    "stellar:testnet",
    new ExactStellarScheme(),
  );
  const gate = new x402HTTPResourceServer(server, {
    "GET /rates": {
      accepts: {
        scheme: "exact",
        network: "stellar:testnet",
        payTo,
        price: { amount: toUnits(price).toString(), asset: cfg.asset.contract },
        maxTimeoutSeconds: 60,
      },
      description: "Rates",
      mimeType: "application/json",
    },
  });
  await gate.initialize();
  const http = createServer(async (q, r) => {
    const url = `http://${q.headers.host}${q.url}`;
    const header = (n: string) => {
      const v = q.headers[n.toLowerCase()];
      return Array.isArray(v) ? v[0] : v;
    };
    const adapter = {
      getHeader: header,
      getMethod: () => q.method!,
      getPath: () => q.url!,
      getUrl: () => url,
      getAcceptHeader: () => "application/json",
      getUserAgent: () => header("user-agent") ?? "",
    };
    const reply = (status: number, headers: Record<string, string>, body: unknown) => {
      r.writeHead(status, { "content-type": "application/json", ...headers });
      r.end(JSON.stringify(body ?? {}));
    };
    try {
      const context = {
        adapter,
        path: q.url!,
        method: q.method!,
        paymentHeader: header("payment-signature") ?? header("x-payment"),
      };
      const seen = await gate.processHTTPRequest(context);
      if (seen.type === "payment-error") return reply(seen.response.status, seen.response.headers, seen.response.body);
      if (seen.type !== "payment-verified") return reply(404, {}, {});
      if (fault === "breaks before charging") return reply(500, {}, {});
      const done = await gate.processSettlement(
        seen.paymentPayload,
        seen.paymentRequirements,
        seen.declaredExtensions,
        { request: context },
      );
      if (done.success && fault) return reply(fault === "charges and breaks" ? 500 : 200, {}, answer);
      return done.success
        ? reply(200, done.headers, answer)
        : reply(402, done.headers, { error: done.errorReason, message: done.errorMessage });
    } catch (e) {
      reply(500, {}, { error: String(e) });
    }
  });
  await new Promise<void>((f) => http.listen(0, "127.0.0.1", f));
  return { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}/rates`, close: () => http.close() };
}

const owner = Keypair.random(),
  agent = Keypair.random(),
  good = Keypair.random(),
  unknown = Keypair.random();
await Promise.all([owner, agent, good, unknown].map((k) => t.fund(k.publicKey())));
const dollar = new Asset(cfg.asset.code, cfg.asset.issuer);
const [cash, { id, hash }] = (await Promise.all([
  t.getTestDollars(owner, 5000),
  t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...cfg.policy, cap: 1000 }),
  ...[good, unknown].map((k) => t.send(k, Operation.changeTrust({ asset: dollar }))),
])) as any;
note("Create the treasury", true, id, hash);
await t.deposit(owner, id, cash.amount - 5);
note(
  "The owner approves the service once",
  true,
  good.publicKey(),
  (await payer.approve(owner, id, STELLAR, good.publicKey(), "Market data")).hash,
);
const put = await t.step(agent, id);
note("The agent puts the idle money to work", put.plan.do === "allocate", put.plan.reason, put.hash);

const [api, stranger] = await Promise.all([
  service(good.publicKey(), 0.25, { usdc: 0.9996 }),
  service(unknown.publicKey(), 0.25, { usdc: 0 }),
]);
const before = await t.state(id);
const saw = (p: PayPlan, h?: string) =>
  note(
    "It brings back only what the service costs",
    p.do === "recall" && p.amount <= 0.27,
    `${p.do === "recall" ? p.amount : ""}`,
    h,
  );
let got = await buy(t, agent, id, api.url, saw);
// x402.org is public and sometimes slow. The agent tries again only once it is sure nothing left.
for (let i = 0; i < 2 && got.problem && !got.paid; i++) {
  console.log(`     ${got.problem}`);
  got = await buy(t, agent, id, api.url, saw);
}
note(
  "The treasury pays the service with x402",
  got.paid && !got.problem,
  got.problem ?? `${got.price} dollars, answer ${JSON.stringify(got.body)}`,
  got.tx,
);
const after = await t.state(id);
note(
  "It counts toward the daily limit and is not a loss",
  Math.abs(after.used - before.used - 0.25) < 1e-6 && after.earned >= 0,
  `used ${before.used} -> ${after.used}`,
);
const agentHolds = await t.dollarsOf(agent.publicKey()).catch(() => 0);
note("The agent's key never held the money", agentHolds === 0, `${agentHolds} dollars`);

// A bad answer says nothing about the money. Only the network does, and the agent asks it.
await t.deposit(owner, id, 5); // enough at hand for three purchases at once
const faults: Fault[] = ["charges and breaks", "charges without a receipt", "breaks before charging"];
const bad = await Promise.all(faults.map((f) => service(good.publicKey(), 0.25, { usdc: 0.9996 }, f)));
const start = await t.state(id),
  told = await Promise.all(bad.map((b) => buy(t, agent, id, b.url)));
told.forEach((g, i) =>
  note(
    `A service that ${faults[i]}`,
    g.plan.do === "pay" && (i < 2 || !g.paid),
    `the agent knows it ${g.paid ? "paid" : "did not pay"}${g.problem ? `. ${g.problem}` : ""}`,
  ),
);
const spent = (await t.state(id)).used - start.used,
  known = told.filter((g) => g.paid).length * 0.25;
note(
  "What it knows is what left the treasury",
  Math.abs(spent - known) < 1e-6,
  `${spent.toFixed(2)} dollars left, ${known.toFixed(2)} known`,
);

const no = await buy(t, agent, id, stranger.url);
note("A service nobody approved", !no.paid && no.plan.do === "wait" && no.plan.code === "not_approved", no.plan.reason);
for (const [step, code, to, amount] of [
  ["A stolen key signs a payment to it anyway", "PayeeNotApproved", unknown.publicKey(), 0.25],
  ["Or a big one to the approved service", "OverMaxPayment", good.publicKey(), 100.01],
] as const) {
  const r = await t.attemptDirect(agent, id, to, amount),
    seen = await t.refusedWith(r.hash);
  note(step, r.refused && seen === code, `refused, ${seen}`, r.hash);
}
const direct = {
  domain: STELLAR.domain,
  wallet: toHex(walletBytes(STELLAR, good.publicKey())),
  amount: 5,
  reference: "INV-001",
};
const paid = await payer.settle(agent, id, direct);
note("The agent pays a bill on Stellar, without x402", paid.done && !!paid.hash, paid.plan.reason, paid.hash);
const twice = await t.payDirect(agent, id, good.publicKey(), 5, "INV-001").then(
  () => "it went through",
  (e) => String(e.message),
);
note("The network refuses to pay the same bill again", twice !== "it went through", twice.slice(0, 80));
const again = await payer.settle(agent, id, direct);
note("And the agent knows it", again.done && !again.hash, again.plan.reason);
const h = (await t.history(id, (await t.server.getLatestLedger()).sequence - 300)).filter((m) => m.kind === "paid");
note(
  "Every payment is in the public record",
  h.length === 2 + told.filter((g) => g.paid).length && h.every((m) => m.domain === STELLAR.domain),
  `${h.length} payments`,
);

for (const x of [api, stranger, ...bad]) x.close();
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/x402-e2e.json",
  `${JSON.stringify({ at: new Date().toISOString(), wasmHash: cfg.wasmHash, treasury: id, facilitator: FACILITATOR, log }, null, 2)}\n`,
);
console.log(
  `${failed ? `${failed} checks failed` : "all checks passed"} in ${Math.round((Date.now() - began) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
