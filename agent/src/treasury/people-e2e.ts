/**
 * Two people behind one treasury, on testnet. Then somebody steals the OWNER's key and tries
 * everything with it: change the rules, approve themselves, take the money, be the only owner.
 * The agent goes on with its work and needs nobody. Run: npm run people:e2e
 */
import { Asset, Keypair, Operation, StrKey } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { approveLink, createTreasury, isShut, orderIn, readOrder, toHex, withSecond, type Half } from "./core.ts";
import { createCrosschain, networkOf, throwaway, walletBytes } from "./crosschain.ts";
import { openDemo } from "./demo.ts";
import { createPayer } from "./pay.ts";

const { showcase, ...cfg } = raw as any;
const t = createTreasury(cfg),
  payer = createPayer(t, createCrosschain(t));
const must = (yes: unknown, what: string, more = "") => {
  if (!yes) throw new Error(what);
  console.log(`ok   ${what}${more && `  ${more}`}`);
};
const began = Date.now();
/** Why it failed, or null if it did not. */
const no = (job: Promise<unknown>): Promise<string | null> =>
  job.then(
    () => null,
    (e: Error) => e.message,
  );

const made = await openDemo(t, payer),
  ana = Keypair.fromSecret(made.owner),
  [luis, eva] = [Keypair.random(), Keypair.random()],
  owner = ana.publicKey();
must((await t.peopleOf(owner)).needs === 1, "A treasury with one owner, as always", made.id);

// Whoever had the owner's key for a minute can leave two more behind: a key that counts for two, and a secret word.
const spy = Keypair.random(),
  word = StrKey.encodeSha256Hash(
    Buffer.from(await crypto.subtle.digest("SHA-256", new Uint8Array(spy.rawPublicKey()))),
  );
await t.send(
  ana,
  Operation.setOptions({ signer: { ed25519PublicKey: spy.publicKey(), weight: 2 } }),
  Operation.setOptions({ signer: { sha256Hash: StrKey.decodeSha256Hash(word) as any, weight: 2 } }),
);
const asSpy = { publicKey: () => spy.publicKey(), sign: (h: Uint8Array) => spy.sign(h as any), actsFor: owner };
must((await t.setPaused(asSpy, made.id, false)).hash, "A key left on the account gives orders by itself");
let people = await t.peopleOf(owner);
must(people.all.includes(spy.publicKey()) && people.odd.includes(word), "The page shows both of them");

const on = await t.askForTwo(ana, [luis.publicKey()]);
people = await t.peopleOf(owner);
must(people.needs === 2 && people.all.length === 2, "Two people now, and both have to agree", t.link(on.hash));
must(isShut(people), "and the keys that somebody had left are out");
must(
  /one is not enough/.test((await no(t.withdraw(asSpy, made.id, owner, 10))) ?? ""),
  "so the thief's own key is worth nothing",
);

// ------------------------------------------------------------- the owner's key is stolen
const thief = Keypair.random(),
  before = await t.state(made.id),
  base = networkOf("base");
const shop = Keypair.random();
await Promise.all(
  [thief, shop].map(async (x) => {
    await t.fund(x.publicKey());
    await t.send(x, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) })); // ready to receive the money
  }),
);
const tries: [string, () => Promise<unknown>][] = [
  ["take the money out", () => t.withdraw(ana, made.id, thief.publicKey(), 100)],
  ["raise the limits", () => t.setPolicy(ana, made.id, { ...cfg.policy, cap: 100_000, maxPayment: 100_000 })],
  ["approve themselves", () => payer.approve(ana, made.id, base, throwaway(base), "Thief")],
  ["put their own agent", () => t.setAgent(ana, made.id, thief.publicKey())],
  ["be the only owner", () => t.send(ana, Operation.setOptions({ medThreshold: 1, highThreshold: 1 }))],
  // The highest number an account can have. With it used up, no order of that owner would ever be good again.
  ["leave it without orders for ever", () => t.send(ana, Operation.bumpSequence({ bumpTo: "9223372036854775807" }))],
];
for (const [what, job] of tries) {
  const why = await no(job());
  must(/one is not enough/.test(why ?? ""), `With the owner's key alone, nobody can ${what}`, why ?? "");
}
const after = await t.state(made.id);
must(
  after.total === before.total && after.cap === before.cap && after.agent === before.agent && after.payees.length === 1,
  `Nothing changed, and the $${after.total} are still there`,
);

// ------------------------------------------------------------- a supplier's address with another account behind it
const stopped = new AbortController(),
  solana = networkOf("solana"),
  supplier = throwaway(solana),
  [where, wallet, , name] = payer.payeeArgs(solana, supplier, "Studio"),
  thiefs = payer.payeeArgs(solana, throwaway(solana), "Studio")[2];
