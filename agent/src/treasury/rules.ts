/**
 * The domain: what a treasury is and what the agent decides about it.
 *
 * Nothing here talks to a network, signs or waits, and this file imports nothing, so every
 * rule can be tested with plain numbers. architecture.test.ts keeps it that way.
 */
export type VenueKind = "Blend" | "Defindex";
export type VenueInfo = {
  id: string;
  name: string;
  kind: VenueKind;
  address: string;
  /** Whether new treasuries allow it. The contract's own list always wins. */
  allowed: boolean;
};
export type Policy = {
  cap: number;
  periodSeconds: number;
  /** Always left in the treasury. */
  minIdle: number;
  /** Most the agent may send in one payment. */
  maxPayment: number;
  /** Most Circle may keep from one payment. */
  maxFee: number;
  /** The agent stops while a dollar is worth less than this. Zero turns it off. */
  minPrice: number;
};
/** Treasuries created before 28 December 2026 only have the first three rules. */
export type Rules = Policy | Pick<Policy, "cap" | "periodSeconds" | "minIdle">;
/** Someone the agent may pay. `domain` is Circle's number for the network. */
export type Payee = { domain: number; wallet: string; name: string; allowed: boolean };

export type Rate = {
  aprPct: number;
  /** Share of the place's money that is lent out right now. */
  utilizationPct: number;
  /** Money that can be taken out right now. */
  available: number;
  open: boolean;
};
export type Holding = VenueInfo & { value: number; rate: Rate | null };
export type TreasuryState = {
  id: string;
  owner: string;
  /** Whose key gives the orders. */
  agent: string;
  /**
   * Our contract that only passes on a payment with a bill the supplier signed
   * (contracts/bill-gate), when the owner put it between the agent and the treasury.
   */
  gate?: string;
  /**
   * Where signed bills of suppliers on Stellar are paid (contracts/bill-desk). `waiting` is money
   * that is there and was not paid: it still belongs to the treasury.
   */
  desk?: { address: string; on: boolean; waiting: number };
  cap: number;
  used: number;
  left: number;
  periodSeconds: number;
  periodEndsAt: number;
  minIdle: number;
  maxPayment: number;
  maxFee: number;
  minPrice: number;
  /** What the oracle says a dollar is worth. Null when it does not answer. */
  price: { usd: number; at: number } | null;
  payees: Payee[];
  /** False in treasuries created before the agent could pay. */
  pays: boolean;
  paused: boolean;
  idle: number;
  principal: number;
  total: number;
  earned: number;
  venues: Holding[];
};
/** What `worstCase` looks at. */
export type Exposed = Pick<
  TreasuryState,
  "paused" | "pays" | "gate" | "desk" | "maxPayment" | "minIdle" | "cap" | "left" | "idle" | "total"
> & {
  payees: { allowed: boolean }[];
  venues: { value: number; rate: { available: number } | null }[];
};
/**
 * The most that could leave right now if someone stole the agent's key. It follows from the
 * contract's rules: a stranger gets nothing, and approved people get at most what is left of
 * the limit, counting what can be brought back and never the part that must stay ready. The
 * price and the delivery fee can only lower it. theft-e2e.ts tries it for real. If the treasury
 * only pays signed bills, the key alone takes out nothing: bill-e2e.ts tries that one.
 * `next` is what could follow when the limit starts again, if nobody pauses the agent.
 */
export function worstCase(s: Exposed): { out: number; next: number; stays: number; people: number } {
  const people = s.payees.filter((p) => p.allowed).length;
  const reach =
    s.idle + (s.desk?.waiting ?? 0) + s.venues.reduce((n, v) => n + Math.min(v.value, v.rate?.available ?? v.value), 0);
  const most = (limit: number, money: number) =>
    s.paused || !s.pays || s.gate || !people || s.maxPayment <= 0 ? 0 : Math.max(0, Math.min(limit, money - s.minIdle));
  const out = most(s.left, reach),
    next = most(s.cap, reach - out);
  return { out, next, stays: s.total - out, people };
}
export type Plan =
  | { do: "allocate" | "recall"; venue: string; name: string; amount: number; reason: string; code: string }
  | { do: "wait"; reason: string; code: string };
