/**
 * Starly for developers: a treasury with limits, from any app on Stellar.
 *
 * The same code the agent and the app use, behind a few calls that take names, addresses and
 * dollars. It runs in Node and in the browser and talks to the network directly. The owner's
 * key is never asked for: what only the owner can do comes back unsigned, for their wallet.
 */
import { Contract, Keypair, StrKey, nativeToScVal, type xdr } from "@stellar/stellar-sdk";
import raw from "../../treasury.json" with { type: "json" };
import {
  Refused,
  createTreasury,
  toHex,
  toUnits,
  worstCase,
  type Move,
  type Policy,
  type Rules,
  type TreasuryConfig,
  type TreasuryState,
} from "./core.ts";
import {
  PAY_NETWORKS,
  addressOf,
  createCrosschain,
  networkByDomain,
  networkOf,
  validAddress,
  walletBytes,
  type Arrival,
  type NetworkId,
} from "./crosschain.ts";
import { looksSigned } from "./bill.ts";
import { openDemo, type SetupStep } from "./demo.ts";
import { createPayer } from "./pay.ts";
import { outlook, type Change, type Outlook } from "./risk.ts";
import { REPLACED, billNumber, rulesOf, type Bill, type PayPlan, type VenueKind } from "./rules.ts";

export { Refused, type Arrival, type NetworkId, type Outlook, type Policy, type SetupStep };

const { showcase, ...testnet } = raw;
export const TESTNET = testnet as unknown as TreasuryConfig;
/** A public treasury that anyone can read. */
export const EXAMPLE: string = showcase.id;
export const NETWORK_IDS = PAY_NETWORKS.map((n) => n.id);

/** The request itself is wrong: nothing was asked to the network. */
export class BadRequest extends Error {}

export type Payment = {
  to: string;
  /** In dollars, up to 7 decimals. */
  amount: number;
  /** Your invoice number, in capitals or not. It is what stops the same bill being paid twice. */
  reference: string;
  network?: NetworkId;
  /** For a treasury that only pays signed bills: what the supplier's wallet signed, and until when it is good, in seconds. */
  signature?: string;
  due?: number;
};
export type Check = { allowed: boolean; code: string; reason: string; fee: number };
export type Result =
  | {
      status: "paid";
      tx: string;
      link: string;
      fee: number;
      broughtBack: { from: string; amount: number; tx: string }[];
    }
  | { status: "already_paid" }
  /** `retry` says whether the same request may work later without the owner changing anything. */
  | { status: "not_paid"; code: string; reason: string; retry: boolean };
/** A transaction for the owner to sign in their own wallet. Give it back to `submit`. */
export type Unsigned = { xdr: string; signer: string; networkPassphrase: string };
/** What only the owner can do. */
export type OwnerAction =
  | { do: "approve"; to: string; name: string; network?: NetworkId }
  | { do: "allow"; to: string; allowed: boolean; network?: NetworkId }
  | { do: "limits"; limits: Partial<Policy> }
  | { do: "pause"; paused: boolean }
  /** Another agent takes over, such as the one of your server. The one there was stops at once. */
  | { do: "agent"; to: string }
  | { do: "deposit"; amount: number }
  | { do: "withdraw"; amount: number; to?: string }
  /** Lets the agent use a place, or stops it from putting more there. What is already in stays. */
  | { do: "place"; place: string; allowed: boolean }
  /** Any Blend pool or DeFindex vault that holds the treasury's dollar. */
  | { do: "add_place"; kind: VenueKind; address: string; name: string }
  /** Back to the treasury. Without an amount, all that can come back now. */
  | { do: "bring_back"; place: string; amount?: number };

