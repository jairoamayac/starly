/**
 * The supplier's side of a signed bill. In the test it is a throwaway key made here, or the
 * wallet that the visitor already has on an Ethereum-style network, whose key we never see.
 */
import { secp256k1 } from "@noble/curves/secp256k1";
import { keccak_256 } from "@noble/hashes/sha3";
import { typedBill, type BillToPay } from "../../../agent/src/treasury/bill";
import { fromHex, toHex } from "../../../agent/src/treasury/core";

/** `key` is only there for the ones made here. */
export type Supplier = { address: string; key?: string };

type Wallet = { request(q: { method: string; params?: unknown[] }): Promise<any> };
const wallet = () => (window as { ethereum?: Wallet }).ethereum;
export const hasWallet = () => !!wallet();

export function testSupplier(): Supplier {
  const key = secp256k1.utils.randomPrivateKey(),
    open = secp256k1.getPublicKey(key, false).slice(1); // without the byte that says how it is written
  return { key: toHex(key), address: `0x${toHex(keccak_256(open).slice(12))}` };
}
/** `message` is what the contract will hash, so both read the same bill. */
export function signWithKey(key: string, message: Uint8Array): string {
  const s = secp256k1.sign(keccak_256(message), fromHex(key));
  return `0x${s.toCompactHex()}${(27 + s.recovery).toString(16)}`;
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
