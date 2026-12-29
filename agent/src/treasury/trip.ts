/**
 * The owner sends dollars to another network: out of the treasury, exchanged (testnet only),
 * and off Stellar. The connection can fail at any point, so each step is saved before it is
 * sent, and a new try asks the network how far the last one got. Like the rules, it imports
 * nothing: what to run and where to save come from outside.
 */
export type Trip = {
  id: string;
  at: string;
  stage: "leaving" | "out" | "ready" | "sent" | "confirmed" | "arrived" | "failed";
  /** Withdrawal from the treasury, and departure from Stellar once it is certain. */
  outTx: string;
  tx?: string;
  /** When the withdrawal's last minute began, if it was not when it was signed. */
  outAt?: number;
  /** The departure, written before it is sent. */
  burn?: { tx: string; at: number };
};
type Signed = (hash: string, since: number) => void;
export type Steps = {
  outcome: (hash: string, since: number) => Promise<"done" | "never">;
  withdraw: (signed: Signed) => Promise<unknown>;
  prepare: () => Promise<unknown>;
  burn: (signed: Signed) => Promise<string>;
};

/** Finish a trip, or start one. Stops at the first problem, and can be called again. */
export async function travel(
  from: Trip | null,
  go: Steps,
  save: (x: Trip) => void,
  forget: (id: string) => void,
): Promise<Trip> {
  let x = from;
  if (x?.stage === "leaving" && (await go.outcome(x.outTx, x.outAt ?? Date.parse(x.at))) === "never") {
    forget(x.id);
    x = null;
  }
  if (!x) {
    let tx = "",
      at = "";
    await go
      .withdraw((hash, outAt) => {
        tx = hash;
        at = new Date().toISOString();
        save({ id: tx, at, stage: "leaving", outTx: tx, outAt });
      })
      .catch((e) => {
        if (tx && !e.hash) forget(tx);
        throw e;
      }); // without a hash there is no doubt: it did not leave
    x = { id: tx, at, stage: "out", outTx: tx };
  } else if (x.stage === "leaving") x = { ...x, stage: "out" };
  save(x);
  let tx = x.burn && (await go.outcome(x.burn.tx, x.burn.at)) === "done" ? x.burn.tx : "";
  if (!tx) {
    await go.prepare();
    const ready: Trip = { ...x, stage: "ready", burn: undefined };
    save(ready);
    tx = await go.burn((hash, at) => save({ ...ready, burn: { tx: hash, at } }));
  }
  x = { ...x, stage: "sent", tx, burn: undefined };
  save(x);
  return x;
}
