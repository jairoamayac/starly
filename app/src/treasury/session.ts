/**
 * A treasury created from the browser.
 *
 * In a demo both keys are made here, hold only test-network money and never leave this
 * browser. That is what lets anyone try the full cycle without an account, a wallet or our
 * servers. Whoever signs in, with an email or a wallet, keeps the owner's key out of here.
 */
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { createTreasury, signatureOf, type Signer } from "../../../agent/src/treasury/core";
import { createGate, lock, openDesk } from "../../../agent/src/treasury/bill";
import { createCrosschain } from "../../../agent/src/treasury/crosschain";
import { comeBack as back, openDemo as open, takeOver as take } from "../../../agent/src/treasury/demo";
import { createPayer } from "../../../agent/src/treasury/pay";
import { present, signFor, signsIn, wallet } from "./account";
import { cfg, projects, type Demo, type Rules, type SetupStep } from "./store";

export * from "./store";
export const t = createTreasury(cfg);
export const cross = createCrosschain(t);
export const payer = createPayer(t, cross);
export const gates = createGate(t, cross);

export const signedIn = (address: string): Signer => ({
  publicKey: () => address,
  ready: () => present(address),
  sign: (hash, transaction) =>
    signFor(address, hash, transaction, cfg.passphrase, (signed) => signatureOf(address, signed, cfg.passphrase)),
  get reads() {
    return wallet.get()?.address === address;
  },
});
export const ownerOf = (d: Demo): Signer => (signsIn(d.owner) ? signedIn(d.owner) : Keypair.fromSecret(d.owner));

/** With `who`, it belongs to that account. Without it, to a key made for this demo. */
export async function openDemo(done: (s: SetupStep) => void, rules?: Rules, who?: string): Promise<Demo> {
  const { supplier, ...d } = await open(t, payer, done, rules, who ? signedIn(who) : undefined);
  return { ...d, started: false, refusals: [] };
}
/** The treasuries of whoever just signed in, newest first, ready to work from this browser. */
export const comeBack = async (who: string): Promise<Demo[]> =>
  (await back(t, signedIn(who), projects.all())).map((d) => ({ refusals: [], ...d }));
/** This browser's agent takes the place of the one that was working somewhere else. */
export const takeOver = (d: Demo, owner: Signer) => take(t, owner, d.id);

/** Only signed bills, or any bill inside the rules. Either way the same agent keeps working. */
export async function setLock(d: Demo, owner: Signer, on: boolean): Promise<unknown> {
  const agent = Keypair.fromSecret(d.agent);
  if (!on) return t.setAgent(owner, d.id, agent.publicKey());
  // First where suppliers on Stellar get paid. If the second order fails, the next try finds it made.
  await openDesk(t, owner, agent, d.id);
  return lock(t, owner, agent, d.id);
}

/** An account on Stellar that accepts the treasury's dollar, for trying a payment. */
export async function testAccount(kp = Keypair.random()): Promise<string> {
  await t.fund(kp.publicKey());
  await t.send(kp, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) }));
  return kp.publicKey();
}
