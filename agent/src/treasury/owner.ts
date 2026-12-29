/**
 * The owner's key on a computer: in a file of its own, which the server never opens, and only
 * for transactions that were read first. Used by the terminal; never by the API or the page.
 */
import { Address, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";

/** The server's file: the agent's key and the API's. On another machine, this is the only one to copy. */
export const SERVER_ENV = ".env.treasury";
/** The owner's key. It stays with the owner. */
export const OWNER_ENV = ".env.owner";

const OWNER = /^\s*(?:export\s+)?TREASURY_OWNER_SECRET\s*=/;
export const holdsOwner = (env: string) => env.split("\n").some((l) => OWNER.test(l));
/** Treasuries made before the files were apart: takes the owner's lines out, each with its treasury. */
export function splitOwner(env: string): { server: string; owner: string } {
  const server: string[] = [],
    owner: string[] = [];
  let id = "";
  for (const line of env.split("\n")) {
    id = line.match(/^TREASURY_ID=(\S+)/)?.[1] ?? id;
    if (OWNER.test(line)) owner.push(`TREASURY_OWNED=${id}`, line);
    else server.push(line);
  }
  return { server: server.join("\n"), owner: owner.length ? `${owner.join("\n")}\n` : "" };
}

/** What only the owner may ask of a treasury. */
const CALLS = [
  "approve_payee",
  "set_payee",
  "set_policy",
  "set_venue",
  "set_paused",
  "set_agent",
  "deposit",
  "withdraw",
  "owner_recall",
];
/**
 * Reads a transaction before the owner signs it. Anything that is not one call of the owner to
 * their own treasury is refused: a signature on something else could move their whole account.
 */
export function readCall(
  envelope: string,
  passphrase: string,
  id: string,
  owner: string,
): { method: string; args: unknown[] } {
  const tx = TransactionBuilder.fromXDR(envelope, passphrase),
    op = tx.operations[0];
  if (!("source" in tx) || tx.source !== owner) throw new Error("That transaction is not from this owner's account");
  if (
    tx.operations.length !== 1 ||
    op.type !== "invokeHostFunction" ||
    op.func.type !== "hostFunctionTypeInvokeContract"
  )
    throw new Error("That is not one call to a treasury");
  if (op.source && op.source !== owner) throw new Error("That transaction is not from this owner's account");
  const call = op.func.invokeContract,
    method = String(call.functionName);
  if (Address.fromScAddress(call.contractAddress).toString() !== id)
    throw new Error("That transaction is for another contract, not for this owner's treasury");
  if (!CALLS.includes(method)) throw new Error(`${method} is not something the owner signs here`);
  return { method, args: call.args.map(scValToNative) };
}
/** Addresses and numbers as a person reads them. */
export const shown = (v: unknown): string =>
  JSON.stringify(v, (_, x) =>
    typeof x === "bigint"
      ? String(x)
      : x instanceof Uint8Array
        ? [...x].map((b) => b.toString(16).padStart(2, "0")).join("")
        : x,
  );