const LATER = ["paused", "switched_off", "cannot_receive", "fee", "cap_used", "short", "no_price", "low_price"];
const label = (what: string, s: unknown): string => {
  if (typeof s !== "string" || !s.trim() || new TextEncoder().encode(s).length > 64)
    throw new BadRequest(`${what} must be a text of 1 to 64 bytes`);
  return s;
};
const dollars = (n: unknown): number => {
  if (
    typeof n !== "number" ||
    !Number.isFinite(n) ||
    n <= 0 ||
    n > 1e9 ||
    Math.abs(n * 1e7 - Math.round(n * 1e7)) > 1e-2
  )
    throw new BadRequest("amount must be a number of dollars above 0, with up to 7 decimals");
  return n;
};
function place(p: { to: unknown; network?: unknown }) {
  const net = PAY_NETWORKS.find((n) => n.id === (p.network ?? "stellar"));
  if (!net) throw new BadRequest(`network must be one of ${NETWORK_IDS.join(", ")}`);
  if (typeof p.to !== "string" || !validAddress(net, p.to))
    throw new BadRequest(`"to" is not an address on ${net.name}`);
  return { net, to: p.to, key: { domain: net.domain, wallet: toHex(walletBytes(net, p.to)) } };
}
export function billOf(p: Payment): Bill {
  const { net, key } = place(p),
    amount = dollars(p.amount);
  if (net.kind !== "stellar" && Math.abs(amount * 1e6 - Math.round(amount * 1e6)) > 1e-3)
    throw new BadRequest(`${net.name} takes up to 6 decimals`);
  const reference = label("reference", typeof p.reference === "string" ? billNumber(p.reference) : p.reference);
  if (p.signature === undefined && p.due === undefined) return { ...key, amount, reference };
  if (typeof p.signature !== "string" || !looksSigned(net, p.signature) || !Number.isSafeInteger(p.due))
    throw new BadRequest(`A signed bill needs its signature, as it is made on ${net.name}, and due, in seconds`);
  return { ...key, amount, reference, signature: p.signature, due: p.due! };
}
const LIMITS = ["cap", "periodSeconds", "minIdle", "maxPayment", "maxFee", "minPrice"];
/** A misspelt limit must not pass in silence: the owner would sign believing it is there. */
function limitsOf(l: unknown): Partial<Policy> {
  if (!l || typeof l !== "object" || !Object.keys(l).length)
    throw new BadRequest(`limits needs at least one of ${LIMITS.join(", ")}`);
  for (const [k, v] of Object.entries(l)) {
    if (!LIMITS.includes(k)) throw new BadRequest(`${k} is not a limit. Use ${LIMITS.join(", ")}`);
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < 0 ||
      v > 1e9 ||
      (k === "periodSeconds" && !Number.isInteger(v))
    )
      throw new BadRequest(`${k} must be a number from 0`);
  }
  return l;
}
/** Yes or no, never missing: "pause" without a value must not mean "carry on". */
const flag = (what: string, v: unknown): boolean => {
  if (typeof v !== "boolean") throw new BadRequest(`${what} must be true or false`);
  return v;
};
/** How the contract calls a place: up to 32 letters, numbers and _. */
const placeId = (name: unknown) =>
  typeof name === "string"
    ? name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32)
    : "";
const ACTIONS: { [K in OwnerAction["do"]]: (a: Extract<OwnerAction, { do: K }>) => unknown } = {
  approve: (a) => [place(a), label("name", a.name)],
  allow: (a) => [place(a), flag("allowed", a.allowed)],
  limits: (a) => limitsOf(a.limits),
  pause: (a) => flag("paused", a.paused),
  agent: (a) => {
    if (typeof a.to !== "string" || !StrKey.isValidEd25519PublicKey(a.to))
      throw new BadRequest("to must be the public address of the new agent (G...)");
  },
  deposit: (a) => dollars(a.amount),
  withdraw: (a) => [dollars(a.amount), a.to !== undefined && place({ to: a.to })],
  place: (a) => [label("place", a.place), flag("allowed", a.allowed)],
  add_place: (a) => {
    if (a.kind !== "Blend" && a.kind !== "Defindex") throw new BadRequest('kind must be "Blend" or "Defindex"');
    if (!placeId(a.name)) throw new BadRequest("name needs at least one letter or number");
    return treasuryId(a.address);
  },
  bring_back: (a) => [label("place", a.place), a.amount !== undefined && dollars(a.amount)],
};
export function checkAction(a: OwnerAction) {
  if (!a || !Object.hasOwn(ACTIONS, a.do))
    throw new BadRequest(`"do" must be one of ${Object.keys(ACTIONS).join(", ")}`);
  (ACTIONS[a.do] as (a: OwnerAction) => unknown)(a);
}
const treasuryId = (id: unknown): string => {
  if (typeof id !== "string" || !StrKey.isValidContract(id))
    throw new BadRequest("That is not the address of a contract (C...)");
  return id;
};
function signer(secret: unknown): Keypair {
  if (typeof secret !== "string" || !StrKey.isValidEd25519SecretSeed(secret))
    throw new BadRequest("This needs the agent's key: treasury(id, { agent: secret })");
  return Keypair.fromSecret(secret);
}

/** Money that has to come back first does not make a payment less allowed. */
export const checkOf = (plan: PayPlan, fee: number): Check =>
  plan.do === "wait"
    ? { allowed: false, code: plan.code, reason: plan.reason, fee }
    : { allowed: true, code: plan.do === "recall" ? "brings_back_first" : "ok", reason: plan.reason, fee };

