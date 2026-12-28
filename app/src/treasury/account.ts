/**
 * Owners who sign in with their email. Their key stays with Privy: this page only gets
 * signatures. Privy's code is a separate package (../../../account) that loads when somebody
 * asks for it, so the page weighs the same for everyone else.
 */
import type { Account, Door } from "../../../account/src/door";
import { file } from "./store";

const APP_ID = import.meta.env.VITE_PRIVY_APP_ID as string | undefined;
/** Without an app of Privy the page works the same, only without this way in. */
export const hasAccounts = !!APP_ID;

let opening: Promise<Door> | undefined;
export const door = (): Promise<Door> =>
  (opening ??= import(/* @vite-ignore */ new URL(file("account/index.js"), document.baseURI).href).then((m) => m.open(APP_ID)).catch((e) => { opening = undefined; throw e; }));

/** Someone has to come in. With `only`, it has to be the owner of that account. */
export type Ask = { only?: string; done: (a: Account) => void; no: () => void };
let show: (a: Ask) => void = (a) => a.no();
export const onAsk = (f: (a: Ask) => void) => { show = f; };
export const signIn = (only?: string) => new Promise<Account>((done, no) => show({ only, done, no: () => no(new Error("")) }));

/** An owner is an address when they sign in, and a throwaway key when the demo made it. */
export const isEmail = (owner: string) => owner.startsWith("G");
/** Whoever is in, if it is them. If not, asks them to come in again. */
export async function accountOf(address: string): Promise<Account> {
  const now = await (await door()).who();
  return now?.address === address ? now : signIn(address);
}
