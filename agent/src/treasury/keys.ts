/**
 * The keys of a project: what each one may do, on which networks, up to how much, and what it
 * has used. Nothing here talks to a network. It is the second fence, never the only one: the
 * contract keeps its own limits even if someone takes the server that checks these.
 */
import type { NetworkId } from "./crosschain.ts";

/** Each call needs one of these. Managing the project itself is never given to a key. */
export const CAN = ["read", "check", "pay", "review", "prepare"] as const;
export type Can = (typeof CAN)[number];
export type KeyRules = {
  name: string;
  can: Can[];
  /** Where it may pay. */
  networks: NetworkId[];
  /** In dollars. Null leaves only the contract's limit. */
  maxPayment: number | null;
  /** In dollars, over the last 24 hours. */
  daily: number | null;
  perMinute: number;
  expiresAt: string | null;
};
export type ApiKey = KeyRules & {
  id: string;
  hint: string;
  hash: string;
  createdAt: string;
  state: "on" | "paused" | "revoked";
  lastUsedAt: string | null;
};
/** The same for every key of the project. */
export type NetworkRules = { on: boolean; maxPayment: number | null; daily: number | null };
/** `open` is how many calls are paying it now. `lostAt`, when one was sent and its answer never came. */
export type Spend = {
  key: string;
  network: NetworkId;
  bill: string;
  amount: number;
  at: number;
  done: boolean;
  open?: number;
  lostAt?: number;
};
export type Call = {
  at: number;
  key: string;
  action: string;
  status: number;
  code: string;
  ms: number;
  amount?: number;
  network?: string;
  tx?: string;
};
export type Day = Record<string, { calls: number; refused: number; paid: number }>;
export type Project = {
  name: string;
  keys: ApiKey[];
  networks: Partial<Record<NetworkId, NetworkRules>>;
  spends: Spend[];
  calls: Call[];
  days: Record<string, Day>;
  /**
   * Bills not to pay, for good. Those paid on Stellar, which forgets them after a day, and those that the
   * owner paid another way. What the agent paid on other networks is remembered by the contract.
   */
  paid?: string[];
};
/** Where projects are kept: a file next to the server, or this browser. */
export type Store = { list(): string[]; load(id: string): Project | null; save(id: string, p: Project): void };

/** Calls made from the console, which is not a key. */
export const CONSOLE = "console";
export const newProject = (name = "My project"): Project => ({
  name,
  keys: [],
  networks: {},
  spends: [],
  calls: [],
  days: {},
});
export const NETWORK_OPEN: NetworkRules = { on: true, maxPayment: null, daily: null };
const DAY = 86_400_000;
/** Stellar tells whether a bill was paid for about a day. We stop asking an hour before that. */
const FORGETS = DAY - 3_600_000;
/**
 * What the agent signs for another network is good for one minute. Well after that, a payment that never
 * appeared never will. On Stellar it signs for a day, so that the network knows a repeated bill, and anyone
 * who saw that signature can still send it: a payment that was sent there and not seen paid keeps its room.
 */
const LAPSED = 300_000;
const usd = (n: number) => `$${Number(n.toFixed(2)).toLocaleString("en-US")}`;

export type Bill = { network: NetworkId; to: string; reference: string; amount: number };
export const billId = (b: Bill) => `${b.network}:${b.to}:${b.reference}`;
/** Whether this project already paid that bill, however long ago. */
export const wasPaid = (p: Project, b: Bill) => !!p.paid?.includes(billId(b));
/** The owner says that this bill was paid, or it was: it is not paid again. */
export function markPaid(p: Project, b: Bill) {
  if (!wasPaid(p, b)) (p.paid ??= []).push(billId(b));
}
/** What left in the last 24 hours. A payment without an answer counts until we know. */
export const spent = (p: Project, now: number, by: { key?: string; network?: string }, except?: string) =>
  p.spends
    .filter(
      (s) =>
        now - s.at < DAY &&
        s.bill !== except &&
        (!by.key || s.key === by.key) &&
        (!by.network || s.network === by.network),
    )
    .reduce((n, s) => n + s.amount, 0);

