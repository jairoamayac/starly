/**
 * An owner whose key this code never sees, on testnet, as when someone signs in with their
 * email: they open a treasury, find it again from another computer with nothing saved, and
 * the agent's key they left behind stops working. Run: npm run signin:e2e
 */
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import { createTreasury, signWith, type Signer } from "./core.ts";
import { createCrosschain, networkOf } from "./crosschain.ts";
import { comeBack, openDemo } from "./demo.ts";
import { createPayer } from "./pay.ts";
import { createStarly } from "./sdk.ts";

const { showcase, ...cfg } = raw as any;
const t = createTreasury(cfg),
  payer = createPayer(t, createCrosschain(t));
const ok = (what: string, more = "") => console.log(`ok   ${what}${more && `  ${more}`}`);
const must = (yes: unknown, what: string, more = "") => {
  if (!yes) throw new Error(what);
  ok(what, more);
};

/** Answers like a service far away: only an address and signatures come out of it. */
function someone(): Signer & { asked: () => number } {
  const kept = Keypair.random();
  let asked = 0,
    ready = false;
  return {
    publicKey: () => kept.publicKey(),
    asked: () => asked,
    ready: async () => {
      ready = true;
    },
    sign: async (hash) => {
      if (!ready) throw new Error("Asked to sign before being ready");
      asked++;
      await new Promise((r) => setTimeout(r, 300));
      return kept.sign(hash as any);
    },
  };
}

const owner = someone(),
  stranger = someone();
const began = Date.now();
const made = await openDemo(t, payer, () => {}, undefined, owner);
must(
  made.owner === owner.publicKey(),
  "Open a treasury whose owner signs elsewhere",
  `${made.id} in ${Math.round((Date.now() - began) / 1000)} s, ${owner.asked()} signatures`,
);
const s = await t.state(made.id);
must(s.owner === owner.publicKey() && s.total === 500, "The contract knows that owner, and holds $500");
const noted = await t.treasuriesOf(owner.publicKey());
must(
  noted.length === 1 && noted[0].id === made.id && noted[0].fromLedger === made.fromLedger,
  "The owner's account says which treasury is theirs",
);
must((await t.treasuriesOf(Keypair.random().publicKey())).length === 0, "Someone new has none");

await t.remember(owner, made.id, made.fromLedger);
must((await t.treasuriesOf(owner.publicKey())).length === 1, "Writing it down twice changes nothing");
const same = await comeBack(t, owner, [made]);
must(same.length === 1 && same[0].agent === made.agent, "Coming back in the same browser keeps the same agent");

const [back] = await comeBack(t, owner, []);
must(back.id === made.id && back.agent !== made.agent, "Coming back from another computer finds it, with a new agent");
const old = Keypair.fromSecret(made.agent),
  now = Keypair.fromSecret(back.agent);
must((await t.state(made.id)).agent === now.publicKey(), "The contract only listens to the new agent");
const refused = await t.attemptAllocate(old, made.id, s.venues.find((v) => v.allowed)!.id, 1);
must(refused.refused, "The agent's old key is refused", t.link(refused.hash));
const move = await t.step(now, made.id);
must(move.hash, `The new one works: ${move.plan.reason}`, t.link(move.hash!));

const p = { domain: networkOf("base").domain, wallet: s.payees[0].wallet };
must(
  await payer.setPayee(stranger, made.id, p, false).then(
    () => false,
    () => true,
  ),
  "A stranger who signs the same way changes nothing",
);
const paused = await t.setPaused(owner, made.id, true);
must((await t.state(made.id)).paused, "The owner pauses it from there", t.link(paused.hash));
const api = createStarly().treasury(made.id),
  u = await api.prepare({ do: "pause", paused: false });
const tx = TransactionBuilder.fromXDR(u.xdr, u.networkPassphrase);
await signWith(owner, tx);
const sent = await t.submitSigned(tx.toXDR());
must(!(await t.state(made.id)).paused, "What the API prepares can be signed there too", t.link(sent.hash));
const wrong = TransactionBuilder.fromXDR((await api.prepare({ do: "pause", paused: true })).xdr, u.networkPassphrase);
must(
  await signWith({ publicKey: owner.publicKey, sign: (h) => Keypair.random().sign(h as any) }, wrong).then(
    () => false,
    () => true,
  ),
  "A signature from another key is refused before it is sent",
);
console.log(`All good in ${Math.round((Date.now() - began) / 1000)} s`);
