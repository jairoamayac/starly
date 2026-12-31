/**
 * Owners who sign in, with their email or with a wallet. Their key stays with Privy or in the
 * wallet: this page only gets signatures. Both load when somebody asks for them, so the page
 * weighs the same for everyone else. Privy's code is a separate package (../../../account).
 */
import type { Account, Door } from "../../../account/src/door";
import { file } from "./store";

const APP_ID = import.meta.env.VITE_PRIVY_APP_ID as string | undefined;
/** Without an app of Privy the page works the same, only without this way in. */
export const hasEmail = !!APP_ID;

let opening: Promise<Door> | undefined;
export const door = (): Promise<Door> =>
  (opening ??= import(/* @vite-ignore */ new URL(file("account/index.js"), document.baseURI).href)
    .then((m) => m.open(APP_ID))
    .catch((e) => {
      opening = undefined;
      throw e;
    }));

/** Google sends the page back with this in the address: whoever left to sign in is back. */
export const backFromGoogle = () => hasEmail && new URLSearchParams(location.search).has("privy_oauth_code");
export async function finishGoogle(): Promise<string> {
  try {
    return (await (await door()).back()).address;
  } finally {
    const u = new URL(location.href);
    [...u.searchParams.keys()].filter((k) => k.startsWith("privy_")).forEach((k) => u.searchParams.delete(k));
    history.replaceState(null, "", u);
  }
}

/** The wallet used last: which one and its public address. Nothing in it is secret. */
export type Used = { id: string; address: string };
const WALLET = "starly_wallet";
export const wallet = {
  get(): Used | null {
    try {
      const w = JSON.parse(localStorage.getItem(WALLET) ?? "null");
      return w?.id && w.address ? w : null;
    } catch {
      return null;
    }
  },
  set(w: Used | null) {
    if (w) localStorage.setItem(WALLET, JSON.stringify(w));
    else localStorage.removeItem(WALLET);
  },
};

/**
 * What the sign-in window is asked for: who somebody is (with `only`, it has to be that one, and with
 * `email` it offers nothing else), or their wallet's signature.
 */
export type Ask =
  | { only?: string; email?: boolean; done: (address: string) => void; no: () => void }
  | { sign: Used; transaction: string; passphrase: string; done: (signed: string) => void; no: () => void };
let show: (a: Ask) => void = (a) => a.no();
export const onAsk = (f: (a: Ask) => void) => {
  show = f;
};
const stopped = () => new Error("");
export const signIn = (only?: string, email?: boolean) =>
  new Promise<string>((done, no) => show({ only, email, done, no: () => no(stopped()) }));

/** An owner is an address when they sign in, and a throwaway key when the demo made it. */
export const signsIn = (owner: string) => owner.startsWith("G");
const emailOf = async (address: string): Promise<Account | null> => {
  const now = hasEmail ? await (await door()).who() : null;
  return now?.address === address ? now : null;
};
/**
 * A supplier who signs with an email. Only somebody whose name is on their screen (`only`) skips the
 * code: whoever else is in on this computer, like the owner, must not sign and get paid instead.
 */
export const byEmail = async (only?: string): Promise<Account> =>
  (only && (await emailOf(only))) || (await emailOf(await signIn(only, true)))!;
/** Whoever is in, if it is them. If not, asks them to come in again. */
export async function present(address: string): Promise<void> {
  if (wallet.get()?.address !== address && !(await emailOf(address))) await signIn(address);
}
export async function signFor(
  address: string,
  hash: Uint8Array,
  transaction: string,
  passphrase: string,
  read: (signed: string) => Uint8Array,
): Promise<Uint8Array> {
  await present(address);
  const w = wallet.get();
  if (w?.address === address)
    return read(
      await new Promise<string>((done, no) =>
        show({ sign: w, transaction, passphrase, done, no: () => no(stopped()) }),
      ),
    );
  return (await emailOf(address))!.sign(hash);
}
/** Forgets who was in on this computer. The wallet or the email open the same treasuries again. */
export async function signOut(address: string): Promise<void> {
  if (wallet.get()?.address === address) return wallet.set(null);
  if (hasEmail) await (await door()).leave();
}
