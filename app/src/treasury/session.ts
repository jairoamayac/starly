/**
 * A demo treasury created from the browser.
 *
 * Its two keys are made here, hold only test-network money and never leave this browser.
 * That is what lets anyone try the full cycle without an account, a wallet or our servers.
 */
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { createTreasury } from "../../../agent/src/treasury/core";
import { createCrosschain, networkOf, throwaway } from "../../../agent/src/treasury/crosschain";
import { createPayer } from "../../../agent/src/treasury/pay";
import { cfg, type Demo, type Rules, type SetupStep } from "./store";

export * from "./store";
export const t = createTreasury(cfg);
export const cross = createCrosschain(t);
export const payer = createPayer(t, cross);

export async function openDemo(done: (s: SetupStep) => void, rules?: Rules): Promise<Demo> {
  const [owner, agent] = [Keypair.random(), Keypair.random()];
  const [{ sequence }, price] = await Promise.all([t.server.getLatestLedger(), t.priceOf(cfg.oracle)]);
  // If the test oracle is down, a demo without that rule beats a demo that cannot move.
  const minPrice = price && Date.now() - price.at < 1_800_000 ? cfg.policy.minPrice : 0;
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  done("accounts");
  // Two different accounts sign, so these can run side by side.
  const [contract, cash] = await Promise.all([
    t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...t.cfg.policy, minPrice, ...rules }).then((r) => (done("rules"), r)),
    t.getTestDollars(owner, 5000).then((r) => (done("dollars"), r)),
  ]);
  await t.deposit(owner, contract.id, cash.amount);
  done("deposit");
  await payer.approve(owner, contract.id, networkOf("base"), throwaway(networkOf("base")), "Design studio");
  done("payee");
  return { id: contract.id, owner: owner.secret(), agent: agent.secret(), fromLedger: sequence, started: false, refusals: [] };
}

/** An account on Stellar that accepts the treasury's dollar, for trying a payment. */
export async function testAccount(): Promise<string> {
  const kp = Keypair.random();
  await t.fund(kp.publicKey());
  await t.send(kp, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) }));
  return kp.publicKey();
}
