/** The lock of signed bills: the two links, and what the agent does with it on. The contract has its own tests. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { askLink, billLink, readAsk, readBill, signedBy, SIGNERS, type Sent } from "./bill.ts";
import { networkOf } from "./crosschain.ts";
import { decidePay, held, worstCase, type TreasuryState } from "./rules.ts";
import { BadRequest, billOf, viewOf } from "./sdk.ts";

const treasury = StrKey.encodeContract(new Uint8Array(32).fill(7) as any),
  gate = StrKey.encodeContract(new Uint8Array(32).fill(8) as any),
  who = "0x00000000000000000000000000000000000000Aa",
  signature = `0x${"ab".repeat(64)}1b`,
  due = Math.floor(Date.now() / 1000) + 3600;
const sent: Sent = {
  treasury,
  from: "Studio & Co, Bogotá",
  bill: { network: networkOf("base"), amount: 45.5, number: "INV 7/A", due, signature },
};
const bill = signedBy(who, sent.bill);
const state = (more: Partial<TreasuryState> = {}): TreasuryState => ({
  id: treasury,
  owner: "O",
  agent: "A",
  gate,
  cap: 250,
  used: 0,
  left: 250,
  periodSeconds: 86400,
  periodEndsAt: 0,
  minIdle: 50,
  maxPayment: 100,
  maxFee: 0.5,
  minPrice: 0,
  price: null,
  payees: [{ domain: 6, wallet: bill.wallet, name: "Studio", allowed: true }],
  pays: true,
  paused: false,
  idle: 500,
  principal: 500,
  total: 500,
  earned: 0,
  venues: [],
  ...more,
});

test("the two links bring back exactly what was said, whatever the letters", () => {
  assert.deepEqual(readBill(`https://x.test/starly/${billLink(sent)}`), sent);
  assert.deepEqual(readBill(`  ${billLink(sent)}\n`), sent);
  const ask = { treasury, company: "Café & Hijos #1" };
  assert.deepEqual(readAsk(`https://x.test/${askLink(ask)}`), ask);
});
test("a link that is not a complete signed bill is not one", () => {
  const link = billLink(sent),
    q = new URLSearchParams(link.slice(8));
  const but = (k: string, v: string) => {
    const other = new URLSearchParams(q);
    other.set(k, v);
    return `#signed?${other}`;
  };
  for (const [k, v] of [
    ["t", "CABC"],
    ["net", "solana"],
    ["net", "x"],
    ["amount", "0"],
    ["amount", "-5"],
    ["amount", "1.005"],
    ["amount", "1e9"],
    ["amount", "x"],
    ["number", ""],
    ["number", "inv 7/a"],
    ["number", "A".repeat(65)],
    ["due", "0"],
    ["due", "1.5"],
    ["sig", "0x12"],
  ])
    assert.equal(readBill(but(k, v)), null, `${k}=${v}`);
  for (const l of ["", "hello", "#signed?", askLink({ treasury, company: "" })]) assert.equal(readBill(l), null);
  assert.equal(readAsk("#sign?t=CABC"), null);
  assert.equal(readAsk(link), null);
});
test("with the lock on, the agent waits for a signature that is still good", () => {
  const { signature: _, ...unsigned } = bill;
  assert.equal(decidePay(state(), bill, 0.06).code, "pay");
  assert.equal(decidePay(state(), unsigned, 0.06).code, "not_signed");
  assert.equal(decidePay(state(), { ...bill, due: due - 7200 }, 0.06).code, "expired");
  assert.equal(decidePay(state({ gate: undefined }), unsigned, 0.06).code, "pay");
});
test("the other rules still count after the signature", () => {
  for (const [more, code] of [
    [{ paused: true }, "paused"],
    [{ payees: [] }, "not_approved"],
    [{ maxPayment: 40 }, "over_payment"],
  ] as [Partial<TreasuryState>, string][])
    assert.equal(decidePay(state(more), bill, 0.06).code, code);
});
test("the agent's key alone takes out nothing, and no money waits for a bill without a signature", () => {
  const open = worstCase(state({ gate: undefined })),
    shut = worstCase(state());
  assert.ok(open.out > 0);
  assert.deepEqual([shut.out, shut.next, shut.stays], [0, 0, 500]);
  const { signature: _, ...unsigned } = bill;
  assert.equal(held(state(), [unsigned]), 0);
  assert.equal(held(state(), [bill]), held(state({ gate: undefined }), [bill]));
  assert.equal(viewOf(state()).signedOnly, true);
  assert.equal(viewOf(state({ gate: undefined })).signedOnly, false);
});
test("the API takes the signature and its last day together, or neither", () => {
  const b = { network: "base" as const, to: who, amount: 5, reference: "INV-1" };
  assert.equal(billOf(b).signature, undefined);
  assert.equal(billOf({ ...b, signature, due }).due, due);
  for (const half of [{ signature }, { due }, { signature: "0x1", due }, { signature, due: 1.5 }])
    assert.throws(() => billOf({ ...b, ...half }), BadRequest);
});
test("only networks where a wallet can sign bills are offered", () =>
  assert.deepEqual(SIGNERS.map((n) => n.id).sort(), ["arbitrum", "arc", "avalanche", "base"]));
