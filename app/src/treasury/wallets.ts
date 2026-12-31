/**
 * Owners who sign with the wallet they already have. It loads only when somebody asks for it.
 * The wallet keeps the key and shows what it signs. From here it gets a transaction for the
 * test network, and what comes back is checked before it is sent (signWith, in core.ts).
 */
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { RabetModule } from "@creit.tech/stellar-wallets-kit/modules/rabet";
import { VarialModule } from "@creit.tech/stellar-wallets-kit/modules/varial";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";

const ALL: ModuleInterface[] = [
  new VarialModule(),
  new xBullModule(),
  new AlbedoModule(),
  new LobstrModule(),
  new HanaModule(),
  new RabetModule(),
];
/** These open a window of their own, and browsers only allow that right after a click. */
const WINDOWS = ["albedo", "xbull"];
export type Wallet = { id: string; name: string; icon: string; url: string; here: boolean; opensWindow: boolean };
/** These can also approve one call to a contract without sending it, as a supplier who signs a bill does. */
const APPROVE = ["varial", "hana"];
const shown = (m: ModuleInterface, here: boolean): Wallet => ({
  id: m.productId,
  name: m.productName,
  icon: m.productIcon,
  url: m.productUrl,
  here,
  opensWindow: WINDOWS.includes(m.productId),
});
const of = (id: string) => {
  const m = ALL.find((x) => x.productId === id);
  if (!m) throw new Error("That wallet is not on the list");
  return m;
};

/** The ones this browser can use go first. An extension that does not answer in a second is not here. */
export async function list(): Promise<Wallet[]> {
  const late = new Promise<false>((r) => setTimeout(() => r(false), 1200));
  const all = await Promise.all(
    ALL.map(async (m) => shown(m, await Promise.race([late, m.isAvailable()]).catch(() => false))),
  );
  return all.sort((a, b) => Number(b.here) - Number(a.here));
}
/** The ones here with which a supplier can sign a bill. */
export const signers = async () => (await list()).filter((w) => w.here && APPROVE.includes(w.id));
export const walletOf = (id: string): Wallet => shown(of(id), true);

/**
 * A wallet has two seconds to say that it is here, and a slow computer can miss them. That is not a
 * "no" from the owner: nothing was shown to them yet, so the same question is asked again, for up to 20 seconds.
 */
async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let left = 7; ; left--)
    try {
      return await ask();
    } catch (e) {
      if (!left || !/is not connected/i.test((e as Error)?.message ?? "")) throw e;
      await new Promise((r) => setTimeout(r, 500)); // room for the page to hear the answer
    }
}
export const connect = async (id: string): Promise<string> => (await patiently(() => of(id).getAddress())).address;
export const sign = async (
  id: string,
  address: string,
  transaction: string,
  networkPassphrase: string,
): Promise<string> =>
  (await patiently(() => of(id).signTransaction(transaction, { address, networkPassphrase }))).signedTxXdr;
/** The wallet shows the call, and what comes back is only a signature, in base64. */
export const approve = async (id: string, address: string, call: string, networkPassphrase: string): Promise<string> =>
  (await patiently(() => of(id).signAuthEntry(call, { address, networkPassphrase }))).signedAuthEntry;
