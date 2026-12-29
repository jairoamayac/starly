/**
 * Upbeat: everything the agent and the app share.
 *
 * Runs in Node and in the browser with the Stellar SDK as its only dependency and no
 * backend of ours: it reads the network and signs with the keys it is given.
 */
import {
  Account,
  Address,
  Asset,
  Contract,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  authorizeEntry,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

import {
  REPLACED,
  decide,
  signature,
  verdict,
  type Payee,
  type Plan,
  type Policy,
  type Rate,
  type Rules,
  type TreasuryState,
  type VenueInfo,
  type VenueKind,
} from "./rules.ts";

export * from "./rules.ts";

export type TreasuryConfig = {
  rpcUrl: string;
  passphrase: string;
  explorer: string;
  friendbot: string;
  wasmHash: string;
  /** Experimental: contracts/bill-gate. */
  billGate: string;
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
  /** The DeFindex vaults we know, and the Blend pool that each one lends through. */
  vaults: Record<string, string>;
  policy: Policy;
};
export const UNIT = 1e7;
export const toUnits = (n: number) => BigInt(Math.round(n * UNIT));
export const fromUnits = (v: bigint | number) => Number(v) / UNIT;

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
};
export type Sent = { hash: string; result: any };

/** The contract's refusals, by error number (contracts/policy-treasury, enum Error). */
export const REFUSALS: Record<number, string> = {
  1: "BadAmount",
  2: "BadPolicy",
  3: "Paused",
  4: "VenueNotAllowed",
  5: "OverCap",
  6: "BelowMinIdle",
  7: "UnknownVenue",
  8: "VenueAddressFixed",
  9: "TooManyVenues",
  10: "NotEnough",
  11: "ReasonTooLong",
  12: "VenueMismatch",
  20: "PayeeNotApproved",
  21: "OverMaxPayment",
  22: "FeeTooHigh",
  23: "AlreadyPaid",
  24: "PayeeFixed",
  25: "BadPayee",
  26: "TooManyPayees",
  27: "BurnMismatch",
  28: "BadText",
  29: "PriceTooLow",
  30: "NoFreshPrice",
  31: "NotAPayment",
  202: "ExchangeEmpty",
  203: "UnknownToken", // the testnet exchange (contracts/test-exchange)
};
export class Refused extends Error {
  constructor(public code: string) {
    super(`The contract refused: ${code}`);
  }
}

/**
 * Whoever can sign for an account. A `Keypair` is one, and so is a person who came in with
 * their email or their wallet, whose key we never see. A wallet does not sign a loose hash, so
 * it gets the transaction too. `ready` runs before one is prepared, because it is only good for
 * a minute and signing in again can take longer. `reads` is for a wallet that shows it to a
 * person first: that one is good for five.
 */
export type Signer = {
  publicKey(): string;
  sign(hash: Uint8Array, transaction: string): Uint8Array | Promise<Uint8Array>;
  ready?(): Promise<unknown>;
  reads?: boolean;
};
/** What to run with a hash before it is sent. `since` is when the last minute it is good for begins (see `outcome`). */
export type Noted = (hash: string, since: number) => void;
/** Adds the signature, and refuses one that is not from that account or not for this transaction. */
export async function signWith(who: Signer, tx: any): Promise<void> {
  const signature = await who.sign(tx.hash(), tx.toXDR());
  tx.addSignature(who.publicKey(), btoa(String.fromCharCode(...signature)));
}
/** The signature that `account` put on a transaction. That it is for the right one, `signWith` checks. */
export function signatureOf(account: string, signed: string, passphrase: string): Uint8Array {
  const hint = toHex(StrKey.decodeEd25519PublicKey(account).slice(-4)),
    found = TransactionBuilder.fromXDR(signed, passphrase).signatures.find((x) => toHex(x.hint.value) === hint);
  if (!found) throw new Error("The signature is from another account");
  return found.signature.value;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Shared test nodes answer "queue full" now and then. For reads, and for what is safe to repeat. */
export async function again<T>(job: () => Promise<T>): Promise<T> {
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
  xdr.ScVal.scvMap(
    Object.keys(o)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })),
  );
