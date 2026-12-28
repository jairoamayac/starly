/**
 * A demo treasury created from the browser.
 *
 * Its two keys are made here, hold only test-network money and never leave this browser.
 * That is what lets anyone try the full cycle without an account, a wallet or our servers.
 */
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { createTreasury } from "../../../agent/src/treasury/core";
import { createCrosschain } from "../../../agent/src/treasury/crosschain";
import { openDemo as open } from "../../../agent/src/treasury/demo";
import { createPayer } from "../../../agent/src/treasury/pay";
import { cfg, type Demo, type Rules, type SetupStep } from "./store";

export * from "./store";
export const t = createTreasury(cfg);
export const cross = createCrosschain(t);
export const payer = createPayer(t, cross);

export async function openDemo(done: (s: SetupStep) => void, rules?: Rules): Promise<Demo> {
  const { supplier, ...d } = await open(t, payer, done, rules);
  return { ...d, started: false, refusals: [] };
}

/** An account on Stellar that accepts the treasury's dollar, for trying a payment. */
export async function testAccount(): Promise<string> {
  const kp = Keypair.random();
  await t.fund(kp.publicKey());
  await t.send(kp, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) }));
  return kp.publicKey();
}
