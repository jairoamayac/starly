/** The agent's rules, one by one, without a network. The contract has its own tests. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { toHex } from "./core.ts";
import { NETWORKS, addressOf, networkOf, throwaway, validAddress, walletBytes } from "./crosschain.ts";
import {
  dayOf,
  daysLeft,
  decide,
  decidePay,
  earnsWaiting,
  gather,
  held,
  signature,
  verdict,
  worstCase,
  type Bill,
  type Holding,
  type TreasuryState,
} from "./rules.ts";

const base = networkOf("base");
const wallet = toHex(walletBytes(base, "0x00000000000000000000000000000000000000Aa"));
const bill: Bill = { domain: 6, wallet, amount: 80, reference: "INV-1" };
const place = (id: string, value: number, aprPct: number, more: Partial<Holding> = {}): Holding => ({
  id,
  name: id,
  kind: "Blend",
  address: id,
  allowed: true,
  value,
  rate: { aprPct, utilizationPct: 50, available: 1e6, open: true },
  ...more,
});
const state = (more: Partial<TreasuryState> = {}): TreasuryState => ({
  id: "T",
  owner: "O",
  agent: "A",
  cap: 250,
  used: 0,
  left: 250,
  periodSeconds: 86400,
  periodEndsAt: 0,
  minIdle: 50,
  maxPayment: 100,
  maxFee: 0.5,
  minPrice: 0.98,
  price: { usd: 0.9996, at: Date.now() },
  payees: [{ domain: 6, wallet, name: "Studio", allowed: true }],
  pays: true,
  paused: false,
  idle: 500,
  principal: 500,
  total: 500,
  earned: 0,
  venues: [place("a", 0, 5)],
  ...more,
});
const code = (s: TreasuryState, b = bill, fee = 0.06) => decidePay(s, b, fee).code;

test("pays an approved payee and offers no more than the quoted fee", () => {
  const p = decidePay(state(), bill, 0.06);
  assert.deepEqual([p.do, p.do === "pay" && p.amount, p.do === "pay" && p.fee], ["pay", 80, 0.06]);
});
test("waits, and says why, for every rule it would break", () => {
  assert.equal(code(state({ paused: true })), "paused");
  assert.equal(code(state({ payees: [] })), "not_approved");
  assert.equal(code(state(), { ...bill, domain: 3 }), "not_approved");
  assert.equal(code(state({ payees: [{ domain: 6, wallet, name: "Studio", allowed: false }] })), "switched_off");
  assert.equal(code(state(), { ...bill, amount: 100.01 }), "over_payment");
  assert.equal(code(state({ cap: 60, left: 60 })), "over_cap");
  assert.equal(code(state({ left: 79.99 })), "cap_used");
  assert.equal(code(state(), bill, 0.51), "fee");
  assert.equal(code(state(), { ...bill, amount: 0.05 }, 0.06), "small");
  assert.equal(code(state({ price: null })), "no_price");
  assert.equal(code(state({ price: { usd: 1, at: Date.now() - 3_700_000 } })), "no_price");
  assert.equal(code(state({ price: { usd: 0.97, at: Date.now() } })), "low_price");
  assert.equal(code(state({ price: null, minPrice: 0 })), "pay");
  assert.equal(code(state({ idle: 100, venues: [place("a", 29.99, 5)] })), "short");
});
test("knows the most a stolen key could move", () => {
  const out = (more: Partial<TreasuryState>) => worstCase(state(more)).out;
  assert.deepEqual(worstCase(state()), { out: 250, next: 200, stays: 250, people: 1 }); // the limit, and later all but the part kept ready
  assert.equal(out({ left: 30 }), 30);
  assert.equal(out({ idle: 120, total: 120 }), 70); // never the part that must stay ready
  assert.equal(out({ idle: 60, venues: [place("a", 100, 5)] }), 110); // it could bring money back first
  assert.equal(
    out({
      idle: 60,
      venues: [place("a", 100, 5, { rate: { aprPct: 5, utilizationPct: 99, available: 20, open: true } })],
    }),
    30,
  );
  assert.equal(out({ idle: 20 }), 0);
  assert.equal(out({ paused: true }), 0);
  assert.equal(out({ maxPayment: 0 }), 0);
  assert.equal(out({ payees: [] }), 0);
  assert.equal(out({ payees: [{ domain: 6, wallet, name: "Studio", allowed: false }] }), 0);
});
test("brings back only what is missing, from where it earns least", () => {
  const s = state({ idle: 100, venues: [place("best", 200, 6), place("worst", 200, 2)] });
  assert.deepEqual(
    [decidePay(s, bill, 0.06)].map((p) => p.do === "recall" && [p.venue, p.amount]),
    [["worst", 30]],
  );
  const off = state({ idle: 100, venues: [place("best", 200, 6, { allowed: false }), place("worst", 200, 2)] });
  assert.equal((decidePay(off, bill, 0.06) as any).venue, "best");
  // One place is not enough: it takes all of it, then goes to the next one.
  const two = state({ idle: 100, venues: [place("best", 200, 6), place("worst", 10, 2)] });
  assert.deepEqual(
    [(decidePay(two, bill, 0.06) as any).venue, (decidePay(two, bill, 0.06) as any).amount],
    ["worst", 10],
  );
});
test("money promised to a payment is not put to work", () => {
  const s = state({ idle: 200 });
  assert.equal(held(s, [bill, { ...bill, amount: 1000 }, { ...bill, domain: 3 }]), 80);
  assert.equal((decide(s, 80) as any).amount, 70);
  assert.equal(decide(state({ left: 60 }), 80).code, "held");
  // With someone to pay, one payment always fits in the limit; with nobody, all of it can work.
  assert.equal((decide(state()) as any).amount, 150);
  assert.equal((decide(state({ payees: [] })) as any).amount, 250);
  assert.equal(decide(state({ price: null })).code, "no_price");
});
test("a bill with a day of its own waits for it, and its money goes on earning until then", () => {
  const inDays = (n: number): Bill => ({ ...bill, payOn: dayOf(new Date(Date.now() + n * 864e5)) });
  assert.equal(daysLeft(inDays(10)), 10);
  assert.deepEqual([daysLeft(bill), daysLeft(inDays(0)), daysLeft(inDays(-3))], [0, 0, 0]);
  assert.equal(code(state(), inDays(10)), "scheduled");
  assert.equal(code(state(), { ...bill, payOn: "2999-99-99" }), "scheduled");
  assert.deepEqual([code(state(), inDays(0)), code(state(), inDays(-3))], ["pay", "pay"]);
  // What will never go out is said today, not on the day.
  assert.equal(code(state(), { ...inDays(10), amount: 101 }), "over_payment");
  assert.equal(code(state({ payees: [] }), inDays(10)), "not_approved");
  // Its money works until one limit period before, and from then on it is kept, with its room in the limit.
  assert.deepEqual([held(state(), [inDays(10)]), held(state(), [inDays(1)]), held(state(), [inDays(0)])], [0, 80, 80]);
  assert.equal(held(state({ periodSeconds: 7 * 86_400 }), [inDays(6)]), 80);
});
test("a bill that waits only promises what the part that is working earns", () => {
  const s = (idle: number) => state({ idle, minIdle: 50, venues: [place("low", 40, 2), place("high", 400, 6)] });
  // 80 with 60 ready: 50 have to stay, so 70 come out of work, first from where it earns least.
  const most = earnsWaiting(s(60), 80, 365);
  assert.deepEqual([most.working, most.earns.toFixed(6)], [70, "2.600000"]);
  assert.deepEqual(earnsWaiting(s(130), 80, 365), { working: 0, earns: 0 });
  // Less ready than what has to stay: the bill still counts only itself.
  assert.equal(earnsWaiting(s(0), 80, 365).working, 80);
});
/** Does what the agent decides, as the contract would, until it waits. Says how much was working at each wait. */
function run(s: TreasuryState, hold = 0) {
  const moves: string[] = [];
  for (let i = 0; i < 30; i++) {
    const p = decide(s, hold);
    if (p.do === "wait") return { moves, code: p.code, working: s.venues.map((v) => Math.round(v.value)) };
    const v = s.venues.find((x) => x.id === p.venue)!;
    moves.push(`${p.do} ${p.venue} ${p.amount}`);
    const out = p.do === "allocate";
    assert.ok(!out || (p.amount <= s.left && s.idle - p.amount >= s.minIdle), "the contract would refuse it");
    v.value += out ? p.amount : -p.amount;
    s.idle += out ? -p.amount : p.amount;
    if (out) s.left -= p.amount;
  }
  return assert.fail(`it never waits: ${moves}`);
}
test("moving to a better rate never leaves money idle", () => {
  const two = (more: Partial<TreasuryState> = {}) =>
    state({
      cap: 500,
      left: 500,
      minIdle: 100,
      idle: 100,
      venues: [place("low", 400, 3), place("high", 0, 18)],
      ...more,
    });
  // Room for all of it: one trip, and everything works.
  assert.deepEqual(run(two()), {
    moves: ["recall low 400", "allocate high 400"],
    code: "all_working",
    working: [0, 400],
  });
  // Little left of the limit: only what fits goes, and the rest stays where it was earning.
  for (const left of [250, 160, 101, 100, 40, 0]) {
    const { working } = run(two({ left }));
    assert.equal(working[0] + working[1], 400, `with ${left} left`);
    assert.equal(working[1], Math.max(0, left - 100), `with ${left} left`);
  }
  // Money that was already free goes first, and it counts.
  assert.deepEqual(run(two({ left: 250, idle: 200 })).working, [350, 150]);
  // A bill that waits, a price that is missing: nothing comes back to sit here.
  assert.deepEqual(run(two({ left: 250, idle: 180 }), 80).working, [250, 150]);
  assert.deepEqual(run(two({ price: null })).moves, []);
  // Day after day, all of it ends in the better place.
  const s = two({ cap: 250, left: 250 });
  for (let day = 0; day < 3; day++) {
    run(s);
    s.left = s.cap;
  }
  assert.deepEqual(
    s.venues.map((v) => v.value),
    [0, 400],
  );
});
test("addresses survive the trip to the contract and back", () => {
  for (const n of NETWORKS) {
    const a = throwaway(n);
    assert.ok(validAddress(n, a));
    assert.equal(addressOf({ domain: n.domain, wallet: toHex(walletBytes(n, a)) }), a);
  }
  assert.ok(!validAddress(networkOf("solana"), StrKey.encodeContract(new Uint8Array(32).fill(1) as any)));
});
test("a Stellar account is paid directly, with no delivery fee", () => {
  const net = networkOf("stellar"),
    to = throwaway(net),
    b = { ...bill, domain: 27, wallet: toHex(walletBytes(net, to)) };
  assert.equal(addressOf(b), to);
  assert.equal(validAddress(net, to), true);
  assert.equal(validAddress(net, to.slice(0, -1) + (to.endsWith("A") ? "B" : "A")), false); // a typo
  assert.equal(NETWORKS.includes(net), false); // it is not a trip through Circle
  const p = decidePay(state({ payees: [{ domain: 27, wallet: b.wallet, name: "Accountant", allowed: true }] }), b, 0);
  assert.deepEqual([p.do, p.do === "pay" && p.fee], ["pay", 0]);
  // The same key on another network is someone else.
  assert.equal(
    code(state({ payees: [{ domain: 5, wallet: b.wallet, name: "Accountant", allowed: true }] }), b, 0),
    "not_approved",
  );
});
test("brings money back in one order for the agent and the owner", () => {
  const s = state({
    venues: [place("good", 100, 9), place("low", 30, 2), place("blocked", 10, 20, { allowed: false })],
  });
  assert.deepEqual(
    gather(s, 55).from.map((f) => [f.venue, f.amount]),
    [
      ["blocked", 10],
      ["low", 30],
      ["good", 15],
    ],
  );
  assert.equal(gather(s, 55).short, 0);
  assert.equal(gather(s, 200).short, 60);
  assert.deepEqual(gather(s, -5), { from: [], short: 0 });
});
test("only says a payment never happened when there is no doubt", () => {
  const at = 1_000_000_000_000,
    s = at / 1000;
  const seen = (status: string, latest: number, oldest = s - 86_400) =>
    verdict({ status, latestLedgerCloseTime: latest, oldestLedgerCloseTime: oldest }, at);
  assert.equal(seen("SUCCESS", s), "done");
  assert.equal(seen("FAILED", s), "never");
  assert.equal(seen("NOT_FOUND", s + 30), "wait"); // it can still enter
  assert.equal(seen("NOT_FOUND", s + 62), "never"); // its time limit passed
  assert.equal(seen("NOT_FOUND", s + 900_000, s + 1), "unknown"); // the network no longer remembers
});

test("a signature somebody else sends is over only when nobody can use it any more", () => {
  assert.equal(signature(true, 90, 100), "done");
  assert.equal(signature(false, 99, 100), "wait"); // it can still be used
  assert.equal(signature(false, 100, 100), "never"); // that was its last ledger
  assert.equal(signature(false, 101, 100), "unknown"); // the mark is erased with it, so silence says nothing
});
