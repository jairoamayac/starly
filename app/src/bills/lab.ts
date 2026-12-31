/**
 * The test of signed bills, on the real test network. It opens a treasury of its own, so it
 * never touches the one of the app. It starts with limits only, and a false bill gets through.
 * Then a contract takes the agent's place, and it only orders a payment with a bill that the
 * supplier signed (docs/adr/0010).
 */
import { Keypair } from "@stellar/stellar-sdk";
import { lock, type BillToPay, type SignedBill } from "../../../agent/src/treasury/bill";
import { toHex } from "../../../agent/src/treasury/core";
import { networkOf, walletBytes } from "../../../agent/src/treasury/crosschain";
import { openDemo, type SetupStep } from "../../../agent/src/treasury/demo";
import type { Bill } from "../../../agent/src/treasury/rules";
import { cross, gates, payer, t } from "../treasury/session";
import { askWallet, connect, signWithKey, testSupplier, type Supplier } from "./signer";

export { hasWallet } from "./signer";
export type { SignedBill };
export type Step = SetupStep;
export type Trick = "raise" | "invent" | "around" | "twice";
export type Refusal = { tx: string; code: string };
export type Lab = {
  id: string;
  /** The contract that asks for signatures. Without it, the limits are all there is. */
  gate?: string;
  /** Throwaway keys that only hold test money, as in any demo. */
  owner: string;
  agent: string;
  supplier: Supplier;
  /** What there was before the first bill. */
  began: number;
  /** The bill on the table, and the ones that were paid, newest first. */
  bill?: SignedBill;
  paid: { number: string; amount: number; tx: string; landed?: string }[];
  refused: Partial<Record<Trick, Refusal>>;
  /** Before the lock: the thief pays themselves, and then with a false bill from somebody approved. */
  greedy?: Refusal;
  scam?: { tx: string };
  /** Another false bill, with the lock on. */
  again?: Refusal;
};

export const base = networkOf("base");
/** The most that a bill of this test can ask for, and what the thief tries to turn it into. */
export const MOST = 90;
const RAISED = 100;
/** The bill for a job that nobody did. */
export const FALSE = { network: base, amount: 40, number: "INV-300" };
/** Another number, or the treasury would refuse it as already paid even without the lock. */
const ANOTHER = { ...FALSE, number: "INV-399" };
const KEY = "starly_bills";
export const saved = {
  get(): Lab | null {
    try {
      const l = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return l?.id && l.supplier?.address ? l : null;
    } catch {
      return null;
    }
  },
  set: (l: Lab | null) => (l ? localStorage.setItem(KEY, JSON.stringify(l)) : localStorage.removeItem(KEY)),
};
export const proofOf = t.link;
export const contractLink = (id: string) => `${t.cfg.explorer}/contract/${id}`;
/** What the network says there is: the money, and the lock if it is on. */
export const holds = async (l: Lab) => {
  const { total, gate } = await t.state(l.id);
  return { total, gate };
};

export async function open(done: (s: Step) => void): Promise<Lab> {
  const supplier = testSupplier(),
    { id, owner, agent } = await openDemo(t, payer, done, undefined, undefined, supplier.address);
  return {
    id,
    owner,
    agent,
    supplier,
    began: (await t.state(id)).total,
    paid: [],
    refused: {},
  };
}

/** The visitor's own wallet becomes the supplier, once the company approves it. */
export async function useWallet(l: Lab): Promise<Supplier> {
  const s = await connect(),
    wallet = toHex(walletBytes(base, s.address));
  if (!(await t.state(l.id)).payees.some((p) => p.domain === base.domain && p.wallet === wallet))
    await payer.approve(Keypair.fromSecret(l.owner), l.id, base, s.address, "My wallet");
  return s;
}
const signBill = async (l: Lab, who: Supplier, b: BillToPay): Promise<SignedBill> => ({
  ...b,
  signature: who.key ? signWithKey(who.key, l.id, b) : await askWallet(who.address, l.id, b),
});
export const week = () => Math.floor(Date.now() / 1000) + 7 * 86_400;
export const sign = (l: Lab, amount: number) =>
  signBill(l, l.supplier, { network: base, amount, number: `INV-${301 + l.paid.length}`, due: week() });

