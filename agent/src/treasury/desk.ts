/**
 * Signed bills for suppliers on Stellar (contracts/bill-desk).
 *
 * The gate pays through Circle, so it cannot pay someone on Stellar. With the lock on, the money
 * of such a bill goes to a desk that the owner allowed, as one more place, and it only leaves the
 * desk with the supplier's own authorization: a Soroban entry that names that desk, the amount,
 * the number and the last day. The network checks it against the supplier's account.
 */
import { Address, Contract, Keypair, Operation, StrKey, hash, xdr } from "@stellar/stellar-sdk";
import type { Net } from "./network.ts";
import { addr, fromHex, i128, str, toHex, toUnits, u64 } from "./values.ts";

/** The treasury's own name for the desk, among its places. */
export const DESK = "bills";
/** What the supplier authorizes, besides who they are and at which desk. */
export type Slip = { amount: number; number: string; due: number };

/** In a link it is one word: a number that is used once, the last ledger where it works, and the signature. */
export const STELLAR_SIGNATURE = /^st:-?\d{1,19}:\d{1,10}:[0-9a-f]{128}$/;
const parts = (s: string) => {
  const [, nonce, last, signature] = s.split(":");
  return { nonce: BigInt(nonce), last: Number(last), signature: fromHex(signature) };
};
/** The last ledger where a signature works. */
export const lastLedger = (s: string) => parts(s).last;

const order = (desk: string, supplier: string, b: Slip) =>
  new xdr.InvokeContractArgs({
    contractAddress: new Address(desk).toScAddress(),
    functionName: "pay",
    args: [addr(supplier), i128(toUnits(b.amount)), str(b.number), u64(b.due)],
  });
const invocation = (call: xdr.InvokeContractArgs) =>
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call),
    subInvocations: [],
  });

/** What a wallet is asked to sign, and shows: one call, to one contract, with these four things. */
export type ToSign = { xdr: string; nonce: bigint; last: number };
const preimage = (desk: string, supplier: string, b: Slip, passphrase: string, nonce: bigint, last: number) =>
  xdr.HashIdPreimage.envelopeTypeSorobanAuthorization(
    new xdr.HashIdPreimageSorobanAuthorization({
      networkId: hash(new TextEncoder().encode(passphrase) as any),
      nonce,
      signatureExpirationLedger: last,
      invocation: invocation(order(desk, supplier, b)),
    }),
  );
/** `ledger` is the network's last one. It has to work until the bill's last day, and a little more. */
export function toSign(desk: string, supplier: string, b: Slip, passphrase: string, ledger: number): ToSign {
  const nonce = new DataView(crypto.getRandomValues(new Uint8Array(8)).buffer).getBigInt64(0),
    last = ledger + Math.min(Math.ceil((b.due - Date.now() / 1000) / 5) + 720, 3_000_000);
  return { xdr: preimage(desk, supplier, b, passphrase, nonce, last).toXDR("base64"), nonce, last };
}
export const written = (s: ToSign, signature: Uint8Array) => `st:${s.nonce}:${s.last}:${toHex(signature)}`;
const digest = (x: string) => hash(xdr.HashIdPreimage.fromXDR(x, "base64").toXDR() as any);
/** What is signed in the end, for whoever only signs hashes: an account that somebody opened with an email. */
export const hashOf = (s: ToSign): Uint8Array => digest(s.xdr);
export const signSlip = (key: Keypair, s: ToSign) => written(s, key.sign(digest(s.xdr)));

/** Whether that account signed exactly this, for this desk. The network asks the same before it pays. */
export function signedSlip(desk: string, supplier: string, b: Slip & { signature: string }, passphrase: string) {
  if (!STELLAR_SIGNATURE.test(b.signature) || !StrKey.isValidContract(desk)) return false;
  try {
    const { nonce, last, signature } = parts(b.signature);
    return Keypair.fromPublicKey(supplier).verify(
      digest(preimage(desk, supplier, b, passphrase, nonce, last).toXDR("base64")),
      signature as any,
    );
  } catch {
    return false;
  }
}

export function createDesk(net: Net) {
  /** The order, with the supplier's authorization inside. */
  function ordered(desk: string, supplier: string, b: Slip & { signature: string }) {
    const { nonce, last, signature } = parts(b.signature),
      call = order(desk, supplier, b),
      signed = new Map<string, xdr.ScVal>([
        ["public_key", xdr.ScVal.scvBytes(StrKey.decodeEd25519PublicKey(supplier) as any)],
        ["signature", xdr.ScVal.scvBytes(signature as any)],
      ]);
    const entry = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
        new xdr.SorobanAddressCredentials({
          address: new Address(supplier).toScAddress(),
          nonce,
          signatureExpirationLedger: last,
          signature: xdr.ScVal.scvVec([
            xdr.ScVal.scvMap([...signed].map(([k, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val }))),
          ]),
        }),
      ),
      rootInvocation: invocation(call),
    });
    return Operation.invokeHostFunction({
      func: xdr.HostFunction.hostFunctionTypeInvokeContract(call),
      auth: [entry],
    });
  }
  /** Hands in the bill. Whoever sends it only pays the network fee. */
  const payAtDesk = (from: Keypair, desk: string, supplier: string, b: Slip & { signature: string }) =>
    net.send(from, ordered(desk, supplier, b));
  /** One that will be refused, and is really sent, so that the refusal is public. */
  function attemptAtDesk(from: Keypair, id: string, desk: string, supplier: string, b: Slip & { signature: string }) {
    const who = new Address(supplier).toScAddress(),
      used = new xdr.LedgerKeyContractData({
        contract: who,
        key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce: parts(b.signature).nonce })),
        durability: xdr.ContractDataDurability.temporary,
      }),
      account = new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(supplier).xdrAccountId() });
    return net.land(
      from,
      id,
      ordered(desk, supplier, b),
      [new Contract(desk).call("is_paid", addr(supplier), str(b.number))],
      [xdr.LedgerKey.contractData(used), xdr.LedgerKey.account(account)],
    );
  }
  const paidAtDesk = (desk: string, supplier: string, number: string): Promise<boolean> =>
    net.read(desk, "is_paid", addr(supplier), str(number));
  return { payAtDesk, attemptAtDesk, paidAtDesk };
}