/** The owner gave this work to another agent, so what this one signs would be refused. */
export const REPLACED = {
  do: "wait",
  code: "agent_replaced",
  reason: "Another agent works for this treasury now",
} as const;
/** The rules of a treasury, ready to change one of them. */
export const rulesOf = (s: TreasuryState): Rules => ({
  cap: s.cap,
  periodSeconds: s.periodSeconds,
  minIdle: s.minIdle,
  ...(s.pays && { maxPayment: s.maxPayment, maxFee: s.maxFee, minPrice: s.minPrice }),
});
export const payeeKey = (p: { domain: number; wallet: string }) => `${p.domain}:${p.wallet}`;

/** The oldest price the contract accepts, in milliseconds. */
const PRICE_AGE = 3_600_000;
/** The contract refuses to send money out in these cases, so the agent does not even try. */
export function priceProblem(s: TreasuryState): { code: string; reason: string } | null {
  if (s.minPrice === 0) return null;
  if (!s.price || Date.now() - s.price.at > PRICE_AGE)
    return { code: "no_price", reason: "There is no fresh price for the dollar" };
  if (s.price.usd < s.minPrice)
    return {
      code: "low_price",
      reason: `The dollar is worth $${s.price.usd.toFixed(4)}, below the floor of $${s.minPrice}`,
    };
  return null;
}

/**
 * What the agent does next. Fixed rules, no model: the same numbers always give the same
 * move. The contract checks every limit again, so a mistake here cannot break the policy.
 * `hold` is money promised to payments that are waiting: it is not put to work. If there is
 * anyone to pay, room for one payment is also kept in the daily limit.
 */
export function decide(s: TreasuryState, hold = 0): Plan {
  if (s.paused) return { do: "wait", code: "paused", reason: "Paused by the owner" };
  // What a signed bill did not take, because it was refused or somebody closed the page halfway.
  if (s.desk && s.desk.waiting >= 0.01)
    return {
      do: "recall",
      venue: "bills",
      name: "Signed bills",
      amount: s.desk.waiting,
      code: "not_used",
      reason: "No signed bill took it",
    };
  // A place is a candidate if the owner allows it, it is open, it pays, and money can leave it.
  const ok = (v: Holding) => v.allowed && !!v.rate && v.rate.open && v.rate.aprPct > 0 && v.rate.utilizationPct < 95;
  const best = s.venues.filter(ok).sort((a, b) => b.rate!.aprPct - a.rate!.aprPct)[0];
  const price = priceProblem(s);
  const room = s.payees.some((p) => p.allowed) ? Math.min(s.maxPayment, s.cap / 2) : 0;
  // What is free to work, and what the limit still lets out for that.
  const free = s.idle - s.minIdle - hold,
    left = s.left - Math.max(hold, room);

  for (const v of s.venues.filter((x) => x.value >= 0.01)) {
    const out = Math.min(v.value, v.rate?.available ?? v.value);
    if (out < 0.01) continue;
    if (!v.allowed)
      return {
        do: "recall",
        venue: v.id,
        name: v.name,
        amount: out,
        code: "not_allowed",
        reason: `${v.name} is no longer allowed`,
      };
    if (v.rate && (!v.rate.open || v.rate.utilizationPct >= 95))
      return {
        do: "recall",
        venue: v.id,
        name: v.name,
        amount: out,
        code: "risk",
        reason: `${v.name} is closed or nearly out of cash`,
      };
    // Only for a clear gain, and only what can go back out now: bringing it here does not give the limit back.
    const move = Math.floor(Math.min(out, left - Math.max(0, free)) * 100) / 100;
    if (best && best.id !== v.id && v.rate && best.rate!.aprPct - v.rate.aprPct >= 1 && !price && move >= 1)
      return {
        do: "recall",
        venue: v.id,
        name: v.name,
        amount: move,
        code: "better_rate",
        reason: `${best.name} pays ${best.rate!.aprPct.toFixed(2)}% and ${v.name} ${v.rate.aprPct.toFixed(2)}%`,
      };
  }
  if (!best) return { do: "wait", code: "no_place", reason: "No allowed place pays and lets money out right now" };
  if (price) return { do: "wait", ...price };
  if (free < 1) return { do: "wait", code: "all_working", reason: `Only the ${s.minIdle} kept available is left` };
  if (left < 1 && s.left >= 1)
    return { do: "wait", code: "held", reason: "What is left of the daily limit is kept for payments" };
  if (left < 1) return { do: "wait", code: "cap_used", reason: `The limit of ${s.cap} for this period is used up` };
  const amount = Math.floor(Math.min(free, left) * 100) / 100;
  return {
    do: "allocate",
    venue: best.id,
    name: best.name,
    amount,
    code: "best_rate",
    reason: `Best allowed rate: ${best.name} at ${best.rate!.aprPct.toFixed(2)}%`,
  };
}

