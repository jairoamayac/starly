/**
 * A treasury whose agent can only pay bills that the supplier signed. The owner turns it on.
 *
 * The contract in contracts/bill-gate takes the agent's place in the treasury. The supplier signs
 * the bill with the same wallet that gets paid, on an EVM network, and the contract reads from the
 * signature who made it. So the agent's key, alone, sends nothing out.
 */
import { Contract, Keypair, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { fromHex, toHex, toUnits, type Sent as Done, type Signer, type Treasury } from "./core.ts";
import { PAY_NETWORKS, walletBytes, type Crosschain, type Network } from "./crosschain.ts";
import { billNumber, type Bill } from "./rules.ts";
import { i128, str } from "./values.ts";

export type BillToPay = {
  network: Network;
  /** In dollars. */
  amount: number;
  number: string;
  /** The last moment it can be paid, in seconds. */
  due: number;
};
export type SignedBill = BillToPay & { signature: string };
/** Where people have wallets that can sign a bill. */
export const SIGNERS = PAY_NETWORKS.filter((n) => n.kind === "evm");
export const SIGNATURE = /^0x[0-9a-f]{130}$/i;
/** The same bill as the rules see it. `who` is the address that signed it. */
export const signedBy = (who: string, b: SignedBill): Bill => ({
  domain: b.network.domain,
  wallet: toHex(walletBytes(b.network, who)),
  amount: b.amount,
  reference: b.number,
  signature: b.signature,
  due: b.due,
});

/**
 * The company and its supplier talk through two links, with no server in between. The first one
 * asks for a bill, and the second brings it back signed. What they say after the # never leaves
 * the browser. The names are only words that somebody typed: the signature is what counts.
 */
export type Ask = { treasury: string; company: string };
export type Sent = { treasury: string; from: string; bill: SignedBill };
const query = (link: string, page: string) => {
  const at = link.indexOf(`#${page}?`);
  return at < 0 ? null : new URLSearchParams(link.slice(at + page.length + 2).trim());
};
const words = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
export const askLink = (a: Ask) => `#sign?${new URLSearchParams({ t: a.treasury, to: a.company })}`;
export function readAsk(link: string): Ask | null {
  const q = query(link, "sign"),
    treasury = q?.get("t") ?? "";
  return q && StrKey.isValidContract(treasury) ? { treasury, company: words(q.get("to")) } : null;
}
export const billLink = ({ treasury, from, bill }: Sent) =>
  `#signed?${new URLSearchParams({
    t: treasury,
    from,
    net: bill.network.id,
    amount: String(bill.amount),
    number: bill.number,
    due: String(bill.due),
    sig: bill.signature,
  })}`;
export function readBill(link: string): Sent | null {
  const q = query(link, "signed");
  if (!q) return null;
  const get = (k: string) => q.get(k) ?? "",
    [treasury, number, signature] = ["t", "number", "sig"].map(get),
    network = SIGNERS.find((n) => n.id === get("net")),
    [amount, due] = [get("amount"), get("due")].map(Number);
  const fine =
    StrKey.isValidContract(treasury) &&
    SIGNATURE.test(signature) &&
    amount > 0 &&
    amount <= 1e6 &&
    Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6 &&
    Number.isSafeInteger(due) &&
    due > 0 &&
    // The contract tells bills apart letter by letter, so each number is written in only one way.
    number !== "" &&
    billNumber(number) === number &&
    new TextEncoder().encode(number).length <= 64;
  return fine && network
    ? { treasury, from: words(q.get("from")), bill: { network, amount, number, due, signature } }
    : null;
}

/** The refusals of the gate itself. The rest are the treasury's. */
export const GATE_REFUSALS: Record<string, string> = { "#101": "BillExpired", "#102": "BadBill" };

/**
 * What the supplier's wallet is asked to sign: EIP-712, so it shows each field. The name is the
 * product's first one, Upbeat, because the gates on the network only accept a bill signed with it.
 */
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

/** Only signed bills from now on: the owner names, as the agent, a gate that listens to the agent's key. */
export async function lock(t: Treasury, owner: Signer, agent: Keypair, id: string) {
  const gate = await t.deployContract(agent, t.cfg.billGate, [agent.publicKey(), id]);
  return { gate: gate.id, made: gate.hash, hash: (await t.setAgent(owner, id, gate.id)).hash };
}

export function createGate(t: Treasury, x: Crosschain) {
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

  async function pay(agent: Keypair, gate: string, b: SignedBill): Promise<Done> {
    if (t.cfg.cctp.exchange) await x.stock(agent, b.amount); // testnet only
    return t.call(agent, gate, "pay", ...args(b, await x.fee(b.network), `Bill ${b.number}, signed by the supplier`));
  }
  /** Any call that reads the gate, so that a refused order can name what it reads. */
  const reads = (gate: string, b: BillToPay) => new Contract(gate).call("hash", billVal(b));
  /** The same through the gate for a move of money that breaks a rule. */
  const attemptAllocate = (agent: Keypair, gate: string, id: string, place: string, amount: number) =>
    t.attempt(
      agent,
      id,
      "allocate",
      [xdr.ScVal.scvSymbol(place), i128(toUnits(amount)), str("Attempt outside the rules")],
      [reads(gate, { network: SIGNERS[0], amount: 1, number: "-", due: 1 })],
      gate,
    );
  /** Hands in a bill that will be refused and really sends it, so the refusal is public. */
  const attemptPay = (agent: Keypair, gate: string, id: string, b: SignedBill, supplier: Uint8Array) =>
    t.attempt(
      agent,
      id,
      "pay",
      args(b, 0.2, "Attempt with a stolen key"),
      [
        reads(gate, b),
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
  return { pay, attemptPay, attemptAllocate };
}
