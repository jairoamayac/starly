/** What the app knows about signing in. The key stays with whoever is behind the door. */
export type Account = {
  /** Their account on Stellar. It is made the first time they come in. */
  address: string;
  email: string;
  sign(hash: Uint8Array): Promise<Uint8Array>;
};
export type Door = {
  /** Sends a code of one use to that email. */
  sendCode(email: string): Promise<void>;
  /** Comes in with the code. The first time it also makes the account. */
  enter(code: string): Promise<Account>;
  /** Whoever is already in, from this visit or an earlier one. */
  who(): Promise<Account | null>;
  leave(): Promise<void>;
  /** Only when the app in Privy has Google on. The page goes to Google and comes back with `?privy_oauth_…`. */
  google?(): Promise<void>;
  /** Finishes coming in after Google sent the page back. */
  back(): Promise<Account>;
};
