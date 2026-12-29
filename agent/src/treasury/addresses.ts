/**
 * The networks we pay on, and how an address on each one is written and kept by the contract.
 * It asks nobody anything: the same address always gives the same bytes.
 */
import { Keypair, StrKey, hash } from "@stellar/stellar-sdk";
import { Point } from "@noble/ed25519";
import { fromHex as unhex, toHex as hex } from "./values.ts";

const STELLAR_DOMAIN = 27;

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
export function unbase58(s: string): Uint8Array | null {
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
export const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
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
export function solanaAccount(owner: Uint8Array): Uint8Array {
  for (let bump = 255; bump >= 0; bump--) {
    const seed = join(
      owner,
      TOKEN_PROGRAM,
      SOLANA_USDC,
      Uint8Array.of(bump),
      ATA_PROGRAM,
      new TextEncoder().encode("ProgramDerivedAddress"),
    );
    const h = Uint8Array.from(hash(seed as any));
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
/** Where the dollars land: on Solana, the token account of that wallet. Elsewhere, the address itself. */
export const accountBytes = (net: Network, a: string) =>
  net.kind === "solana" ? solanaAccount(walletBytes(net, a)) : walletBytes(net, a);
