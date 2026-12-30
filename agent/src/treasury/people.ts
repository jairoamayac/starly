/**
 * More than one person behind the owner. The owner of a treasury is a Stellar account, and a
 * Stellar account can ask for two signatures by itself: no contract changes, and nobody has to
 * trust our code for it. The agent has its own key, so its daily work needs nobody.
 *
 * One person signs an order and passes it on, in a link. The other one reads what the order
 * says in the order itself, never in the link's own words, and adds a second signature.
 */
import {
  Account,
  Address,
  Operation,
  SignerKey,
  StrKey,
  TransactionBuilder,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { accountBytes, addressOf, networkByDomain, validAddress, walletBytes } from "./addresses.ts";
import type { TreasuryConfig } from "./config.ts";
import { again, signWith, type Net, type Sent, type Signer } from "./network.ts";
import { addr, fromUnits, toHex } from "./values.ts";

/**
 * Who can sign for an account, and how many of them it takes to change something. `odd` is whoever is not
 * one person with one signature: a key that counts for two, or a signer that is not a key at all.
 * `freezes`: two are asked for to move money, but one alone can still use up the account's order numbers.
 */
export type People = { all: string[]; needs: number; odd: string[]; freezes: boolean };
/** Nobody can give an order alone. */
export const twoToMove = (p: People) => p.needs > 1 && !p.odd.length;
/** And nobody can leave the account without orders alone either. */
export const isShut = (p: People) => twoToMove(p) && !p.freezes;
/** An order that one person signed: all the other one needs. `until` is when it stops being good. */
export type Half = { order: string; hash: string; until: number };
/** What an order would do, read from the order. Money is in dollars. */
export type Reading = { treasury?: string; owner: string; hash: string; until: number } & (
  | { does: "withdraw"; to: string; amount: number }
  | {
      does: "set_policy";
      cap: number;
      period: number;
      minIdle: number;
      maxPayment: number;
      maxFee: number;
      minPrice: number;
    }
  | { does: "approve_payee"; domain: number; wallet: string; name: string }
  | { does: "set_payee"; domain: number; wallet: string; allowed: boolean }
  | { does: "set_venue"; venue: string; kind: string; address: string; allowed: boolean }
  | { does: "set_paused"; paused: boolean }
  | { does: "set_agent"; agent: string }
  | { does: "owner_recall"; venue: string; amount: number; reason: string }
  | { does: "deposit"; amount: number }
  | { does: "add_person"; who: string }
  | { does: "one_person"; leave: string[] }
);

const dollars = (v: unknown) => fromUnits(v as bigint);
const READ: Record<string, (a: any[]) => object> = {
  withdraw: ([to, amount]) => ({ to: String(to), amount: dollars(amount) }),
  set_policy: ([p]) => ({
    cap: dollars(p.cap),
    period: Number(p.period),
    minIdle: dollars(p.min_idle),
    maxPayment: dollars(p.max_payment),
    maxFee: dollars(p.max_fee),
    minPrice: dollars(p.min_price),
  }),
  approve_payee: ([domain, wallet, account, name]) => {
    // The contract also keeps where the dollars land. On Solana that is another account, and it
    // cannot tell whose it is: an order could show the supplier and send the money to somebody else.
    const net = networkByDomain(domain),
      who = net && addressOf({ domain, wallet: toHex(wallet) });
    if (
      !net ||
      !validAddress(net, who!) ||
      toHex(walletBytes(net, who!)) !== toHex(wallet) ||
      toHex(accountBytes(net, who!)) !== toHex(account)
    )
      throw new Error("Do not sign this. The money would not reach the address it shows.");
    return { domain, wallet: toHex(wallet), name: String(name) };
  },
  set_payee: ([domain, wallet, allowed]) => ({ domain, wallet: toHex(wallet), allowed }),
  set_venue: ([venue, v]) => ({
    venue: String(venue),
    kind: String(v.kind[0]),
    address: String(v.address),
    allowed: v.allowed,
  }),
  set_paused: ([paused]) => ({ paused }),
  set_agent: ([agent]) => ({ agent: String(agent) }),
  owner_recall: ([venue, amount, reason]) => ({
    venue: String(venue),
    amount: dollars(amount),
    reason: String(reason),
  }),
  deposit: ([, amount]) => ({ amount: dollars(amount) }),
};
/** An account can also accept a secret word, a transaction written before or a signed text. All of them have a name. */
const signerOf = (k: string): any =>
  k[0] === "X"
    ? { sha256Hash: StrKey.decodeSha256Hash(k) }
    : k[0] === "T"
      ? { preAuthTx: StrKey.decodePreAuthTx(k) }
      : k[0] === "P"
        ? { ed25519SignedPayload: k }
        : { ed25519PublicKey: k };
const nameOf = (s: any): string =>
  s?.sha256Hash
    ? StrKey.encodeSha256Hash(s.sha256Hash)
    : s?.preAuthTx
      ? StrKey.encodePreAuthTx(s.preAuthTx)
      : (s?.ed25519SignedPayload ?? s?.ed25519PublicKey ?? "");
const leaves = (k: string) => Operation.setOptions({ signer: { ...signerOf(k), weight: 0 } });
/** Back to one person: first the account stops asking for two, and then the others leave. */
const back = (others: string[]) => [
  Operation.setOptions({ lowThreshold: 0, medThreshold: 0, highThreshold: 0 }),
  ...others.map(leaves),
];
/**
 * Whoever would still be able to give orders after going back to one person, besides the owner. The order
 * says who leaves, and only the account knows who is in: a stolen key could write one that leaves itself out.
 */
export const whoStays = (r: Reading, people: People): string[] =>
  r.does === "one_person" ? people.all.filter((k) => k !== r.owner && !r.leave.includes(k)) : [];
/** The link that takes an order to the second person. What it says is read from the order, never from the link. */
export const approveLink = (order: string) =>
  `#approve?o=${order.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
export const orderIn = (link: string) =>
  (new URLSearchParams(link.replace(/^#approve\?/, "")).get("o") ?? "").replaceAll("-", "+").replaceAll("_", "/");
/** The same person, on an account where one signature is not enough. */
export const withSecond = (who: Signer, passOn: NonNullable<Signer["passOn"]>, actsFor?: string): Signer => ({
  publicKey: () => who.publicKey(),
  sign: (hash, transaction) => who.sign(hash, transaction),
  ready: async () => who.ready?.(),
  get reads() {
    return who.reads;
  },
  actsFor,
  passOn,
});

/**
 * What the second person is asked to sign. An order that does anything else, or that carries
 * something more, is not shown with a warning: it is refused.
 */
export function readOrder(order: string, { passphrase, asset }: Pick<TreasuryConfig, "passphrase" | "asset">): Reading {
  const no = (why: string) => new Error(`Do not sign this. ${why}`);
  let tx: any;
  try {
    tx = TransactionBuilder.fromXDR(order, passphrase);
  } catch {
    throw no("The order is not complete.");
  }
  const op = tx.operations?.[0],
    about = { owner: tx.source, hash: toHex(tx.hash()), until: Number(tx.timeBounds?.maxTime ?? 0) * 1000 };
  if (op?.type === "setOptions") {
    // Only two things are done this way, so it has to be one of them to the letter.
    const who = op.signer?.ed25519PublicKey ?? "";
    if (StrKey.isValidEd25519PublicKey(who) && sameOps(tx, [join(who)])) return { ...about, does: "add_person", who };
    const others = tx.operations.slice(1).map((o: any) => nameOf(o.signer));
    if (!others.length || !others.every(Boolean) || !sameOps(tx, back(others)))
      throw no("We cannot explain what it does.");
    return { ...about, does: "one_person", leave: others };
  }
  if (tx.operations?.length !== 1 || op.type !== "invokeHostFunction" || (op.source && op.source !== tx.source))
    throw no("It is not one order for a treasury.");
  const call = op.func.invokeContract;
  if (!call) throw no("It is not one order for a treasury.");
  const method = String(call.functionName);
  if (!Object.hasOwn(READ, method)) throw no("We cannot explain what it does.");
  const treasury = Address.fromScAddress(call.contractAddress).toString();
  // The signature covers these permissions too, so they have to be for this order and nothing else.
  // A deposit also moves the owner's dollars: that one, to the treasury, for the same amount.
  const same = (x: any, y: any) => x?.function.contractFn?.toXDR("base64") === y.toXDR("base64");
  const moves = new xdr.InvokeContractArgs({
    contractAddress: new Address(asset.contract).toScAddress(),
    functionName: "transfer",
    args: method === "deposit" ? [addr(tx.source), addr(treasury), call.args[1]] : [],
  });
  for (const { credentials, rootInvocation: root } of op.auth ?? []) {
    const inside = root.subInvocations;
    if (
      credentials.type !== "sorobanCredentialsSourceAccount" ||
      !same(root, call) ||
      (method === "deposit"
        ? inside.length !== 1 || !same(inside[0], moves) || inside[0].subInvocations.length
        : inside.length)
    )
      throw no("It asks for more than it says.");
  }
  const args = call.args.map((x: any) => scValToNative(x));
  if (method === "deposit" && args[0] !== tx.source) throw no("The money would come from somebody else.");
  return { ...about, treasury, does: method, ...READ[method](args) } as Reading;
}

const join = (who: string) => Operation.setOptions({ signer: { ed25519PublicKey: who, weight: 1 } });
const sameOps = (tx: any, ops: xdr.Operation[]) => {
  const b = new TransactionBuilder(new Account(tx.source, "0"), {
    fee: "100",
    networkPassphrase: tx.networkPassphrase,
  });
  ops.forEach((o) => b.addOperation(o));
  const list = (x: any) => JSON.stringify(x.operations, (_, v) => (v === undefined ? null : v));
  return list(b.setTimeout(60).build()) === list(tx);
};

export function createPeople(net: Net, cfg: Pick<TreasuryConfig, "passphrase" | "asset">) {
  async function peopleOf(account: string): Promise<People> {
    if (!StrKey.isValidEd25519PublicKey(account)) return { all: [account], needs: 1, odd: [], freezes: false };
    const e: any = await again(() => net.server.getAccountEntry(account)),
      [own, low, medium, high] = e.thresholds.value,
      needs = Math.max(1, Math.min(medium, high));
    const signers = [
      { who: account, weight: own },
      ...e.signers.map((s: any) => ({ who: SignerKey.encodeSignerKey(s.key), weight: s.weight })),
    ].filter((x) => x.weight > 0);
    return {
      all: signers.map((x) => x.who),
      needs,
      odd: signers.filter((x) => x.weight > 1 || !StrKey.isValidEd25519PublicKey(x.who)).map((x) => x.who),
      freezes: needs > 1 && low < 2,
    };
  }
  /**
   * From now on, two of these people have to agree. One signature turns it on; it takes two to undo it.
   * The low threshold is two as well: with one, a stolen key could use up the account's order numbers
   * and leave the treasury without orders for ever.
   * Whoever could sign before and is not one of these people leaves in the same order: a thief may have
   * left a key of theirs on the account, waiting for this day.
   */
  async function askForTwo(owner: Signer, others: string[]): Promise<Sent> {
    const account = owner.actsFor ?? owner.publicKey(),
      before = await peopleOf(account);
    return net.send(
      owner,
      ...before.all.filter((k) => k !== account && !others.includes(k)).map(leaves),
      ...others.map(join),
      Operation.setOptions({ masterWeight: 1, lowThreshold: 2, medThreshold: 2, highThreshold: 2 }),
    );
  }
  /** One more person, so that a lost key does not leave everybody out. It takes two to do it. */
  const addPerson = (owner: Signer, who: string): Promise<Sent> => net.send(owner, join(who));
  /** Back to one person. It takes two to do it. */
  const askForOne = (owner: Signer, others: string[]): Promise<Sent> => net.send(owner, ...back(others));
  /** The second signature. It sends the order, and whoever signed first is waiting for that same hash. */
  async function approve(who: Signer, order: string): Promise<{ hash: string }> {
    const r = readOrder(order, cfg),
      { owner } = r,
      tx: any = TransactionBuilder.fromXDR(order, cfg.passphrase);
    if (who.publicKey() === owner && !who.actsFor && tx.signatures.length)
      throw new Error("The same person cannot approve their own order");
    if (r.does === "one_person" && whoStays(r, await peopleOf(owner)).length)
      throw new Error("Do not sign this. It says one person, and it leaves somebody else in.");
    await who.ready?.();
    await signWith(who, tx);
    return net.submitSigned(tx.toXDR());
  }
  return { peopleOf, askForTwo, addPerson, askForOne, approve };
}
