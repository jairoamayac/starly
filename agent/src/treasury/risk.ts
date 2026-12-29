/**
 * Risk and yield of a treasury, and what would change with other limits. Plain arithmetic over
 * what the contract and the places say right now: no forecast and no score of our own.
 */
import { worstCase, type Policy } from "./rules.ts";

/** What this needs to know. `View` of sdk.ts has it. */
export type Picture = {
  paused: boolean;
  signedOnly?: boolean;
  balance: { total: number; ready: number };
  limits: { cap: number; minIdle: number; maxPayment?: number; used: number };
  recipients: { allowed: boolean; name: string }[];
  places: { name: string; allowed: boolean; amount: number; yearlyRate: number | null; available: number | null }[];
};
export type Change = Partial<Pick<Policy, "cap" | "minIdle" | "maxPayment">>;

export function outlook(v: Picture, change: Change = {}) {
  const l = { ...v.limits, maxPayment: v.limits.maxPayment ?? 0, ...change },
    { total, ready } = v.balance;
  const w = worstCase({
    paused: v.paused,
    pays: true,
    gate: v.signedOnly ? "on" : undefined,
    maxPayment: l.maxPayment,
    minIdle: l.minIdle,
    cap: l.cap,
    left: Math.max(0, l.cap - l.used),
    idle: ready,
    total,
    payees: v.recipients,
    venues: v.places.map((p) => ({ value: p.amount, rate: p.available === null ? null : { available: p.available } })),
  });
  const yearly = v.places.reduce((n, p) => n + (p.amount * (p.yearlyRate ?? 0)) / 100, 0);
  const best = v.places
    .filter((p) => p.allowed && p.yearlyRate !== null)
    .reduce((n, p) => Math.max(n, p.yearlyRate!), 0);
  const top = v.places.reduce(
    (a, p) => (p.amount > (a?.amount ?? 0) ? p : a),
    null as Picture["places"][number] | null,
  );
  return {
    /** Dollars a year if today's rates stayed the same, on what is working now. */
    yearly,
    rate: total > 0 ? (yearly / total) * 100 : 0,
    /** The same, with everything above the minimum at the best allowed rate. */
    yearlyAtMost: (Math.max(0, total - l.minIdle) * best) / 100,
    bestRate: best,
    /** The most that could leave if the agent's key were stolen: before the limit starts again, and after. */
    stolenNow: w.out,
    stolenNext: w.next,
    toStrangers: 0,
    /** What could be brought back this minute. The rest is lent out. */
    withinReach: Math.min(total, ready + v.places.reduce((n, p) => n + Math.min(p.amount, p.available ?? p.amount), 0)),
    /** The place that holds the most, and its share of everything. */
    biggest: top && total > 0 ? { name: top.name, share: (top.amount / total) * 100 } : null,
  };
}
export type Outlook = ReturnType<typeof outlook>;
