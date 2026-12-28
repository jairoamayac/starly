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

/** `paid` is what the network says, whatever the service answered. `problem` is set when it did not deliver. */
export type Purchase = { plan: PayPlan; paid: boolean; price?: number; tx?: string; body?: unknown; problem?: string };

export async function buy(t: Treasury, agent: Keypair, id: string, url: string, saw?: (p: PayPlan, hash?: string) => void): Promise<Purchase> {
  const network = "stellar:testnet" as const;
  const { signAuthEntry } = contract.basicNodeSigner(agent, t.cfg.passphrase);
  // No limits in the client on purpose: the ones that count are in the contract.
  const core = x402Client.fromConfig({
    schemes: [{ network, client: new ExactStellarScheme({ address: id, signAuthEntry }, { url: t.cfg.rpcUrl }) }], spendControls: false,
    policies: [(_, all) => all.filter((r) => r.asset === t.cfg.asset.contract)],
  });
  const client = new x402HTTPClient(core);

  const first = await fetch(url);
  if (first.status !== 402) return { plan: { do: "wait", code: "free", reason: "It does not ask for payment" }, paid: false, body: await first.json() };
  const asked = client.getPaymentRequiredResponse((n) => first.headers.get(n), await first.json().catch(() => undefined));
  const offer = asked.accepts.find((r) => r.network === network && r.asset === t.cfg.asset.contract);
  if (!offer) return { plan: { do: "wait", code: "other_money", reason: "It does not take the treasury's dollar" }, paid: false };
  const price = fromUnits(BigInt(offer.amount));

  // The same review as any bill: wait with a reason, or bring back only what is missing.
  const bill = { domain: STELLAR.domain, wallet: toHex(walletBytes(STELLAR, offer.payTo)), amount: price, reference: new URL(url).pathname };
  let plan: PayPlan;
  for (let i = 0; ; i++) {
    plan = decidePay(await t.state(id), bill, 0);
    if (plan.do !== "recall" || i === 5) break;
    saw?.(plan, (await t.agentMove(agent, id, plan)).hash);
  }
  if (plan.do !== "pay") return { plan, paid: false, price };
  const payment = await client.createPaymentPayload(asked);
  const second = await fetch(url, { headers: client.encodePaymentSignatureHeader(payment) }).catch(() => null);
  const body = await second?.json().catch(() => null);
  if (!second?.ok) {
    // An error does not say whether the money left: the facilitator may have sent it already.
    const paid = (await t.signedPayment(id, String(payment.payload.transaction))) === "done";
    return { plan, paid, price, body, problem: `${second ? `The service answered ${second.status}` : "The service did not answer"}. ${paid ? "The payment did go through" : "Nothing was paid, and that signature no longer works, so it is safe to try again"}` };
  }
  const receipt = client.getPaymentSettleResponse((n) => second.headers.get(n));
  return { plan, paid: receipt.success, price, tx: receipt.transaction, body };
}
