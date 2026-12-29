/** A second person made up for trying it: their key stays in this browser, like the ones of the demo. */
import { Keypair } from "@stellar/stellar-sdk";

const KEY = "upbeat_second";
export const second = {
  get(): Keypair | null {
    const saved = localStorage.getItem(KEY);
    return saved ? Keypair.fromSecret(saved) : null;
  },
  make(): Keypair {
    const now = second.get() ?? Keypair.random();
    localStorage.setItem(KEY, now.secret());
    return now;
  },
  /** One more, for a third person. Nobody has to sign as them, so their key is not kept. */
  another: () => Keypair.random().publicKey(),
};
