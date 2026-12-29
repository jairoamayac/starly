/**
 * The treasury buys from paid services with x402, the payment standard for APIs and agents.
 *
 * The usual x402 buyer is an account that holds money, with limits written in the client:
 * whoever takes the key ignores them. Here the payer is the treasury contract. The agent only
 * signs, with the official x402 client and no changes to it, and the contract agrees or not.
 * The service's facilitator sends the transaction and pays the network fee.
 */
import { Keypair, contract } from "@stellar/stellar-sdk";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { fromUnits, toHex, type Treasury } from "./core.ts";
import { STELLAR, walletBytes } from "./crosschain.ts";
import { decidePay, type PayPlan } from "./pay.ts";

const NETWORK = "stellar:testnet" as const;
/** After signing we wait until the signature is used or dead, so a service cannot ask for one that lives for hours. */
const LONGEST = 300;
type Offers = ReturnType<x402HTTPClient["getPaymentRequiredResponse"]>;
/** The one offer we can pay. What is reviewed is what gets signed, so the rest are left out. */
export function onlyOffer(asked: Offers, dollar: string): Offers | null {
  // "authorization" is the only flow of the official client: it throws if all we leave it is another one.
  const known = (flow: unknown) => flow == null || flow === "authorization";
  const offer = asked.accepts.find(
    (r) => r.scheme === "exact" && r.network === NETWORK && r.asset === dollar && known(r.extra?.paymentFlow),
  );
  return offer ? { ...asked, accepts: [offer] } : null;
}
export const liveTooLong = (seconds: number) => !(seconds > 0 && seconds <= LONGEST);
/** `paid` is what the network says, whatever the service answered. `problem` is set when it did not deliver. */
export type Purchase = { plan: PayPlan; paid: boolean; price?: number; tx?: string; body?: unknown; problem?: string };

export async function buy(
  t: Treasury,
  agent: Keypair,
  id: string,
  url: string,
  saw?: (p: PayPlan, hash?: string) => void,
): Promise<Purchase> {
  const { signAuthEntry } = contract.basicNodeSigner(agent, t.cfg.passphrase);
  // No limits in the client on purpose: the ones that count are in the contract.
  const core = x402Client.fromConfig({
    schemes: [
      { network: NETWORK, client: new ExactStellarScheme({ address: id, signAuthEntry }, { url: t.cfg.rpcUrl }) },
    ],
    spendControls: false,
    policies: [(_, all) => all.filter((r) => r.asset === t.cfg.asset.contract)],
  });
  const client = new x402HTTPClient(core);

  const first = await fetch(url);
  if (first.status !== 402)
    return {
      plan: { do: "wait", code: "free", reason: "It does not ask for payment" },
      paid: false,
      body: await first.json(),
    };
  const asked = onlyOffer(
    client.getPaymentRequiredResponse((n) => first.headers.get(n), await first.json().catch(() => undefined)),
    t.cfg.asset.contract,
  );
  if (!asked)
    return { plan: { do: "wait", code: "other_money", reason: "It does not take the treasury's dollar" }, paid: false };
  const [offer] = asked.accepts,
    price = fromUnits(BigInt(offer.amount));
  if (liveTooLong(offer.maxTimeoutSeconds))
    return {
      plan: {
        do: "wait",
        code: "too_long",
        reason: "It asks for a signature that would work for too long, or for no time",
      },
      paid: false,
      price,
    };

  // The same review as any bill: wait with a reason, or bring back only what is missing.
  const bill = {
    domain: STELLAR.domain,
    wallet: toHex(walletBytes(STELLAR, offer.payTo)),
    amount: price,
    reference: new URL(url).pathname,
  };
  let plan: PayPlan;
  for (let i = 0; ; i++) {
    plan = decidePay(await t.state(id), bill, 0);
    if (plan.do !== "recall" || i === 5) break;
    const { hash } = await t.agentMove(agent, id, plan);
    saw?.(plan, hash);
  }
  if (plan.do !== "pay") return { plan, paid: false, price };
  const payment = await client.createPaymentPayload(asked);
  // Whatever the service answers, or if it never does, only the network knows whether the money
  // left. We watch from the start, because the mark it leaves is erased when the signature ends.
  const [answer, seen] = await Promise.all([
    fetch(url, {
      headers: client.encodePaymentSignatureHeader(payment),
      signal: AbortSignal.timeout((offer.maxTimeoutSeconds + 30) * 1000),
    })
      .then(async (r) => ({ r, body: (await r.json().catch(() => null)) as unknown }))
      .catch(() => null),
    t.signedPayment(id, String(payment.payload.transaction)),
  ]);
  const paid = seen === "done",
    tx = paid && answer ? receiptOf(client, answer.r) : undefined;
  if (answer?.r.ok) return { plan, paid, price, tx, body: answer.body };
  return {
    plan,
    paid,
    price,
    tx,
    body: answer?.body,
    problem: `${answer ? `The service answered ${answer.r.status}` : "The service did not answer"}. ${paid ? "The payment did go through" : "Nothing was paid, and that signature no longer works, so it is safe to try again"}`,
  };
}

/** The transaction the service says it sent. Optional: services forget it, and the client throws without it. */
function receiptOf(client: x402HTTPClient, r: Response): string | undefined {
  try {
    return client.getPaymentSettleResponse((n) => r.headers.get(n)).transaction || undefined;
  } catch {
    return undefined;
  }
}
