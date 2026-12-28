/** The API and the kit without a network: who gets in, what is refused before sending, and what the description promises. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createApi } from "./api.ts";
import { EXAMPLE, BadRequest, Refused, billOf, checkAction, checkOf, createUpbeat } from "./sdk.ts";

const KEY = "upbeat_a-test-key-long-enough", AUTH = `Bearer ${KEY}`, TO = "0x8ba1f109551bD432803012645Ac136ddd64DBA72";
const spec = JSON.parse(readFileSync(new URL("../../openapi.json", import.meta.url), "utf8"));
const opened: (string | undefined)[] = [];
const fake = (over: object = {}) => ({
  arrival: async () => ({ state: "sent" }), submit: async () => ({ tx: "t", link: "l" }),
  treasury: (id: string, k?: { agent?: string }) => { opened.push(k?.agent); return { id, state: async () => ({ id }), pay: async () => ({ status: "paid" }), ...over }; },
}) as unknown as ReturnType<typeof createUpbeat>;
const api = (over?: object) => createApi({ upbeat: fake(over), agents: { [EXAMPLE]: "SECRET" }, apiKey: KEY });
const PAY = `/v1/treasuries/${EXAMPLE}/payments`;

test("nobody gets in without the key, and the key cannot be short", async () => {
  for (const auth of ["", "Bearer", "Bearer x", KEY, `${AUTH}x`]) assert.equal((await api().handle("GET", `/v1/treasuries/${EXAMPLE}`, auth)).status, 401);
  assert.equal((await api().handle("GET", `/v1/treasuries/${EXAMPLE}`, AUTH)).status, 200);
  assert.equal((await api().handle("GET", "/openapi.json")).status, 200);
  assert.throws(() => createApi({ upbeat: fake(), agents: {}, apiKey: "short" }));
});
test("the description and the server have exactly the same routes", () => {
  const written = Object.entries(spec.paths).flatMap(([path, ops]) => Object.keys(ops as object).map((m) => `${m.toUpperCase()} ${path}`));
  assert.deepEqual(written.sort(), api().routes.sort());
});
test("each result has the right status", async () => {
  const pay = (over: object) => api(over).handle("POST", PAY, AUTH, "{}").then((r) => r.status);
  assert.equal(await pay({ pay: async () => ({ status: "already_paid" }) }), 200);
  assert.equal(await pay({ pay: async () => ({ status: "not_paid" }) }), 409);
  assert.equal(await pay({ pay: async () => { throw new Refused("OverCap"); } }), 409);
  assert.equal(await pay({ pay: async () => { throw new BadRequest("no"); } }), 400);
  assert.equal(await pay({ pay: async () => { throw new Error("down"); } }), 502);
  const late = await api({ pay: async () => { throw Object.assign(new Error("late"), { hash: "abc" }); } }).handle("POST", PAY, AUTH, "{}");
  assert.deepEqual([late.status, (late.body as any).error.tx], [504, "abc"]);
  for (const text of ["{", "[]", "null", "3"]) assert.equal((await api().handle("POST", PAY, AUTH, text)).status, 400);
  assert.equal((await api().handle("GET", PAY, AUTH)).status, 405);
  assert.equal((await api().handle("GET", "/v1/nothing", AUTH)).status, 404);
});
test("a treasury this server has no key for can only be read", async () => {
  opened.length = 0;
  const other = "CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR";
  await api().handle("GET", `/v1/treasuries/${other}`, AUTH);
  assert.deepEqual(opened, [undefined]);
  assert.equal((await api().handle("POST", `/v1/treasuries/${other}/payments`, AUTH, "{}")).status, 403);
  await assert.rejects(createUpbeat().treasury(other).pay({ to: TO, network: "base", amount: 1, reference: "A" }), BadRequest);
});
test("a wrong payment stops before anything is sent", () => {
  const good = { to: TO, network: "base" as const, amount: 20, reference: "INV-1" };
  assert.deepEqual(billOf(good), { domain: 6, wallet: TO.slice(2).toLowerCase().padStart(64, "0"), amount: 20, reference: "INV-1" });
  for (const bad of [{ amount: 0 }, { amount: -1 }, { amount: NaN }, { amount: Infinity }, { amount: "20" }, { amount: 0.00000001 }, { to: "0x1" }, { to: undefined }, { network: "bnb" }, { network: "stellar" }, { network: "toString" }, { reference: "" }, { reference: "  " }, { reference: "é".repeat(33) }])
    assert.throws(() => billOf({ ...good, ...bad } as any), BadRequest, JSON.stringify(bad));
  assert.throws(() => createUpbeat().treasury("CABC"), BadRequest);
});
test("a payment that needs money back from yield is still allowed", () => {
  assert.equal(checkOf({ do: "recall", venue: "v", name: "V", amount: 1, code: "for_payment", reason: "r" }, 0).allowed, true);
  assert.deepEqual(checkOf({ do: "wait", code: "over_payment", reason: "r" }, 0.05), { allowed: false, code: "over_payment", reason: "r", fee: 0.05 });
});
test("what the owner will sign is complete, or it is not prepared", () => {
  for (const good of [{ do: "pause", paused: false }, { do: "limits", limits: { cap: 0 } }, { do: "approve", network: "base", to: TO, name: "Studio" }, { do: "allow", network: "base", to: TO, allowed: false }, { do: "withdraw", amount: 1 }])
    assert.doesNotThrow(() => checkAction(good as any), JSON.stringify(good));
  // A missing yes or no is never read as one: "pause" alone must not resume the treasury.
  for (const bad of [null, {}, { do: "constructor" }, { do: "pause" }, { do: "pause", paused: "true" }, { do: "allow", network: "base", to: TO }, { do: "limits" }, { do: "limits", limits: {} }, { do: "limits", limits: { maxpayment: 1 } }, { do: "limits", limits: { cap: -1 } }, { do: "limits", limits: { cap: "5" } }, { do: "limits", limits: { periodSeconds: 1.5 } }, { do: "approve", network: "base", to: TO }, { do: "deposit" }, { do: "withdraw", amount: 1, to: TO }])
    assert.throws(() => checkAction(bad as any), BadRequest, JSON.stringify(bad));
});
