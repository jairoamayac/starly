/** A treasury to try things with: throwaway keys, test dollars and one approved supplier. */
import { Keypair } from "@stellar/stellar-sdk";
import type { Policy, Treasury } from "./core.ts";
import { networkOf, throwaway } from "./crosschain.ts";
import type { Payer } from "./pay.ts";

export type SetupStep = "accounts" | "rules" | "dollars" | "deposit" | "payee";
export async function openDemo(t: Treasury, payer: Payer, done: (s: SetupStep) => void = () => {}, rules?: Partial<Policy>) {
  const [owner, agent] = [Keypair.random(), Keypair.random()];
  const [{ sequence }, price] = await Promise.all([t.server.getLatestLedger(), t.priceOf(t.cfg.oracle)]);
  // If the test oracle is down, a demo without that rule beats a demo that cannot move.
  const minPrice = price && Date.now() - price.at < 1_800_000 ? t.cfg.policy.minPrice : 0;
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  done("accounts");
  // Two different accounts sign, so these can run side by side.
  const [contract, cash] = await Promise.all([
    t.deploy(agent, owner.publicKey(), agent.publicKey(), { ...t.cfg.policy, minPrice, ...rules }).then((r) => (done("rules"), r)),
    t.getTestDollars(owner, 5000).then((r) => (done("dollars"), r)),
  ]);
  await t.deposit(owner, contract.id, cash.amount);
  done("deposit");
  const supplier = { network: "base" as const, address: throwaway(networkOf("base")), name: "Design studio" };
  await payer.approve(owner, contract.id, networkOf(supplier.network), supplier.address, supplier.name);
  done("payee");
  return { id: contract.id, owner: owner.secret(), agent: agent.secret(), fromLedger: sequence, supplier };
}