const venueVal = (v: { kind: VenueKind; address: string; allowed: boolean }) =>
  struct({ kind: xdr.ScVal.scvVec([sym(v.kind)]), address: addr(v.address), allowed: xdr.ScVal.scvBool(v.allowed) });
const policyVal = (p: Rules) =>
  struct({
    cap: i128(toUnits(p.cap)),
    period: u64(p.periodSeconds),
    min_idle: i128(toUnits(p.minIdle)),
    ...("maxPayment" in p && {
      max_payment: i128(toUnits(p.maxPayment)),
      max_fee: i128(toUnits(p.maxFee)),
      min_price: i128(toUnits(p.minPrice)),
    }),
  });
const none = xdr.ScVal.scvVoid();
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));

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

/** What `account` signed inside a transaction somebody else will send: its nonce, and the last ledger where it works. */
export function signedBy(account: string, transaction: string, passphrase: string): { nonce: bigint; last: number } {
  const tx = TransactionBuilder.fromXDR(transaction, passphrase),
    op = "innerTransaction" in tx ? tx.innerTransaction.operations[0] : tx.operations[0];
  for (const a of op.type === "invokeHostFunction" ? (op.auth ?? []) : []) {
    const c = a.credentials,
      mine = "address" in c ? c.address : "addressV2" in c ? c.addressV2 : null;
    if (mine && Address.fromScAddress(mine.address).toString() === account)
      return { nonce: BigInt(mine.nonce), last: Number(mine.signatureExpirationLedger) };
  }
  throw new Error("That payment does not carry the treasury's signature");
}

/** What to do about a transaction that the network turns away before it runs. */
const WHY_NOT: Record<string, string> = {
  txBadAuth: "The signature is not from the right account.",
  txTooLate: "It took too long to be signed. Do it again.",
  txInsufficientBalance: "The account has no money for the network's fee.",
};

