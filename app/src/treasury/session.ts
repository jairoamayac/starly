/**
 * A demo treasury created from the browser.
 *
 * Its two keys are made here, hold only test-network money and never leave this browser.
 * That is what lets anyone try the full cycle without an account, a wallet or our servers.
 */
import { Keypair } from "@stellar/stellar-sdk";
import { createTreasury } from "../../../agent/src/treasury/core";
import { createCrosschain } from "../../../agent/src/treasury/crosschain";
import { cfg, type Demo, type Rules, type SetupStep } from "./store";

export * from "./store";
export const t = createTreasury(cfg);
export const cross = createCrosschain(t);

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