export type No = { status: number; code: string; reason: string };
/**
 * Why this call may not go on, or null. `key` is null for the console. `lately` is how many
 * calls the key started in the last minute, finished or not.
 */
export function refusal(p: Project, key: ApiKey | null, action: Can, now: number, bill?: Bill, lately = 0): No | null {
  const no = (code: string, reason: string, status = 403): No => ({ status, code, reason });
  if (key) {
    if (key.state === "revoked") return no("key_revoked", "This key was revoked", 401);
    if (key.expiresAt && Date.parse(key.expiresAt) <= now) return no("key_expired", "This key has expired", 401);
    if (key.state === "paused") return no("key_paused", "This key is paused");
    if (!key.can.includes(action)) return no("key_not_allowed", `This key may not ${action}`);
    if (Math.max(lately, p.calls.filter((c) => c.key === key.id && now - c.at < 60_000).length) >= key.perMinute)
      return no("key_too_fast", `This key may make ${key.perMinute} calls a minute`, 429);
  }
  if (!bill) return null;
  const net = p.networks[bill.network] ?? NETWORK_OPEN,
    id = billId(bill);
  // Sent, never answered, and too late to ask Stellar: paying it again could be paying it twice.
  if (
    bill.network === "stellar" &&
    !wasPaid(p, bill) &&
    p.spends.some((s) => s.bill === id && s.lostAt !== undefined && now - s.at > FORGETS)
  )
    return no(
      "lost_payment",
      "This bill was sent before and the answer never came. Look for it in the activity. If it was not paid, send it with another reference",
      409,
    );
  if (!net.on) return no("network_off", `Payments to ${bill.network} are off in this project`);
  if (key && !key.networks.includes(bill.network)) return no("key_network", `This key may not pay on ${bill.network}`);
  for (const [who, max] of [
    ["this key", key?.maxPayment],
    [bill.network, net.maxPayment],
  ] as const)
    if (max != null && bill.amount > max)
      return no("over_key_payment", `${usd(bill.amount)} is over the ${usd(max)} that ${who} may pay at once`);
  for (const [who, max, by] of [
    ["this key", key?.daily, { key: key?.id }],
    [bill.network, net.daily, { network: bill.network }],
  ] as const)
    if (max != null && spent(p, now, by, id) + bill.amount > max)
      return no(
        "over_key_day",
        `Only ${usd(Math.max(0, max - spent(p, now, by, id)))} of the ${usd(max)} a day of ${who} is left`,
      );
  return null;
}

/** Counts a payment before it is sent, so two at once cannot both fit in the same room. */
export function hold(p: Project, key: string, bill: Bill, now: number) {
  p.spends = p.spends.filter((s) => now - s.at < DAY || (s.network === "stellar" && s.lostAt !== undefined));
  const id = billId(bill),
    before = p.spends.find((s) => s.bill === id);
  if (!before)
    return void p.spends.push({
      key,
      network: bill.network,
      bill: id,
      amount: bill.amount,
      at: now,
      done: false,
      open: 1,
    });
  before.open = (before.open ?? 0) + 1;
  // The same bill for more, while we do not know if the first one went out: count the larger.
  if (!before.done) before.amount = Math.max(before.amount, bill.amount);
}
/** The numbers of one key on one day. */
const dayOf = (p: Project, at: number, key: string) =>
  ((p.days[new Date(at).toISOString().slice(0, 10)] ??= {})[key] ??= { calls: 0, refused: 0, paid: 0 });
/**
 * How a call ended: it `paid`; the bill was paid `before`; the contract says it is `unpaid`; it was
 * `lost`, sent without an answer; or it was `unsent`. The room comes back only when nothing can
 * still pay the bill: no other call is on it, and a lost one was seen unpaid after what it signed
 * had lapsed. What was paid is added here, once, even when it is a later call that finds out.
 */
