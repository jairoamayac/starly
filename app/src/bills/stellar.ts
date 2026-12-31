/**
 * The supplier's side on Stellar: their account approves the payment of one bill, and nothing else.
 * With a wallet of their own the key never gets here. With a test one, it is made in this browser.
 */
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import { signSlip, toSign, written } from "../../../agent/src/treasury/bill";
import { signatureOf, type Signer } from "../../../agent/src/treasury/core";
import { cfg, t } from "../treasury/session";
import type { Wallet } from "../treasury/wallets";

export type Slip = { amount: number; number: string; due: number };
const wallets = () => import("../treasury/wallets");
/** Wallets in this browser that can approve a bill. */
export const ready = (): Promise<Wallet[]> => wallets().then((w) => w.signers());

const KEY = "starly_supplier_stellar";
function testKey(): Keypair {
  const saved = localStorage.getItem(KEY);
  if (saved) return Keypair.fromSecret(saved);
  const made = Keypair.random();
  localStorage.setItem(KEY, made.secret());
  return made;
}
/** An account that does not take this dollar cannot be paid. On a test network we can open it here. */
async function accepts(who: Signer) {
  if (await t.accepts(who.publicKey())) return;
  await t.fund(who.publicKey());
  await t.send(who, Operation.changeTrust({ asset: new Asset(cfg.asset.code, cfg.asset.issuer) }));
}
const ledger = async () => (await t.server.getLatestLedger()).sequence;
const bytes = (base64: string) => Uint8Array.from(atob(base64), (x) => x.charCodeAt(0));

/** `with_` is one of the wallets above. Without it, the test account signs. */
export async function signBill(desk: string, b: Slip, with_?: Wallet): Promise<{ address: string; signature: string }> {
  if (!with_) {
    const key = testKey(),
      address = key.publicKey();
    const [now] = await Promise.all([ledger(), accepts(key)]);
    return { address, signature: signSlip(key, toSign(desk, address, b, cfg.passphrase, now)) };
  }
  const w = await wallets(),
    address = await w.connect(with_.id);
  await accepts({
    publicKey: () => address,
    sign: async (_, transaction) =>
      signatureOf(address, await w.sign(with_.id, address, transaction, cfg.passphrase), cfg.passphrase),
    reads: true,
  });
  const order = toSign(desk, address, b, cfg.passphrase, await ledger());
  return { address, signature: written(order, bytes(await w.approve(with_.id, address, order.xdr, cfg.passphrase))) };
}
