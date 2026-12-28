/**
 * A demo treasury created from the browser.
 *
 * Its two keys are made here, hold only test-network money and never leave this browser.
 * That is what lets anyone try the full cycle without an account, a wallet or our servers.
 */
import { Keypair } from "@stellar/stellar-sdk";
import { createTreasury, type TreasuryConfig } from "../../../agent/src/treasury/core";
import raw from "../../../agent/treasury.json";

export type Refusal = { rule: string; at: string; tx: string };
type Showcase = { id: string; fromLedger: number; refusals: Refusal[] };
const { showcase: sc, ...cfg } = raw as unknown as TreasuryConfig & { showcase: Showcase | null };
export const showcase = sc;
export const t = createTreasury(cfg);

export type Demo = { id: string; owner: string; agent: string; fromLedger: number; started: boolean; refusals: Refusal[] };
const KEY = "confluence_demo_treasury";
export const demoStore = {
  get(): Demo | null {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return d?.id && d.owner && d.agent ? d : null;
    } catch {
      return null;
    }
  },
  set(d: Demo | null) {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
  },
};

export type SetupStep = "accounts" | "rules" | "dollars" | "deposit";
export async function openDemo(done: (s: SetupStep) => void): Promise<Demo> {
  const [owner, agent] = [Keypair.random(), Keypair.random()];
  const { sequence } = await t.server.getLatestLedger();
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  done("accounts");
  // Two different accounts sign, so these can run side by side.
  const [contract, cash] = await Promise.all([
    t.deploy(agent, owner.publicKey(), agent.publicKey()).then((r) => (done("rules"), r)),
    t.getTestDollars(owner, 5000).then((r) => (done("dollars"), r)),
  ]);
  await t.deposit(owner, contract.id, cash.amount);
  done("deposit");
  return { id: contract.id, owner: owner.secret(), agent: agent.secret(), fromLedger: sequence, started: false, refusals: [] };
}
