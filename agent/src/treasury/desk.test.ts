/** Signed bills on Stellar: what the supplier signs, the links, and how the agent pays them. The contract has its own tests. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Address, Keypair, Networks, StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { askLink, billLink, looksSigned, readAsk, readBill, signedBy, type Sent } from "./bill.ts";
import { STELLAR, networkOf } from "./crosschain.ts";
import { hashOf, lastLedger, signSlip, signedSlip, toSign, written } from "./desk.ts";
import { byDesk, decide, decidePay, toDesk, worstCase, type TreasuryState } from "./rules.ts";
import { BadRequest, billOf } from "./sdk.ts";

const contract = (n: number) => StrKey.encodeContract(new Uint8Array(32).fill(n) as any),
  [treasury, gate, desk] = [contract(7), contract(8), contract(9)],
  supplier = Keypair.random(),
  address = supplier.publicKey(),
  net = Networks.TESTNET,
  slip = { amount: 60, number: "INV-501", due: Math.floor(Date.now() / 1000) + 30 * 86_400 };
const order = toSign(desk, address, slip, net, 1000),
  signature = signSlip(supplier, order),
  sent: Sent = {
    treasury,
    from: "Studio & Co",
    bill: { network: STELLAR, ...slip, signature, by: address, desk },
  },
  bill = signedBy(address, sent.bill);
const state = (more: Partial<TreasuryState> = {}): TreasuryState => ({
  id: treasury,
  owner: "O",
  agent: "A",
  gate,
  desk: { address: desk, on: true, waiting: 0 },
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
  payees: [{ domain: STELLAR.domain, wallet: bill.wallet, name: "Studio", allowed: true }],
  pays: true,
  paused: false,
  idle: 500,
  principal: 500,
  total: 500,
  earned: 0,
  venues: [],
  ...more,
});

test("an account opened with an email signs the hash, and it is the same signature", () => {
  assert.equal(written(order, supplier.sign(hashOf(order) as any)), signature);
});

test("the supplier authorizes one call: that desk, that amount, that number, that day", () => {
  const { invocation } = (xdr.HashIdPreimage.fromXDR(order.xdr, "base64") as any).sorobanAuthorization,
    call = invocation.function.contractFn;
  assert.equal(Address.fromScAddress(call.contractAddress).toString(), desk);
  assert.equal(String(call.functionName), "pay");
  assert.deepEqual(call.args.map(scValToNative), [address, 600_000_000n, slip.number, BigInt(slip.due)]);
  assert.equal(invocation.subInvocations.length, 0);
});
test("one thing changed, and it is not their signature", () => {
  const signed = { ...slip, signature };
  assert.ok(signedSlip(desk, address, signed, net));
  assert.ok(!signedSlip(desk, address, { ...signed, amount: 61 }, net));
  assert.ok(!signedSlip(desk, address, { ...signed, number: "INV-502" }, net));
  assert.ok(!signedSlip(desk, address, { ...signed, due: slip.due + 1 }, net));
  assert.ok(!signedSlip(contract(10), address, signed, net), "another treasury's desk");
  assert.ok(!signedSlip(desk, Keypair.random().publicKey(), signed, net), "another supplier");
  assert.ok(!signedSlip(desk, address, signed, Networks.PUBLIC), "the network with real money");
  assert.ok(!signedSlip(desk, address, { ...signed, signature: "st:1:2:zz" }, net));
});
test("the signature lasts as long as the bill, and never more than the network takes", () => {
  assert.ok(lastLedger(signature) >= 1000 + (30 * 86_400) / 5);
  const far = toSign(desk, address, { ...slip, due: slip.due + 10 * 365 * 86_400 }, net, 1000);
  assert.ok(far.last <= 1000 + 3_110_400);
});
test("the links carry the desk and whose signature it is, and nothing is lost", () => {
  assert.deepEqual(readBill(billLink(sent)), sent);
  assert.deepEqual(readAsk(askLink({ treasury, company: "Us", desk })), { treasury, company: "Us", desk });
  const q = new URLSearchParams(billLink(sent).slice(8));
  for (const [k, v] of [
    ["by", ""],
    ["by", "GABC"],
    ["d", ""],
    ["d", address],
    ["net", "base"], // each network has its own way to sign
    ["sig", `0x${"ab".repeat(64)}1b`],
  ]) {
    const other = new URLSearchParams(q);
    other.set(k, v);
    assert.equal(readBill(`#signed?${other}`), null, `${k}=${v}`);
  }
  assert.ok(!looksSigned(networkOf("base"), signature));
});
test("with a desk the agent pays a signed bill on Stellar, and without one it says what to do", () => {
  assert.equal(decidePay(state(), bill, 0).do, "pay");
  assert.ok(byDesk(state(), bill));
  assert.equal(decidePay(state(), { ...bill, signature: undefined }, 0).code, "not_signed");
  for (const none of [undefined, { address: desk, on: false, waiting: 0 }])
    assert.equal(decidePay(state({ desk: none }), bill, 0).code, "no_desk");
  assert.ok(!byDesk(state({ gate: undefined }), bill), "with the lock off it is paid straight away");
});
test("the desk does not open a way around the limits", () => {
  assert.equal(worstCase(state()).out, 0);
  assert.equal(decidePay(state({ left: 59 }), bill, 0).code, "cap_used");
  assert.equal(decidePay(state({ maxPayment: 59 }), bill, 0).do, "wait");
  assert.equal(decidePay(state({ paused: true }), bill, 0).code, "paused");
  assert.equal(decidePay(state({ idle: 100 }), bill, 0).code, "short", "what must stay ready is not touched");
});
test("money that is already on the desk is used first, and what is left over comes back", () => {
  const half = state({ desk: { address: desk, on: true, waiting: 25 }, left: 35 });
  assert.equal(toDesk(half, bill), 35);
  assert.equal(decidePay(half, bill, 0).do, "pay");
  const back = decide(half);
  assert.ok(back.do === "recall" && back.venue === "bills" && back.amount === 25 && back.code === "not_used");
});
test("the API takes the same signature, and only for that network", () => {
  const p = { to: address, amount: 60, reference: slip.number, due: slip.due, signature };
  assert.deepEqual(billOf({ ...p, network: "stellar" }), bill);
  const said = JSON.stringify(JSON.parse(readFileSync(new URL("../../openapi.json", import.meta.url), "utf8")));
  const patterns = [...said.matchAll(/"pattern":"(\^\(0x[^"]+)"/g)].map((m) => new RegExp(m[1]));
  assert.ok(patterns.length > 1 && patterns.every((x) => x.test(signature)), "and its description says so");
  assert.throws(() => billOf({ ...p, network: "stellar", signature: `0x${"ab".repeat(64)}1b` }), BadRequest);
});
