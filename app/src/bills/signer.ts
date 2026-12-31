/**
 * The supplier's side of a signed bill. In a test it is a throwaway key made here, or the
 * wallet that the visitor already has on an Ethereum-style network, whose key we never see.
 */
import { secp256k1 } from "@noble/curves/secp256k1";
import { keccak_256 } from "@noble/hashes/sha3";
import { signedSlip, typedBill, type BillToPay, type SignedBill } from "../../../agent/src/treasury/bill";
import { fromHex, toHex } from "../../../agent/src/treasury/core";
import { cfg } from "../treasury/store";

/** `key` is only there for the ones made here. */
export type Supplier = { address: string; key?: string };

type Wallet = { request(q: { method: string; params?: unknown[] }): Promise<any> };
const wallet = () => (window as { ethereum?: Wallet }).ethereum;
export const hasWallet = () => !!wallet();

/** The address of an open key, without the byte that says how it is written. */
const addressOf = (open: Uint8Array) => `0x${toHex(keccak_256(open.slice(1)).slice(12))}`;
export function testSupplier(): Supplier {
  const key = secp256k1.utils.randomPrivateKey();
  return { key: toHex(key), address: addressOf(secp256k1.getPublicKey(key, false)) };
}
/** A test wallet that stays in this browser, so that a second bill comes from the same person. */
export function myTestWallet(): Supplier {
  const KEY = "starly_supplier",
    key = localStorage.getItem(KEY);
  if (key) return { key, address: addressOf(secp256k1.getPublicKey(key, false)) };
  const made = testSupplier();
  localStorage.setItem(KEY, made.key!);
  return made;
}

const text = (s: string) => keccak_256(new TextEncoder().encode(s));
const word = (v: string | number | bigint) =>
  fromHex((typeof v === "string" ? v.slice(2) : BigInt(v).toString(16)).padStart(64, "0"));
/** What a wallet hashes before it signs (EIP-712), and what the contract works out again to know who signed. */
function digest(treasury: string, b: BillToPay): Uint8Array {
  const { domain, types, message } = typedBill(treasury, b),
    shape = `Bill(${types.Bill.map((f) => `${f.type} ${f.name}`).join()})`;
  const hash = (...parts: Uint8Array[]) => keccak_256(Uint8Array.from(parts.flatMap((p) => [...p])));
  return hash(
    Uint8Array.of(0x19, 0x01),
    hash(text("EIP712Domain(string name,string version)"), text(domain.name), text(domain.version)),
    hash(text(shape), ...types.Bill.map((f) => (f.type === "string" ? text : word)(message[f.name] as string))),
  );
}
export function signWithKey(key: string, treasury: string, b: BillToPay): string {
  const s = secp256k1.sign(digest(treasury, b), fromHex(key));
  return `0x${s.toCompactHex()}${(27 + s.recovery).toString(16)}`;
}
/** The address that signed exactly this. If anything was changed on the way, it is a stranger's. */
export function whoSigned(treasury: string, b: SignedBill): string | null {
  // A signature on Stellar does not say whose it is: the bill does, and here it is checked.
  if (b.network.kind === "stellar") return b.by && b.desk && signedSlip(b.desk, b.by, b, cfg.passphrase) ? b.by : null;
  try {
    const s = fromHex(b.signature.slice(2)),
      open = secp256k1.Signature.fromCompact(s.slice(0, 64))
        .addRecoveryBit(s[64] >= 27 ? s[64] - 27 : s[64])
        .recoverPublicKey(digest(treasury, b));
    return addressOf(open.toRawBytes(false));
  } catch {
    return null;
  }
}

export async function connect(): Promise<Supplier> {
  const [address] = await wallet()!.request({ method: "eth_requestAccounts" });
  return { address: address.toLowerCase() };
}
/** The wallet shows each field of the bill, and its owner decides. */
export function askWallet(address: string, treasury: string, b: BillToPay): Promise<string> {
  const { types, ...bill } = typedBill(treasury, b),
    EIP712Domain = ["name", "version"].map((name) => ({ name, type: "string" }));
  const text = JSON.stringify({ ...bill, types: { EIP712Domain, ...types } }, (_, v) =>
    typeof v === "bigint" ? String(v) : v,
  );
  return wallet()!.request({ method: "eth_signTypedData_v4", params: [address, text] });
}
