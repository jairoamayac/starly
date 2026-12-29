/**
 * Two people behind one treasury, on testnet. Then somebody steals the OWNER's key and tries
 * everything with it: change the rules, approve themselves, take the money, be the only owner.
 * The agent goes on with its work and needs nobody. Run: npm run people:e2e
 */
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { approveLink, createTreasury, orderIn, readOrder, withSecond, type Half } from "./core.ts";
import { createCrosschain, networkOf, throwaway } from "./crosschain.ts";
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

const on = await t.askForTwo(ana, [luis.publicKey(), eva.publicKey()]);
const people = await t.peopleOf(owner);
must(people.needs === 2 && people.all.length === 3, "Three people now, and two of them have to agree", t.link(on.hash));

// ------------------------------------------------------------- the owner's key is stolen
const thief = Keypair.random(),
  before = await t.state(made.id),
  base = networkOf("base");
await t.fund(thief.publicKey());
await t.send(thief, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) })); // ready to receive the money
const tries: [string, () => Promise<unknown>][] = [
  ["take the money out", () => t.withdraw(ana, made.id, thief.publicKey(), 100)],
  ["raise the limits", () => t.setPolicy(ana, made.id, { ...cfg.policy, cap: 100_000, maxPayment: 100_000 })],
  ["approve themselves", () => payer.approve(ana, made.id, base, throwaway(base), "Thief")],
  ["put their own agent", () => t.setAgent(ana, made.id, thief.publicKey())],
  ["be the only owner", () => t.send(ana, Operation.setOptions({ medThreshold: 1, highThreshold: 1 }))],
];
for (const [what, job] of tries) {
  const why = await no(job());
  must(/another person has to approve/.test(why ?? ""), `With the owner's key alone, nobody can ${what}`, why ?? "");
}
const after = await t.state(made.id);
must(
  after.total === before.total && after.cap === before.cap && after.agent === before.agent && after.payees.length === 1,
  `Nothing changed, and the $${after.total} are still there`,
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
      "Nor can somebody who is not one of the three",
    );
    await t.approve(luis, h.order);
  }),
  made.id,
  cheaper,
);
must((await t.state(made.id)).cap === cheaper.cap, "With two signatures it changes", t.link(changed.hash));
must(changed.hash === seen!.hash, "Whoever asked follows the same order to the end, with no server between them");
must(await no(t.approve(eva, seen!.order)), "The same order cannot be used again");

const saved = await t.setPaused(
  passing(eva, (h) => t.approve(luis, h.order), owner),
  made.id,
  false,
);
must(saved.hash, "If the owner loses the key, the other two can still give orders", t.link(saved.hash));

// ------------------------------------------------------------- the agent needs nobody
const work = await t.step(Keypair.fromSecret(made.agent), made.id);
must(work.hash, `The agent works alone, inside the limits: ${work.plan.reason}`, t.link(work.hash!));

// ------------------------------------------------------------- one person can stop, and two can undo it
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
const cancelled = await t.cancel(ana);
stop.abort();
must(/cancelled/.test((await asked) ?? ""), "One person can cancel what they asked for", t.link(cancelled.hash));
must(await no(t.approve(luis, left.order)), "And then a second signature is worth nothing");
const undone = await t.askForOne(
  passing(ana, (h) => {
    must(readOrder(h.order, cfg).does === "one_person", "The second person reads that the owner will be alone again");
    return t.approve(eva, h.order);
  }),
  people.all.slice(1),
);
const alone = await t.peopleOf(owner);
must(alone.needs === 1 && alone.all.length === 1, "Two people can go back to one", t.link(undone.hash));
console.log(`All good in ${Math.round((Date.now() - began) / 1000)} s`);
