/**
 * Dollars from Stellar to other networks, with Circle's CCTP.
 *
 * The dollars are burned on Stellar and minted on the other side, so there is no bridge
 * holding them. Circle's Forwarding Service does the last step and takes its fee from the
 * amount: whoever receives needs no gas, and we need no server.
 *
 * Testnet has two different test dollars: Blend's, which the treasury uses, and Circle's,
 * the one that travels. `prepare` exchanges them one to one. On mainnet they are the same
 * USDC and that step goes away.
 */
import { Address, Asset, Contract, Keypair, Operation, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import {
  NETWORKS,
  STELLAR,
  join,
  networkOf,
  solanaAccount,
  unbase58,
  validAddress,
  walletBytes,
  type Network,
} from "./addresses.ts";
export * from "./addresses.ts";
export { payeeKey } from "./rules.ts";
import {
  again,
  fromHex as unhex,
  toHex as hex,
  toUnits,
  type Noted,
  type Treasury,
  sleep,
  type Signer,
} from "./core.ts";

const CIRCLE = "https://iris-api-sandbox.circle.com/v2";
const MESSENGER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
export const CIRCLE_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const HOOK = unhex("636374702d666f7277617264000000000000000000000000"); // "cctp-forward"
async function destination(net: Network, to: string): Promise<{ recipient: Uint8Array; hook: Uint8Array }> {
  if (net.kind === "evm") return { recipient: walletBytes(net, to), hook: join(HOOK, new Uint8Array(8)) };
  const owner = unbase58(to)!;
  // Asks Circle to open the token account if the wallet has none yet.
  return { recipient: solanaAccount(owner), hook: join(HOOK, Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 33, 1), owner) };
}

// -------------------------------------------------------------------- transfer

/** On its way, signed by Circle, there, or returned with a problem. */
export type Arrival = { state: "sent" | "confirmed" | "arrived" | "failed"; tx?: string };

export function createCrosschain(t: Treasury) {
  const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(b as any);
  const addr = (a: string) => new Address(a).toScVal();
  const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
  const u32 = (v: number) => xdr.ScVal.scvU32(v);

  /** Circle's delivery fee, in dollars. It comes out of the amount sent. */
  async function fee(net: Network): Promise<number> {
    if (net.kind === "stellar") return 0;
    const url = `${CIRCLE}/burn/USDC/fees/${STELLAR.domain}/${net.domain}?forward=true${net.kind === "solana" ? "&includeRecipientSetup=true" : ""}`;
    // Asking moves nothing, so a stumble of Circle's is asked again before a bill has to wait.
    for (let tries = 3; ; await sleep(700)) {
      const list = await fetch(url, { signal: AbortSignal.timeout(10_000) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const q = Array.isArray(list) && list.find((x: any) => x.finalityThreshold === 2000);
      if (q?.forwardFee) return q.forwardFee.high / 1e6;
      if (--tries === 0) throw new Error("Circle did not quote a fee. Try again in a moment.");
    }
  }

  const balance = (who: string) =>
    t.read(CIRCLE_USDC, "balance", addr(who)).then(
      (v) => Number(v) / 1e7,
      () => 0,
    );

  /** Buys Circle's test dollars with the faucet's test XLM. */
  const buy = (kp: Signer, amount: number) =>
    t.send(
      kp,
      Operation.changeTrust({ asset: USDC }),
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: String(Math.ceil(amount * 2 + 5)),
        destination: kp.publicKey(),
        destAsset: USDC,
        destAmount: amount.toFixed(7),
      }),
    );

  /**
   * Testnet only: make sure the exchange has the dollars that a payment needs. It leaves a
   * little more than that, so the next payment does not have to buy first.
   */
  async function stock(kp: Signer, amount: number, spare = 100): Promise<void> {
    const there = await balance(t.cfg.cctp.exchange);
    if (there >= amount) return;
    const short = Math.round((amount + spare - there) * 1e7) / 1e7;
    await buy(kp, short);
    await t.send(
      kp,
      new Contract(CIRCLE_USDC).call("transfer", addr(kp.publicKey()), addr(t.cfg.cctp.exchange), i128(toUnits(short))),
    );
  }

  /** Testnet only: swap Blend's test dollars for Circle's, one to one. Safe to repeat. */
  async function prepare(from: Signer, amount: number): Promise<void> {
    const short = Math.round((amount - (await balance(from.publicKey()))) * 1e7) / 1e7;
    if (short <= 0) return;
    await buy(from, short);
    await t.give(from, t.cfg.testDollars, short);
  }

  /**
   * Burn on Stellar. Returns the transaction the arrival is tracked by, and gives it to
   * `signed` before it is sent (see `outcome` in core.ts). The permission that goes first
   * moves nothing, so if that is where it stops, there is nothing to look for.
   */
  async function burn(
    from: Signer,
    net: Network,
    to: string,
    amount: number,
    maxFee: number,
    signed?: Noted,
  ): Promise<string> {
    if (!validAddress(net, to)) throw new Error("That address does not belong to this network");
    if (amount <= maxFee) throw new Error("The amount does not cover the delivery fee");
    const { recipient, hook } = await destination(net, to);
    const units = toUnits(amount);
    const { sequence } = await again(() => t.server.getLatestLedger());
    // Exactly this amount, for a few minutes: Circle's contract can never pull more.
    await t.send(
      from,
      new Contract(CIRCLE_USDC).call(
        "approve",
        addr(from.publicKey()),
        addr(MESSENGER),
        i128(units),
        u32(sequence + 200),
      ),
    );
    const r = await t.sendNoted(
      from,
      [
        new Contract(MESSENGER).call(
          "deposit_for_burn_with_hook",
          addr(from.publicKey()),
          i128(units),
          u32(net.domain),
          bytes(recipient),
          addr(CIRCLE_USDC),
          bytes(new Uint8Array(32)),
          i128(toUnits(maxFee)),
          u32(2000),
          bytes(hook),
        ),
      ],
      signed,
    );
    return r.hash;
  }

  async function arrival(burnTx: string): Promise<Arrival> {
    const r = await fetch(`${CIRCLE}/messages/${STELLAR.domain}?transactionHash=${burnTx}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return { state: "sent" };
    const m = (await r.json()).messages?.[0];
    if (!m) return { state: "sent" };
    // The other network's transaction only counts once Circle says it went through.
    const f = String(m.forwardState ?? "").toUpperCase();
    if (/FAIL/.test(f)) return { state: "failed", tx: m.forwardTxHash || undefined };
    if (m.forwardTxHash && /CONFIRMED|COMPLETE/.test(f)) return { state: "arrived", tx: m.forwardTxHash };
    return { state: m.status === "complete" ? "confirmed" : "sent" };
  }

  return { fee, balance, buy, stock, prepare, burn, arrival };
}
export type Crosschain = ReturnType<typeof createCrosschain>;