/** The treasury as a developer wants it: named networks, plain numbers, nothing to decode. */
export function viewOf(s: TreasuryState) {
  const w = worstCase(s);
  return {
    id: s.id,
    owner: s.owner,
    agent: s.agent,
    paused: s.paused,
    /** The agent only pays bills that the supplier signed, so its key alone takes out nothing. */
    signedOnly: !!s.gate,
    balance: { total: s.total, ready: s.idle, working: s.total - s.idle, earned: s.earned },
    limits: { ...rulesOf(s), used: s.used, left: s.left, resetsAt: new Date(s.periodEndsAt).toISOString() },
    recipients: s.payees.map((p) => ({
      network: networkByDomain(p.domain)?.id ?? `domain ${p.domain}`,
      to: addressOf(p),
      name: p.name,
      allowed: p.allowed,
    })),
    places: s.venues.map((v) => ({
      id: v.id,
      name: v.name,
      kind: v.kind,
      address: v.address,
      allowed: v.allowed,
      amount: v.value,
      yearlyRate: v.rate && Math.round(v.rate.aprPct * 100) / 100,
      /** What that place could give back now to everyone in it, and the share it has lent out. */
      available: v.rate && v.rate.available,
      lentOut: v.rate && Math.round(v.rate.utilizationPct * 10) / 10,
    })),
    dollar: s.price && { usd: s.price.usd, at: new Date(s.price.at).toISOString() },
    ifAgentKeyIsStolen: { toStrangers: 0, toRecipientsNow: w.out, toRecipientsAfterReset: w.next },
  };
}
export type View = ReturnType<typeof viewOf>;
export type Activity = Omit<Move, "domain" | "wallet"> & { network?: string; to?: string };
const activityOf = ({ domain, wallet, ...m }: Move): Activity => ({
  ...m,
  ...(domain !== undefined && wallet && { network: networkByDomain(domain)?.id, to: addressOf({ domain, wallet }) }),
});

