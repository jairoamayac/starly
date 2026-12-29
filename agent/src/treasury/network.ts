/**
 * Talking to Stellar: read, sign, send, wait, and ask later what became of something. It knows
 * nothing about treasuries, only that nothing may be sent twice or lost without a trace.
 */
import {
  Account,
  Address,
  Contract,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { verdict } from "./rules.ts";
import { toHex } from "./values.ts";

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
  /** The account it gives orders for, when it is one of several people behind it (see people.ts). */
  actsFor?: string;
  /**
   * Its signature is not enough: this passes the order on, and somebody else signs and sends it.
   * We wait for them, unless the signal says that it is no longer wanted.
   */
  passOn?(half: { order: string; hash: string; until: number }): AbortSignal | void;
};
/** How long the second person has to approve an order. */
const TWO_PEOPLE = 1800;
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
const SILENT = "The network did not answer. Try again in a moment.";
/** Shared test nodes answer "queue full" now and then. For reads, and for what is safe to repeat. */
export async function again<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await job();
    } catch (e) {
      const text = (e as Error)?.message || SILENT;
      if (i === 3 && /^(timeout of|Network Error|fetch failed|Request failed)/.test(text)) throw new Error(SILENT);
      if (i === 3 || /not found/i.test(text)) throw e instanceof Error ? e : new Error(text);
      await sleep(700 * 2 ** i);
    }
  }
}
/** What to do about a transaction that the network turns away before it runs. */
const WHY_NOT: Record<string, string> = {
  txBadAuth: "The signature is not from the right account, or one is not enough.",
  txTooLate: "It took too long to be signed. Do it again.",
  txInsufficientBalance: "The account has no money for the network's fee.",
  opBadAuth: "One signature is not enough: another person has to approve it.",
};

/** Where it runs. The rest of what a treasury needs to know is in `TreasuryConfig`. */
export type NetworkConfig = { rpcUrl: string; passphrase: string; explorer: string };

export function createNetwork(cfg: NetworkConfig) {
  const server = new rpc.Server(cfg.rpcUrl, { timeout: 12_000 }); // a node that hangs is asked again
  const reader = new Account(StrKey.encodeEd25519PublicKey(new Uint8Array(32) as any), "0");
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

  async function wait(
    h: string,
    until = 0,
    stop?: AbortSignal,
    resend?: () => Promise<unknown>,
  ): Promise<rpc.Api.GetTransactionResponse> {
    // A transaction is good for a minute, so after this there is nothing left to wait for here.
    const end = (until || Date.now() + 60_000) + 15_000;
    for (let i = 1; Date.now() < end; i++) {
      const r = await again(() => server.getTransaction(h));
      if (r.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return r;
      if (stop?.aborted)
        throw new Error("You stopped waiting. Until it expires, that order still works if they sign it.");
      // A busy network can take a transaction and then drop it. It is the same signed one, so it counts once.
      if (i % 10 === 0) await resend?.().catch(() => {});
      await sleep(until ? 2000 : 1000);
    }
    throw new Error(
      until
        ? "The second person did not approve it in time, so nothing changed."
        : "The network is taking too long to confirm. Check again in a minute.",
    );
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
      const why = (r.errorResult as any)?.result,
        code =
          r.status === "ERROR" &&
          String(why?.results?.find((x: any) => x.type !== "opInner")?.type ?? why?.type ?? "error");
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

  /** Sends it and waits for the end. Done or failed, its number is used. With `passOn`, somebody else sends it. */
  async function finish(
    tx: any,
    passOn?: Signer["passOn"],
  ): Promise<{ hash: string; r: rpc.Api.GetTransactionResponse }> {
    const until = passOn && Number(tx.timeBounds.maxTime) * 1000,
      hash = passOn ? toHex(tx.hash()) : await submit(tx);
    const stop = passOn?.({ order: tx.toXDR(), hash, until: until! });
    // If the answer is late the operation may still go through, so the error carries its code.
    const r = await wait(hash, until, stop || undefined, passOn ? undefined : () => server.sendTransaction(tx)).catch(
      (e) => {
        throw Object.assign(e, !passOn && { hash });
      },
    );
    const { source, sequence } = "innerTransaction" in tx ? tx.innerTransaction : tx;
    used.set(source, BigInt(sequence));
    if ("ledger" in r) ledger = Math.max(ledger, r.ledger);
    return { hash, r };
  }

  /** An account that was just opened can take a moment to reach every node, even one that already signed. */
  async function accountOf(who: string) {
    for (let i = 0; ; i++) {
      try {
        const found = await again(() => server.getAccount(who)),
          last = used.get(who) ?? 0n;
        return BigInt(found.sequenceNumber()) < last ? new Account(who, String(last)) : found;
      } catch (e) {
        if (!/not found/i.test((e as Error).message)) throw e;
        if (i === 10) throw new Error("The network does not see that account yet. Try again in a moment.");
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
    const b = new TransactionBuilder(await accountOf(kp.actsFor ?? kp.publicKey()), {
      fee: "1000000",
      networkPassphrase: cfg.passphrase,
    });
    ops.forEach((o) => b.addOperation(o));
    let tx: any = b.setTimeout(kp.passOn ? TWO_PEOPLE : kp.reads ? 300 : 60).build();
    if (tx.operations.some((o: any) => o.type === "invokeHostFunction")) tx = await withRoom(tx);
    await signWith(kp, tx);
    signed?.(toHex(tx.hash()), Number(tx.timeBounds.maxTime) * 1000 - 60_000);
    const { hash, r } = await finish(tx, kp.passOn);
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
      // A little over what the biggest order that goes through takes. A block shares 400,000 bytes of reading
      // among everybody: with 100,000 here, a few refusals at once filled it and the rest were left out.
      .setResources(20_000_000, 2_000, writes.length ? 5_000 : 0)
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

  return {
    server,
    link,
    read,
    send,
    sendNoted,
    outcome,
    unsigned,
    submitSigned,
    call,
    attempt,
    land,
    refusedWith,
  };
}
export type Net = ReturnType<typeof createNetwork>;
