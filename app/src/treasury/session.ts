/**
 * A demo treasury created from the browser.
 *
 * Its two keys are made here, hold only test-network money and never leave this browser.
 * That is what lets anyone try the full cycle without an account, a wallet or our servers.
 */
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { createTreasury, type TreasuryConfig } from "../../../agent/src/treasury/core";
import { createCrosschain, type NetworkId } from "../../../agent/src/treasury/crosschain";
import raw from "../../../agent/treasury.json";

export type Refusal = { rule: string; at: string; tx: string };
export type Showcase = { id: string; fromLedger: number; refusals: Refusal[] };
const { showcase: sc, ...cfg } = raw as unknown as TreasuryConfig & { showcase: Showcase | null };
export const showcase = sc;
export const t = createTreasury(cfg);
export const cross = createCrosschain(t);

/**
 * Money on its way to another network. Saved at every stage, so a failure or a closed tab
 * never loses track of it and trying again never sends it twice.
 */
export type Transfer = {
  id: string; at: string; net: NetworkId; to: string; amount: number; fee: number;
  stage: "out" | "ready" | "sent" | "confirmed" | "arrived" | "failed";
  /** Withdrawal from the treasury, departure from Stellar, arrival on the other network. */
  outTx: string; tx?: string; landed?: string; seconds?: number;
};
export type Demo = { id: string; owner: string; agent: string; fromLedger: number; started: boolean; returned?: boolean; refusals: Refusal[]; transfers?: Transfer[] };
const KEY = "upbeat_demo";
const OLD_KEY = "confluence_demo_treasury"; // demos opened before the product was renamed
export const demoStore = {
  get(): Demo | null {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? "null");
      return d?.id && d.owner && d.agent ? d : null;
    } catch {
      return null;
    }
  },
  set(d: Demo | null) {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
  },
};

/** A read-only link: anyone can open the treasury, nobody can move it. */
export const shareLink = (id: string, fromLedger: number) => `${location.origin}${location.pathname}#t=${id}.${fromLedger}`;
export function sharedFrom(hash: string): Showcase | null {
  const m = hash.match(/^#t=(C[A-Z2-7]{55})\.(\d{1,10})$/);
  if (!m || !StrKey.isValidContract(m[1])) return null;
  return sc?.id === m[1] ? sc : { id: m[1], fromLedger: Number(m[2]), refusals: [] };
}

/** What every demo starts with; the dispenser hands out this amount. */
export const DEMO_CASH = 500;
export type Rules = { cap: number; minIdle: number };

export type SetupStep = "accounts" | "rules" | "dollars" | "deposit";
export async function openDemo(done: (s: SetupStep) => void, rules?: Rules): Promise<Demo> {
  const [owner, agent] = [Keypair.random(), Keypair.random()];
  const { sequence } = await t.server.getLatestLedger();
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  done("accounts");
  // Two different accounts sign, so these can run side by side.
  const [contract, cash] = await Promise.all([
    t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...t.cfg.policy, ...rules }).then((r) => (done("rules"), r)),
    t.getTestDollars(owner, 5000).then((r) => (done("dollars"), r)),
  ]);
  await t.deposit(owner, contract.id, cash.amount);
  done("deposit");
  return { id: contract.id, owner: owner.secret(), agent: agent.secret(), fromLedger: sequence, started: false, refusals: [] };
}
