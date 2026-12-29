/** What the engine does when the network stumbles, and who can sign for the owner. Run: npm test */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Account, Keypair, Operation, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { createTreasury, signWith, signatureOf, type Signer } from "./core.ts";
import { reasonIn } from "../../../app/src/treasury/reasons.ts";
import { createCrosschain } from "./crosschain.ts";
import { createPayer } from "./pay.ts";
import type { TreasuryState } from "./rules.ts";

const kp = Keypair.random(),
  cfg = raw as any;
const quick = (t: TestContext) =>
  t.mock.method(globalThis, "setTimeout", (f: () => void) => {
    queueMicrotask(f);
    return 0;
  });
/** A network that gives these answers when a transaction arrives, and then says how it ended. */
function network(...answers: (string | Error)[]) {
  const t = createTreasury(cfg),
    arrived: string[] = [];
  Object.assign(t.server, {
    getAccount: async () => new Account(kp.publicKey(), "1"),
    sendTransaction: async (tx: any) => {
      arrived.push(tx.hash().toString("hex"));
      const a = answers[Math.min(arrived.length, answers.length) - 1];
      if (a instanceof Error) throw a;
      return { status: a, hash: arrived[0] };
    },
    getTransaction: async () => ({ status: "SUCCESS" }),
  });
  return { t, arrived, send: () => t.send(kp, Operation.bumpSequence({ bumpTo: "2" })) };
}
const cut = new TypeError("fetch failed");

test("after a cut it sends the same signed transaction again, never another one", async (t) => {
  quick(t);
  const n = network(cut, cut, "PENDING");
  const { hash } = await n.send();
  assert.deepEqual([n.arrived.length, new Set(n.arrived).size, hash], [3, 1, n.arrived[0]]);
});
test("a no after a cut is not believed: the first one may have gone in", async (t) => {
  quick(t);
  assert.equal((await network(cut, "ERROR").send()).hash.length, 64);
  await assert.rejects(network("ERROR").send(), /did not take it/);
});
test("if the network never comes back, the error says which transaction to look for", async (t) => {
  quick(t);
  await assert.rejects(network(cut).send(), (e: any) => /^[0-9a-f]{64}$/.test(e.hash));
});
test("if the network takes it and then drops it, the same one goes again", async (t) => {
  quick(t);
  const n = network("PENDING");
  // It only appears once it has arrived three times.
  n.t.server.getTransaction = (async () => ({ status: n.arrived.length < 3 ? "NOT_FOUND" : "SUCCESS" })) as any;
  await n.send();
  assert.deepEqual([n.arrived.length, new Set(n.arrived).size], [3, 1]);
});
test("an account that was just opened may take a moment to appear", async (t) => {
  quick(t);
  const n = network("PENDING"),
    real = n.t.server.getAccount;
  let asked = 0;
  n.t.server.getAccount = async (a: string) => {
    if (++asked < 9) throw new Error("Account not found: G");
    return real(a);
  };
  await n.send();
  assert.equal(asked, 9);
  // One that never appears is said in plain words, without its address.
  n.t.server.getAccount = () => Promise.reject(new Error("Account not found: G"));
  await assert.rejects(n.send(), /^Error: The network does not see that account yet\. Try again in a moment\.$/);
});

test("a node that is behind does not make us sign with a number we already used", async (t) => {
  quick(t);
  const { t: n } = network("PENDING"),
    sent: string[] = [],
    send = n.server.sendTransaction;
  n.server.sendTransaction = async (tx: any) => {
    sent.push(tx.sequence);
    return send(tx);
  };
  // It always answers 1, as if it never saw our transactions.
  for (let i = 0; i < 3; i++) await n.send(kp, Operation.bumpSequence({ bumpTo: "2" }));
  assert.deepEqual(sent, ["2", "3", "4"]);
});
test("a node that has not seen our last transaction gets the same one again, not a failure", async (t) => {
  quick(t);
  const early = { status: "ERROR", errorResult: { result: { type: "txBadSeq" } } };
  const n = network("PENDING"),
    real = n.t.server.sendTransaction;
  let asked = 0;
  n.t.server.sendTransaction = async (tx: any) => {
    const r = await real(tx);
    return ++asked < 3 ? (early as any) : r;
  };
  const { hash } = await n.send();
  assert.deepEqual([asked, new Set(n.arrived).size, hash], [3, 1, n.arrived[0]]);
  // If it never fits, it stops, and says so without the network's code.
  n.t.server.sendTransaction = async () => early as any;
  await assert.rejects(n.send(), (e: any) => e.code === "txBadSeq" && !e.hash && !/BadSeq/.test(e.message));
  // Another reason is not worth a second try, and it is said in words, in both languages.
  asked = 0;
  for (const code of ["txBadAuth", "txTooLate", "txInsufficientBalance", "txMalformed"]) {
    n.t.server.sendTransaction = async () => {
      asked++;
      return { status: "ERROR", errorResult: { result: { type: code } } } as any;
    };
    await assert.rejects(
      n.send(),
      (e: any) => e.code === code && !e.message.includes(code) && reasonIn("es", e.message) !== e.message,
    );
  }
  assert.equal(asked, 4);
});
test("a rule is not read from a node that is behind our last transaction", async (t) => {
  quick(t);
  const { t: n } = network("PENDING");
  Object.assign(n.server, { getTransaction: async () => ({ status: "SUCCESS", ledger: 100 }) });
  await n.send(kp, Operation.bumpSequence({ bumpTo: "2" }));
  let asked = 0;
  n.server.simulateTransaction = async () =>
    ({ latestLedger: 97 + asked++, transactionData: {}, result: { retval: nativeToScVal(7) } }) as any;
  assert.equal(await n.read(cfg.asset.contract, "decimals"), 7n);
  assert.equal(asked, 4);
});

