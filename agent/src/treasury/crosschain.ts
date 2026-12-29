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
import { Point } from "@noble/ed25519";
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
const STELLAR_DOMAIN = 27;
const MESSENGER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
export const CIRCLE_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

export type NetworkId = "stellar" | "base" | "solana" | "arc" | "arbitrum" | "avalanche";
export type Network = {
  id: NetworkId;
  name: string;
  domain: number;
  kind: "evm" | "solana" | "stellar";
  tx: (hash: string) => string;
};
/** Stellar itself: the agent pays there without Circle, and the money arrives at once. */
export const STELLAR: Network = {
  id: "stellar",
  name: "Stellar",
  domain: STELLAR_DOMAIN,
  kind: "stellar",
  tx: (h) => `https://stellar.expert/explorer/testnet/tx/${h}`,
};
/** BNB Chain is not here on purpose: Circle's CCTP does not carry USDC to it. */
export const NETWORKS: Network[] = [
  { id: "base", name: "Base", domain: 6, kind: "evm", tx: (h) => `https://sepolia.basescan.org/tx/${h}` },
  {
    id: "solana",
    name: "Solana",
    domain: 5,
    kind: "solana",
    tx: (h) => `https://explorer.solana.com/tx/${h}?cluster=devnet`,
  },
  { id: "arc", name: "Arc", domain: 26, kind: "evm", tx: (h) => `https://testnet.arcscan.app/tx/${h}` },
  { id: "arbitrum", name: "Arbitrum", domain: 3, kind: "evm", tx: (h) => `https://sepolia.arbiscan.io/tx/${h}` },
  { id: "avalanche", name: "Avalanche", domain: 1, kind: "evm", tx: (h) => `https://testnet.snowtrace.io/tx/${h}` },
];
/** Where the agent can pay. */
export const PAY_NETWORKS = [STELLAR, ...NETWORKS];
export const networkOf = (id: string) => PAY_NETWORKS.find((n) => n.id === id)!;
export const networkByDomain = (domain: number) => PAY_NETWORKS.find((n) => n.domain === domain);

// ------------------------------------------------------------------ addresses

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function unbase58(s: string): Uint8Array | null {
  let n = 0n;
  for (const ch of s) {
    const i = B58.indexOf(ch);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const out: number[] = [];
  for (; n > 0n; n >>= 8n) out.unshift(Number(n & 255n));
  for (const ch of s) {
    if (ch !== "1") break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}
export function base58(b: Uint8Array): string {
  let n = b.reduce((a, x) => (a << 8n) | BigInt(x), 0n);
  let s = "";
  for (; n > 0n; n /= 58n) s = B58[Number(n % 58n)] + s;
  for (const x of b) {
    if (x) break;
    s = "1" + s;
  }
  return s;
}
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const onCurve = (b: Uint8Array) => {
  try {
    Point.fromBytes(b);
    return true;
  } catch {
    return false;
  }
};

export function validAddress(net: Network, a: string): boolean {
  if (net.kind === "stellar") return StrKey.isValidEd25519PublicKey(a);
  if (net.kind === "evm") return /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0{40}$/.test(a);
  const b = a.length >= 32 && a.length <= 44 ? unbase58(a) : null;
  // A person's Solana address is a point on the curve; programs and token accounts are not.
  return b?.length === 32 && onCurve(b);
}
/** An address for trying it out. Its key is thrown away, so what lands there stays there. */
export const throwaway = (net: Network) =>
  net.kind === "stellar"
    ? Keypair.random().publicKey()
    : net.kind === "solana"
      ? base58(StrKey.decodeEd25519PublicKey(Keypair.random().publicKey()))
      : `0x${hex(crypto.getRandomValues(new Uint8Array(20)))}`;

const TOKEN_PROGRAM = unbase58("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")!;
const ATA_PROGRAM = unbase58("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")!;
const SOLANA_USDC = unbase58("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU")!;
/** On Solana dollars sit in a token account that belongs to the wallet. */
async function solanaAccount(owner: Uint8Array): Promise<Uint8Array> {
  for (let bump = 255; bump >= 0; bump--) {
    const seed = join(
      owner,
      TOKEN_PROGRAM,
      SOLANA_USDC,
      Uint8Array.of(bump),
      ATA_PROGRAM,
      new TextEncoder().encode("ProgramDerivedAddress"),
    );
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", seed as BufferSource));
    if (!onCurve(h)) return h;
  }
  throw new Error("Could not work out the Solana account");
}
/** An address as the contract keeps it: 32 bytes, with zeros first on EVM networks. */
export const walletBytes = (net: Network, a: string) =>
  net.kind === "evm"
    ? unhex(a.slice(2).toLowerCase().padStart(64, "0"))
    : net.kind === "stellar"
      ? Uint8Array.from(StrKey.decodeEd25519PublicKey(a))
      : unbase58(a)!;
/** The other way around, to show it. */
export const addressOf = (p: { domain: number; wallet: string }) => {
  const kind = networkByDomain(p.domain)?.kind;
  return kind === "stellar"
    ? StrKey.encodeEd25519PublicKey(unhex(p.wallet) as any)
    : kind === "solana"
      ? base58(unhex(p.wallet))
      : `0x${p.wallet.slice(24)}`;
};
export const accountBytes = async (net: Network, a: string) =>
  net.kind === "solana" ? solanaAccount(walletBytes(net, a)) : walletBytes(net, a);

const HOOK = unhex("636374702d666f7277617264000000000000000000000000"); // "cctp-forward"
async function destination(net: Network, to: string): Promise<{ recipient: Uint8Array; hook: Uint8Array }> {
  if (net.kind === "evm") return { recipient: walletBytes(net, to), hook: join(HOOK, new Uint8Array(8)) };
  const owner = unbase58(to)!;
  // Asks Circle to open the token account if the wallet has none yet.
  return { recipient: await solanaAccount(owner), hook: join(HOOK, Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 33, 1), owner) };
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
    const url = `${CIRCLE}/burn/USDC/fees/${STELLAR_DOMAIN}/${net.domain}?forward=true${net.kind === "solana" ? "&includeRecipientSetup=true" : ""}`;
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
    const r = await fetch(`${CIRCLE}/messages/${STELLAR_DOMAIN}?transactionHash=${burnTx}`, {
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
