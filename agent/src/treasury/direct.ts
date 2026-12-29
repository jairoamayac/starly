/** Paying on Stellar itself: the treasury signs a transfer of its own dollars, once for each bill. */
import { Address, Keypair, Operation, TransactionBuilder, authorizeEntry, xdr } from "@stellar/stellar-sdk";
import { again, sleep, type Net } from "./network.ts";
import { signature } from "./rules.ts";
import { addr, i128, toUnits } from "./values.ts";

/** What `account` signed inside a transaction somebody else will send: its nonce, and the last ledger where it works. */
export function signedBy(account: string, transaction: string, passphrase: string): { nonce: bigint; last: number } {
  const tx = TransactionBuilder.fromXDR(transaction, passphrase),
    op = "innerTransaction" in tx ? tx.innerTransaction.operations[0] : tx.operations[0];
  for (const a of op.type === "invokeHostFunction" ? (op.auth ?? []) : []) {
    const c = a.credentials,
      mine = "address" in c ? c.address : "addressV2" in c ? c.addressV2 : null;
    if (mine && Address.fromScAddress(mine.address).toString() === account)
      return { nonce: BigInt(mine.nonce), last: Number(mine.signatureExpirationLedger) };
  }
  throw new Error("That payment does not carry the treasury's signature");
}

export function createDirect(net: Net, passphrase: string, dollar: string, readsPrice: () => xdr.Operation) {
  const { server, send, land } = net;

  /**
   * The treasury signs a transfer of its own dollars, with the agent's key. The token asks the
   * treasury contract, which only agrees inside the rules (`__check_auth`). The nonce comes from
   * the bill, and the network accepts it once: a retry the same day cannot pay twice.
   */
  async function nonceOf(id: string, to: string, bill: string) {
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${to}:${bill}`)),
    );
    const nonce = new DataView(digest.buffer).getBigInt64(0);
    return { nonce, used: usedKey(id, nonce) };
  }
  /** The mark the network leaves when it accepts a signature, so that it never works twice. */
  const usedKey = (id: string, nonce: any) =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: new Address(id).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })),
        durability: xdr.ContractDataDurability.temporary,
      }),
    );
  /**
   * Whether a payment that someone else sends with our signature went through. Waits until
   * there is no doubt: the signature is used, or it is too old to be used any more.
   */
  async function signedPayment(id: string, transaction: string): Promise<"done" | "never"> {
    const { nonce, last } = signedBy(id, transaction, passphrase),
      key = usedKey(id, nonce);
    for (; ; await sleep(1500)) {
      const { entries, latestLedger } = await again(() => server.getLedgerEntries(key));
      const v = signature(entries.length > 0, latestLedger, last);
      if (v === "done" || v === "never") return v;
      if (v === "unknown")
        throw new Error("Could not tell whether that payment went through. Look at the treasury before paying again.");
    }
  }
  /** Whether the network has already seen this bill today. */
  const paidDirect = async (id: string, to: string, bill: string) =>
    (await server.getLedgerEntries((await nonceOf(id, to, bill)).used)).entries.length > 0;
  async function transferOf(agent: Keypair, id: string, to: string, amount: number, bill: string, ledgers = 17_280) {
    const { nonce, used } = await nonceOf(id, to, bill);
    const call = new xdr.InvokeContractArgs({
      contractAddress: new Address(dollar).toScAddress(),
      functionName: "transfer",
      args: [addr(id), addr(to), i128(toUnits(amount))],
    });
    const { sequence } = await again(() => server.getLatestLedger());
    const entry = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
        new xdr.SorobanAddressCredentials({
          address: new Address(id).toScAddress(),
          nonce,
          signatureExpirationLedger: sequence,
          signature: xdr.ScVal.scvVoid(),
        }),
      ),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call),
        subInvocations: [],
      }),
    });
    const signed = await authorizeEntry(
      entry,
      async (_, payload) => ({ signature: agent.sign(payload as any), publicKey: agent.publicKey() }),
      sequence + ledgers,
      passphrase,
    );
    return {
      op: Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [signed] }),
      used,
    };
  }
  const payDirect = async (agent: Keypair, id: string, to: string, amount: number, bill: string) =>
    send(agent, (await transferOf(agent, id, to, amount, bill)).op);
  /** The same, outside the rules and really sent, so that the refusal is public. Good for two minutes and no more. */
  async function attemptDirect(agent: Keypair, id: string, to: string, amount: number) {
    const { op, used } = await transferOf(agent, id, to, amount, `attempt ${Date.now()}`, 24);
    return land(agent, id, op, [readsPrice()], [used]);
  }

  return { payDirect, attemptDirect, paidDirect, signedPayment };
}
