/**
 * The owner sends dollars to another network: out of the treasury, exchanged (testnet only),
 * and off Stellar. The connection can fail at any point, so each step is saved before it is
 * sent, and a new try asks the network how far the last one got. Like the rules, it imports
 * nothing: what to run and where to save come from outside.
 */
export type Trip = {
  id: string; at: string;
  stage: "leaving" | "out" | "ready" | "sent" | "confirmed" | "arrived" | "failed";
  /** Withdrawal from the treasury, and departure from Stellar once it is certain. */
  outTx: string; tx?: string;
  /** The departure, written before it is sent. */
  burn?: { tx: string; at: number };
};
type Signed = (hash: string) => void;
export type Steps = {
  outcome: (hash: string, signedAt: number) => Promise<"done" | "never">;
  withdraw: (signed: Signed) => Promise<unknown>;
  prepare: () => Promise<unknown>;
  burn: (signed: Signed) => Promise<string>;
};

/** Finish a trip, or start one. Stops at the first problem, and can be called again. */
export async function travel(from: Trip | null, go: Steps, save: (x: Trip) => void, forget: (id: string) => void): Promise<Trip> {
  let x = from;
  if (x?.stage === "leaving" && await go.outcome(x.outTx, Date.parse(x.at)) === "never") { forget(x.id); x = null; }
  if (!x) {
    let tx = "";
    const at = () => new Date().toISOString();
    await go.withdraw((hash) => { tx = hash; save({ id: tx, at: at(), stage: "leaving", outTx: tx }); })
      .catch((e) => { if (tx && !e.hash) forget(tx); throw e; }); // without a hash there is no doubt: it did not leave
    x = { id: tx, at: at(), stage: "out", outTx: tx };
  } else if (x.stage === "leaving") x = { ...x, stage: "out" };
  save(x);
  let tx = x.burn && await go.outcome(x.burn.tx, x.burn.at) === "done" ? x.burn.tx : "";
  if (!tx) {
    await go.prepare();
    const ready: Trip = { ...x, stage: "ready", burn: undefined };
    save(ready);
    tx = await go.burn((hash) => save({ ...ready, burn: { tx: hash, at: Date.now() } }));
  }
  x = { ...x, stage: "sent", tx, burn: undefined };
  save(x);
  return x;
}