export function createStarly(config: Partial<TreasuryConfig> = {}) {
  const t = createTreasury({ ...TESTNET, ...config }),
    x = createCrosschain(t),
    payer = createPayer(t, x);

  function treasury(address: string, keys: { agent?: string } = {}) {
    const id = treasuryId(address);
    /** One at a time: two payments signed by the same account at once would get in each other's way. */
    let last: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
      const mine = last.then(job, job);
      last = mine.catch(() => {});
      return mine;
    };

    return {
      id,
      /** Balance, limits, who it can pay and where the money works. */
      state: async (): Promise<View> => viewOf(await t.state(id)),
      /** Risk and yield now, or with other limits: nothing changes until the owner signs. */
      risk: async (change: Change = {}): Promise<Outlook> =>
        outlook(viewOf(await t.state(id)), Object.keys(change).length ? limitsOf(change) : {}),
      /** Would the rules let this payment out right now? Sends nothing and needs no key. With one, it also says if that agent was replaced. */
      async check(p: Payment): Promise<Check> {
        const b = billOf(p);
        const [s, fee, paid] = await Promise.all([t.state(id), payer.feeFor(b), payer.isPaid(id, b)]);
        if (paid) return { allowed: false, code: "already_paid", reason: `Bill ${b.reference} is already paid`, fee };
        return checkOf(
          keys.agent && signer(keys.agent).publicKey() !== s.agent ? REPLACED : await payer.planOf(s, b, fee),
          fee,
        );
      },
      /**
       * Pays, bringing back from yield only what is missing. Safe to repeat with the same
       * reference: the contract refuses it (on Stellar, for about a day).
       */
      pay: async (p: Payment): Promise<Result> => {
        const b = billOf(p),
          agent = signer(keys.agent);
        return inTurn(async () => {
          const broughtBack: { from: string; amount: number; tx: string }[] = [];
          const r = await payer
            .settle(agent, id, b, (plan, hash) => {
              if (plan.do === "recall" && hash) broughtBack.push({ from: plan.venue, amount: plan.amount, tx: hash });
            })
            // It was paid between our look and our order.
            .catch((e) => {
              if (e instanceof Refused && e.code === "AlreadyPaid") return null;
              throw e;
            });
          if (!r) return { status: "already_paid" };
          if (r.plan.do === "pay" && r.hash)
            return { status: "paid", tx: r.hash, link: t.link(r.hash), fee: r.plan.fee, broughtBack };
          if (r.done) return { status: "already_paid" };
          return {
            status: "not_paid",
            code: r.plan.code,
            reason: r.plan.reason,
            retry: r.plan.do !== "wait" || LATER.includes(r.plan.code),
          };
        });
      },
      isPaid: (p: Pick<Payment, "to" | "reference" | "network">): Promise<boolean> =>
        payer.isPaid(id, billOf({ ...p, amount: 1 })),
      /** The agent looks once and makes at most one move to put idle money to work. `hold` stays ready. */
      review: async (hold = 0) => {
        const agent = signer(keys.agent);
        if (typeof hold !== "number" || !Number.isFinite(hold) || hold < 0)
          throw new BadRequest("hold must be a number of dollars from 0");
        const { plan, hash } = await inTurn(() => t.step(agent, id, hold));
        return { ...plan, ...(hash && { tx: hash, link: t.link(hash) }) };
      },
      /** What happened, newest first, with who was paid and why. The network keeps about a week. */
      activity: async (): Promise<Activity[]> => (await t.history(id)).map(activityOf),
      /** Something only the owner can do, ready for their wallet to sign. */
      async prepare(a: OwnerAction): Promise<Unsigned> {
        checkAction(a);
        const { owner } = (await t.read(id, "state")) as { owner: string };
        const call = (method: string, ...args: xdr.ScVal[]) => new Contract(id).call(method, ...args);
        const amount = (n: number) => nativeToScVal(toUnits(n), { type: "i128" }),
          address = (to: string) => nativeToScVal(to, { type: "address" }),
          symbol = (s: string) => nativeToScVal(s, { type: "symbol" });
        const op = async () => {
          switch (a.do) {
            case "approve":
              return call("approve_payee", ...payer.payeeArgs(place(a).net, a.to, a.name));
            case "allow":
              return call("set_payee", ...payer.to(place(a).key), nativeToScVal(a.allowed));
            case "limits":
              return call("set_policy", t.policyVal({ ...rulesOf(await t.state(id)), ...a.limits } as Rules));
            case "pause":
              return call("set_paused", nativeToScVal(a.paused));
            case "agent":
              if (a.to === owner) throw new BadRequest("The owner and the agent must be two different accounts");
              // The lock lives where the agent goes, so naming another one would take it off in silence.
              if ((await t.state(id)).gate)
                throw new BadRequest("This treasury only pays signed bills. Turn that off in its rules first");
              return call("set_agent", address(a.to));
            case "deposit":
              return call("deposit", address(owner), amount(a.amount));
            case "withdraw":
              return call("withdraw", address(a.to ?? owner), amount(a.amount));
            case "place":
            case "bring_back": {
              const v = (await t.state(id)).venues.find((x) => x.id === a.place);
              if (!v) throw new BadRequest(`There is no place called ${a.place}`);
              if (a.do === "place") return call("set_venue", symbol(v.id), t.venueVal({ ...v, allowed: a.allowed }));
              const most = Math.min(v.value, v.rate?.available ?? v.value);
              if (most <= 0) throw new BadRequest(`Nothing can come back from ${v.name} right now`);
              return call(
                "owner_recall",
                symbol(v.id),
                amount(Math.min(a.amount ?? most, most)),
                nativeToScVal("Owner brings it back"),
              );
            }
            case "add_place": {
              const { venues } = await t.state(id);
              if (venues.some((x) => x.address === a.address || x.id === placeId(a.name)))
                throw new BadRequest("There is already a place with that name or address");
              if (!(await t.holdsDollars(a.kind, a.address)))
                throw new BadRequest("That contract is not a place for the treasury's dollar");
              return call(
                "set_venue",
                symbol(placeId(a.name)),
                t.venueVal({ kind: a.kind, address: a.address, allowed: true }),
              );
            }
          }
        };
        return t.unsigned(owner, await op());
      },
    };
  }

  return {
    treasury,
    /** Sends what the owner's wallet signed. Nothing but the signed transaction is needed. */
    submit: async (signedXdr: string) => {
      const { hash } = await t.submitSigned(signedXdr);
      return { tx: hash, link: t.link(hash) };
    },
    /** A new treasury whose owner is `owner`. The agent's account pays for the setup. */
    create: async (o: { owner: string; agent: string; limits?: Partial<Policy> }) => {
      if (!StrKey.isValidEd25519PublicKey(o.owner)) throw new BadRequest("owner must be a Stellar account (G...)");
      const agent = signer(o.agent);
      if (agent.publicKey() === o.owner) throw new BadRequest("The owner and the agent must be two different accounts");
      const r = await t.deploy(agent, o.owner, agent.publicKey(), {
        ...t.cfg.policy,
        ...(o.limits && limitsOf(o.limits)),
      });
      return { id: r.id, tx: r.hash, link: t.link(r.hash) };
    },
    /** Testnet: keys, 500 test dollars and a supplier, in about half a minute. */
    openDemo: (done?: (s: SetupStep) => void, limits?: Partial<Policy>) => openDemo(t, payer, done, limits),
    /** How far a payment to another network got. `tx` is the one `pay` returned. */
    arrival: async (tx: string, network?: NetworkId): Promise<Arrival & { link?: string }> => {
      const a = await x.arrival(tx);
      return { ...a, ...(a.tx && network && { link: networkOf(network).tx(a.tx) }) };
    },
  };
}
export type Starly = ReturnType<typeof createStarly>;
