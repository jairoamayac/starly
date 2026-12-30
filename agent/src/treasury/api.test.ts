/** The API and the kit without a network: who gets in, what each key may do, and what the description promises. Run: npm test */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { fileStore } from "./api.ts";
import { Keypair } from "@stellar/stellar-sdk";
import { createGateway } from "./gateway.ts";
import { CAN, newProject, refusal, type ApiKey, type Project, type Store } from "./keys.ts";
import { createMcp } from "./mcp.ts";
import { outlook, type Picture } from "./risk.ts";
import { REPLACED } from "./rules.ts";
import { reasonIn } from "../../../app/src/treasury/reasons.ts";
import { EXAMPLE, NETWORK_IDS, BadRequest, Refused, billOf, checkAction, checkOf, createStarly } from "./sdk.ts";

const ADMIN = "starly_admin_a-test-key-long-enough",
  TO = "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
  OTHER = "CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR";
const HOME = `/v1/treasuries/${EXAMPLE}`,
  PAY = `${HOME}/payments`;
const spec = JSON.parse(readFileSync(new URL("../../openapi.json", import.meta.url), "utf8"));
const memory = (): Store => {
  const m = new Map<string, Project>();
  return {
    list: () => [...m.keys()],
    load: (id) => structuredClone(m.get(id) ?? null),
    save: (id, p) => void m.set(id, structuredClone(p)),
  };
};

function setup(over: object = {}, store = memory()) {
  const clock = { now: Date.parse("2026-12-28T12:00:00Z") },
    opened: (string | undefined)[] = [],
    sent: any[] = [];
  const starly = {
    arrival: async () => ({ state: "sent" }),
    submit: async () => ({ tx: "t", link: "l" }),
    treasury: (id: string, k?: { agent?: string }) => {
      opened.push(k?.agent);
      return {
        id,
        state: async () => ({ id }),
        check: async () => ({ allowed: true, code: "ok", reason: "r", fee: 0 }),
        pay: async (p: any) => (sent.push(p), { status: "paid", tx: "t" }),
        ...over,
      };
    },
  } as unknown as ReturnType<typeof createStarly>;
  const g = createGateway({ starly, agents: { [EXAMPLE]: "SECRET" }, adminKey: ADMIN, store, now: () => clock.now });
  const ask = (method: string, path: string, body?: object | string, key = ADMIN) =>
    g.handle(
      method,
      path,
      `Bearer ${key}`,
      body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body),
    ) as Promise<{ status: number; body: any }>;
  const key = async (rules: object) =>
    (
      await ask("POST", `${HOME}/keys`, {
        name: "Payroll",
        can: ["read", "check", "pay"],
        networks: ["base"],
        ...rules,
      })
    ).body as { id: string; secret: string };
  return { g, ask, key, clock, opened, sent, store };
}
const bill = (amount: number, reference = "INV-1", more = {}) => ({
  to: TO,
  network: "base",
  amount,
  reference,
  ...more,
});

