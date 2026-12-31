/**
 * The agent pays bills on other networks, inside the owner's rules.
 *
 * The contract makes the payment and checks every rule, so whoever holds the agent's key can
 * still only pay approved payees. What lives here is the agent's side: work out whether a
 * bill can be paid now, bring back exactly what is missing if the money is working, and say
 * why when it has to wait. Like `decide`, it follows fixed rules: no language model.
 */
import { Contract, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Refused, fromHex, toUnits, type Noted, type Sent, type Signer, type Treasury } from "./core.ts";
import { createGate } from "./bill.ts";
import { DESK, signedSlip, type Slip } from "./desk.ts";
import {
  REPLACED,
  byDesk,
  decidePay,
  gather,
  payeeKey,
  type Bill,
  type PayPlan,
  type TreasuryState,
  toDesk,
} from "./rules.ts";
import {
  STELLAR,
  accountBytes,
  addressOf,
  networkByDomain,
  walletBytes,
  type Crosschain,
  type Network,
} from "./crosschain.ts";

export { decidePay, held, type Bill, type PayPlan } from "./rules.ts";

export function createPayer(t: Treasury, x: Crosschain) {
  const gates = createGate(t, x);
  const u32 = (v: number) => xdr.ScVal.scvU32(v);
  const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(b as any);
  const i128 = (n: number) => nativeToScVal(toUnits(n), { type: "i128" });
  const str = (s: string) => nativeToScVal(s, { type: "string" });
  const to = (b: { domain: number; wallet: string }) => [u32(b.domain), bytes(fromHex(b.wallet))];
  const args = (b: Bill, fee: number, reason: string) => [
    ...to(b),
    i128(b.amount),
    i128(fee),
    str(b.reference),
    str(reason.slice(0, 200)),
  ];

  const payeeArgs = (net: Network, address: string, name: string) => [
    u32(net.domain),
    bytes(walletBytes(net, address)),
    bytes(accountBytes(net, address)),
    str(name),
  ];
  /** Owner only, once per payee: the contract never lets it be edited. */
  const approve = async (owner: Signer, id: string, net: Network, address: string, name: string): Promise<Sent> =>
    t.call(owner, id, "approve_payee", ...payeeArgs(net, address, name));
  const setPayee = (owner: Signer, id: string, p: { domain: number; wallet: string }, allowed: boolean) =>
    t.call(owner, id, "set_payee", ...to(p), xdr.ScVal.scvBool(allowed));
  async function isPaid(id: string, b: Bill): Promise<boolean> {
    if (b.domain !== STELLAR.domain) return t.read(id, "is_paid", ...to(b), str(b.reference));
    const [direct, desk] = await Promise.all([t.paidDirect(id, addressOf(b), b.reference), t.deskOf(id)]);
    return direct || (!!desk && (await t.paidAtDesk(desk.address, addressOf(b), b.reference)));
  }
  /** The same bill as the supplier on Stellar signed it. */
  const slip = (b: Bill): Slip & { signature: string } => ({
    amount: b.amount,
    number: b.reference,
    due: b.due!,
    signature: b.signature!,
  });
  const feeFor = (b: Bill) => x.fee(networkByDomain(b.domain)!);

  /** What the rules say about a bill, and whether who gets it can take it. Used to ask and to pay. */
  async function planOf(s: TreasuryState, b: Bill, fee: number): Promise<PayPlan> {
    const plan = decidePay(s, b, fee);
    // The network would refuse it, but only after the money went to the desk for nothing.
    if (plan.do !== "wait" && byDesk(s, b) && !signedSlip(s.desk!.address, addressOf(b), slip(b), t.cfg.passphrase))
      return { do: "wait", code: "not_signed", reason: "That signature is not of this bill" };
    if (plan.do === "wait" || b.domain !== STELLAR.domain || (await t.accepts(addressOf(b)))) return plan;
    return { do: "wait", code: "cannot_receive", reason: "That account does not accept the treasury's dollar yet" };
  }

  /** One review of one bill: at most one move. */
  async function step(
    agent: Keypair,
    id: string,
    b: Bill,
  ): Promise<{ plan: PayPlan; hash?: string; sentAt?: number; done: boolean }> {
    if (await isPaid(id, b))
      return { plan: { do: "wait", code: "paid", reason: `Bill ${b.reference} is already paid` }, done: true };
    const [s, fee] = await Promise.all([t.state(id), feeFor(b)]);
    const plan = s.agent === agent.publicKey() ? await planOf(s, b, fee) : REPLACED;
    if (plan.do === "wait") return { plan, done: false };
    if (plan.do === "pay" && byDesk(s, b)) {
      const amount = toDesk(s, b),
        reason = `Bill ${b.reference}, signed by the supplier`;
      if (amount > 0)
        await t.agentMove(agent, s.gate!, { ...plan, do: "allocate", venue: DESK, name: DESK, amount, reason });
      const sentAt = Date.now();
      const { hash } = await t.payAtDesk(agent, s.desk!.address, addressOf(b), slip(b));
      return { plan, hash, sentAt, done: true };
    }
    if (plan.do === "pay" && s.gate) {
      const { amount, reference: number, signature, due } = b as Required<Bill>,
        sentAt = Date.now();
      const { hash } = await gates.pay(agent, s.gate, {
        network: networkByDomain(b.domain)!,
        amount,
        number,
        signature,
        due,
      });
      return { plan, hash, sentAt, done: true };
    }
    if (plan.do === "pay") {
      const home = b.domain === STELLAR.domain;
      if (!home && t.cfg.cctp.exchange) await x.stock(agent, b.amount); // testnet only
      const sentAt = Date.now();
      const { hash } = await (home
        ? t.payDirect(agent, id, addressOf(b), b.amount, b.reference)
        : t.call(agent, id, "pay", ...args(b, plan.fee, plan.reason)));
      return { plan, hash, sentAt, done: true };
    }
    return { plan, hash: (await t.agentMove(agent, s.gate ?? id, plan)).hash, done: false };
  }

  /** Bring back what is missing, place by place, and pay. Stops at the first reason to wait. */
  async function settle(agent: Keypair, id: string, b: Bill, saw?: (p: PayPlan, hash?: string) => void) {
    for (let i = 0; ; i++) {
      const r = await step(agent, id, b);
      saw?.(r.plan, r.hash);
      if (r.done || r.plan.do === "wait" || i === 5) return r;
    }
  }

  /**
   * A bill the agent cannot pay, paid by the owner: the agent's rules do not apply and do not
   * change. For other networks it goes to the owner's own account first, and travels from there.
   * `signed` is called with the hash before it is sent (see `outcome` in core.ts).
   */
  async function payAsOwner(owner: Signer, id: string, b: Bill, signed: Noted): Promise<Sent> {
    if (await isPaid(id, b)) throw new Refused("AlreadyPaid");
    const s = await t.state(id);
    const name = s.payees.find((p) => payeeKey(p) === payeeKey(b))?.name ?? "someone new";
    // What the bill needs and, if there is enough, what must stay ready too.
    const { from, short } = gather(s, b.amount + s.minIdle - s.idle);
    if (short > s.minIdle) throw new Refused("NotEnough");
    for (const f of from)
      await t.ownerRecall(owner, id, f.venue, f.amount, `Bill ${b.reference} from ${name} needs it`);
    return t.withdraw(owner, id, b.domain === STELLAR.domain ? addressOf(b) : owner.publicKey(), b.amount, signed);
  }

  /** Orders a payment the rules forbid and really sends it, so the refusal is public. */
  async function attemptPay(agent: Keypair, id: string, b: Bill, fee = 0.2) {
    if (b.domain === STELLAR.domain) return t.attemptDirect(agent, id, addressOf(b), b.amount);
    return t.attempt(agent, id, "pay", args(b, fee, "Attempt outside the rules"), [
      new Contract(id).call("is_paid", ...to(b), str(b.reference)),
      t.readsPrice(t.cfg.oracle),
    ]);
  }

  /** The agent tries to approve someone by itself, which only the owner can do. */
  const attemptApprove = (agent: Keypair, id: string, b: { domain: number; wallet: string }) =>
    t.attempt(agent, id, "approve_payee", [...to(b), bytes(fromHex(b.wallet)), str("Approved by the agent")]);

  return {
    to,
    payeeArgs,
    attemptApprove,
    approve,
    setPayee,
    isPaid,
    feeFor,
    planOf,
    step,
    settle,
    payAsOwner,
    attemptPay,
  };
}
export type Payer = ReturnType<typeof createPayer>;