test("the owner can sign somewhere else, and nobody can sign for them", async () => {
  const tx = () =>
    new TransactionBuilder(new Account(kp.publicKey(), "1"), { fee: "100", networkPassphrase: cfg.passphrase })
      .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
      .setTimeout(60)
      .build();
  const far: Signer = { publicKey: () => kp.publicKey(), sign: async (hash) => kp.sign(hash as any) };
  const here = tx(),
    there = TransactionBuilder.fromXDR(here.toXDR(), cfg.passphrase);
  here.sign(kp);
  await signWith(far, there);
  assert.equal(there.toXDR(), here.toXDR());
  await assert.rejects(signWith({ ...far, sign: (hash) => Keypair.random().sign(hash as any) }, tx()));
});

test("a wallet signs the transaction it was shown, and only that signature is used", async () => {
  const build = (to: string) =>
    new TransactionBuilder(new Account(kp.publicKey(), "1"), { fee: "100", networkPassphrase: cfg.passphrase })
      .addOperation(Operation.bumpSequence({ bumpTo: to }))
      .setTimeout(300)
      .build();
  const wallet = (key: Keypair, change?: string): Signer => ({
    publicKey: () => kp.publicKey(),
    reads: true,
    sign: (_, xdr) => {
      const shown = change ? build(change) : TransactionBuilder.fromXDR(xdr, cfg.passphrase);
      shown.sign(key);
      return signatureOf(kp.publicKey(), shown.toXDR(), cfg.passphrase);
    },
  });
  const good = build("2");
  await signWith(wallet(kp), good);
  assert.equal(good.signatures.length, 1);
  await assert.rejects(signWith(wallet(kp, "9"), build("2")), "it signed another transaction");
  await assert.rejects(signWith(wallet(Keypair.random()), build("2")), /another account/);
});

test("somebody who reads before signing gets five minutes, and the wait counts from the last one", async (t) => {
  quick(t);
  for (const reads of [false, true]) {
    const n = network("PENDING"),
      who: Signer = { publicKey: () => kp.publicKey(), sign: (h) => kp.sign(h as any), reads };
    let since = 0;
    await n.t.sendNoted(who, [Operation.bumpSequence({ bumpTo: "2" })], (_, at) => {
      since = at;
    });
    const ahead = (since - Date.now()) / 1000;
    assert.ok(reads ? ahead > 230 && ahead < 241 : ahead > -5 && ahead < 1, `${ahead}`);
  }
});

test("a payment on Stellar waits if whoever gets it does not take the dollar", async () => {
  const domain = 27,
    wallet = "ab".repeat(32),
    b = { domain, wallet, amount: 5, reference: "A" };
  const s = {
    paused: false,
    payees: [{ domain, wallet, name: "Ana", allowed: true }],
    maxPayment: 10,
    cap: 10,
    maxFee: 1,
    left: 10,
    idle: 50,
    minIdle: 0,
    minPrice: 0,
    venues: [],
  } as unknown as TreasuryState;
  for (const accepts of [true, false]) {
    const t = { ...createTreasury(cfg), accepts: async () => accepts },
      plan = await createPayer(t, createCrosschain(t)).planOf(s, b, 0);
    assert.deepEqual([plan.do, plan.code], accepts ? ["pay", "pay"] : ["wait", "cannot_receive"]);
  }
});
