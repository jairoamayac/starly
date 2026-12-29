/** What the second person reads before signing. An order that hides something has to be refused, not explained. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Account, Address, Contract, Keypair, Operation, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { approveLink, createTreasury, orderIn, readOrder, toUnits, type TreasuryConfig } from "./core.ts";
import { addr, i128, policyVal } from "./values.ts";

const { showcase, ...rest } = raw as any;
const cfg = rest as TreasuryConfig;
const owner = Keypair.random().publicKey(),
  thief = Keypair.random().publicKey(),
  id = StrKey.encodeContract(new Uint8Array(32).fill(7) as any);
const order = (ops: xdr.Operation[]): string => {
  const b = new TransactionBuilder(new Account(owner, "1"), { fee: "100", networkPassphrase: cfg.passphrase });
  ops.forEach((o) => b.addOperation(o));
  return b.setTimeout(1800).build().toXDR();
};
const args = (contract: string, method: string, values: xdr.ScVal[]) =>
  new xdr.InvokeContractArgs({
    contractAddress: new Address(contract).toScAddress(),
    functionName: method,
    args: values,
  });
const node = (a: xdr.InvokeContractArgs, inside: any[] = []) =>
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(a),
    subInvocations: inside,
  });
/** An order as the network prepares it: the call, and the permissions that the signature gives. */
const withAuth = (call: xdr.InvokeContractArgs, root: any) =>
  order([
    Operation.invokeHostFunction({
      func: xdr.HostFunction.hostFunctionTypeInvokeContract(call),
      auth: [
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
          rootInvocation: root,
        }),
      ],
    }),
  ]);
const read = (o: string) => readOrder(o, cfg);

test("each order says what it does, with the numbers that are really in it", () => {
  const call = new Contract(id);
  const policy = { cap: 250, periodSeconds: 86400, minIdle: 50, maxPayment: 100, maxFee: 0.5, minPrice: 0.99 };
  const all: [xdr.Operation, object][] = [
    [call.call("withdraw", addr(thief), i128(toUnits(100))), { does: "withdraw", to: thief, amount: 100 }],
    [call.call("set_policy", policyVal(policy)), { does: "set_policy", cap: 250, maxPayment: 100, minPrice: 0.99 }],
    [call.call("set_paused", xdr.ScVal.scvBool(true)), { does: "set_paused", paused: true }],
    [call.call("set_agent", addr(thief)), { does: "set_agent", agent: thief }],
  ];
  for (const [op, says] of all) {
    const r = read(orderIn(approveLink(order([op]))));
    assert.deepEqual({ ...r, ...says }, r);
    assert.deepEqual([r.treasury, r.owner], [id, owner]);
  }
});
test("two orders in one, another person's account, or something we do not know, are refused", () => {
  const call = new Contract(id),
    pause = call.call("set_paused", xdr.ScVal.scvBool(true));
  const bad = [
    order([pause, call.call("withdraw", addr(thief), i128(1n))]),
    order([call.call("transfer", addr(owner), addr(thief), i128(1n))]),
    order([call.call("constructor")]),
    order([call.call("toString")]),
    order([Operation.accountMerge({ destination: thief })]),
    "not an order",
    "",
  ];
  for (const o of bad) assert.throws(() => read(o), /Do not sign this/);
});
test("permission for more than the order itself is refused", () => {
  const pause = args(id, "set_paused", [xdr.ScVal.scvBool(true)]),
    out = args(cfg.asset.contract, "transfer", [addr(owner), addr(thief), i128(toUnits(500))]);
  assert.equal(read(withAuth(pause, node(pause))).does, "set_paused");
  assert.throws(() => read(withAuth(pause, node(pause, [node(out)]))), /more than it says/);
  assert.throws(() => read(withAuth(pause, node(out))), /more than it says/);
});
test("a deposit moves the owner's dollars to the treasury, for that amount and no other", () => {
  const put = args(id, "deposit", [addr(owner), i128(toUnits(20))]),
    move = (to: string, n: number) => args(cfg.asset.contract, "transfer", [addr(owner), addr(to), i128(toUnits(n))]);
  assert.deepEqual((({ does, amount }: any) => [does, amount])(read(withAuth(put, node(put, [node(move(id, 20))])))), [
    "deposit",
    20,
  ]);
  for (const inside of [[], [node(move(thief, 20))], [node(move(id, 500))], [node(move(id, 20)), node(move(id, 20))]])
    assert.throws(() => read(withAuth(put, node(put, inside))), /more than it says/);
});
test("going back to one person is only that, to the letter", () => {
  const calm = Operation.setOptions({ lowThreshold: 0, medThreshold: 0, highThreshold: 0 }),
    leaves = Operation.setOptions({ signer: { ed25519PublicKey: thief, weight: 0 } }),
    joins = Operation.setOptions({ signer: { ed25519PublicKey: thief, weight: 1 } });
  assert.equal(read(order([calm, leaves])).does, "one_person");
  for (const ops of [
    [calm],
    [calm, joins],
    [leaves],
    [calm, leaves, joins],
    [Operation.setOptions({ lowThreshold: 0, medThreshold: 0, highThreshold: 0, masterWeight: 0 }), leaves],
    [calm, Operation.setOptions({ signer: { ed25519PublicKey: thief, weight: 0 }, homeDomain: "x.com" })],
  ])
    assert.throws(() => read(order(ops)), /Do not sign this/);
});
test("the owner cannot be the second person too", async () => {
  const t = createTreasury(cfg),
    ana = Keypair.random(),
    b = new TransactionBuilder(new Account(ana.publicKey(), "1"), { fee: "100", networkPassphrase: cfg.passphrase });
  const tx = b
    .addOperation(new Contract(id).call("set_paused", xdr.ScVal.scvBool(true)))
    .setTimeout(1800)
    .build();
  tx.sign(ana);
  await assert.rejects(t.approve(ana, tx.toXDR()), /cannot approve their own order/);
});
