/**
 * The agent pays bills on other networks, inside the owner's rules.
 *
 * The contract makes the payment and checks every rule, so whoever holds the agent's key can
 * still only pay approved payees. What lives here is the agent's side: work out whether a
 * bill can be paid now, bring back exactly what is missing if the money is working, and say
 * why when it has to wait. Like `decide`, it follows fixed rules: no language model.
 */
import { Contract, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { fromHex, priceProblem, toUnits, type Plan, type Sent, type Treasury, type TreasuryState } from "./core.ts";
import { STELLAR, accountBytes, addressOf, networkByDomain, payeeKey, walletBytes, type Crosschain, type Network } from "./crosschain.ts";

/** Something to pay. The reference (an invoice number) is what stops it being paid twice. */
export type Bill = { domain: number; wallet: string; amount: number; reference: string };
export type PayPlan = Extract<Plan, { do: "wait" | "allocate" | "recall" }> | { do: "pay"; code: "pay"; name: string; amount: number; fee: number; reason: string };

const cents = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
const clean = (n: number) => Math.round(n * 1e7) / 1e7;

/** `fee` is what Circle asks right now to deliver it. */
export function decidePay(s: TreasuryState, b: Bill, fee: number): PayPlan {
  const wait = (code: string, reason: string): PayPlan => ({ do: "wait", code, reason });
  if (s.paused) return wait("paused", "Paused by the owner");
  const payee = s.payees.find((p) => payeeKey(p) === payeeKey(b));
  if (!payee) return wait("not_approved", "The owner never approved that recipient");
  if (!payee.allowed) return wait("switched_off", `The owner switched ${payee.name} off`);
  if (b.amount > s.maxPayment) return wait("over_payment", `${cents(b.amount)} is over the limit of ${cents(s.maxPayment)} for one payment`);
  if (b.amount > s.cap) return wait("over_cap", `${cents(b.amount)} is over the whole daily limit of ${cents(s.cap)}`);
  if (fee > s.maxFee) return wait("fee", `Delivery costs ${cents(fee)} now and the limit is ${cents(s.maxFee)}`);
  if (fee >= b.amount) return wait("small", `Delivery costs ${cents(fee)}, more than the payment itself`);
  if (b.amount > s.left) return wait("cap_used", `Only ${cents(s.left)} of the daily limit is left. It goes out when the limit resets`);
  const price = priceProblem(s);
  if (price) return { do: "wait", ...price };

  const missing = clean(b.amount + s.minIdle - s.idle);
  if (missing <= 0) return { do: "pay", code: "pay", name: payee.name, amount: b.amount, fee, reason: `Bill ${b.reference} from ${payee.name}` };
  const places = s.venues.map((v) => ({ v, out: Math.min(v.value, v.rate?.available ?? v.value) })).filter((x) => x.out >= 0.01);
  if (places.reduce((n, x) => n + x.out, 0) < missing) return wait("short", `${cents(Math.ceil(missing * 100) / 100)} is missing, counting the ${cents(s.minIdle)} that must stay ready`);
  // Take it from where it earns least, and only what is missing.
  places.sort((a, b) => Number(a.v.allowed) - Number(b.v.allowed) || (a.v.rate?.aprPct ?? 0) - (b.v.rate?.aprPct ?? 0));
  const { v, out } = places[0];
  return {
    do: "recall", code: "for_payment", venue: v.id, name: v.name, amount: Math.min(out, Math.ceil(clean(missing * 100)) / 100),
    reason: `Bill ${b.reference} from ${payee.name} needs it`,
  };
}

/** Money to keep aside for bills that will go out once the limit, the fee or the price allows. */
export function held(s: TreasuryState, bills: Bill[]): number {
  return bills.filter((b) => b.amount <= Math.min(s.maxPayment, s.cap) && s.payees.some((p) => p.allowed && payeeKey(p) === payeeKey(b))).reduce((n, b) => n + b.amount, 0);
}

export function createPayer(t: Treasury, x: Crosschain) {
  const u32 = (v: number) => xdr.ScVal.scvU32(v);
  const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(b as any);
  const i128 = (n: number) => nativeToScVal(toUnits(n), { type: "i128" });
  const str = (s: string) => nativeToScVal(s, { type: "string" });
  const to = (b: { domain: number; wallet: string }) => [u32(b.domain), bytes(fromHex(b.wallet))];
  const args = (b: Bill, fee: number, reason: string) => [...to(b), i128(b.amount), i128(fee), str(b.reference), str(reason.slice(0, 200))];

  /** Owner only, once per payee: the contract never lets it be edited. */
  const approve = async (owner: Keypair, id: string, net: Network, address: string, name: string): Promise<Sent> =>
    t.call(owner, id, "approve_payee", u32(net.domain), bytes(walletBytes(net, address)), bytes(await accountBytes(net, address)), str(name));
  const setPayee = (owner: Keypair, id: string, p: { domain: number; wallet: string }, allowed: boolean) =>
    t.call(owner, id, "set_payee", ...to(p), xdr.ScVal.scvBool(allowed));
  const isPaid = (id: string, b: Bill): Promise<boolean> => b.domain === STELLAR.domain ? t.paidDirect(id, addressOf(b), b.reference) : t.read(id, "is_paid", ...to(b), str(b.reference));
  const feeFor = (b: Bill) => x.fee(networkByDomain(b.domain)!);

  /** One review of one bill: at most one move. */
  async function step(agent: Keypair, id: string, b: Bill): Promise<{ plan: PayPlan; hash?: string; done: boolean }> {
    if (await isPaid(id, b)) return { plan: { do: "wait", code: "paid", reason: `Bill ${b.reference} is already paid` }, done: true };
    const [s, fee] = await Promise.all([t.state(id), feeFor(b)]);
    const plan = decidePay(s, b, fee);
    if (plan.do === "wait") return { plan, done: false };
    if (plan.do === "pay") {
      if (b.domain === STELLAR.domain) return { plan, hash: (await t.payDirect(agent, id, addressOf(b), b.amount, b.reference)).hash, done: true };
      if (t.cfg.cctp.exchange) await x.stock(agent, b.amount); // testnet only
      return { plan, hash: (await t.call(agent, id, "pay", ...args(b, plan.fee, plan.reason))).hash, done: true };
    }
    return { plan, hash: (await t.agentMove(agent, id, plan)).hash, done: false };
  }

  /** Bring back what is missing, place by place, and pay. Stops at the first reason to wait. */
  async function settle(agent: Keypair, id: string, b: Bill, saw?: (p: PayPlan, hash?: string) => void) {
    for (let i = 0; ; i++) {
      const r = await step(agent, id, b);
      saw?.(r.plan, r.hash);
      if (r.done || r.plan.do === "wait" || i === 5) return r;
    }
  }

  /** Orders a payment the rules forbid and really sends it, so the refusal is public. */
  async function attemptPay(agent: Keypair, id: string, b: Bill, fee = 0.2) {
    if (b.domain === STELLAR.domain) return t.attemptDirect(agent, id, addressOf(b), b.amount);
    return t.attempt(agent, id, "pay", args(b, fee, "Attempt outside the rules"), [new Contract(id).call("is_paid", ...to(b), str(b.reference)), t.readsPrice(t.cfg.oracle)]);
  }

  /** The agent tries to approve someone by itself, which only the owner can do. */
  const attemptApprove = (agent: Keypair, id: string, b: { domain: number; wallet: string }) =>
    t.attempt(agent, id, "approve_payee", [...to(b), bytes(fromHex(b.wallet)), str("Approved by the agent")]);

  return { attemptApprove, approve, setPayee, isPaid, feeFor, step, settle, attemptPay };
}
export type Payer = ReturnType<typeof createPayer>;
