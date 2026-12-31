/**
 * Starly: everything the agent and the app share.
 *
 * Runs in Node and in the browser with the Stellar SDK as its only dependency and no
 * backend of ours: it reads the network and signs with the keys it is given.
 */
import { Contract, Keypair, StrKey, scValToNative, xdr, type rpc } from "@stellar/stellar-sdk";
import type { TreasuryConfig } from "./config.ts";
import { DESK, createDesk } from "./desk.ts";
import { createDirect } from "./direct.ts";
import { again, createNetwork, type Noted, type Signer } from "./network.ts";
import { createOpening } from "./opening.ts";
import { createPeople } from "./people.ts";
import {
  REPLACED,
  billNumber,
  decide,
  type Bill,
  type Payee,
  type Plan,
  type Rate,
  type Rules,
  type TreasuryState,
  type VenueInfo,
  type VenueKind,
} from "./rules.ts";
import { UNIT, addr, fromUnits, i128, policyVal, str, sym, toHex, toUnits, venueVal } from "./values.ts";

export * from "./rules.ts";
export * from "./network.ts";
export type { TreasuryConfig } from "./config.ts";
export { signedBy } from "./direct.ts";
export {
  approveLink,
  orderIn,
  readOrder,
  isShut,
  twoToMove,
  whoStays,
  withSecond,
  type Half,
  type People,
  type Reading,
} from "./people.ts";
export { UNIT, fromHex, fromUnits, toHex, toUnits } from "./values.ts";

export type Move = {
  kind:
    | "deposited"
    | "withdrawn"
    | "allocated"
    | "recalled"
    | "collected"
    | "paid"
    | "payee_set"
    | "policy_set"
    | "venue_set"
    | "paused_set"
    | "agent_set";
  at: string;
  tx: string;
  venue?: string;
  amount?: number;
  reason?: string;
  paused?: boolean;
  allowed?: boolean;
  cap?: number;
  minIdle?: number;
  domain?: number;
  wallet?: string;
  /** Whose dollars were put in. */
  from?: string;
  name?: string;
  reference?: string;
  maxFee?: number;
  maxPayment?: number;
  /** Who gives the orders from then on: a key, or a contract such as the one of signed bills. */
  agent?: string;
};
/** How far back we read the record, in ledgers. Public nodes keep 120,960, seven days, and drop the oldest as we ask. */
const KEPT = 118_000;
/** Blend's published interest model applied to a reserve. */
export function blendRate(reserve: any, bstopRate: number, status: number): Rate {
  const c = reserve.config;
  const d = reserve.data;
  const n = (v: any) => Number(v);
  const supplied = (n(d.b_supply) * n(d.b_rate)) / 1e12 / UNIT;
  const borrowed = (n(d.d_supply) * n(d.d_rate)) / 1e12 / UNIT;
  const u = supplied ? borrowed / supplied : 0;
  const target = n(c.util) / UNIT;
  const [r0, r1, r2, r3] = [c.r_base, c.r_one, c.r_two, c.r_three].map((v) => n(v) / UNIT);
  const mod = n(d.ir_mod) / UNIT;
  let borrow: number;
  if (u <= target) borrow = mod * (r0 + (r1 * u) / target);
  else if (u <= 0.95) borrow = mod * (r0 + r1 + (r2 * (u - target)) / (0.95 - target));
  else borrow = mod * (r0 + r1 + r2) + (r3 * (u - 0.95)) / 0.05;
  return {
    aprPct: borrow * u * (1 - bstopRate / UNIT) * 100,
    utilizationPct: u * 100,
    available: Math.max(0, supplied - borrowed),
    open: status <= 3 && c.enabled, // Blend: 0-1 active, 2-3 on ice (still takes supply), 4+ frozen
  };
}