export type End = "paid" | "before" | "unpaid" | "lost" | "unsent";
export function settle(p: Project, bill: Bill, end: End, now: number) {
  const id = billId(bill),
    s = p.spends.find((x) => x.bill === id);
  const onStellar = bill.network === "stellar";
  if (onStellar && (end === "paid" || end === "before")) markPaid(p, bill);
  if (!s) return;
  s.open = Math.max(0, (s.open ?? 1) - 1);
  if (s.done) return;
  // Paid before, and none of our calls could have done it: someone else did, and it does not count.
  const ours = end === "paid" || (end === "before" && (s.open > 0 || s.lostAt !== undefined));
  if (ours) {
    s.done = true;
    dayOf(p, s.at, s.key).paid += s.amount;
    return;
  }
  if (end === "lost") s.lostAt = now;
  if (end === "unpaid" && !onStellar && s.lostAt !== undefined && now - s.lostAt > LAPSED) delete s.lostAt;
  if (!s.open && s.lostAt === undefined) p.spends = p.spends.filter((x) => x !== s);
}
export function note(p: Project, call: Call) {
  // Calls over the speed limit only count: listed, they would push out the ones that set it.
  if (call.status !== 429) p.calls = [call, ...p.calls].slice(0, 300);
  const k = dayOf(p, call.at, call.key);
  k.calls++;
  if (call.status >= 400) k.refused++;
  for (const d of Object.keys(p.days).sort().slice(0, -30)) delete p.days[d];
  const key = p.keys.find((x) => x.id === call.key);
  if (key) key.lastUsedAt = new Date(call.at).toISOString();
}

const limit = (what: string, v: unknown): number | null => {
  if (v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e9)
    throw new Error(`${what} must be a number from 0, or null`);
  return v;
};
const some = <T extends string>(what: string, v: unknown, all: readonly T[]): T[] => {
  if (!Array.isArray(v) || v.some((x) => !all.includes(x)))
    throw new Error(`${what} must be a list of ${all.join(", ")}`);
  return all.filter((x) => v.includes(x));
};
export const nameOf = (v: unknown): string => {
  if (typeof v !== "string" || !v.trim() || v.length > 40) throw new Error("name must be a text of 1 to 40 characters");
  return v.trim();
};
/** Reads what a person or a program asked for. Anything unknown is an error, never ignored. */
export function rulesFrom(body: Record<string, unknown>, all: readonly NetworkId[], now: number): Partial<KeyRules> {
  const read: { [K in keyof KeyRules]: (v: unknown) => KeyRules[K] } = {
    name: nameOf,
    can: (v) => some("can", v, CAN),
    networks: (v) => some("networks", v, all),
    maxPayment: (v) => limit("maxPayment", v),
    daily: (v) => limit("daily", v),
    perMinute: (v) => {
      if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 120)
        throw new Error("perMinute must be a whole number from 1 to 120");
      return v as number;
    },
    expiresAt: (v) => {
      if (v === null) return null;
      const at = typeof v === "string" ? Date.parse(v) : NaN;
      if (!(at > now)) throw new Error("expiresAt must be a future date, or null");
      return new Date(at).toISOString();
    },
  };
  return Object.fromEntries(
    Object.entries(body).map(([k, v]) => {
      if (!Object.hasOwn(read, k)) throw new Error(`${k} is not something a key has`);
      return [k, read[k as keyof KeyRules](v)];
    }),
  );
}
export function networkFrom(body: Record<string, unknown>): Partial<NetworkRules> {
  return Object.fromEntries(
    Object.entries(body).map(([k, v]) => {
      if (k === "on") {
        if (typeof v !== "boolean") throw new Error("on must be true or false");
        return [k, v];
      }
      if (k !== "maxPayment" && k !== "daily") throw new Error(`${k} is not something a network has`);
      return [k, limit(k, v)];
    }),
  );
}
/** A new key starts able to look and ask, not to move money. */
export const KEY_DEFAULTS: Omit<KeyRules, "name"> = {
  can: ["read", "check"],
  networks: [],
  maxPayment: null,
  daily: null,
  perMinute: 60,
  expiresAt: null,
};