let refused: string | null = null;
await no(
  t.call(
    withSecond(ana, (h) => {
      try {
        readOrder(h.order, cfg);
      } catch (e) {
        refused = (e as Error).message;
      }
      stopped.abort();
      return stopped.signal;
    }),
    made.id,
    "approve_payee",
    where,
    wallet,
    thiefs,
    name,
  ),
);
must(
  /would not reach/.test(refused ?? ""),
  "The supplier's address with the thief's account behind it is found",
  refused!,
);

// ------------------------------------------------------------- two people agree
const passing = (who: Keypair, next: (h: Half) => Promise<unknown>, actsFor?: string) =>
  withSecond(who, (h) => void next(h).catch((e) => console.log("     the second person:", e.message)), actsFor);
let seen: Half | undefined;
const cheaper = { ...cfg.policy, cap: before.cap / 2, minPrice: before.minPrice };
const changed = await t.setPolicy(
  passing(ana, async (h) => {
    seen = h;
    const r = readOrder(orderIn(approveLink(h.order)), cfg);
    must(
      r.does === "set_policy" && r.cap === cheaper.cap && r.treasury === made.id && r.owner === owner,
      `The second person reads it in the order itself: a daily limit of $${cheaper.cap}`,
    );
    must(
      /own order/.test((await no(t.approve(ana, h.order))) ?? "") && (await t.state(made.id)).cap === before.cap,
      "One person cannot sign twice",
    );
    must(
      /same|not take|right account|another person/i.test((await no(t.approve(thief, h.order))) ?? ""),
      "Nor can somebody who is not one of the two",
    );
    await t.approve(luis, h.order);
  }),
  made.id,
  cheaper,
);
must((await t.state(made.id)).cap === cheaper.cap, "With two signatures it changes", t.link(changed.hash));
must(changed.hash === seen!.hash, "Whoever asked follows the same order to the end, with no server between them");
must(await no(t.approve(eva, seen!.order)), "The same order cannot be used again");

const joined = await t.addPerson(
  passing(ana, (h) => {
    const r = readOrder(h.order, cfg);
    must(r.does === "add_person" && r.who === eva.publicKey(), "The second person reads who wants to join");
    return t.approve(luis, h.order);
  }),
  eva.publicKey(),
);
people = await t.peopleOf(owner);
must(people.needs === 2 && people.all.length === 3, "Three people, and any two are enough", t.link(joined.hash));

const saved = await t.setPaused(
  passing(eva, (h) => t.approve(luis, h.order), owner),
  made.id,
  false,
);
must(saved.hash, "If the owner loses the key, the other two can still give orders", t.link(saved.hash));

// ------------------------------------------------------------- a bill that the agent may not pay
const stellar = networkOf("stellar"),
  bill = {
    domain: stellar.domain,
    wallet: toHex(walletBytes(stellar, shop.publicKey())),
    amount: 25,
    reference: "R-1",
  };
const together = await payer.payAsOwner(
  passing(ana, (h) => {
    const r = readOrder(h.order, cfg);
    must(
      r.does === "withdraw" && r.to === shop.publicKey() && r.amount === 25,
      "The second person reads who gets the 25",
    );
    return t.approve(eva, h.order);
  }),
  made.id,
  bill,
  () => {},
);
must(
  (await t.dollarsOf(shop.publicKey())) === 25,
  "Two people pay by hand what the agent may not",
  t.link(together.hash),
);

// ------------------------------------------------------------- the agent needs nobody
const work = await t.step(Keypair.fromSecret(made.agent), made.id);
must(work.hash, `The agent works alone, inside the limits: ${work.plan.reason}`, t.link(work.hash!));

// ------------------------------------------------------------- one person can stop waiting, and two can undo it
const stop = new AbortController();
let left: Half | undefined;
const asked = no(
  t.withdraw(
    withSecond(ana, (h) => ((left = h), stop.signal)),
    made.id,
    owner,
    10,
  ),
);
while (!left) await new Promise((r) => setTimeout(r, 200));
stop.abort();
must(/stopped waiting/.test((await asked) ?? ""), "Whoever asked can stop waiting, and ask for something else");
// Somebody stole Luis's key, and asks to go back to one person without saying that it stays.
let sly: Half | undefined;
const given = new AbortController(),
  hidden = no(
    t.askForOne(
      withSecond(luis, (h) => ((sly = h), given.signal), owner),
      [eva.publicKey()],
    ),
  );
while (!sly) await new Promise((r) => setTimeout(r, 200));
must(
  /leaves somebody else in/.test((await no(t.approve(eva, sly.order))) ?? ""),
  "An order that hides who stays is refused",
);
given.abort();
await hidden;
const undone = await t.askForOne(
  passing(ana, (h) => {
    must(readOrder(h.order, cfg).does === "one_person", "The second person reads that the owner will be alone again");
    return t.approve(eva, h.order);
  }),
  people.all.slice(1),
);
const alone = await t.peopleOf(owner);
must(alone.needs === 1 && alone.all.length === 1, "Two people can go back to one", t.link(undone.hash));
must(await no(t.approve(luis, left.order)), "The order left behind took the same number, so it is worth nothing now");
console.log(`All good in ${Math.round((Date.now() - began) / 1000)} s`);
