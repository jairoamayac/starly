/**
 * The test of signed bills, on the real test network. It opens a treasury of its own, so it
 * never touches the one of the app: here a contract takes the agent's place, and it only orders
 * a payment with a bill that the supplier signed (docs/adr/0010).
 */
import { Keypair } from "@stellar/stellar-sdk";
import { createGate, type BillToPay, type SignedBill } from "../../../agent/src/treasury/bill";
import { toHex } from "../../../agent/src/treasury/core";
import { networkOf, walletBytes } from "../../../agent/src/treasury/crosschain";
import { openDemo, type SetupStep } from "../../../agent/src/treasury/demo";
import { cross, payer, t } from "../treasury/session";
import { askWallet, connect, signWithKey, testSupplier, type Supplier } from "./signer";

export { hasWallet } from "./signer";
export type { SignedBill };
export type Step = SetupStep | "gate";
export type Trick = "raise" | "invent" | "around" | "twice";
export type Lab = {
  id: string;
  gate: string;
  /** Throwaway keys that only hold test money, as in any demo. */
  owner: string;
  agent: string;
  supplier: Supplier;
  /** What there was before the first bill. */
  began: number;
  /** The bill on the table, and the ones that were paid, newest first. */
  bill?: SignedBill;
  paid: { number: string; amount: number; tx: string; landed?: string }[];
  refused: Partial<Record<Trick, { tx: string; code: string }>>;
};

export const base = networkOf("base");
/** The most that a bill of this test can ask for, and what the thief tries to turn it into. */
export const MOST = 90;
const RAISED = 100;
const gates = createGate(t, cross);
const KEY = "upbeat_bills";
export const saved = {
  get(): Lab | null {
    try {
      const l = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return l?.id && l.gate && l.supplier?.address ? l : null;
    } catch {
      return null;
    }
  },
  set: (l: Lab | null) => (l ? localStorage.setItem(KEY, JSON.stringify(l)) : localStorage.removeItem(KEY)),
};
export const proofOf = t.link;
export const contractLink = (id: string) => `${t.cfg.explorer}/contract/${id}`;
export const holds = async (l: Lab) => (await t.state(l.id)).total;

export async function open(done: (s: Step) => void): Promise<Lab> {
  const supplier = testSupplier(),
    d = await openDemo(t, payer, done, undefined, undefined, supplier.address),
    agent = Keypair.fromSecret(d.agent);
  const gate = await gates.deploy(agent, d.id);
  await t.setAgent(Keypair.fromSecret(d.owner), d.id, gate.id);
  done("gate");
  const { id, owner } = d;
  return {
    id,
    owner,
    agent: d.agent,
    gate: gate.id,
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
  signature: who.key ? signWithKey(who.key, await gates.message(l.gate, b)) : await askWallet(who.address, l.id, b),
});
export const week = () => Math.floor(Date.now() / 1000) + 7 * 86_400;
export const sign = (l: Lab, amount: number) =>
  signBill(l, l.supplier, { network: base, amount, number: `INV-${301 + l.paid.length}`, due: week() });

export const pay = (l: Lab, b: SignedBill): Promise<string> =>
  gates.pay(Keypair.fromSecret(l.agent), l.gate, b).then(
    (r) => r.hash,
    async (e) => {
      // With a hash, it was sent and the answer never came: ask before saying that it failed.
      if (!e.hash || (await t.outcome(e.hash, Date.now())) !== "done") throw e;
      return e.hash;
    },
  );
export const arrival = cross.arrival;

/** What someone who stole the agent's key would try. Each one is really sent, so its refusal is public. */
export async function cheat(l: Lab, b: SignedBill, how: Trick): Promise<{ tx: string; code: string }> {
  const thief = Keypair.fromSecret(l.agent),
    wallet = walletBytes(base, l.supplier.address),
    hand = (x: SignedBill) => gates.attemptPay(thief, l.gate, l.id, x, wallet),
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
  if (!r.refused) throw new Error("It went through");
  return { tx: r.hash, code: (await t.refusedWith(r.hash)) ?? r.code };
}