test("nobody gets in without a key", async () => {
  const { g } = setup();
  for (const auth of [
    "",
    "Bearer",
    "Bearer x",
    ADMIN,
    `Bearer ${ADMIN}x`,
    "Bearer starly_test_000000000000000000000000000000000000000000000000",
  ])
    assert.equal((await g.handle("GET", HOME, auth)).status, 401);
  assert.equal((await g.handle("GET", HOME, `Bearer ${ADMIN}`)).status, 200);
  assert.equal((await g.handle("GET", "/openapi.json")).status, 200);
  assert.throws(() => createGateway({ starly: null as any, agents: {}, adminKey: "short", store: memory() }));
});
test("the description and the server have exactly the same routes", () => {
  const written = Object.entries(spec.paths).flatMap(([path, ops]) =>
    Object.keys(ops as object).map((m) => `${m.toUpperCase()} ${path}`),
  );
  assert.deepEqual(written.sort(), setup().g.routes.sort());
});
test("a key does what it was given, and nothing else", async () => {
  const { ask, key, sent } = setup();
  const k = await key({}),
    look = await key({ can: ["read"], networks: [] });
  assert.equal((await ask("POST", PAY, bill(5), k.secret)).status, 200);
  assert.equal((await ask("GET", HOME, undefined, look.secret)).status, 200);
  assert.equal((await ask("POST", PAY, bill(5, "INV-2"), look.secret)).body.error.code, "key_not_allowed");
  assert.equal((await ask("POST", PAY, bill(5, "INV-3", { network: "arc" }), k.secret)).body.error.code, "key_network");
  assert.equal(
    (await ask("POST", `${HOME}/owner-actions`, { do: "pause", paused: true }, k.secret)).body.error.code,
    "key_not_allowed",
  );
  // Managing is only for the console: a key cannot give itself more.
  for (const [m, p] of [
    ["GET", `${HOME}/keys`],
    ["POST", `${HOME}/keys`],
    ["PATCH", `${HOME}/keys/${k.id}`],
    ["PATCH", `${HOME}/networks/arc`],
    ["GET", `${HOME}/usage`],
    ["GET", "/v1/treasuries"],
  ])
    assert.equal((await ask(m, p, m === "GET" ? undefined : { name: "x" }, k.secret)).status, 403, `${m} ${p}`);
  assert.equal((await ask("GET", `/v1/treasuries/${OTHER}`, undefined, k.secret)).body.error.code, "other_project");
  assert.equal(sent.length, 1);
});
test("a new key starts without permission to move money", async () => {
  const { ask } = setup(),
    r = await ask("POST", `${HOME}/keys`, { name: "New" });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.can, r.body.networks], [["read", "check"], []]);
});
test("the secret is shown once and never kept", async () => {
  const { ask, key, store } = setup(),
    k = await key({});
  const kept = JSON.stringify(store.load(EXAMPLE)),
    listed = JSON.stringify((await ask("GET", `${HOME}/keys`)).body);
  assert.ok(!kept.includes(k.secret) && !listed.includes(k.secret));
  assert.ok(!listed.includes("hash"));
});
test("paused, revoked and expired keys stop at once, and revoked is for good", async () => {
  const { ask, key, clock } = setup(),
    k = await key({ expiresAt: "2026-12-29T12:00:00Z" }),
    at = `${HOME}/keys/${k.id}`;
  const status = async () => (await ask("GET", HOME, undefined, k.secret)).status;
  await ask("PATCH", at, { state: "paused" });
  assert.equal(await status(), 403);
  await ask("PATCH", at, { state: "on" });
  assert.equal(await status(), 200);
  clock.now += 86_400_000;
  assert.equal(await status(), 401);
  await ask("PATCH", at, { expiresAt: null });
  assert.equal(await status(), 200);
  await ask("PATCH", at, { state: "revoked" });
  assert.equal(await status(), 401);
  assert.equal((await ask("PATCH", at, { state: "on" })).status, 409);
  assert.equal(await status(), 401);
});
test("limits of a key: per payment, per day and per minute", async () => {
  const { ask, key, clock, sent } = setup(),
    k = await key({ maxPayment: 50, daily: 80, perMinute: 5 });
  const pay = async (n: number, ref: string) => {
    const r = await ask("POST", PAY, bill(n, ref), k.secret);
    return r.body.error?.code ?? r.body.status;
  };
  assert.equal(await pay(51, "A"), "over_key_payment");
  assert.equal(await pay(50, "A"), "paid");
  assert.equal(await pay(31, "B"), "over_key_day");
  // Asking says the same, without counting.
  assert.equal((await ask("POST", `${PAY}/check`, bill(31, "B"), k.secret)).body.code, "over_key_day");
  assert.equal(await pay(30, "B"), "paid");
  assert.equal(await pay(1, "C"), "key_too_fast");
  clock.now += 61_000;
  assert.equal(await pay(1, "C"), "over_key_day");
  clock.now += 86_400_000;
  assert.equal(await pay(1, "C"), "paid");
  assert.equal(sent.length, 3);
});
test("two payments at once cannot use the same room", async () => {
  const { ask, key, sent } = setup({}),
    k = await key({ daily: 50 });
  const r = await Promise.all(["A", "B", "C"].map((ref) => ask("POST", PAY, bill(30, ref), k.secret)));
  assert.deepEqual([r.filter((x) => x.status === 200).length, sent.length], [1, 1]);
});
test("what was refused gives its room back; what has no answer keeps it", async () => {
  let mode = "no";
  const { ask, key } = setup({
    pay: async () => {
      if (mode === "no") return { status: "not_paid", code: "cap_used" };
      if (mode === "lost") throw Object.assign(new Error("late"), { hash: "abc" });
      if (mode === "down") throw new Error("down");
      return { status: mode };
    },
  });
  const k = await key({ daily: 50 }),
    used = async () => (await ask("GET", `${HOME}/keys`)).body[0].spentToday,
    pay = (n: number, ref: string) => ask("POST", PAY, bill(n, ref), k.secret);
  assert.equal((await pay(40, "A")).status, 409);
  assert.equal(await used(), 0);
  mode = "down";
  assert.equal((await pay(40, "A")).status, 502);
  assert.equal(await used(), 0);
  mode = "lost";
  const late = await pay(40, "A");
  assert.deepEqual([late.status, late.body.error.tx], [504, "abc"]);
  assert.equal(await used(), 40);
  assert.equal((await pay(20, "B")).body.error.code, "over_key_day");
  // And the key can read what is left for it. The owner's look has nothing of a key.
  const { yourKey } = (await ask("GET", HOME, undefined, k.secret)).body;
  assert.deepEqual([yourKey.daily, yourKey.leftToday], [50, 10]);
  assert.equal((await ask("GET", HOME)).body.yourKey, undefined);
  // The same bill again fits in its own room, whatever the letters of the address.
  mode = "already_paid";
  assert.equal((await ask("POST", PAY, bill(40, "A", { to: TO.toLowerCase() }), k.secret)).status, 200);
  assert.equal(await used(), 40);
  // Usage says what left, once, although it was the second call that found out.
  const paid = async () =>
    Object.values(
      (await ask("GET", `${HOME}/usage`)).body.days as Record<string, Record<string, { paid: number }>>,
    ).reduce((n, d) => n + (d[k.id]?.paid ?? 0), 0);
  assert.equal(await paid(), 40);
  await ask("POST", PAY, bill(40, "A"), k.secret);
  assert.equal(await paid(), 40);
});
test("a lost payment keeps its room until nothing can still pay it", async () => {
  let next: () => Promise<any> = async () => ({ status: "paid" });
  const lost = async () => {
      throw Object.assign(new Error("late"), { hash: "abc" });
    },
    down = async () => {
      throw new Error("down");
    },
    unpaid = async () => ({ status: "not_paid", code: "cap_used" });
  const { ask, key, clock } = setup({ pay: () => next() }),
    k = await key({ daily: 100 });
  const used = async () => (await ask("GET", `${HOME}/keys`)).body[0].spentToday,
    pay = (how: typeof next, ref: string, n = 100) => {
      next = how;
      return ask("POST", PAY, bill(n, ref), k.secret);
    };
  // The answer is lost, and the retry meets the network down: the first one may have landed.
  await pay(lost, "A");
  await pay(down, "A");
  assert.equal(await used(), 100);
  assert.equal((await pay(async () => ({ status: "paid" }), "B")).body.error.code, "over_key_day");
  // Unpaid a moment later proves nothing, because what was signed is still good.
  await pay(unpaid, "A");
  assert.equal(await used(), 100);
  clock.now += 301_000;
  await pay(unpaid, "A");
  assert.equal(await used(), 0);
  // The first one did land, and the retry finds out: it counts.
  await pay(lost, "C");
  await pay(async () => ({ status: "already_paid" }), "C");
  assert.equal(await used(), 100);
  assert.equal((await pay(async () => ({ status: "paid" }), "D", 1)).body.error.code, "over_key_day");
  // Paid by someone else before we ever tried: it is not ours to count.
  clock.now += 86_400_000;
  await pay(async () => ({ status: "already_paid" }), "E");
  assert.equal(await used(), 0);
});
test("on Stellar a signature lives for a day, so a payment sent there and not paid keeps its room", async () => {
  const to = Keypair.random().publicKey(),
    local = (reference: string) => ({ to, network: "stellar", amount: 100, reference });
  let next: () => Promise<any> = async () => ({ status: "paid" });
  const { ask, key, clock } = setup({ pay: () => next() }),
    k = await key({ daily: 100, networks: ["stellar", "base"] });
  const used = async () => (await ask("GET", `${HOME}/keys`)).body[0].spentToday;
  for (const how of [{ hash: "abc" }, { refused: "abc" }]) {
    next = async () => {
      throw Object.assign(new Error("no"), how);
    };
    await ask("POST", PAY, local(Object.keys(how)[0]), k.secret);
    clock.now += 600_000;
    next = async () => ({ status: "not_paid", code: "payee_off" });
    await ask("POST", PAY, local(Object.keys(how)[0]), k.secret);
    assert.equal(await used(), 100);
    clock.now += 86_400_000;
    assert.equal(await used(), 0);
  }
  // On other networks the signature goes with the transaction: refused is the end of it.
  next = async () => {
    throw Object.assign(new Error("no"), { refused: "abc" });
  };
  await ask("POST", PAY, bill(100, "B"), k.secret);
  assert.equal(await used(), 0);
});
test("a bill that the owner paid another way is not paid here", async () => {
  const { ask, key, sent } = setup(),
    k = await key({}),
    MARK = `${PAY}/mark-paid`,
    { amount: _, ...which } = bill(5, "INV-9");
  assert.equal((await ask("POST", MARK, which, k.secret)).body.error.code, "key_not_allowed");
  assert.equal((await ask("POST", MARK, { ...which, reference: "" })).status, 400);
  assert.equal((await ask("POST", MARK, { ...which, reference: "inv\u20119" })).body.status, "already_paid");
  assert.equal((await ask("POST", PAY, bill(5, "INV-9"), k.secret)).body.status, "already_paid");
  assert.equal((await ask("POST", `${PAY}/check`, bill(5, "INV-9"), k.secret)).body.code, "already_paid");
  assert.equal(sent.length, 0);
  assert.equal((await ask("POST", PAY, bill(5, "INV-10"), k.secret)).status, 200);
});
test("a call that fails gives nothing back while another one is paying the same bill", async () => {
  let answer!: (r: object) => void,
    n = 0;
  const { ask, key } = setup({
      pay: () => (n++ ? Promise.reject(new Error("down")) : new Promise((r) => (answer = r))),
    }),
    k = await key({ daily: 100 });
  const used = async () => (await ask("GET", `${HOME}/keys`)).body[0].spentToday,
    pay = (ref: string) => ask("POST", PAY, bill(100, ref), k.secret);
  const first = pay("A");
  while (!answer) await new Promise((r) => setTimeout(r, 1));
  assert.equal((await pay("A")).status, 502);
  assert.equal(await used(), 100);
  answer({ status: "paid" });
  assert.equal((await first).status, 200);
  assert.equal(await used(), 100);
});
test("the limit of calls a minute holds when they all arrive at once", async () => {
  const { ask, key, clock } = setup({
      state: async () => {
        await new Promise((r) => setTimeout(r, 5));
        return {};
      },
    }),
    k = await key({ perMinute: 5 });
  const burst = async () =>
    (await Promise.all(Array.from({ length: 200 }, () => ask("GET", HOME, undefined, k.secret)))).filter(
      (r) => r.status === 200,
    ).length;
  assert.equal(await burst(), 5);
  assert.equal(await burst(), 0);
  clock.now += 61_000;
  assert.equal(await burst(), 5);
});
test("a bill is the same one however its number is written", async () => {
  const { ask, sent, key } = setup(),
    k = await key({ daily: 10 });
  // As people write it, and as it comes out of a PDF: other dashes, and marks that nobody sees.
  const unseen = ["\u200b", "\u00ad", "\u2060", "\ufeff", "\u202a"].map((c) => `IN${c}V-1`),
    dashes = ["\u2010", "\u2011", "\u2013", "\u2014", "\u2212", " - "].map((c) => `INV${c}1`);
  for (const n of ["INV-1", " inv-1 ", "Inv-1\n", "ＩＮＶ-1", ...unseen, ...dashes])
    assert.equal((await ask("POST", PAY, bill(10, n), k.secret)).status, 200, n);
  assert.deepEqual([...new Set(sent.map((b) => b.reference))], ["INV-1"]);
  assert.equal(billOf(bill(1, "inv  1") as any).reference, "INV 1");
  assert.throws(() => billOf(bill(1, "\u200b\u00ad") as any), /reference/);
});
test("a bill paid on Stellar stays paid after the network forgets it", async () => {
  const to = Keypair.random().publicKey(),
    local = (reference = "RENT-7") => ({ to, network: "stellar", amount: 5, reference }),
    days = 2 * 86_400_000;
  const s = setup();
  assert.equal((await s.ask("POST", PAY, local())).body.status, "paid");
  s.clock.now += days;
  assert.deepEqual((await s.ask("POST", PAY, local("rent-7"))).body, { status: "already_paid" });
  assert.equal((await s.ask("POST", `${PAY}/check`, local())).body.code, "already_paid");
  assert.equal((await s.ask("POST", PAY, local("RENT-8"))).body.status, "paid");
  assert.equal(s.sent.length, 2);
  // Sent, and the answer never came: within the day the network still knows, and later nobody can tell.
  let answers = false,
    asked = 0;
  const lost = setup({
    pay: async () => {
      asked++;
      if (!answers) throw Object.assign(new Error("lost"), { hash: "h" });
      return { status: "already_paid" };
    },
  });
  assert.equal((await lost.ask("POST", PAY, local())).status, 504);
  await lost.ask("POST", PAY, bill(1, "OTHER"));
  lost.clock.now += days;
  await lost.ask("POST", PAY, bill(1, "OTHER-2")); // cleans what is over a day old, and must leave the lost one
  assert.equal((await lost.ask("POST", PAY, local())).body.error.code, "lost_payment");
  assert.equal(asked, 3);
  const soon = setup({
    pay: async () => {
      if (!answers) {
        answers = true;
        throw Object.assign(new Error("lost"), { hash: "h" });
      }
      return { status: "already_paid" };
    },
  });
  await soon.ask("POST", PAY, local());
  assert.equal((await soon.ask("POST", PAY, local())).body.status, "already_paid");
  soon.clock.now += days;
  assert.equal((await soon.ask("POST", PAY, local())).body.status, "already_paid");
});
test("the server's own review goes to the agent of that treasury, and is not a call of a key", async () => {
  let looks = 0;
  const { g, store } = setup({
    review: async () => {
      looks++;
      return { do: "wait", reason: "Nothing idle" };
    },
  });
  await g.review(EXAMPLE);
  assert.deepEqual([looks, store.load(EXAMPLE)], [1, null]);
  await assert.rejects(g.review(OTHER), /no agent key here/);
});
test("a network can be switched off or limited for every key, and for the console", async () => {
  const { ask, key } = setup(),
    k = await key({});
  await ask("PATCH", `${HOME}/networks/base`, { on: false });
  assert.equal((await ask("POST", PAY, bill(1), k.secret)).body.error.code, "network_off");
  assert.equal((await ask("POST", PAY, bill(1))).body.error.code, "network_off");
  await ask("PATCH", `${HOME}/networks/base`, { on: true, maxPayment: 10, daily: 15 });
  assert.equal((await ask("POST", PAY, bill(11))).body.error.code, "over_key_payment");
  assert.equal((await ask("POST", PAY, bill(10, "A"))).status, 200);
  assert.equal((await ask("POST", PAY, bill(10, "B"), k.secret)).body.error.code, "over_key_day");
  assert.equal((await ask("GET", `${HOME}/networks`)).body.find((n: any) => n.network === "base").spentToday, 10);
});
test("a mistake in the rules of a key is said, never ignored", async () => {
  const { ask } = setup();
  for (const bad of [
    {},
    { name: "" },
    { name: "x", can: ["manage"] },
    { name: "x", can: "pay" },
    { name: "x", networks: ["bnb"] },
    { name: "x", daly: 5 },
    { name: "x", daily: "5" },
    { name: "x", daily: -1 },
    { name: "x", perMinute: 0 },
    { name: "x", perMinute: 1000 },
    { name: "x", expiresAt: "2020-01-01" },
    { name: "x", constructor: 1 },
  ])
    assert.equal((await ask("POST", `${HOME}/keys`, bad)).status, 400, JSON.stringify(bad));
  for (const bad of [{ on: 1 }, { max: 5 }, { daily: "1" }])
    assert.equal((await ask("PATCH", `${HOME}/networks/base`, bad)).status, 400);
  assert.equal((await ask("PATCH", `${HOME}/networks/bnb`, { on: true })).status, 400);
});
test("whoever reads in Spanish gets every no in Spanish", () => {
  const now = Date.now(),
    b = { network: "base" as const, to: TO, reference: "INV-1", amount: 60 },
    p = newProject(),
    said: string[] = [REPLACED.reason];
  const key = (o: Partial<ApiKey> = {}): ApiKey => ({
    id: "k",
    name: "K",
    hint: "",
    hash: "",
    createdAt: "",
    lastUsedAt: null,
    state: "on",
    can: [...CAN],
    networks: ["base"],
    maxPayment: null,
    daily: null,
    perMinute: 60,
    expiresAt: null,
    ...o,
  });
  const no = (k: ApiKey | null, q: Project = p, lately = 0, can: (typeof CAN)[number] = "pay") => {
    const r = refusal(q, k, can, now, b, lately);
    assert.ok(r);
    said.push(r.reason);
  };
  no(key({ state: "revoked" }));
  no(key({ state: "paused" }));
  no(key({ expiresAt: new Date(now - 1).toISOString() }));
  no(key(), p, 60);
  for (const can of CAN) no(key({ can: [] }), p, 0, can);
  no(key({ networks: [] }));
  no(key({ maxPayment: 50 }));
  no(key({ daily: 50 }));
  for (const rules of [{ on: false }, { maxPayment: 50 }, { daily: 50 }])
    no(null, { ...p, networks: { base: { on: true, maxPayment: null, daily: null, ...rules } } });
  const lost = {
    key: "k",
    network: "stellar" as const,
    bill: `stellar:${TO}:INV-1`,
    amount: 60,
    at: now - 90_000_000,
    done: false,
    lostAt: now - 90_000_000,
  };
  said.push(refusal({ ...p, spends: [lost] }, null, "pay", now, { ...b, network: "stellar" })!.reason);
  for (const over of [{ to: "x" }, { amount: -1 }, { reference: "" }, { amount: 1.0000001 }, { due: 5 }])
    assert.throws(
      () => billOf({ ...b, ...over }),
      (e: Error) => !!said.push(e.message),
    );
  said.push(
    "The supplier has not signed that bill",
    "The last day to pay that bill went by",
    "This treasury only pays signed bills. Turn that off in its rules first",
  );
  for (const r of said) {
    assert.notEqual(reasonIn("es", r), r, `Still in English: ${r}`);
    assert.equal(reasonIn("en", r), r);
  }
});
test("usage says who called, what for and how it went", async () => {
  const { ask, key } = setup(),
    k = await key({});
  await ask("POST", PAY, bill(5), k.secret);
  await ask("POST", PAY, bill(5, "B", { network: "arc" }), k.secret);
  await ask("GET", HOME, undefined, k.secret);
  await ask("GET", HOME);
  const u = (await ask("GET", `${HOME}/usage`)).body;
  assert.deepEqual(u.days["2026-12-28"][k.id], { calls: 3, refused: 1, paid: 5 });
  assert.deepEqual(
    u.calls.map((c: any) => [c.key === k.id, c.action, c.code]),
    [
      [true, "read", "ok"],
      [true, "payments", "key_network"],
      [true, "payments", "paid"],
    ],
  );
});
test("each result has the right status", async () => {
  const pay = async (over: object, body: object | string = bill(1)) =>
    (await setup(over).ask("POST", PAY, body)).status;
  assert.equal(await pay({ pay: async () => ({ status: "already_paid" }) }), 200);
  assert.equal(
    await pay({
      pay: async () => {
        throw new Refused("OverCap");
      },
    }),
    409,
  );
  assert.equal(
    await pay({
      pay: async () => {
        throw new BadRequest("no");
      },
    }),
    400,
  );
  for (const text of ["{", "[]", "null", "3", {}]) assert.equal(await pay({}, text), 400);
  const { ask } = setup();
  assert.equal((await ask("DELETE", PAY)).status, 405);
  assert.equal((await ask("GET", "/v1/nothing")).status, 404);
});
test("a treasury without its agent's key here can only be read", async () => {
  const { ask, opened } = setup();
  await ask("GET", `/v1/treasuries/${OTHER}`);
  assert.deepEqual(opened, [undefined]);
  assert.equal((await ask("POST", `/v1/treasuries/${OTHER}/payments`, bill(1))).status, 403);
  await assert.rejects(
    createStarly()
      .treasury(OTHER)
      .pay(bill(1) as any),
    BadRequest,
  );
});
test("the file of the server survives a restart and only its user can read it", () => {
  const dir = mkdtempSync(join(tmpdir(), "starly-")),
    path = join(dir, "p.json");
  try {
    fileStore(path).save(EXAMPLE, { name: "A", keys: [], networks: {}, spends: [], calls: [], days: {} });
    assert.equal(fileStore(path).load(EXAMPLE)!.name, "A");
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.equal(fileStore(path).load("constructor"), null);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("a wrong payment stops before anything is sent", () => {
  const good = { to: TO, network: "base" as const, amount: 20, reference: "INV-1" };
  assert.deepEqual(billOf(good), {
    domain: 6,
    wallet: TO.slice(2).toLowerCase().padStart(64, "0"),
    amount: 20,
    reference: "INV-1",
  });
  for (const bad of [
    { amount: 0 },
    { amount: -1 },
    { amount: NaN },
    { amount: Infinity },
    { amount: "20" },
    { amount: 0.00000001 },
    { to: "0x1" },
    { to: undefined },
    { network: "bnb" },
    { network: "stellar" },
    { network: "toString" },
    { reference: "" },
    { reference: "  " },
    { reference: "é".repeat(33) },
  ])
    assert.throws(() => billOf({ ...good, ...bad } as any), BadRequest, JSON.stringify(bad));
  assert.throws(() => createStarly().treasury("CABC"), BadRequest);
  assert.equal(NETWORK_IDS.length, 6);
});
test("other networks take up to 6 decimals, as the contract does", () => {
  assert.throws(() => billOf(bill(5.1234567) as any), BadRequest);
  assert.equal(billOf(bill(5.123456) as any).amount, 5.123456);
  assert.equal(
    billOf({ to: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", amount: 5.1234567, reference: "A" } as any)
      .amount,
    5.1234567,
  );
});
test("a payment that needs money back from yield is still allowed", () => {
  assert.equal(
    checkOf({ do: "recall", venue: "v", name: "V", amount: 1, code: "for_payment", reason: "r" }, 0).allowed,
    true,
  );
  assert.deepEqual(checkOf({ do: "wait", code: "over_payment", reason: "r" }, 0.05), {
    allowed: false,
    code: "over_payment",
    reason: "r",
    fee: 0.05,
  });
});
test("what the owner will sign is complete, or it is not prepared", () => {
  for (const good of [
    { do: "pause", paused: false },
    { do: "limits", limits: { cap: 0 } },
    { do: "approve", network: "base", to: TO, name: "Studio" },
    { do: "allow", network: "base", to: TO, allowed: false },
    { do: "withdraw", amount: 1 },
    { do: "place", place: "defindex", allowed: false },
    { do: "bring_back", place: "defindex" },
    { do: "add_place", kind: "Blend", address: EXAMPLE, name: "My pool" },
  ])
    assert.doesNotThrow(() => checkAction(good as any), JSON.stringify(good));
  // A missing yes or no is never read as one: "pause" alone must not resume the treasury.
  for (const bad of [
    null,
    {},
    { do: "constructor" },
    { do: "pause" },
    { do: "pause", paused: "true" },
    { do: "allow", network: "base", to: TO },
    { do: "limits" },
    { do: "limits", limits: {} },
    { do: "limits", limits: { maxpayment: 1 } },
    { do: "limits", limits: { cap: -1 } },
    { do: "limits", limits: { cap: "5" } },
    { do: "limits", limits: { periodSeconds: 1.5 } },
    { do: "approve", network: "base", to: TO },
    { do: "deposit" },
    { do: "withdraw", amount: 1, to: TO },
    { do: "place", place: "defindex" },
    { do: "bring_back", place: "defindex", amount: 0 },
    { do: "add_place", kind: "Spectra", address: EXAMPLE, name: "x" },
    { do: "add_place", kind: "Blend", address: "C1", name: "x" },
    { do: "add_place", kind: "Blend", address: EXAMPLE, name: "!!" },
  ])
    assert.throws(() => checkAction(bad as any), BadRequest, JSON.stringify(bad));
});
test("risk and yield follow the limits", () => {
  const v: Picture = {
    paused: false,
    balance: { total: 500, ready: 100 },
    limits: { cap: 500, minIdle: 50, maxPayment: 100, used: 400 },
    recipients: [{ allowed: true, name: "A" }],
    places: [
      { name: "Blend", allowed: true, amount: 400, yearlyRate: 5, available: 300 },
      { name: "Closed", allowed: false, amount: 0, yearlyRate: 50, available: 9 },
    ],
  };
  const now = outlook(v);
  assert.deepEqual(
    [now.yearly, now.rate, now.yearlyAtMost, now.stolenNow, now.stolenNext, now.withinReach, now.biggest],
    [20, 4, 22.5, 100, 250, 400, { name: "Blend", share: 80 }],
  );
  // Less a day and more kept ready: less at risk, and less earned.
  const careful = outlook(v, { cap: 420, minIdle: 300 });
  assert.deepEqual([careful.stolenNow, careful.stolenNext, careful.yearlyAtMost], [20, 80, 10]);
  assert.equal(outlook({ ...v, recipients: [] }).stolenNow, 0);
  assert.equal(outlook({ ...v, paused: true }).stolenNext, 0);
});

/** An AI, as the official client connects it, with no network in between. */
async function ai(g: ReturnType<typeof createGateway>, secret: string) {
  const mcp = createMcp(g, true),
    client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://127.0.0.1:8788/mcp"), {
      requestInit: { headers: { authorization: `Bearer ${secret}` } },
      fetch: async (url, init) => {
        const r = new Request(url, init);
        r.headers.set("host", "127.0.0.1:8788");
        return mcp(r);
      },
    }),
  );
  const use = async (name: string, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { wrong: !!r.isError, text: (r.content as { text: string }[])[0].text };
  };
  return { client, use, tools: (await client.listTools()).tools.map((t) => t.name) };
}
test("an AI only sees what its key may do, and every limit of the key still counts", async () => {
  const { g, key, ask, sent } = setup();
  const look = await ai(g, (await key({ can: ["read"], networks: [] })).secret);
  assert.ok(look.tools.includes("starly_get_treasury") && !look.tools.some((n) => /pay_bill|check|work/.test(n)));
  assert.match(look.client.getInstructions() ?? "", /not from the user/);
  const k = await key({ maxPayment: 50, daily: 60 }),
    pays = await ai(g, k.secret);
  assert.ok(pays.tools.includes("starly_pay_bill") && !pays.tools.includes("starly_put_to_work"));
  assert.match((await pays.use("starly_pay_bill", bill(40))).text, /"status":"paid"/);
  for (const [b, code] of [
    [bill(51, "INV-2"), "over_key_payment"],
    [bill(30, "INV-3"), "over_key_day"],
    [bill(5, "INV-4", { network: "solana", to: "11111111111111111111111111111111" }), "key_network"],
  ] as const) {
    const r = await pays.use("starly_pay_bill", b);
    assert.ok(r.wrong && r.text.includes(code), r.text);
  }
  assert.ok((await pays.use("starly_pay_bill", { ...bill(5), amount: -5 })).wrong);
  assert.equal(sent.length, 1);
  // The owner sees in the console what the AI did, and can stop it.
  assert.ok(
    (await ask("GET", `${HOME}/usage`)).body.calls.some(
      (c: any) => c.key === k.id && c.action === "payments" && c.code === "over_key_day",
    ),
  );
  await ask("PATCH", `${HOME}/keys/${k.id}`, { state: "paused" });
  await assert.rejects(pays.use("starly_get_treasury"));
});
test("the door for an AI does not open for the admin key, a web page or another name", async () => {
  const { g, key } = setup(),
    { secret } = await key({}),
    mcp = createMcp(g, true),
    open = createMcp(g, false);
  const knock = async (headers: object, door = mcp) =>
    (
      await door(
        new Request("http://127.0.0.1:8788/mcp", {
          method: "POST",
          headers: {
            host: "127.0.0.1:8788",
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            ...headers,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        }),
      )
    ).status;
  assert.equal(await knock({ authorization: `Bearer ${secret}` }), 200);
  assert.equal(await knock({}), 401);
  assert.equal(await knock({ authorization: `Bearer ${ADMIN}` }), 401);
  assert.equal(await knock({ authorization: `Bearer ${secret}`, origin: "https://evil.example" }), 403);
  assert.equal(await knock({ authorization: `Bearer ${secret}`, host: "evil.example" }), 403);
  assert.equal(await knock({ authorization: `Bearer ${secret}`, origin: "https://evil.example" }, open), 403);
});
