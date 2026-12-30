/** What the second person reads before signing. An order that hides something has to be refused, not explained. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Account,
  Address,
  Contract,
  Keypair,
  Operation,
  SignerKey,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { accountBytes, networkOf, throwaway, walletBytes } from "./addresses.ts";
import {
  approveLink,
  createTreasury,
  isShut,
  orderIn,
  readOrder,
  toUnits,
  twoToMove,
  whoStays,
  type TreasuryConfig,
} from "./core.ts";
import { addr, i128, policyVal, str, sym, venueVal } from "./values.ts";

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
test("somebody to pay is shown only if the dollars land with them, also on Solana", () => {
  const approve = (domain: number, wallet: Uint8Array, account: Uint8Array) =>
    order([
      new Contract(id).call(
        "approve_payee",
        xdr.ScVal.scvU32(domain),
        xdr.ScVal.scvBytes(wallet as any),
        xdr.ScVal.scvBytes(account as any),
        str("Studio"),
      ),
    ]);
  for (const net of ["stellar", "base", "solana"].map((x) => networkOf(x))) {
    const [supplier, other] = [throwaway(net), throwaway(net)],
      wallet = walletBytes(net, supplier);
    const r = read(approve(net.domain, wallet, accountBytes(net, supplier)));
    assert.deepEqual([r.does, (r as any).name], ["approve_payee", "Studio"]);
    // The supplier's address in sight, and the thief's account behind it.
    assert.throws(() => read(approve(net.domain, wallet, accountBytes(net, other))), /would not reach/, net.name);
  }
  const base = networkOf("base"),
    odd = walletBytes(base, throwaway(base)).fill(1, 0, 12);
  assert.throws(() => read(approve(base.domain, odd, odd)), /would not reach/, "an address that is not one");
  assert.throws(() => read(approve(99, odd, odd)), /would not reach/, "a network we do not know");
});
test("changing any part of an order changes what the second person reads, or it is refused", () => {
  const base = networkOf("base"),
    solana = networkOf("solana"),
    call = new Contract(id),
    yes = xdr.ScVal.scvBool(true),
    no = xdr.ScVal.scvBool(false),
    bytes = (x: Uint8Array) => xdr.ScVal.scvBytes(x as any),
    policy = { cap: 250, periodSeconds: 86400, minIdle: 50, maxPayment: 100, maxFee: 0.5, minPrice: 0.99 },
    place = { ...cfg.venues[0], allowed: true };
  const one = walletBytes(base, throwaway(base)),
    payee = throwaway(solana);
  // For each kind of order: its parts, and another value for each one of them.
  const orders: Record<string, [xdr.ScVal, xdr.ScVal][]> = {
    withdraw: [
      [addr(owner), addr(thief)],
      [i128(1n), i128(2n)],
    ],
    approve_payee: [
      [xdr.ScVal.scvU32(solana.domain), xdr.ScVal.scvU32(base.domain)],
      [bytes(walletBytes(solana, payee)), bytes(one)],
      [bytes(accountBytes(solana, payee)), bytes(one)],
      [str("Studio"), str("Studi0")],
    ],
    set_payee: [
      [xdr.ScVal.scvU32(base.domain), xdr.ScVal.scvU32(solana.domain)],
      [bytes(one), bytes(walletBytes(base, throwaway(base)))],
      [yes, no],
    ],
    set_paused: [[yes, no]],
    set_agent: [[addr(owner), addr(thief)]],
    owner_recall: [
      [sym("blend_v21"), sym("other")],
      [i128(1n), i128(2n)],
      [str("A bill needs it"), str("Because")],
    ],
    deposit: [
      [addr(owner), addr(thief)],
      [i128(1n), i128(2n)],
    ],
    set_policy: Object.entries(policy).map(([k, v]) => [policyVal(policy), policyVal({ ...policy, [k]: v / 2 })]),
    set_venue: [
      [sym("blend_v21"), sym("other")],
      ...[{ kind: "Defindex" as const }, { address: id }, { allowed: false }].map((x): [xdr.ScVal, xdr.ScVal] => [
        venueVal(place),
        venueVal({ ...place, ...x }),
      ]),
    ],
  };
  const says = (method: string, values: xdr.ScVal[]) => {
    try {
      const { hash, until, ...rest } = read(order([call.call(method, ...values)]));
      return JSON.stringify(rest);
    } catch (e) {
      return (e as Error).message;
    }
  };
  for (const [method, parts] of Object.entries(orders)) {
    // Limits and places travel inside one value, which is the last one.
    const size = { set_policy: 1, set_venue: 2 }[method] ?? parts.length,
      values = parts.slice(0, size).map(([v]) => v),
      was = says(method, values);
    assert.match(was, /"does"/, method);
    parts.forEach(([, other], i) => {
      const at = Math.min(i, size - 1),
        changed = values.map((v, j) => (at === j ? other : v));
      assert.notEqual(says(method, changed), was, `${method}, part ${i + 1}`);
    });
  }
});
test("a new person is named, and nothing else can come with them", () => {
  const join = (key: string, weight: number, more = {}) =>
    Operation.setOptions({ signer: { ed25519PublicKey: key, weight }, ...more });
  const r = read(order([join(thief, 1)]));
  assert.deepEqual([r.does, (r as any).who], ["add_person", thief]);
  for (const ops of [
    [join(thief, 2)],
    [join(thief, 0)],
    [join(thief, 1, { medThreshold: 1 })],
    [join(thief, 1), join(owner, 1)],
    [join(thief, 1), Operation.accountMerge({ destination: thief })],
  ])
    assert.throws(() => read(order(ops)), /Do not sign this/);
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
test("an order to go back to one person that leaves somebody else in is refused", async () => {
  const t = createTreasury(cfg),
    [ana, eva, luis] = [0, 1, 2].map(() => Keypair.random()),
    entry = (all: Keypair[]) => ({
      thresholds: { value: [1, 2, 2, 2] },
      signers: all.map((k) => ({ weight: 1, key: SignerKey.decodeAddress(k.publicKey()) })),
    });
  const back = (leave: Keypair[]) => {
    const b = new TransactionBuilder(new Account(ana.publicKey(), "1"), {
      fee: "100",
      networkPassphrase: cfg.passphrase,
    }).addOperation(Operation.setOptions({ lowThreshold: 0, medThreshold: 0, highThreshold: 0 }));
    for (const k of leave)
      b.addOperation(Operation.setOptions({ signer: { ed25519PublicKey: k.publicKey(), weight: 0 } }));
    const tx = b.setTimeout(1800).build();
    tx.sign(luis);
    return tx.toXDR();
  };
  let sent = 0;
  t.server.getAccountEntry = async () => entry([eva, luis]) as any;
  t.server.sendTransaction = async () => {
    sent++;
    throw new Error("sent");
  };
  // Luis's key was stolen, and whoever has it does not say that it stays.
  const people = await t.peopleOf(ana.publicKey());
  assert.deepEqual(whoStays(read(back([eva])), people), [luis.publicKey()]);
  await assert.rejects(t.approve(eva, back([eva])), /leaves somebody else in/);
  assert.equal(sent, 0);
  assert.deepEqual(whoStays(read(back([eva, luis])), people), []);
  await assert.rejects(t.approve(eva, back([eva, luis])), /sent/);
});
test("a key left on the account before the lock is seen, and leaves when the lock goes on", async () => {
  const t = createTreasury(cfg),
    [ana, eva, spy] = [0, 1, 2].map(() => Keypair.random()),
    word = StrKey.encodeSha256Hash(Buffer.alloc(32, 7)),
    later = StrKey.encodePreAuthTx(Buffer.alloc(32, 8));
  const account = (needs: number, own: number, signers: [string, number][], low = needs) => {
    t.server.getAccountEntry = async () =>
      ({
        thresholds: { value: [own, low, needs, needs] },
        signers: signers.map(([k, weight]) => ({ weight, key: SignerKey.decodeAddress(k) })),
      }) as any;
    return t.peopleOf(ana.publicKey());
  };
  assert.equal(isShut(await account(2, 1, [[eva.publicKey(), 1]])), true);
  assert.equal(isShut(await account(0, 1, [])), false);
  // A lock made elsewhere may ask two to move money, and let one alone freeze the account for ever.
  const half = await account(2, 1, [[eva.publicKey(), 1]], 1);
  assert.deepEqual([twoToMove(half), isShut(half), half.odd], [true, false, []]);
  // Any of these gives an order alone, with the lock on.
  assert.deepEqual((await account(2, 1, [[spy.publicKey(), 2]])).odd, [spy.publicKey()]);
  assert.deepEqual((await account(2, 1, [[word, 2]])).odd, [word]);
  assert.deepEqual((await account(2, 2, [[eva.publicKey(), 1]])).odd, [ana.publicKey()]);
  const all: [string, number][] = [
    [spy.publicKey(), 2],
    [word, 1],
    [later, 1],
  ];
  assert.deepEqual((await account(0, 1, all)).all, [ana.publicKey(), spy.publicKey(), word, later]);
  t.server.getAccount = async () => new Account(ana.publicKey(), "1") as any;
  let ops: any[] = [];
  t.server.sendTransaction = async (tx: any) => {
    ops = tx.operations;
    throw new Error("sent");
  };
  await assert.rejects(t.askForTwo(ana, [eva.publicKey()]), /sent/);
  assert.deepEqual(
    ops.map((o) => o.signer?.weight),
    [0, 0, 0, 1, undefined],
  );
  assert.equal(ops[3].signer.ed25519PublicKey, eva.publicKey());
  assert.equal(ops[4].medThreshold, 2);
  // And two people can take it out of an account that already asks for two.
  const b = new TransactionBuilder(new Account(ana.publicKey(), "1"), { fee: "100", networkPassphrase: cfg.passphrase })
    .addOperation(Operation.setOptions({ lowThreshold: 0, medThreshold: 0, highThreshold: 0 }))
    .addOperation(Operation.setOptions({ signer: { sha256Hash: Buffer.alloc(32, 7), weight: 0 } }))
    .addOperation(Operation.setOptions({ signer: { preAuthTx: Buffer.alloc(32, 8), weight: 0 } }))
    .setTimeout(1800)
    .build();
  assert.deepEqual((read(b.toXDR()) as any).leave, [word, later]);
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
