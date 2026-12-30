/**
 * What the page needs before any treasury is open: the saved demo, links and starting rules.
 * It stays free of the Stellar SDK, which is large and loads only when it is used (session.ts).
 */
import type { TreasuryConfig } from "../../../agent/src/treasury/core";
import type { NetworkId } from "../../../agent/src/treasury/crosschain";
import type { Bill } from "../../../agent/src/treasury/pay";
import type { Trip } from "../../../agent/src/treasury/trip";
import raw from "../../../agent/treasury.json";

/** Your own server is showing this page (npm run api), not the public site. */
export const onServer = !!document.querySelector('meta[name="starly-server"]');
/** A file of `public/`, wherever the page is served from. */
export const file = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export type Refusal = { rule: string; at: string; tx: string };
export type Showcase = { id: string; fromLedger: number; refusals: Refusal[]; transfers?: Transfer[] };
const { showcase: sc, ...config } = raw as unknown as TreasuryConfig & { showcase: Showcase | null };
export const showcase = sc;
export const cfg: TreasuryConfig = config;
/** Which note explains a place. The first treasuries have the DeFindex vault that lends through Blend v2. */
export const noteOf = (v: { id: string; address: string }) =>
  cfg.vaults[v.address] === "blend_v2" ? "defindex_old" : v.id;

/**
 * Money on its way to another network. Saved at every stage, so a failure or a closed tab
 * never loses track of it and trying again never sends it twice.
 */
export type Transfer = Trip & {
  net: NetworkId;
  to: string;
  amount: number;
  fee: number;
  /** The arrival on the other network. */
  landed?: string;
  seconds?: number;
  /** It stopped and was finished later, so how long it took says nothing. */
  resumed?: boolean;
  /** Set when the agent paid it: who, and the invoice. */
  agent?: { name: string; reference: string };
  /** Set when the owner paid a bill the agent could not. */
  bill?: { name: string; reference: string };
};
/**
 * A bill the agent has not paid yet, and why. `sent` is written before the owner's payment
 * goes out, so a late answer or a closed tab never ends in paying it twice.
 */
export type Waiting = Bill & { why?: string; sent?: { tx: string; at: number } };
/** `owner` is the key of a demo, which is born and dies here, or the address of someone who signs in. */
export type Demo = {
  id: string;
  owner: string;
  agent: string;
  fromLedger: number;
  started: boolean;
  returned?: boolean;
  /** The proof that a made-up bill was refused with the lock of signed bills on. */
  faked?: string;
  refusals: Refusal[];
  transfers?: Transfer[];
  bills?: Waiting[];
  /** The name that its suppliers read when they are asked for a signed bill. */
  company?: string;
};
const KEY = "starly_demo";
const OLD_KEY = "confluence_demo_treasury"; // demos opened before the product was renamed
export const demoStore = {
  get(): Demo | null {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? "null");
      return d?.id && d.owner && d.agent ? d : null;
    } catch {
      return null;
    }
  },
  set(d: Demo | null) {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
  },
};

/**
 * Every treasury opened in this browser. One is active, the one the app shows; the rest wait
 * here with their keys. The full list is written before the active one changes, so a closed
 * tab in between can repeat a treasury but never lose one.
 */
const REST = "starly_projects";
export const projects = {
  all(): Demo[] {
    let rest: Demo[] = [];
    try {
      rest = JSON.parse(localStorage.getItem(REST) ?? "[]");
    } catch {
      /* nothing readable */
    }
    const active = demoStore.get();
    return [...(active ? [active] : []), ...rest.filter((d) => d?.id && d.owner && d.agent && d.id !== active?.id)];
  },
  /** Makes one active. A new one is added. */
  use(d: Demo) {
    const others = projects.all().filter((x) => x.id !== d.id);
    localStorage.setItem(REST, JSON.stringify([d, ...others]));
    demoStore.set(d);
    localStorage.setItem(REST, JSON.stringify(others));
  },
  /** Whoever signs out leaves nothing here. Their email opens the same treasuries again. */
  forget(owner: string) {
    const rest = projects.all().filter((x) => x.owner !== owner);
    if (demoStore.get()?.owner === owner) demoStore.set(null);
    localStorage.setItem(REST, JSON.stringify(rest));
  },
};

/** A mistyped address must not open: checks the version byte and the checksum at the end. */
export function isContract(id: string) {
  if (!/^C[A-Z2-7]{55}$/.test(id)) return false;
  const bytes: number[] = [];
  let bits = 0,
    n = 0;
  for (const ch of id) {
    bits = (bits << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch);
    n += 5;
    if (n >= 8) {
      n -= 8;
      bytes.push((bits >> n) & 255);
      bits &= (1 << n) - 1;
    }
  }
  let crc = 0;
  for (const x of bytes.slice(0, 33)) {
    crc ^= x << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return bytes[0] === 16 && (bytes[33] | (bytes[34] << 8)) === crc;
}

/** A read-only link: anyone can open the treasury, nobody can move it. */
export const shareLink = (id: string, fromLedger: number) =>
  `${location.origin}${location.pathname}#t=${id}.${fromLedger}`;
export function sharedFrom(hash: string): Showcase | null {
  const m = hash.match(/^#t=(C[A-Z2-7]{55})\.(\d{1,10})$/);
  if (!m || !isContract(m[1])) return null;
  return sc?.id === m[1] ? sc : { id: m[1], fromLedger: Number(m[2]), refusals: [] };
}

/** What every demo starts with; the dispenser hands out this amount. */
export const DEMO_CASH = 500;
export type Rules = { cap: number; minIdle: number };

export type { SetupStep } from "../../../agent/src/treasury/demo";
