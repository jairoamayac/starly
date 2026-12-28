/**
 * Upbeat: everything the agent and the app share.
 *
 * Runs in Node and in the browser with the Stellar SDK as its only dependency and no
 * backend of ours: it reads the network and signs with the keys it is given.
 */
import {
  Account, Address, Asset, Contract, Keypair, Operation, StrKey, TransactionBuilder,
  authorizeEntry, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

export type VenueKind = "Blend" | "Defindex";
export type VenueInfo = {
  id: string;
  name: string;
  kind: VenueKind;
  address: string;
  /** Whether new treasuries allow it. The contract's own list always wins. */
  allowed: boolean;
};
export type TreasuryConfig = {
  rpcUrl: string;
  passphrase: string;
  explorer: string;
  friendbot: string;
  wasmHash: string;
  asset: { code: string; issuer: string; contract: string };
  xlm: string;
  swapRouter: string;
  /** Testnet only: hands each new account the same amount, once. */
  testDollars: string;
  /** How payments leave Stellar. `exchange` is testnet only: Blend's test dollar for Circle's. */
  cctp: { messenger: string; usdc: string; exchange: string };
  /** Reflector, the SEP-40 oracle that prices the dollar. */
  oracle: string;
  venues: VenueInfo[];
  policy: Policy;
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

export const UNIT = 1e7;
export const toUnits = (n: number) => BigInt(Math.round(n * UNIT));
export const fromUnits = (v: bigint | number) => Number(v) / UNIT;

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
  agent: string;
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
/**
 * The most that could leave right now if someone stole the agent's key. It follows from the
 * contract's rules: a stranger gets nothing, and approved people get at most what is left of
 * the limit, counting what can be brought back and never the part that must stay ready. The
 * price and the delivery fee can only lower it. theft-e2e.ts tries it for real.
 */
export function worstCase(s: TreasuryState): { out: number; stays: number; people: number } {
  const people = s.payees.filter((p) => p.allowed).length;
  const reach = s.idle + s.venues.reduce((n, v) => n + Math.min(v.value, v.rate?.available ?? v.value), 0);
  const out = s.paused || !s.pays || !people || s.maxPayment <= 0 ? 0 : Math.max(0, Math.min(s.left, reach - s.minIdle));
  return { out, stays: s.total - out, people };
}
export type Plan =
  | { do: "allocate" | "recall"; venue: string; name: string; amount: number; reason: string; code: string }
  | { do: "wait"; reason: string; code: string };
export type Move = {
  kind: "deposited" | "withdrawn" | "allocated" | "recalled" | "collected" | "paid" | "payee_set" | "policy_set" | "venue_set" | "paused_set" | "agent_set";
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
  name?: string;
  reference?: string;
  maxFee?: number;
  maxPayment?: number;
};
export type Sent = { hash: string; result: any };

/** The contract's refusals, by error number (contracts/policy-treasury, enum Error). */
export const REFUSALS: Record<number, string> = {
  1: "BadAmount", 2: "BadPolicy", 3: "Paused", 4: "VenueNotAllowed", 5: "OverCap", 6: "BelowMinIdle",
  7: "UnknownVenue", 8: "VenueAddressFixed", 9: "TooManyVenues", 10: "NotEnough", 11: "ReasonTooLong", 12: "VenueMismatch",
  20: "PayeeNotApproved", 21: "OverMaxPayment", 22: "FeeTooHigh", 23: "AlreadyPaid", 24: "PayeeFixed", 25: "BadPayee",
  26: "TooManyPayees", 27: "BurnMismatch", 28: "BadText", 29: "PriceTooLow", 30: "NoFreshPrice", 31: "NotAPayment",
  202: "ExchangeEmpty", 203: "UnknownToken", // the testnet exchange (contracts/test-exchange)
};
export class Refused extends Error {
  constructor(public code: string) {
    super(`The contract refused: ${code}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Shared test nodes answer "queue full" now and then. Reads are safe to repeat; sends are not. */
async function again<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await job();
    } catch (e) {
      const text = (e as Error)?.message || "The network did not answer";
      if (i === 3 || /not found/i.test(text)) throw e instanceof Error ? e : new Error(text);
      await sleep(700 * 2 ** i);
    }
  }
}
const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const addr = (a: string) => new Address(a).toScVal();
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const u64 = (v: number) => nativeToScVal(v, { type: "u64" });
const str = (s: string) => nativeToScVal(s, { type: "string" });
/** Contract structs travel as maps with their keys in order. */
const struct = (o: Record<string, xdr.ScVal>) =>
  xdr.ScVal.scvMap(Object.keys(o).sort().map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })));
const venueVal = (v: { kind: VenueKind; address: string; allowed: boolean }) =>
  struct({ kind: xdr.ScVal.scvVec([sym(v.kind)]), address: addr(v.address), allowed: xdr.ScVal.scvBool(v.allowed) });
const policyVal = (p: Rules) => struct({
  cap: i128(toUnits(p.cap)), period: u64(p.periodSeconds), min_idle: i128(toUnits(p.minIdle)),
  ...("maxPayment" in p && { max_payment: i128(toUnits(p.maxPayment)), max_fee: i128(toUnits(p.maxFee)), min_price: i128(toUnits(p.minPrice)) }),
});
/** The rules of a treasury, ready to change one of them. */
export const rulesOf = (s: TreasuryState): Rules => ({
  cap: s.cap, periodSeconds: s.periodSeconds, minIdle: s.minIdle, ...(s.pays && { maxPayment: s.maxPayment, maxFee: s.maxFee, minPrice: s.minPrice }),
});
const none = xdr.ScVal.scvVoid();
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));

/** The oldest price the contract accepts, in milliseconds. */
const PRICE_AGE = 3_600_000;
/** The contract refuses to send money out in these cases, so the agent does not even try. */
export function priceProblem(s: TreasuryState): { code: string; reason: string } | null {
  if (s.minPrice === 0) return null;
  if (!s.price || Date.now() - s.price.at > PRICE_AGE) return { code: "no_price", reason: "There is no fresh price for the dollar" };
  if (s.price.usd < s.minPrice) return { code: "low_price", reason: `The dollar is worth $${s.price.usd.toFixed(4)}, below the floor of $${s.minPrice}` };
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
  // A place is a candidate if the owner allows it, it is open, it pays, and money can leave it.
  const ok = (v: Holding) => v.allowed && !!v.rate && v.rate.open && v.rate.aprPct > 0 && v.rate.utilizationPct < 95;
  const best = s.venues.filter(ok).sort((a, b) => b.rate!.aprPct - a.rate!.aprPct)[0];

  for (const v of s.venues.filter((x) => x.value >= 0.01)) {
    const out = Math.min(v.value, v.rate?.available ?? v.value);
    if (out < 0.01) continue;
    if (!v.allowed) return { do: "recall", venue: v.id, name: v.name, amount: out, code: "not_allowed", reason: `${v.name} is no longer allowed` };
    if (v.rate && (!v.rate.open || v.rate.utilizationPct >= 95))
      return { do: "recall", venue: v.id, name: v.name, amount: out, code: "risk", reason: `${v.name} is closed or nearly out of cash` };
    // Only move for a clear gain, and only if this period's limit lets the money go back out.
    if (best && best.id !== v.id && v.rate && best.rate!.aprPct - v.rate.aprPct >= 1 && s.left >= 1)
      return {
        do: "recall", venue: v.id, name: v.name, amount: Math.min(out, s.left), code: "better_rate",
        reason: `${best.name} pays ${best.rate!.aprPct.toFixed(2)}% and ${v.name} ${v.rate.aprPct.toFixed(2)}%`,
      };
  }
  if (!best) return { do: "wait", code: "no_place", reason: "No allowed place pays and lets money out right now" };
  const price = priceProblem(s);
  if (price) return { do: "wait", ...price };
  const room = s.payees.some((p) => p.allowed) ? Math.min(s.maxPayment, s.cap / 2) : 0;
  const free = s.idle - s.minIdle - hold, left = s.left - Math.max(hold, room);
  if (free < 1) return { do: "wait", code: "all_working", reason: `Only the ${s.minIdle} kept available is left` };
  if (left < 1 && s.left >= 1) return { do: "wait", code: "held", reason: "What is left of the daily limit is kept for payments" };
  if (left < 1) return { do: "wait", code: "cap_used", reason: `The limit of ${s.cap} for this period is used up` };
  const amount = Math.floor(Math.min(free, left) * 100) / 100;
  return {
    do: "allocate", venue: best.id, name: best.name, amount, code: "best_rate",
    reason: `Best allowed rate: ${best.name} at ${best.rate!.aprPct.toFixed(2)}%`,
  };
}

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
  const server = new rpc.Server(cfg.rpcUrl);
  const reader = new Account(StrKey.encodeEd25519PublicKey(new Uint8Array(32) as any), "0");
  const usdc = new Asset(cfg.asset.code, cfg.asset.issuer);
  const link = (tx: string) => `${cfg.explorer}/tx/${tx}`;

  const refusal = (text: string): Error => {
    const m = text.match(/Error\(Contract, #(\d+)\)/);
    return m && REFUSALS[Number(m[1])] ? new Refused(REFUSALS[Number(m[1])]) : new Error(text.split("\n")[0].slice(0, 200));
  };

  async function read(contract: string, method: string, ...args: xdr.ScVal[]): Promise<any> {
    const tx = new TransactionBuilder(reader, { fee: "100", networkPassphrase: cfg.passphrase })
      .addOperation(new Contract(contract).call(method, ...args)).setTimeout(60).build();
    const sim = await again(() => server.simulateTransaction(tx));
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal((sim as any).error ?? `${method} failed`);
    return scValToNative(sim.result!.retval);
  }

  async function wait(h: string): Promise<rpc.Api.GetTransactionResponse> {
    for (let i = 0; i < 40; i++) {
      const r = await again(() => server.getTransaction(h));
      if (r.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return r;
      await sleep(1000);
    }
    throw new Error("The network is taking too long to confirm. Check again in a minute.");
  }

  async function submit(tx: any): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const r = await server.sendTransaction(tx);
      if (r.status === "ERROR") throw new Error(`The network did not accept it: ${JSON.stringify((r.errorResult as any)?.result?.type ?? "error")}`);
      if (r.status !== "TRY_AGAIN_LATER") return r.hash;
      await sleep(2000);
    }
    throw new Error("The network is busy. Try again in a moment.");
  }

  /** Simulate, sign with `kp` and wait for the result. */
  async function send(kp: Keypair, ...ops: xdr.Operation[]): Promise<Sent> {
    const b = new TransactionBuilder(await again(() => server.getAccount(kp.publicKey())), { fee: "1000000", networkPassphrase: cfg.passphrase });
    ops.forEach((o) => b.addOperation(o));
    let tx: any = b.setTimeout(60).build();
    if (tx.operations.some((o: any) => o.type === "invokeHostFunction")) {
      const sim = await again(() => server.simulateTransaction(tx));
      if (!rpc.Api.isSimulationSuccess(sim)) throw refusal((sim as any).error ?? "failed");
      // Interest accrues every second, so what runs is never quite what was simulated: closing a
      // position can leave dust behind and write a few more bytes. Reserve room for that.
      const { resources } = sim.transactionData.build();
      const fee = (BigInt(sim.minResourceFee) * 3n) / 2n + 20_000n;
      sim.transactionData.setResources(Math.ceil(Number(resources.instructions) * 1.3), Number(resources.diskReadBytes), Number(resources.writeBytes) + 1_000).setResourceFee(fee.toString());
      sim.minResourceFee = fee.toString();
      tx = rpc.assembleTransaction(tx, sim).build();
    }
    tx.sign(kp);
    const h = await submit(tx);
    // If the answer is late the operation may still go through, so the error carries its code.
    const r = await wait(h).catch((e) => { throw Object.assign(e, { hash: h }); });
    if (r.status !== "SUCCESS") throw new Error("The operation failed on the network");
    return { hash: h, result: r.returnValue ? scValToNative(r.returnValue) : null };
  }
  const call = (kp: Keypair, id: string, method: string, ...args: xdr.ScVal[]) =>
    send(kp, new Contract(id).call(method, ...args));

  // ------------------------------------------------------------------ reads

  async function rate(v: VenueInfo): Promise<Rate | null> {
    try {
      if (v.kind === "Blend") {
        const [reserve, c] = await Promise.all([read(v.address, "get_reserve", addr(cfg.asset.contract)), read(v.address, "get_config")]);
        return blendRate(reserve, Number(c.bstop_rate), Number(c.status));
      }
      // DeFindex: what the vault earns is what its Blend strategy earns, on the share it has invested.
      const [funds] = await read(v.address, "fetch_total_managed_funds");
      const total = fromUnits(funds.total_amount);
      const invested = fromUnits(funds.invested_amount);
      const under = cfg.venues.find((x) => x.id === "blend_v2");
      const base = invested > 0 && under ? await rate(under) : null;
      const share = total ? invested / total : 0;
      return { aprPct: (base?.aprPct ?? 0) * share, utilizationPct: share * (base?.utilizationPct ?? 0), available: total - invested + Math.min(invested, base?.available ?? 0), open: true };
    } catch {
      return null;
    }
  }

  const usdcPrice = xdr.ScVal.scvVec([sym("Other"), sym("USDC")]);
  /** What a dollar is worth, and when that was published. */
  const priceOf = (oracle: string) =>
    Promise.all([read(oracle, "lastprice", usdcPrice), read(oracle, "decimals")])
      .then(([p, d]) => (p ? { usd: Number(p.price) / 10 ** Number(d), at: Number(p.timestamp) * 1000 } : null), () => null);

  async function state(id: string): Promise<TreasuryState> {
    const s = await read(id, "state");
    const onchain = s.venues as Record<string, { kind: [VenueKind]; address: string; allowed: boolean }>;
    // Places in the contract first, then known ones the owner never allowed.
    const list: VenueInfo[] = [
      ...Object.entries(onchain).map(([vid, v]) => {
        const known = cfg.venues.find((x) => x.address === v.address);
        return { id: vid, name: known?.name ?? vid, kind: v.kind[0], address: v.address, allowed: v.allowed };
      }),
      ...cfg.venues.filter((v) => !Object.values(onchain).some((o) => o.address === v.address)).map((v) => ({ ...v, allowed: false })),
    ];
    const venues = await Promise.all(list.map(async (v) => {
      const [value, r] = await Promise.all([v.id in onchain ? read(id, "venue_value", sym(v.id)) : 0n, rate(v)]);
      return { ...v, value: fromUnits(value), rate: r };
    }));
    const pays = !!s.cctp;
    const price = pays ? await priceOf(s.oracle) : null;
    const idle = fromUnits(s.idle);
    const total = idle + venues.reduce((a, v) => a + v.value, 0);
    const cap = fromUnits(s.policy.cap);
    const used = fromUnits(s.window.used);
    return {
      id, owner: s.owner, agent: s.agent, cap, used, left: Math.max(0, cap - used),
      periodSeconds: Number(s.policy.period), periodEndsAt: (Number(s.window.start) + Number(s.policy.period)) * 1000,
      minIdle: fromUnits(s.policy.min_idle), pays, maxPayment: fromUnits(s.policy.max_payment ?? 0), maxFee: fromUnits(s.policy.max_fee ?? 0), minPrice: fromUnits(s.policy.min_price ?? 0),
      price, payees: (s.payees ?? []).map((p: any): Payee => ({ domain: p.domain, wallet: toHex(p.wallet), name: String(p.name), allowed: p.allowed })), paused: s.paused, idle, principal: fromUnits(s.principal),
      total, earned: total - fromUnits(s.principal), venues,
    };
  }

  /** The treasury's own record, newest first. The network keeps about a week of it. */
  async function history(id: string, fromLedger?: number): Promise<Move[]> {
    const { sequence } = await again(() => server.getLatestLedger());
    const start = Math.max(fromLedger ?? 0, sequence - 100_000, 1);
    const starts: number[] = [];
    for (let l = start; l <= sequence; l += 10_000) starts.push(l);
    // What it pays on Stellar is recorded by the dollar itself, not by the treasury (see payDirect).
    const out = [sym("transfer").toXDR("base64"), addr(id).toXDR("base64"), "*", "*"];
    const filters = [{ type: "contract", contractIds: [id] }, { type: "contract", contractIds: [cfg.asset.contract], topics: [out] }];
    const pages = await Promise.all(starts.map((l) =>
      server.getEvents({ startLedger: l, endLedger: Math.min(l + 10_000, sequence + 1), filters, limit: 1000 } as any)
        .then((r) => r.events, () => [])));
    const seen = new Set<string>();
    const all = pages.flat().filter((e) => !seen.has(e.id) && !!seen.add(e.id));
    const ours = new Set(all.filter((e) => String(e.contractId) === id).map((e) => e.txHash));
    return all.filter((e) => String(e.contractId) === id || !ours.has(e.txHash)).map((e): Move => {
      if (String(e.contractId) !== id) {
        const [, , to] = e.topic.map((t) => scValToNative(t));
        const v = scValToNative(e.value);
        return { kind: "paid", at: e.ledgerClosedAt, tx: e.txHash, amount: fromUnits(v?.amount ?? v), domain: 27, wallet: toHex(StrKey.decodeEd25519PublicKey(to)), maxFee: 0 };
      }
      const [kind, topic, second] = e.topic.map((t) => scValToNative(t));
      const abroad = kind === "paid" || kind === "payee_set";
      const v = scValToNative(e.value) ?? {};
      return {
        kind, at: e.ledgerClosedAt, tx: e.txHash,
        venue: ["allocated", "recalled", "venue_set"].includes(kind) ? topic : undefined,
        amount: v.amount === undefined ? undefined : fromUnits(v.amount), reason: v.reason,
        paused: v.paused, allowed: v.allowed, cap: v.cap === undefined ? undefined : fromUnits(v.cap),
        minIdle: v.min_idle === undefined ? undefined : fromUnits(v.min_idle),
        maxPayment: v.max_payment === undefined ? undefined : fromUnits(v.max_payment),
        maxFee: v.max_fee === undefined ? undefined : fromUnits(v.max_fee),
        domain: abroad ? topic : undefined, wallet: abroad ? toHex(second) : undefined, name: v.name, reference: v.reference,
      };
    }).sort((a, b) => b.at.localeCompare(a.at));
  }

  // ----------------------------------------------------------------- writes

  const agentMove = (agent: Keypair, id: string, p: Exclude<Plan, { do: "wait" }>) =>
    call(agent, id, p.do, sym(p.venue), i128(toUnits(p.amount)), str(p.reason.slice(0, 200)));
  const deposit = (owner: Keypair, id: string, amount: number) => call(owner, id, "deposit", addr(owner.publicKey()), i128(toUnits(amount)));
  const withdraw = (owner: Keypair, id: string, to: string, amount: number) => call(owner, id, "withdraw", addr(to), i128(toUnits(amount)));
  const setPaused = (owner: Keypair, id: string, paused: boolean) => call(owner, id, "set_paused", xdr.ScVal.scvBool(paused));
  const setPolicy = (owner: Keypair, id: string, p: Rules) => call(owner, id, "set_policy", policyVal(p));
  const setVenue = (owner: Keypair, id: string, v: VenueInfo, allowed: boolean) =>
    call(owner, id, "set_venue", sym(v.id), venueVal({ ...v, allowed }));
  const ownerRecall = (owner: Keypair, id: string, venue: string, amount: number, reason: string) =>
    call(owner, id, "owner_recall", sym(venue), i128(toUnits(amount)), str(reason));

  /** The agent reviews the treasury once and makes at most one move. */
  async function step(agent: Keypair, id: string, hold = 0): Promise<{ plan: Plan; hash?: string }> {
    const plan = decide(await state(id), hold);
    return plan.do === "wait" ? { plan } : { plan, hash: (await agentMove(agent, id, plan)).hash };
  }

  /**
   * Break a rule on purpose, signed by the agent, and really send it. Normally a refused call
   * stops in simulation and leaves no trace; this one lands on the network as failed, so
   * anyone can open the refusal.
   */
  async function attempt(agent: Keypair, id: string, method: string, args: xdr.ScVal[], also: xdr.Operation[] = []): Promise<{ hash: string; refused: boolean; code: string }> {
    const invocation = new xdr.InvokeContractArgs({ contractAddress: new Address(id).toScAddress(), functionName: method, args });
    const auth = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(invocation), subInvocations: [],
      }),
    });
    return land(agent, id, Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(invocation), auth: [auth] }), also);
  }
  async function land(agent: Keypair, id: string, op: xdr.Operation, also: xdr.Operation[], writes: xdr.LedgerKey[] = []) {
    const build = async (op: xdr.Operation) =>
      new TransactionBuilder(await again(() => server.getAccount(agent.publicKey())), { fee: "1000000", networkPassphrase: cfg.passphrase }).addOperation(op).setTimeout(60);
    // Why it is refused, from simulation; what it may read, from calls that read the same things.
    const [why, base, ...more] = await Promise.all([
      again(async () => server.simulateTransaction((await build(op)).build())),
      ...[new Contract(id).call("state"), ...also].map((o) => again(async () => server.simulateTransaction((await build(o)).build()))),
    ]);
    if (rpc.Api.isSimulationSuccess(why)) throw new Error("The rules allow this move, so it was not sent");
    const err = refusal((why as any).error);
    const code = err instanceof Refused ? err.code : "NotOwner";
    if (!rpc.Api.isSimulationSuccess(base)) throw new Error("Could not prepare the attempt");
    const seen = new Set(base.transactionData.getReadOnly().map((k) => k.toXDR("base64")));
    const reads = more.flatMap((m) => (rpc.Api.isSimulationSuccess(m) ? m.transactionData.getReadOnly() : [])).filter((k) => { const x = k.toXDR("base64"); return !seen.has(x) && !!seen.add(x); });
    const data = base.transactionData.appendFootprint(reads, writes).setResources(40_000_000, 100_000, writes.length ? 5_000 : 0).setResourceFee("5000000").build();
    const tx = (await build(op)).setSorobanData(data).build();
    tx.sign(agent);
    const h = await submit(tx);
    return { hash: h, refused: (await wait(h)).status === "FAILED", code };
  }
  /** The refusal as the network itself recorded it. Null if the node keeps no diagnostics. */
  async function refusedWith(hash: string): Promise<string | null> {
    const r: any = await wait(hash);
    const events: any[] = r.diagnosticEventsXdr ?? [];
    for (const e of events) {
      const number = e.event?.body?.v0?.topics?.map((x: any) => x.error?.contractCode).find((n: any) => n !== undefined);
      if (number !== undefined) return REFUSALS[number] ?? `#${number}`;
    }
    return events.length ? "NotOwner" : null;
  }
  const readsPrice = (oracle: string) => new Contract(oracle).call("lastprice", usdcPrice);

  // ---------------------------------------------------- paying on Stellar itself

  /**
   * The treasury signs a transfer of its own dollars, with the agent's key. The token asks the
   * treasury contract, which only agrees inside the rules (`__check_auth`). The nonce comes from
   * the bill, and the network accepts it once: a retry the same day cannot pay twice.
   */
  async function nonceOf(id: string, to: string, bill: string) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${to}:${bill}`)));
    const nonce = new DataView(digest.buffer).getBigInt64(0);
    const used = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
      contract: new Address(id).toScAddress(), key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })), durability: xdr.ContractDataDurability.temporary,
    }));
    return { nonce, used };
  }
  /** Whether the network has already seen this bill today. */
  const paidDirect = async (id: string, to: string, bill: string) =>
    (await server.getLedgerEntries((await nonceOf(id, to, bill)).used)).entries.length > 0;
  async function transferOf(agent: Keypair, id: string, to: string, amount: number, bill: string) {
    const { nonce, used } = await nonceOf(id, to, bill);
    const call = new xdr.InvokeContractArgs({ contractAddress: new Address(cfg.asset.contract).toScAddress(), functionName: "transfer", args: [addr(id), addr(to), i128(toUnits(amount))] });
    const { sequence } = await again(() => server.getLatestLedger());
    const entry = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({ address: new Address(id).toScAddress(), nonce, signatureExpirationLedger: sequence, signature: xdr.ScVal.scvVoid() })),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call), subInvocations: [] }),
    });
    const signed = await authorizeEntry(entry, async (_, payload) => ({ signature: agent.sign(payload as any), publicKey: agent.publicKey() }), sequence + 17_280, cfg.passphrase);
    return { op: Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [signed] }), used };
  }
  const payDirect = async (agent: Keypair, id: string, to: string, amount: number, bill: string) => send(agent, (await transferOf(agent, id, to, amount, bill)).op);
  /** The same, outside the rules and really sent, so that the refusal is public. */
  async function attemptDirect(agent: Keypair, id: string, to: string, amount: number) {
    const { op, used } = await transferOf(agent, id, to, amount, `attempt ${Date.now()}`);
    return land(agent, id, op, [readsPrice(cfg.oracle)], [used]);
  }

  const attemptAllocate = (agent: Keypair, id: string, venue: string, amount: number) =>
    attempt(agent, id, "allocate", [sym(venue), i128(toUnits(amount)), str("Attempt outside the rules")]);
  const attemptTake = (agent: Keypair, id: string, amount: number) =>
    attempt(agent, id, "withdraw", [addr(agent.publicKey()), i128(toUnits(amount))]);

  // ------------------------------------------------------------------ setup

  async function fund(a: string) {
    const r = await fetch(`${cfg.friendbot}?addr=${a}`);
    if (!r.ok && r.status !== 400) throw new Error("The test network's faucet did not answer. Try again in a minute.");
  }

  /**
   * Test dollars for a new account: a fixed amount from our dispenser or, if it is empty,
   * the faucet's test XLM swapped on Soroswap for the token Blend uses on testnet.
   */
  async function getTestDollars(kp: Keypair, xlm: number): Promise<Sent & { amount: number }> {
    await send(kp, Operation.changeTrust({ asset: usdc }));
    try {
      const r = await call(kp, cfg.testDollars, "claim", addr(kp.publicKey()));
      return { ...r, amount: fromUnits(r.result) };
    } catch { /* empty: swap instead */ }
    const path = xdr.ScVal.scvVec([addr(cfg.xlm), addr(cfg.asset.contract)]);
    const out = (await read(cfg.swapRouter, "router_get_amounts_out", i128(toUnits(xlm)), path)) as bigint[];
    const min = (out[1] * 97n) / 100n;
    const r = await call(kp, cfg.swapRouter, "swap_exact_tokens_for_tokens", i128(toUnits(xlm)), i128(min), path, addr(kp.publicKey()), u64(Math.floor(Date.now() / 1000) + 600));
    return { ...r, amount: fromUnits(r.result[1]) };
  }

  const give = (kp: Keypair, to: string, amount: number) =>
    call(kp, cfg.asset.contract, "transfer", addr(kp.publicKey()), addr(to), i128(toUnits(amount)));
  const dollarsOf = async (who: string) => fromUnits(await read(cfg.asset.contract, "balance", addr(who)));

  async function deploy(deployer: Keypair, owner: string, agent: string, policy = cfg.policy): Promise<Sent & { id: string }> {
    const salt = Keypair.random().rawPublicKey();
    const places = cfg.venues.filter((v) => v.allowed);
    const r = await send(deployer, Operation.createCustomContract({
      address: new Address(deployer.publicKey()), wasmHash: fromHex(cfg.wasmHash) as any, salt: salt as any,
      constructorArgs: [addr(owner), addr(agent), addr(cfg.asset.contract), policyVal(policy), struct(Object.fromEntries(places.map((v) => [v.id, venueVal(v)]))),
        struct({ messenger: addr(cfg.cctp.messenger), usdc: addr(cfg.cctp.usdc), exchange: cfg.cctp.exchange ? addr(cfg.cctp.exchange) : none }), addr(cfg.oracle)],
    }));
    return { ...r, id: String(r.result) };
  }

  /** Any other contract of ours, whose constructor only takes addresses. */
  async function deployContract(kp: Keypair, wasmHash: string, addresses: string[]): Promise<Sent & { id: string }> {
    const r = await send(kp, Operation.createCustomContract({
      address: new Address(kp.publicKey()), wasmHash: fromHex(wasmHash) as any, salt: Keypair.random().rawPublicKey() as any, constructorArgs: addresses.map(addr),
    }));
    return { ...r, id: String(r.result) };
  }

  return {
    cfg, server, link, read, send, call, attempt, refusedWith, priceOf, readsPrice, state, history, rate, step, agentMove, deposit, withdraw, setPaused, setPolicy, setVenue, ownerRecall,
    attemptAllocate, attemptTake, attemptDirect, payDirect, paidDirect, fund, getTestDollars, give, dollarsOf, deploy, deployContract,
  };
}
export type Treasury = ReturnType<typeof createTreasury>;