export function createTreasury(cfg: TreasuryConfig) {
  const server = new rpc.Server(cfg.rpcUrl, { timeout: 12_000 }); // a node that hangs is asked again
  const reader = new Account(StrKey.encodeEd25519PublicKey(new Uint8Array(32) as any), "0");
  const usdc = new Asset(cfg.asset.code, cfg.asset.issuer);
  const link = (tx: string) => `${cfg.explorer}/tx/${tx}`;

  const refusal = (text: string): Error => {
    const m = text.match(/Error\(Contract, #(\d+)\)/);
    return m && REFUSALS[Number(m[1])]
      ? new Refused(REFUSALS[Number(m[1])])
      : new Error(text.split("\n")[0].slice(0, 200));
  };

  /**
   * The public address of the network is many nodes, and one can be a few seconds behind the one
   * that confirmed our last transaction. So we keep what we know for sure, and do not believe an
   * older answer: the ledger of that transaction, and the last number each account used.
   */
  let ledger = 0;
  const used = new Map<string, bigint>();
  async function simulate(tx: any) {
    for (let i = 0; ; i++) {
      const sim = await again(() => server.simulateTransaction(tx));
      if (i === 8 || !(sim.latestLedger < ledger)) return sim;
      await sleep(1000);
    }
  }

  async function read(contract: string, method: string, ...args: xdr.ScVal[]): Promise<any> {
    const tx = new TransactionBuilder(reader, { fee: "100", networkPassphrase: cfg.passphrase })
      .addOperation(new Contract(contract).call(method, ...args))
      .setTimeout(60)
      .build();
    const sim = await simulate(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal((sim as any).error ?? `${method} failed`);
    return scValToNative(sim.result!.retval);
  }

  async function wait(h: string): Promise<rpc.Api.GetTransactionResponse> {
    // A transaction is good for a minute, so after this there is nothing left to wait for here.
    for (const until = Date.now() + 75_000; Date.now() < until;) {
      const r = await again(() => server.getTransaction(h));
      if (r.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return r;
      await sleep(1000);
    }
    throw new Error("The network is taking too long to confirm. Check again in a minute.");
  }

  async function submit(tx: any): Promise<string> {
    // It is the same signed transaction every time, so the network takes it once at most.
    const hash = toHex(tx.hash());
    let cut = false;
    for (let i = 0; i < 5; i++) {
      const r = await again(() =>
        server.sendTransaction(tx).catch((e) => {
          cut = true;
          throw e;
        }),
      ).catch((e) => {
        throw Object.assign(e, { hash });
      });
      // After a cut, "no" can mean that it went in the first time: whoever waits for it finds out.
      if (r.status === "ERROR" && cut) return hash;
      const code = r.status === "ERROR" && String((r.errorResult as any)?.result?.type ?? "error");
      // A node that has not seen our last transaction yet says that this one is out of order.
      if (code && (code !== "txBadSeq" || i === 4))
        throw Object.assign(new Error(`The network did not take it. ${WHY_NOT[code] ?? "Try again in a moment."}`), {
          code,
        });
      if (!code && r.status !== "TRY_AGAIN_LATER") return r.hash;
      await sleep(2000);
    }
    throw Object.assign(new Error("The network is busy. Try again in a moment."), cut && { hash });
  }

  /** Sends it and waits for the end. Done or failed, its number is used. */
  async function finish(tx: any): Promise<{ hash: string; r: rpc.Api.GetTransactionResponse }> {
    const hash = await submit(tx);
    // If the answer is late the operation may still go through, so the error carries its code.
    const r = await wait(hash).catch((e) => {
      throw Object.assign(e, { hash });
    });
    const { source, sequence } = "innerTransaction" in tx ? tx.innerTransaction : tx;
    used.set(source, BigInt(sequence));
    if ("ledger" in r) ledger = Math.max(ledger, r.ledger);
    return { hash, r };
  }

  /** An account that was just opened can take a moment to reach every node. */
  async function accountOf(who: string) {
    for (let i = 0; ; i++) {
      try {
        const found = await again(() => server.getAccount(who)),
          last = used.get(who) ?? 0n;
        return BigInt(found.sequenceNumber()) < last ? new Account(who, String(last)) : found;
      } catch (e) {
        if (i === 3 || !/not found/i.test((e as Error).message)) throw e;
        await sleep(1500);
      }
    }
  }
  const send = (kp: Signer, ...ops: xdr.Operation[]) => sendNoted(kp, ops);
  /**
   * Interest accrues every second, so what runs is never quite what was simulated: closing a
   * position can leave dust behind and write a few more bytes. This reserves room for that.
   */
  async function withRoom(tx: any) {
    const sim = await simulate(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal((sim as any).error ?? "failed");
    const { resources } = sim.transactionData.build(),
      fee = (BigInt(sim.minResourceFee) * 3n) / 2n + 20_000n;
    sim.transactionData
      .setResources(
        Math.ceil(Number(resources.instructions) * 1.3),
        Number(resources.diskReadBytes),
        Number(resources.writeBytes) + 1_000,
      )
      .setResourceFee(fee.toString());
    sim.minResourceFee = fee.toString();
    return rpc.assembleTransaction(tx, sim).build();
  }
  /**
   * Simulate, sign with `kp` and wait for the result. `signed` gets the hash before anything
   * is sent: whoever writes it down can ask later what happened, even after a crash.
   */
  async function sendNoted(kp: Signer, ops: xdr.Operation[], signed?: Noted): Promise<Sent> {
    await kp.ready?.();
    const b = new TransactionBuilder(await accountOf(kp.publicKey()), {
      fee: "1000000",
      networkPassphrase: cfg.passphrase,
    });
    ops.forEach((o) => b.addOperation(o));
    let tx: any = b.setTimeout(kp.reads ? 300 : 60).build();
    if (tx.operations.some((o: any) => o.type === "invokeHostFunction")) tx = await withRoom(tx);
    await signWith(kp, tx);
    signed?.(toHex(tx.hash()), Number(tx.timeBounds.maxTime) * 1000 - 60_000);
    const { hash, r } = await finish(tx);
    if (r.status !== "SUCCESS")
      throw Object.assign(new Error("The operation failed on the network"), { refused: hash });
    return { hash, result: r.returnValue ? scValToNative(r.returnValue) : null };
  }
  /** Whether a transaction took effect, `since` its last minute began. Waits until there is no doubt. */
  async function outcome(hash: string, since: number): Promise<"done" | "never"> {
    for (;;) {
      const v = verdict((await again(() => server.getTransaction(hash))) as any, since);
      if (v === "done" || v === "never") return v;
      if (v === "unknown")
        throw new Error(`That payment is too old to check here. Look it up before paying again: ${link(hash)}`);
      await sleep(2000);
    }
  }
  /** For keys we never see: the transaction to sign, and then the way to send it. */
  async function unsigned(account: string, op: xdr.Operation) {
    const b = new TransactionBuilder(await accountOf(account), {
      fee: "1000000",
      networkPassphrase: cfg.passphrase,
    });
    const tx = await withRoom(b.addOperation(op).setTimeout(300).build());
    return { xdr: tx.toXDR() as string, signer: account, networkPassphrase: cfg.passphrase };
  }
  async function submitSigned(signedXdr: string): Promise<{ hash: string }> {
    const { hash, r } = await finish(TransactionBuilder.fromXDR(signedXdr, cfg.passphrase));
    if (r.status !== "SUCCESS") throw new Error("The operation failed on the network");
    return { hash };
  }
  const call = (kp: Signer, id: string, method: string, ...args: xdr.ScVal[]) =>
    send(kp, new Contract(id).call(method, ...args));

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
   * If a treasury's agent is our bill gate, the key that the gate listens to. The network says
   * what code a contract runs and what it was made with, and neither can change.
   */
  const gates = new Map<string, string | null>();
  async function behindGate(agent: string, id: string): Promise<string | null> {
    if (!StrKey.isValidContract(agent)) return null;
    if (!gates.has(agent)) {
      const { entries } = await again(() => server.getLedgerEntries(new Contract(agent).getFootprint())),
        made = (entries[0]?.val as any)?.contractData.val.instance,
        with_ = new Map((made?.storage ?? []).map((e: any) => [String(scValToNative(e.key)), scValToNative(e.val)]));
      const ours = made?.executable.wasmHash && toHex(made.executable.wasmHash.value) === cfg.billGate;
      gates.set(agent, ours && with_.get("Treasury") === id ? String(with_.get("Agent")) : null);
    }
    return gates.get(agent)!;
  }
  async function state(id: string): Promise<TreasuryState> {
    const s = await read(id, "state");
    const onchain = s.venues as Record<string, { kind: [VenueKind]; address: string; allowed: boolean }>;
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
    const [price, behind] = await Promise.all([pays ? priceOf(s.oracle) : null, behindGate(s.agent, id)]);
    const idle = fromUnits(s.idle);
    const total = idle + venues.reduce((a, v) => a + v.value, 0);
    const cap = fromUnits(s.policy.cap);
    const used = fromUnits(s.window.used);
    return {
      id,
      owner: s.owner,
      agent: behind ?? s.agent,
      ...(behind && { gate: s.agent as string }),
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
      earned: total - fromUnits(s.principal),
      venues,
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
    const filters = [
      { type: "contract", contractIds: [id] },
      { type: "contract", contractIds: [cfg.asset.contract], topics: [out] },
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
    const ours = new Set(all.filter((e) => String(e.contractId) === id).map((e) => e.txHash));
    return all
      .filter((e) => String(e.contractId) === id || !ours.has(e.txHash))
      .map((e): Move => {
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
          from: kind === "deposited" ? String(topic) : undefined,
        };
      })
      .sort((a, b) => b.at.localeCompare(a.at));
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

  /**
   * Break a rule on purpose, signed by the agent, and really send it. Normally a refused call
   * stops in simulation and leaves no trace; this one lands on the network as failed, so
   * anyone can open the refusal. `on` is the contract that gets the order, if it is not the treasury.
   */
  async function attempt(
    agent: Keypair,
    id: string,
    method: string,
    args: xdr.ScVal[],
    also: xdr.Operation[] = [],
    on = id,
  ): Promise<{ hash: string; refused: boolean; code: string }> {
    const invocation = new xdr.InvokeContractArgs({
      contractAddress: new Address(on).toScAddress(),
      functionName: method,
      args,
    });
    const auth = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(invocation),
        subInvocations: [],
      }),
    });
    return land(
      agent,
      id,
      Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(invocation), auth: [auth] }),
      also,
    );
  }
  async function land(
    agent: Keypair,
    id: string,
    op: xdr.Operation,
    also: xdr.Operation[],
    writes: xdr.LedgerKey[] = [],
  ) {
    const build = async (op: xdr.Operation) =>
      new TransactionBuilder(await accountOf(agent.publicKey()), {
        fee: "1000000",
        networkPassphrase: cfg.passphrase,
      })
        .addOperation(op)
        .setTimeout(60);
    // Why it is refused, from simulation; what it may read, from calls that read the same things.
    const [why, base, ...more] = await Promise.all([
      simulate((await build(op)).build()),
      ...[new Contract(id).call("state"), ...also].map((o) => build(o).then((b) => simulate(b.build()))),
    ]);
    if (rpc.Api.isSimulationSuccess(why)) throw new Error("The rules allow this move, so it was not sent");
    const err = refusal((why as any).error);
    const code = err instanceof Refused ? err.code : "NotOwner";
    if (!rpc.Api.isSimulationSuccess(base)) throw new Error("Could not prepare the attempt");
    const seen = new Set(base.transactionData.getReadOnly().map((k) => k.toXDR("base64")));
    const reads = more
      .flatMap((m) => (rpc.Api.isSimulationSuccess(m) ? m.transactionData.getReadOnly() : []))
      .filter((k) => {
        const x = k.toXDR("base64");
        return !seen.has(x) && !!seen.add(x);
      });
    const data = base.transactionData
      .appendFootprint(reads, writes)
      .setResources(40_000_000, 100_000, writes.length ? 5_000 : 0)
      .setResourceFee("5000000")
      .build();
    const tx = (await build(op)).setSorobanData(data).build();
    tx.sign(agent);
    const { hash, r } = await finish(tx);
    return { hash, refused: r.status === "FAILED", code };
  }
  /** The refusal as the network itself recorded it. Null if the node keeps no diagnostics. */
  async function refusedWith(hash: string): Promise<string | null> {
    const r: any = await wait(hash);
    const events: any[] = r.diagnosticEventsXdr ?? [];
    for (const e of events) {
      const number = e.event?.body?.v0?.topics
        ?.map((x: any) => x.error?.contractCode)
        .find((n: any) => n !== undefined);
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
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${to}:${bill}`)),
    );
    const nonce = new DataView(digest.buffer).getBigInt64(0);
    return { nonce, used: usedKey(id, nonce) };
  }
  /** The mark the network leaves when it accepts a signature, so that it never works twice. */
  const usedKey = (id: string, nonce: any) =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: new Address(id).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })),
        durability: xdr.ContractDataDurability.temporary,
      }),
    );
  /**
   * Whether a payment that someone else sends with our signature went through. Waits until
   * there is no doubt: the signature is used, or it is too old to be used any more.
   */
  async function signedPayment(id: string, transaction: string): Promise<"done" | "never"> {
    const { nonce, last } = signedBy(id, transaction, cfg.passphrase),
      key = usedKey(id, nonce);
    for (; ; await sleep(1500)) {
      const { entries, latestLedger } = await again(() => server.getLedgerEntries(key));
      const v = signature(entries.length > 0, latestLedger, last);
      if (v === "done" || v === "never") return v;
      if (v === "unknown")
        throw new Error("Could not tell whether that payment went through. Look at the treasury before paying again.");
    }
  }
  /** Whether the network has already seen this bill today. */
  const paidDirect = async (id: string, to: string, bill: string) =>
    (await server.getLedgerEntries((await nonceOf(id, to, bill)).used)).entries.length > 0;
  async function transferOf(agent: Keypair, id: string, to: string, amount: number, bill: string, ledgers = 17_280) {
    const { nonce, used } = await nonceOf(id, to, bill);
    const call = new xdr.InvokeContractArgs({
      contractAddress: new Address(cfg.asset.contract).toScAddress(),
      functionName: "transfer",
      args: [addr(id), addr(to), i128(toUnits(amount))],
    });
    const { sequence } = await again(() => server.getLatestLedger());
    const entry = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
        new xdr.SorobanAddressCredentials({
          address: new Address(id).toScAddress(),
          nonce,
          signatureExpirationLedger: sequence,
          signature: xdr.ScVal.scvVoid(),
        }),
      ),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call),
        subInvocations: [],
      }),
    });
    const signed = await authorizeEntry(
      entry,
      async (_, payload) => ({ signature: agent.sign(payload as any), publicKey: agent.publicKey() }),
      sequence + ledgers,
      cfg.passphrase,
    );
    return {
      op: Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [signed] }),
      used,
    };
  }
  const payDirect = async (agent: Keypair, id: string, to: string, amount: number, bill: string) =>
    send(agent, (await transferOf(agent, id, to, amount, bill)).op);
  /** The same, outside the rules and really sent, so that the refusal is public. Good for two minutes and no more. */
  async function attemptDirect(agent: Keypair, id: string, to: string, amount: number) {
    const { op, used } = await transferOf(agent, id, to, amount, `attempt ${Date.now()}`, 24);
    return land(agent, id, op, [readsPrice(cfg.oracle)], [used]);
  }

  const attemptAllocate = (agent: Keypair, id: string, venue: string, amount: number) =>
    attempt(agent, id, "allocate", [sym(venue), i128(toUnits(amount)), str("Attempt outside the rules")]);
  const attemptTake = (agent: Keypair, id: string, amount: number) =>
    attempt(agent, id, "withdraw", [addr(agent.publicKey()), i128(toUnits(amount))]);

  // ------------------------------------------------------------------ setup

  async function fund(a: string) {
    // Asking twice for the same account is a 400, which here is a yes.
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${cfg.friendbot}?addr=${a}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (r?.ok || r?.status === 400) return;
      await sleep(1000 * 2 ** i);
    }
    throw new Error("The test network's faucet did not answer. Try again in a minute.");
  }

  /**
   * Test dollars for a new account: a fixed amount from our dispenser or, if it is empty,
   * the faucet's test XLM swapped on Soroswap for the token Blend uses on testnet.
   */
  async function getTestDollars(kp: Signer, xlm: number): Promise<Sent & { amount: number }> {
    await send(kp, Operation.changeTrust({ asset: usdc }));
    try {
      const r = await call(kp, cfg.testDollars, "claim", addr(kp.publicKey()));
      return { ...r, amount: fromUnits(r.result) };
    } catch {
      /* empty: swap instead */
    }
    const path = xdr.ScVal.scvVec([addr(cfg.xlm), addr(cfg.asset.contract)]);
    const out = (await read(cfg.swapRouter, "router_get_amounts_out", i128(toUnits(xlm)), path)) as bigint[];
    const min = (out[1] * 80n) / 100n; // it is test money: a worse price is better than no demo
    const r = await call(
      kp,
      cfg.swapRouter,
      "swap_exact_tokens_for_tokens",
      i128(toUnits(xlm)),
      i128(min),
      path,
      addr(kp.publicKey()),
      u64(Math.floor(Date.now() / 1000) + 600),
    );
    return { ...r, amount: fromUnits(r.result[1]) };
  }

  /** Whether an account can hold the treasury's dollar. On Stellar each one has to accept it first. */
  const accepts = (who: string): Promise<boolean> =>
    read(cfg.asset.contract, "balance", addr(who)).then(
      () => true,
      (e) => {
        if (/Error\(Contract/.test(e.message)) return false;
        throw e;
      },
    );
  const give = (kp: Signer, to: string, amount: number) =>
    call(kp, cfg.asset.contract, "transfer", addr(kp.publicKey()), addr(to), i128(toUnits(amount)));
  const dollarsOf = async (who: string) => fromUnits(await read(cfg.asset.contract, "balance", addr(who)));

  async function deploy(
    deployer: Keypair,
    owner: string,
    agent: string,
    policy = cfg.policy,
  ): Promise<Sent & { id: string }> {
    const salt = Keypair.random().rawPublicKey();
    const places = cfg.venues.filter((v) => v.allowed);
    const r = await send(
      deployer,
      Operation.createCustomContract({
        address: new Address(deployer.publicKey()),
        wasmHash: fromHex(cfg.wasmHash) as any,
        salt: salt as any,
        constructorArgs: [
          addr(owner),
          addr(agent),
          addr(cfg.asset.contract),
          policyVal(policy),
          struct(Object.fromEntries(places.map((v) => [v.id, venueVal(v)]))),
          struct({
            messenger: addr(cfg.cctp.messenger),
            usdc: addr(cfg.cctp.usdc),
            exchange: cfg.cctp.exchange ? addr(cfg.cctp.exchange) : none,
          }),
          addr(cfg.oracle),
        ],
      }),
    );
    return { ...r, id: String(r.result) };
  }

  /**
   * The treasuries of an account, written on the account itself: the contract and the ledger
   * where it began. That is how a person finds them from another computer, with no server of ours.
   */
  const NOTES = Array.from({ length: 10 }, (_, i) => `upbeat.${i + 1}`);
  async function treasuriesOf(account: string): Promise<{ id: string; fromLedger: number; note: string }[]> {
    const accountId = Keypair.fromPublicKey(account).xdrPublicKey();
    const keys = NOTES.map((n) => xdr.LedgerKey.data(new xdr.LedgerKeyData({ accountId, dataName: n })));
    const { entries } = await again(() => server.getLedgerEntries(...keys));
    return entries
      .map((e) => {
        const { dataName, dataValue } = (e.val as any).data,
          v = Uint8Array.from(dataValue.value);
        return {
          id: StrKey.encodeContract(v.slice(0, 32) as any),
          fromLedger: new DataView(v.buffer).getUint32(32),
          note: String(dataName),
        };
      })
      .sort((a, b) => b.fromLedger - a.fromLedger);
  }
  /** Writes it down, and lets the account receive the treasury's dollar: one approval for both. */
  async function remember(owner: Signer, id: string, fromLedger: number): Promise<void> {
    const all = await treasuriesOf(owner.publicKey());
    if (all.some((x) => x.id === id)) return;
    // With no room left, the oldest gives up its place: it still exists, but it is not on the list.
    const name = NOTES.find((n) => all.every((x) => x.note !== n)) ?? all.at(-1)!.note,
      value = new Uint8Array(36);
    value.set(StrKey.decodeContract(id));
    new DataView(value.buffer).setUint32(32, fromLedger);
    await send(owner, Operation.changeTrust({ asset: usdc }), Operation.manageData({ name, value: value as any }));
  }
  /** Any other contract of ours, whose constructor only takes addresses. */
  async function deployContract(kp: Keypair, wasmHash: string, addresses: string[]): Promise<Sent & { id: string }> {
    const r = await send(
      kp,
      Operation.createCustomContract({
        address: new Address(kp.publicKey()),
        wasmHash: fromHex(wasmHash) as any,
        salt: Keypair.random().rawPublicKey() as any,
        constructorArgs: addresses.map(addr),
      }),
    );
    return { ...r, id: String(r.result) };
  }

  return {
    cfg,
    server,
    link,
    read,
    policyVal,
    venueVal,
    holdsDollars,
    unsigned,
    submitSigned,
    send,
    sendNoted,
    outcome,
    call,
    attempt,
    refusedWith,
    priceOf,
    readsPrice,
    state,
    history,
    rate,
    step,
    agentMove,
    deposit,
    withdraw,
    setAgent,
    treasuriesOf,
    remember,
    setPaused,
    setPolicy,
    setVenue,
    ownerRecall,
    attemptAllocate,
    attemptTake,
    attemptDirect,
    payDirect,
    paidDirect,
    signedPayment,
    fund,
    getTestDollars,
    accepts,
    give,
    dollarsOf,
    deploy,
    deployContract,
  };
}
export type Treasury = ReturnType<typeof createTreasury>;
