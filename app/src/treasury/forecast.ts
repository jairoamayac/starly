/**
 * The plan of the home page: three answers in, the rules of a treasury and what they could earn out.
 * Numbers only, so that the tests read it without a browser.
 */
import { DEMO_CASH, type Rules } from "./store";

/** The average of the checking accounts that pay interest in the United States (FDIC, 21 December 2026). */
const BANK = 0.07;
/** Blend's USDC pool on the main network, on 24 and 25 December 2026 (docs/market.md): the lowest and the highest we measured. */
export const RATES = { low: 1.235, high: 6.031 };
/** What stays at hand: weeks of bills, or a part of the money when there are no bills. */
export const CALM = { weeks: [1, 2, 4], share: [0.05, 0.1, 0.25] };

/** When the money is needed: for the bills of every month, for one payment on a date, or not in six months. */
export type Use = "monthly" | "once" | "later";
export type Answers = {
  have: number;
  use: Use;
  monthly: number;
  /** New money replaces what the bills take, so the amount stays about the same. */
  refill: boolean;
  weeks: number;
  calm: number;
};
export const FIRST: Answers = { have: 60_000, use: "monthly", monthly: 20_000, refill: false, weeks: 8, calm: 1 };

export function keepOf({ have, use, monthly }: Answers, calm: number): number {
  const keep = use === "monthly" ? (monthly * 12 * CALM.weeks[calm]) / 52 : have * CALM.share[calm];
  return Math.min(have, Math.round(keep));
}

export function planOf(a: Answers) {
  const { have, use, monthly, refill, weeks } = a,
    keep = keepOf(a, a.calm),
    work = have - keep;
  // Five days to move it all, so one bad day never reaches everything. And never less than the
  // bills of one week, or the agent could not pay them.
  const cap = Math.min(have, Math.ceil(Math.max(work / 5, use === "monthly" ? monthly / 4 : 0)));
  // The agent keeps half of its limit for payments, so the money goes in little by little.
  const days = Math.ceil((2 * work) / cap - 0.01);
  // Without new money, the bills take a little of it each month until nothing is left working.
  const lasts = use === "monthly" && !refill ? Math.min(12, work / monthly) : 12,
    drained = use === "monthly" && !refill ? (monthly * lasts) / work / 2 : 0;
  // How many days a dollar earns, on average. For one payment, all of it is back three days before.
  let each = 0;
  if (use === "once") for (let i = 0; i < days; i++) each += Math.max(0, weeks * 7 - 3 - i) / days;
  else each = Math.max(0, (365 * lasts * (1 - drained)) / 12 - (days - 1) / 2);
  const earn = (rate: number) => (work * rate * each) / 36_500;
  // The prices of the card below: by what is paid in a month. A single payment counts in its own month.
  const month = (paid: number) => (paid > 25_000 ? 200 : 30);
  const price =
    use === "once"
      ? month(0) * (Math.ceil((weeks * 12) / 52) - 1) + month(have)
      : Math.ceil(lasts) * month(use === "monthly" ? monthly : 0);
  const low = earn(RATES.low),
    high = earn(RATES.high);
  // In the demo at least $1 a day, or the agent could not make a single move.
  const rules: Rules = {
    minIdle: Math.round((keep / have) * DEMO_CASH),
    cap: Math.max(1, Math.round((cap / have) * DEMO_CASH)),
  };
  return {
    keep,
    work,
    cap,
    /** Until all of it is working. */
    days,
    low,
    high,
    price,
    bank: earn(BANK),
    /** Weeks until the bills use it all, when that comes before a year. */
    runs: lasts < 12 ? Math.max(1, Math.round((lasts * 52) / 12)) : 0,
    /** Whether the yield covers the price of Starly: with both rates, only with the high one, or with neither. */
    pays: low > price ? "always" : high > price ? "sometimes" : "never",
    /** So much for so long that a steadier place may suit it better. */
    long: use === "later" || (use === "monthly" && have > monthly * 6),
    rules,
  } as const;
}
