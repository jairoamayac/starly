/** A treasury to try things with: throwaway keys, test dollars and one approved supplier. */
import { Keypair } from "@stellar/stellar-sdk";
import { lock } from "./bill.ts";
import { again, type Policy, type Signer, type Treasury } from "./core.ts";
import { networkOf, throwaway } from "./crosschain.ts";
import type { Payer } from "./pay.ts";

export type SetupStep = "accounts" | "rules" | "dollars" | "deposit" | "payee";
/**
 * The owner is a throwaway key, or `mine`: somebody whose key we never see. That one approves
 * twice, only what is theirs to decide. The test dollars come from another account.
 */
export async function openDemo(
  t: Treasury,
  payer: Payer,
  done: (s: SetupStep) => void = () => {},
  rules?: Partial<Policy>,
  mine?: Signer,
  /** Who gets approved, on Base. Without one, an address whose key nobody has. */
  payee = throwaway(networkOf("base")),
) {
  const throwawayOwner = Keypair.random(),
    owner: Signer = mine ?? throwawayOwner,
    agent = Keypair.random(),
    giver = mine ? Keypair.random() : throwawayOwner;
  const [{ sequence }, price] = await Promise.all([again(() => t.server.getLatestLedger()), t.priceOf(t.cfg.oracle)]);
  // If the test oracle is down, a demo without that rule beats a demo that cannot move.
  const minPrice = price && Date.now() - price.at < 1_800_000 ? t.cfg.policy.minPrice : 0;
  // The throwaway owner also gives the dollars, so it may be here twice.
  await Promise.all([...new Set([owner, agent, giver])].map((x) => t.fund(x.publicKey())));
  done("accounts");
  // Two different accounts sign, so these can run side by side.
  const [contract, cash] = await Promise.all([
    t
      .deploy(agent, owner.publicKey(), agent.publicKey(), { ...t.cfg.policy, minPrice, ...rules })
      .then((r) => (done("rules"), r)),
    t.getTestDollars(giver, 5000).then((r) => (done("dollars"), r)),
  ]);
  await t.deposit(giver, contract.id, cash.amount);
  done("deposit");
  if (mine) await t.remember(mine, contract.id, sequence); // first, so that it can be found even if they stop here
  const supplier = { network: "base" as const, address: payee, name: "Design studio" };
  await payer.approve(owner, contract.id, networkOf(supplier.network), supplier.address, supplier.name);
  done("payee");
  return {
    id: contract.id,
    owner: mine ? mine.publicKey() : throwawayOwner.secret(),
    agent: agent.secret(),
    fromLedger: sequence,
    supplier,
  };
}

/** A new agent, made here, takes the place of the one there was, which stops working. The lock stays if it was on. */
export async function takeOver(t: Treasury, owner: Signer, id: string): Promise<string> {
  const next = Keypair.random();
  await t.fund(next.publicKey());
  if ((await t.state(id)).gate) await lock(t, owner, next, id);
  else await t.setAgent(owner, id, next.publicKey());
  return next.secret();
}
/**
 * The treasuries of someone who comes back, maybe on another computer. The agent's key never
 * leaves the browser where it was made, so here it gets a new one. `known` are the ones that
 * this browser already has.
 */
export async function comeBack<T extends { id: string; agent: string }>(
  t: Treasury,
  owner: Signer,
  known: T[],
): Promise<(T | { id: string; owner: string; agent: string; fromLedger: number; started: boolean })[]> {
  const found = [];
  for (const { id, fromLedger } of await t.treasuriesOf(owner.publicKey())) {
    const here = known.find((d) => d.id === id),
      s = await t.state(id);
    if (here && Keypair.fromSecret(here.agent).publicKey() === s.agent) {
      found.push(here);
      continue;
    }
    // With two people behind the account this needs both, so it waits until the owner asks for it.
    const agent =
      (await t.peopleOf(owner.publicKey())).needs > 1 ? Keypair.random().secret() : await takeOver(t, owner, id);
    found.push({ ...(here ?? { id, owner: owner.publicKey(), fromLedger, started: s.total - s.idle > 0.01 }), agent });
  }
  return found;
}
