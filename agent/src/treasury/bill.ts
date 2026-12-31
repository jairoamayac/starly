/**
 * A treasury whose agent can only pay bills that the supplier signed. The owner turns it on.
 *
 * The contract in contracts/bill-gate takes the agent's place in the treasury. The supplier signs
 * the bill with the same wallet that gets paid, on an EVM network, and the contract reads from the
 * signature who made it. So the agent's key, alone, sends nothing out. A supplier on Stellar signs
 * with their account, and is paid at a desk of the treasury (desk.ts).
 */
import { Contract, Keypair, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { fromHex, toHex, toUnits, type Sent as Done, type Signer, type Treasury } from "./core.ts";
import { PAY_NETWORKS, STELLAR, walletBytes, type Crosschain, type Network } from "./crosschain.ts";
import { DESK, STELLAR_SIGNATURE } from "./desk.ts";
export { DESK, hashOf, signSlip, signedSlip, toSign, written } from "./desk.ts";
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
/**
 * An Ethereum signature says by itself who made it. One on Stellar does not, so a bill from there
 * also says whose it is and at which desk it is paid. Both are checked against the signature.
 */
export type SignedBill = BillToPay & { signature: string; by?: string; desk?: string };
/** Ethereum-style networks, where the signature says who made it. Stellar is apart: it needs a desk. */
export const SIGNERS = PAY_NETWORKS.filter((n) => n.kind === "evm");
/** Whether a signature is written the way that people on that network sign. */
export const looksSigned = (net: Network, signature: string) =>
  (net.kind === "stellar" ? STELLAR_SIGNATURE : /^0x[0-9a-f]{130}$/i).test(signature);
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
export type Ask = { treasury: string; company: string; desk?: string };
export type Sent = { treasury: string; from: string; bill: SignedBill };
const query = (link: string, page: string) => {
  const at = link.indexOf(`#${page}?`);
  return at < 0 ? null : new URLSearchParams(link.slice(at + page.length + 2).trim());
};
const words = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
export const askLink = (a: Ask) =>
  `#sign?${new URLSearchParams({ t: a.treasury, to: a.company, ...(a.desk && { d: a.desk }) })}`;
export function readAsk(link: string): Ask | null {
  const q = query(link, "sign"),
    treasury = q?.get("t") ?? "",
    desk = q?.get("d") ?? "";
  return q && StrKey.isValidContract(treasury)
    ? { treasury, company: words(q.get("to")), ...(StrKey.isValidContract(desk) && { desk }) }
    : null;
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
    ...(bill.by && { by: bill.by }),
    ...(bill.desk && { d: bill.desk }),
  })}`;
export function readBill(link: string): Sent | null {
  const q = query(link, "signed");
  if (!q) return null;
  const get = (k: string) => q.get(k) ?? "",
    [treasury, number, signature] = ["t", "number", "sig"].map(get),
    network = [STELLAR, ...SIGNERS].find((n) => n.id === get("net")),
    [by, desk] = [get("by"), get("d")],
    home = network === STELLAR,
    [amount, due] = [get("amount"), get("due")].map(Number);
  const fine =
    StrKey.isValidContract(treasury) &&
    !!network &&
    looksSigned(network, signature) &&
    (!home || (StrKey.isValidEd25519PublicKey(by) && StrKey.isValidContract(desk))) &&
    amount > 0 &&
    amount <= 1e6 &&
    Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6 &&
    Number.isSafeInteger(due) &&
    due > 0 &&
    // The contract tells bills apart letter by letter, so each number is written in only one way.
    number !== "" &&
    billNumber(number) === number &&
    new TextEncoder().encode(number).length <= 64;
  return fine
    ? {
        treasury,
        from: words(q.get("from")),
        bill: { network, amount, number, due, signature, ...(home && { by, desk }) },
      }
    : null;
}

/** The refusals of the gate and the desk. The rest are the treasury's. */
export const GATE_REFUSALS: Record<string, string> = {
  "#101": "BillExpired",
  "#102": "BadBill",
  "#103": "BillAlreadyPaid",
  "#104": "SupplierNotApproved",
  "#105": "BillOverMaxPayment",
  "#106": "TreasuryPaused",
  "#107": "OnlyTheTreasury",
};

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

/** The owner allows a desk among the treasury's places, for the signed bills of suppliers on Stellar. */
export async function openDesk(t: Treasury, owner: Signer, agent: Keypair, id: string) {
  const old = await t.deskOf(id);
  if (old?.on) return { desk: old.address };
  const made = old ? undefined : await t.deployContract(agent, t.cfg.billDesk, [id]),
    address = old?.address ?? made!.id,
    { hash } = await t.setVenue(owner, id, { id: DESK, name: DESK, kind: "Defindex", address, allowed: true }, true);
  return { desk: address, made: made?.hash, hash };
}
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