/**
 * One way to write the number of a bill, so that "INV-1", "inv-1" and " INV-1 " are the same bill.
 * A number copied from a PDF can bring marks nobody sees and other kinds of dash: the first go, the second become "-".
 */
export const billNumber = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/gu, (c) => (/[\t-\r]/.test(c) ? " " : ""))
    .replace(/[\p{Pd}\u2212]/gu, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
/**
 * Something to pay. The reference (an invoice number) is what stops it being paid twice. With `payOn`
 * ("2027-01-15") it waits for that day where the agent runs, and its money goes on earning.
 */
export type Bill = {
  domain: number;
  wallet: string;
  amount: number;
  reference: string;
  payOn?: string;
} & Partial<Signature>;
/** A day as it is written on a bill, in the time of whoever reads it. */
export const dayOf = (d = new Date()): string =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
/** How many days are left for the day to pay it. Zero when it is today, when it went by, or when it has none. A day that does not exist never comes. */
export const daysLeft = (b: Pick<Bill, "payOn">, today = dayOf()): number =>
  b.payOn && b.payOn > today ? Math.round((Date.parse(b.payOn) - Date.parse(today)) / 864e5) || 1 : 0;
/** What whoever gets paid adds when they sign it. `due` is the last moment it can be paid, in seconds. */
export type Signature = { signature: string; due: number };
export const sameBill = (a: Bill, b: Bill) =>
  payeeKey(a) === payeeKey(b) && billNumber(a.reference) === billNumber(b.reference);
export type PayPlan =
  | Extract<Plan, { do: "wait" | "allocate" | "recall" }>
  | { do: "pay"; code: "pay"; name: string; amount: number; fee: number; reason: string };

const cents = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
const clean = (n: number) => Math.round(n * 1e7) / 1e7;

const HOME = 27;
/** With the lock on, a bill on Stellar goes through the desk, and only if the owner has one. */
export const byDesk = (s: TreasuryState, b: { domain: number }) => !!s.gate && !!s.desk?.on && b.domain === HOME;
/** What still has to go to the desk for that bill. */
export const toDesk = (s: TreasuryState, b: { amount: number }) => clean(Math.max(0, b.amount - s.desk!.waiting));

/** `fee` is what Circle asks right now to deliver it. */
export function decidePay(s: TreasuryState, b: Bill, fee: number): PayPlan {
  const wait = (code: string, reason: string): PayPlan => ({ do: "wait", code, reason });
  if (s.paused) return wait("paused", "Paused by the owner");
  if (s.gate && !b.signature) return wait("not_signed", "The supplier has not signed that bill");
  if (s.gate && b.domain === HOME && !s.desk?.on)
    return wait(
      "no_desk",
      "Suppliers on Stellar cannot sign for this treasury yet. Turning the lock off and on adds it",
    );
  if (s.gate && b.due! * 1000 <= Date.now()) return wait("expired", "The last day to pay that bill went by");
  const payee = s.payees.find((p) => payeeKey(p) === payeeKey(b));
  if (!payee) return wait("not_approved", "The owner never approved that recipient");
  if (!payee.allowed) return wait("switched_off", `The owner switched ${payee.name} off`);
  if (b.amount > s.maxPayment)
    return wait("over_payment", `${cents(b.amount)} is over the limit of ${cents(s.maxPayment)} for one payment`);
  if (b.amount > s.cap) return wait("over_cap", `${cents(b.amount)} is over the whole daily limit of ${cents(s.cap)}`);
  // What is wrong with a bill is said at once. What changes with the hours only counts on its day.
  if (daysLeft(b)) return wait("scheduled", `It is for ${b.payOn}, so it waits until that day`);
  if (fee > s.maxFee) return wait("fee", `Delivery costs ${cents(fee)} now and the limit is ${cents(s.maxFee)}`);
  if (fee >= b.amount) return wait("small", `Delivery costs ${cents(fee)}, more than the payment itself`);
  const out = byDesk(s, b) ? toDesk(s, b) : b.amount;
  if (out > s.left)
    return wait("cap_used", `Only ${cents(s.left)} of the daily limit is left. It goes out when the limit resets`);
  const price = priceProblem(s);
  if (price) return { do: "wait", ...price };

  const missing = out > 0 ? clean(out + s.minIdle - s.idle) : 0;
  if (missing <= 0)
    return {
      do: "pay",
      code: "pay",
      name: payee.name,
      amount: b.amount,
      fee,
      reason: `Bill ${b.reference} from ${payee.name}`,
    };
  // What is on the desk already counted: bringing it back would only be to send it again.
  const { from, short } = gather({ ...s, desk: undefined }, missing);
  if (short > 0)
    return wait(
      "short",
      `${cents(Math.ceil(missing * 100) / 100)} is missing, counting the ${cents(s.minIdle)} that must stay ready`,
    );
  return { do: "recall", code: "for_payment", ...from[0], reason: `Bill ${b.reference} from ${payee.name} needs it` };
}

/**
 * Where to bring money back from, and how much would still be missing. First from places that
 * are no longer allowed, then from where it earns least, and only what is needed. The agent
 * and the owner both use this, so there is one answer to the question.
 */
export function gather(
  s: TreasuryState,
  missing: number,
): { from: { venue: string; name: string; amount: number }[]; short: number } {
  const desk = { id: "bills", name: "Signed bills", allowed: false, value: s.desk?.waiting ?? 0, rate: null };
  const places = [desk, ...s.venues]
    .map((v) => ({ v, out: Math.min(v.value, v.rate?.available ?? v.value) }))
    .filter((x) => x.out >= 0.01)
    .sort((a, b) => Number(a.v.allowed) - Number(b.v.allowed) || (a.v.rate?.aprPct ?? 0) - (b.v.rate?.aprPct ?? 0));
  const from = [];
  let short = Math.max(0, clean(missing));
  for (const { v, out } of places) {
    if (short <= 0) break;
    const amount = Math.min(out, Math.ceil(clean(short * 100)) / 100);
    from.push({ venue: v.id, name: v.name, amount });
    short = Math.max(0, clean(short - amount));
  }
  return { from, short };
}

/**
 * What a bill makes by waiting: only the part that would have to come out of work today, each piece at
 * the rate of its place. Money that is only ready earns nothing, so it promises nothing.
 */
export function earnsWaiting(s: TreasuryState, amount: number, days: number): { working: number; earns: number } {
  let working = 0,
    earns = 0;
  for (const f of gather(s, amount + s.minIdle - s.idle).from) {
    const part = Math.min(f.amount, amount - working);
    working = clean(working + part);
    earns += (part * (s.venues.find((v) => v.id === f.venue)?.rate?.aprPct ?? 0) * days) / 36_500;
  }
  return { working, earns };
}

/**
 * What became of a transaction, from what the network says and when the last minute it is good
 * for began. Silence after that minute means it never happened, as long as the network still
 * remembers that moment. Paying again is only safe when the answer is "never".
 */
export function verdict(
  r: { status: string; latestLedgerCloseTime: number; oldestLedgerCloseTime: number },
  since: number,
): "done" | "never" | "wait" | "unknown" {
  if (r.status === "SUCCESS") return "done";
  if (r.status === "FAILED") return "never";
  if (Number(r.oldestLedgerCloseTime) * 1000 > since) return "unknown";
  return Number(r.latestLedgerCloseTime) * 1000 > since + 61_000 ? "never" : "wait";
}

/**
 * The same question for a signature that someone else sends (x402). The network marks it as
 * used, and the mark lasts exactly as long as the signature could: until ledger `last`. Seen
 * unused at that ledger, nobody can use it any more. Past it, the mark is gone too.
 */
export function signature(used: boolean, ledger: number, last: number): "done" | "never" | "wait" | "unknown" {
  if (used) return "done";
  return ledger < last ? "wait" : ledger === last ? "never" : "unknown";
}

/**
 * Money to keep aside for bills that will go out once the limit, the fee or the price allows. One with a
 * day of its own counts from one limit period before: until then it earns, and by then there is room to pay it.
 */
export function held(s: TreasuryState, bills: Bill[]): number {
  return bills
    .filter(
      (b) =>
        daysLeft(b) <= Math.ceil(s.periodSeconds / 86_400) &&
        (!s.gate || !!b.signature) && // without it the agent cannot pay it, so there is nothing to wait for
        b.amount <= Math.min(s.maxPayment, s.cap) &&
        s.payees.some((p) => p.allowed && payeeKey(p) === payeeKey(b)),
    )
    .reduce((n, b) => n + b.amount, 0);
}