export function createTreasury(cfg: TreasuryConfig) {
  const net = createNetwork(cfg),
    { read, call, sendNoted, attempt } = net,
    server: rpc.Server = net.server; // named here because the types of the SDK are written from this file

  // ------------------------------------------------------------------ reads

  async function rate(v: VenueInfo): Promise<Rate | null> {
    try {
      if (v.kind === "Blend") {
        const [reserve, c] = await Promise.all([
          read(v.address, "get_reserve", addr(cfg.asset.contract)),
          read(v.address, "get_config"),
        ]);
        return blendRate(reserve, Number(c.bstop_rate), Number(c.status));
      }
      // DeFindex: what the vault earns is what its Blend strategy earns, on the share it has invested.
      // We only know that strategy for the vaults in treasury.json. For any other, the rate is unknown.
      const under = cfg.venues.find((x) => x.id === cfg.vaults[v.address]);
      if (!under) return null;
      const [funds] = await read(v.address, "fetch_total_managed_funds");
      const total = fromUnits(funds.total_amount);
      const invested = fromUnits(funds.invested_amount);
      const base = invested > 0 ? await rate(under) : null;
      const share = total ? invested / total : 0;
      return {
        aprPct: (base?.aprPct ?? 0) * share,
        utilizationPct: share * (base?.utilizationPct ?? 0),
        available: total - invested + Math.min(invested, base?.available ?? 0),
        open: true,
      };
    } catch {
      return null;
    }
  }

  /** Whether a place lends or invests the treasury's dollar. Anything else would be refused, or worse. */
  async function holdsDollars(kind: VenueKind, address: string): Promise<boolean> {
    try {
      if (kind === "Blend") return !!(await read(address, "get_reserve", addr(cfg.asset.contract)));
      const funds = await read(address, "fetch_total_managed_funds");
      return funds.length === 1 && String(funds[0].asset) === cfg.asset.contract;
    } catch {
      return false;
    }
  }

  const usdcPrice = xdr.ScVal.scvVec([sym("Other"), sym("USDC")]);
  /** What a dollar is worth, and when that was published. */
  const priceOf = (oracle: string) =>
    Promise.all([read(oracle, "lastprice", usdcPrice), read(oracle, "decimals")]).then(
      ([p, d]) => (p ? { usd: Number(p.price) / 10 ** Number(d), at: Number(p.timestamp) * 1000 } : null),
      () => null,
    );

  /**
   * What a contract was made with, if it runs that code of ours and serves this treasury. The
   * network says it, and neither can change.
   */
  const made = new Map<string, { code: string; with: Map<string, any> }>();
  async function ours(contract: string, code: string, id: string): Promise<Map<string, any> | null> {
    if (!StrKey.isValidContract(contract)) return null;
    if (!made.has(contract)) {
      const { entries } = await again(() => server.getLedgerEntries(new Contract(contract).getFootprint())),
        found = (entries[0]?.val as any)?.contractData.val.instance;
      // One made a second ago may not be in every node yet, so its absence is not remembered.
      if (!found?.executable.wasmHash) return null;
      made.set(contract, {
        code: toHex(found.executable.wasmHash.value),
        with: new Map((found.storage ?? []).map((e: any) => [String(scValToNative(e.key)), scValToNative(e.val)])),
      });
    }
    const it = made.get(contract)!;
    return it.code === code && it.with.get("Treasury") === id ? it.with : null;
  }
  /** If a treasury's agent is our bill gate, the key that the gate listens to. */
  const behindGate = async (agent: string, id: string): Promise<string | null> =>
    (await ours(agent, cfg.billGate, id))?.get("Agent") ?? null;
  /** The desk of signed bills, if the owner put one among its places. */
  type Places = Record<string, { kind: [VenueKind]; address: string; allowed: boolean }>;
  async function deskIn(places: Places, id: string): Promise<{ address: string; on: boolean } | null> {
    const v = places[DESK];
    return v && (await ours(v.address, cfg.billDesk, id)) ? { address: v.address, on: v.allowed } : null;
  }
  /** Whether that is one of our desks, made for this treasury. */
  const isDesk = async (address: string, id: string) => !!(await ours(address, cfg.billDesk, id));
  const deskOf = async (id: string) => deskIn((await read(id, "state")).venues, id);
  async function state(id: string): Promise<TreasuryState> {
    const s = await read(id, "state");
    const { ...onchain } = s.venues as Places;
    // The desk is not a place to earn: it has its own line, and what it holds and paid is counted apart.
    const at = await deskIn(onchain, id);
    if (at) delete onchain[DESK];
    // Places in the contract first, then known ones the owner never allowed.
    const list: VenueInfo[] = [
      ...Object.entries(onchain).map(([vid, v]) => {
        const known = cfg.venues.find((x) => x.address === v.address);
        const name = known?.name ?? (v.address in cfg.vaults ? "DeFindex" : vid);
        return { id: vid, name, kind: v.kind[0], address: v.address, allowed: v.allowed };
      }),
      ...cfg.venues
        .filter((v) => !(v.id in onchain) && !Object.values(onchain).some((o) => o.address === v.address))
        .map((v) => ({ ...v, allowed: false })),
    ];
    const venues = await Promise.all(
      list.map(async (v) => {
        const [value, r] = await Promise.all([v.id in onchain ? read(id, "venue_value", sym(v.id)) : 0n, rate(v)]);
        return { ...v, value: fromUnits(value), rate: r };
      }),
    );
    const pays = !!s.cctp;
    const [price, behind, waiting, paid] = await Promise.all([
      pays ? priceOf(s.oracle) : null,
      behindGate(s.agent, id),
      at ? read(at.address, "balance", addr(id)).then(fromUnits) : 0,
      at ? read(at.address, "paid").then(fromUnits) : 0,
    ]);
    const idle = fromUnits(s.idle);
    const total = idle + waiting + venues.reduce((a, v) => a + v.value, 0);
    const cap = fromUnits(s.policy.cap);
    const used = fromUnits(s.window.used);
    return {
      id,
      owner: s.owner,
      agent: behind ?? s.agent,
      ...(behind && { gate: s.agent as string }),
      ...(at && { desk: { ...at, waiting } }),
      cap,
      used,
      left: Math.max(0, cap - used),
      periodSeconds: Number(s.policy.period),
      periodEndsAt: (Number(s.window.start) + Number(s.policy.period)) * 1000,
      minIdle: fromUnits(s.policy.min_idle),
      pays,
      maxPayment: fromUnits(s.policy.max_payment ?? 0),
      maxFee: fromUnits(s.policy.max_fee ?? 0),
      minPrice: fromUnits(s.policy.min_price ?? 0),
      price,
      payees: (s.payees ?? []).map((p: any): Payee => ({
        domain: p.domain,
        wallet: toHex(p.wallet),
        name: String(p.name),
        allowed: p.allowed,
      })),
      paused: s.paused,
      idle,
      principal: fromUnits(s.principal),
      total,
      earned: total + paid - fromUnits(s.principal),
      venues,
    };
  }

  /** Whether the network still keeps the whole record of a treasury opened at that ledger. */
  const keepsAll = async (fromLedger: number): Promise<boolean> =>
    fromLedger >= (await again(() => server.getLatestLedger())).sequence - KEPT;

  /** The treasury's own record, newest first. The network keeps about a week of it. */
  async function history(id: string, fromLedger?: number): Promise<Move[]> {
    const [{ sequence }, desk] = await Promise.all([again(() => server.getLatestLedger()), deskOf(id)]);
    const start = Math.max(fromLedger ?? 0, sequence - KEPT, 1);
    const starts: number[] = [];
    for (let l = start; l <= sequence; l += 10_000) starts.push(l);
    // What it pays on Stellar is recorded by the dollar itself, not by the treasury (see payDirect).
    const out = [sym("transfer").toXDR("base64"), addr(id).toXDR("base64"), "*", "*"];
    const filters = [
      { type: "contract", contractIds: [id] },
      { type: "contract", contractIds: [cfg.asset.contract], topics: [out] },
      // And what it pays with a signed bill there, by its desk.
      ...(desk ? [{ type: "contract", contractIds: [desk.address] }] : []),
    ];
    const pages = await Promise.all(
      starts.map((l) =>
        server
          .getEvents({ startLedger: l, endLedger: Math.min(l + 10_000, sequence + 1), filters, limit: 1000 } as any)
          .then(
            (r) => r.events,
            () => [],
          ),
      ),
    );
    const seen = new Set<string>();
    const all = pages.flat().filter((e) => !seen.has(e.id) && !!seen.add(e.id));
    const own = new Set(all.filter((e) => String(e.contractId) === id).map((e) => e.txHash));
    return all
      .filter((e) => String(e.contractId) !== cfg.asset.contract || !own.has(e.txHash))
      .map((e): Move => {
        if (String(e.contractId) === desk?.address) {
          const v = scValToNative(e.value);
          return {
            kind: "paid",
            at: e.ledgerClosedAt,
            tx: e.txHash,
            amount: fromUnits(v.amount),
            domain: 27,
            wallet: toHex(StrKey.decodeEd25519PublicKey(String(scValToNative(e.topic[1])))),
            reference: String(v.number),
            maxFee: 0,
          };
        }
        if (String(e.contractId) !== id) {
          const [, , to] = e.topic.map((t) => scValToNative(t));
          const v = scValToNative(e.value);
          return {
            kind: "paid",
            at: e.ledgerClosedAt,
            tx: e.txHash,
            amount: fromUnits(v?.amount ?? v),
            domain: 27,
            wallet: toHex(StrKey.decodeEd25519PublicKey(to)),
            maxFee: 0,
          };
        }
        const [kind, topic, second] = e.topic.map((t) => scValToNative(t));
        const abroad = kind === "paid" || kind === "payee_set";
        const v = scValToNative(e.value) ?? {};
        return {
          kind,
          at: e.ledgerClosedAt,
          tx: e.txHash,
          venue: ["allocated", "recalled", "venue_set"].includes(kind) ? topic : undefined,
          amount: v.amount === undefined ? undefined : fromUnits(v.amount),
          reason: v.reason,
          paused: v.paused,
          allowed: v.allowed,
          cap: v.cap === undefined ? undefined : fromUnits(v.cap),
          minIdle: v.min_idle === undefined ? undefined : fromUnits(v.min_idle),
          maxPayment: v.max_payment === undefined ? undefined : fromUnits(v.max_payment),
          maxFee: v.max_fee === undefined ? undefined : fromUnits(v.max_fee),
          domain: abroad ? topic : undefined,
          wallet: abroad ? toHex(second) : undefined,
          name: v.name,
          reference: v.reference,
          agent: kind === "agent_set" ? String(v.agent ?? topic) : undefined,
          from: kind === "deposited" ? String(topic) : undefined,
        };
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  /** The payment of that bill, in the treasury's own record: for when the answer to it was lost. `known` are of others. */
  async function paymentOf(id: string, b: Bill, fromLedger?: number, known: string[] = []): Promise<Move | null> {
    const all = await history(id, fromLedger);
    return (
      all.find(
        (m) =>
          m.kind === "paid" &&
          !known.includes(m.tx) &&
          m.domain === b.domain &&
          m.wallet === b.wallet &&
          m.amount === b.amount &&
          // On Stellar the dollar records the transfer, without the bill's number.
          (m.reference === undefined || billNumber(m.reference) === billNumber(b.reference)),
      ) ?? null
    );
  }

  // ----------------------------------------------------------------- writes

  const agentMove = (agent: Keypair, id: string, p: Exclude<Plan, { do: "wait" }>) =>
    call(agent, id, p.do, sym(p.venue), i128(toUnits(p.amount)), str(p.reason.slice(0, 200)));
  const deposit = (owner: Signer, id: string, amount: number) =>
    call(owner, id, "deposit", addr(owner.publicKey()), i128(toUnits(amount)));
  const withdraw = (owner: Signer, id: string, to: string, amount: number, signed?: Noted) =>
    sendNoted(owner, [new Contract(id).call("withdraw", addr(to), i128(toUnits(amount)))], signed);
  const setPaused = (owner: Signer, id: string, paused: boolean) =>
    call(owner, id, "set_paused", xdr.ScVal.scvBool(paused));
  const setAgent = (owner: Signer, id: string, agent: string) => call(owner, id, "set_agent", addr(agent));
  const setPolicy = (owner: Signer, id: string, p: Rules) => call(owner, id, "set_policy", policyVal(p));
  const setVenue = (owner: Signer, id: string, v: VenueInfo, allowed: boolean) =>
    call(owner, id, "set_venue", sym(v.id), venueVal({ ...v, allowed }));
  const ownerRecall = (owner: Signer, id: string, venue: string, amount: number, reason: string) =>
    call(owner, id, "owner_recall", sym(venue), i128(toUnits(amount)), str(reason));

  /** The agent reviews the treasury once and makes at most one move, through its gate if there is one. */
  async function step(agent: Keypair, id: string, hold = 0): Promise<{ plan: Plan; hash?: string }> {
    const s = await state(id),
      plan = s.agent === agent.publicKey() ? decide(s, hold) : REPLACED;
    return plan.do === "wait" ? { plan } : { plan, hash: (await agentMove(agent, s.gate ?? id, plan)).hash };
  }

  const readsPrice = (oracle: string) => new Contract(oracle).call("lastprice", usdcPrice);

  const attemptAllocate = (agent: Keypair, id: string, venue: string, amount: number) =>
    attempt(agent, id, "allocate", [sym(venue), i128(toUnits(amount)), str("Attempt outside the rules")]);
  const attemptTake = (agent: Keypair, id: string, amount: number) =>
    attempt(agent, id, "withdraw", [addr(agent.publicKey()), i128(toUnits(amount))]);

  const direct = createDirect(net, cfg.passphrase, cfg.asset.contract, () => readsPrice(cfg.oracle));

  return {
    cfg,
    ...net,
    ...direct,
    ...createOpening(cfg, net),
    ...createPeople(net, cfg),
    ...createDesk(net),
    deskOf,
    isDesk,
    policyVal,
    venueVal,
    holdsDollars,
    behindGate,
    priceOf,
    readsPrice,
    state,
    history,
    keepsAll,
    paymentOf,
    rate,
    step,
    agentMove,
    deposit,
    withdraw,
    setAgent,
    setPaused,
    setPolicy,
    setVenue,
    ownerRecall,
    attemptAllocate,
    attemptTake,
  };
}
export type Treasury = ReturnType<typeof createTreasury>;
