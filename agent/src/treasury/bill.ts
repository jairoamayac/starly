/**
 * Experimental. A treasury whose agent can only pay bills that the supplier signed.
 *
 * The contract in contracts/bill-gate takes the agent's place in the treasury. The supplier signs
 * the bill with the same wallet that gets paid, on an EVM network, and the contract reads from the
 * signature who made it. So the agent's key, alone, sends nothing out.
 */
import { Contract, Keypair, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { fromHex, toHex, toUnits, type Sent, type Treasury } from "./core.ts";
import type { Crosschain, Network } from "./crosschain.ts";

export type BillToPay = {
  network: Network;
  /** In dollars. */
  amount: number;
  number: string;
  /** The last moment it can be paid, in seconds. */
  due: number;
};
export type SignedBill = BillToPay & { signature: string };

/** The refusals of the gate itself. The rest are the treasury's. */
export const GATE_REFUSALS: Record<string, string> = { "#101": "BillExpired", "#102": "BadBill" };

/** What the supplier's wallet is asked to sign: EIP-712, so it shows each field. */
export const typedBill = (treasury: string, b: BillToPay) =>
  ({
    domain: { name: "Upbeat", version: "1" },
    types: {
      Bill: [
        { name: "treasury", type: "bytes32" },
        { name: "network", type: "uint32" },
        { name: "amount", type: "uint256" },
        { name: "number", type: "string" },
        { name: "due", type: "uint64" },
      ],
    },
    primaryType: "Bill",
    message: {
      treasury: `0x${toHex(StrKey.decodeContract(treasury))}`,
      network: b.network.domain,
      amount: BigInt(Math.round(b.amount * 1e6)),
      number: b.number,
      due: BigInt(b.due),
    },
  }) as const;

export function createGate(t: Treasury, x: Crosschain) {
  const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" }),
    str = (s: string) => nativeToScVal(s, { type: "string" });
  const billVal = (b: BillToPay) =>
    xdr.ScVal.scvMap(
      Object.entries({
        amount: i128(BigInt(Math.round(b.amount * 1e6))),
        due: nativeToScVal(b.due, { type: "u64" }),
        network: xdr.ScVal.scvU32(b.network.domain),
        number: str(b.number),
      }).map(([k, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val })),
    );
  /** A wallet's signature is r, s and one last byte that says which of the two possible keys it was. */
  const args = (b: SignedBill, fee: number, reason: string) => {
    const s = fromHex(b.signature.replace(/^0x/, ""));
    return [
      billVal(b),
      xdr.ScVal.scvBytes(s.slice(0, 64) as any),
      xdr.ScVal.scvU32(s[64] >= 27 ? s[64] - 27 : s[64]),
      i128(toUnits(fee)),
      str(reason.slice(0, 200)),
    ];
  };

  /** What the supplier signs, as the gate itself writes it. A wallet works it out from `typedBill`. */
  const message = (gate: string, b: BillToPay): Promise<Uint8Array> => t.read(gate, "hash", billVal(b));
  /** One gate for one treasury. The owner then names it as the agent. */
  const deploy = (agent: Keypair, id: string) => t.deployContract(agent, t.cfg.billGate, [agent.publicKey(), id]);
  const move = (
    agent: Keypair,
    gate: string,
    what: "allocate" | "recall",
    place: string,
    amount: number,
    why: string,
  ) => t.call(agent, gate, what, xdr.ScVal.scvSymbol(place), i128(toUnits(amount)), str(why));
  async function pay(agent: Keypair, gate: string, b: SignedBill): Promise<Sent> {
    if (t.cfg.cctp.exchange) await x.stock(agent, b.amount); // testnet only
    return t.call(agent, gate, "pay", ...args(b, await x.fee(b.network), `Bill ${b.number}, signed by the supplier`));
  }
  /** Hands in a bill that will be refused and really sends it, so the refusal is public. */
  const attemptPay = (agent: Keypair, gate: string, id: string, b: SignedBill, supplier: Uint8Array) =>
    t.attempt(
      agent,
      id,
      "pay",
      args(b, 0.2, "Attempt with a stolen key"),
      [
        new Contract(gate).call("hash", billVal(b)),
        new Contract(id).call(
          "is_paid",
          xdr.ScVal.scvU32(b.network.domain),
          xdr.ScVal.scvBytes(supplier as any),
          str(b.number),
        ),
        t.readsPrice(t.cfg.oracle),
      ],
      gate,
    );
  return { message, deploy, move, pay, attemptPay };
}