/**
 * With a hash, something was sent and the answer never came. So wait until the network knows, and
 * then look for the payment itself, because what got lost could be a step before it.
 */
async function lost(l: Lab, b: Bill, e: { hash?: string }): Promise<string> {
  if (!e.hash || (await t.outcome(e.hash, Date.now())) !== "done") throw e;
  return found(l, b);
}
async function found(l: Lab, b: Bill): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const paid = await t.paymentOf(l.id, b);
    if (paid) return paid.tx;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("The network did not answer");
}
const billFor = (address: string, amount: number, reference: string): Bill => ({
  domain: base.domain,
  wallet: toHex(walletBytes(base, address)),
  amount,
  reference,
});
export const pay = (l: Lab, b: SignedBill): Promise<string> =>
  gates.pay(Keypair.fromSecret(l.agent), l.gate!, b).then(
    (r) => r.hash,
    (e) => {
      const bill = billFor(l.supplier.address, b.amount, b.number);
      // Already paid, by an earlier try whose answer never came.
      return e.code === "AlreadyPaid" ? found(l, bill) : lost(l, bill, e);
    },
  );
export const arrival = cross.arrival;

/** It was sent to be refused. The reason is the one that the network wrote down. */
async function refusal(r: { hash: string; refused: boolean; code: string }): Promise<Refusal> {
  if (!r.refused) throw new Error("It went through");
  return { tx: r.hash, code: (await t.refusedWith(r.hash)) ?? r.code };
}
const falseBill = (address: string) => billFor(address, FALSE.amount, FALSE.number);
/** With limits only, a thief cannot get paid: the owner never approved them. */
export const payMyself = (l: Lab): Promise<Refusal> =>
  payer.attemptPay(Keypair.fromSecret(l.agent), l.id, falseBill(testSupplier().address)).then(refusal);
/** And with limits only, a false bill from somebody approved does get paid. */
export async function scam(l: Lab): Promise<{ tx: string }> {
  const bill = falseBill(l.supplier.address);
  try {
    const r = await payer.settle(Keypair.fromSecret(l.agent), l.id, bill);
    if (!r.done) throw new Error(r.plan.reason);
    // Without a hash it was already paid: the answer to an earlier try was lost.
    return { tx: r.hash ?? (await found(l, bill)) };
  } catch (e) {
    return { tx: await lost(l, bill, e as { hash?: string }) };
  }
}
/** Whoever closed the page halfway may have the lock already, so the network is asked before and after. */
export async function putLock(l: Lab): Promise<string> {
  const there = async () => (await t.state(l.id)).gate;
  return (
    (await there()) ??
    lock(t, Keypair.fromSecret(l.owner), Keypair.fromSecret(l.agent), l.id).then(
      (r) => r.gate,
      async (e) => {
        const gate = await there();
        if (!gate) throw e;
        return gate;
      },
    )
  );
}
/** Another false bill, now with the only signature that a thief can put on it: their own. */
export async function scamAgain(l: Lab): Promise<Refusal> {
  const b = await signBill(l, testSupplier(), { ...ANOTHER, due: week() });
  return refusal(
    await gates.attemptPay(Keypair.fromSecret(l.agent), l.gate!, l.id, b, walletBytes(base, l.supplier.address)),
  );
}

/** What someone who stole the agent's key would try. Each one is really sent, so its refusal is public. */
export async function cheat(l: Lab, b: SignedBill, how: Trick): Promise<Refusal> {
  const thief = Keypair.fromSecret(l.agent),
    wallet = walletBytes(base, l.supplier.address),
    hand = (x: SignedBill) => gates.attemptPay(thief, l.gate!, l.id, x, wallet),
    number = `FAKE-${Date.now()}`;
  const r = await (how === "raise"
    ? hand({ ...b, amount: RAISED })
    : how === "twice"
      ? hand(b)
      : how === "invent"
        ? signBill(l, testSupplier(), { network: base, amount: RAISED, number, due: week() }).then(hand)
        : payer.attemptPay(thief, l.id, {
            domain: base.domain,
            wallet: toHex(wallet),
            amount: RAISED,
            reference: number,
          }));
  return refusal(r);
}
