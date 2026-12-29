/**
 * Signing in with an email, with Privy. The form is the app's; from here come the codes, the
 * account and the signatures. Privy keeps the key: this page never sees it and only asks it to
 * sign the hash of a transaction that the app prepared.
 *
 * It is its own package because Privy weighs more than everything else together, and nobody
 * needs it to try a demo, run the tests or build the app.
 */
import { Captcha, PrivyProvider, useLoginWithEmail, useLoginWithOAuth, usePrivy } from "@privy-io/react-auth";
import { useCreateWallet, useSignRawHash } from "@privy-io/react-auth/extended-chains";
import { createRoot } from "react-dom/client";
import type { Account, Door } from "./door";

export type { Account, Door } from "./door";

type Live = Pick<ReturnType<typeof usePrivy>, "ready" | "authenticated" | "user" | "logout"> &
  ReturnType<typeof useCreateWallet> &
  ReturnType<typeof useSignRawHash> &
  Pick<ReturnType<typeof useLoginWithEmail>, "sendCode" | "loginWithCode"> &
  Pick<ReturnType<typeof useLoginWithOAuth>, "initOAuth">;
/** Privy only talks through hooks, and each one is good until the next render: this is the latest. */
let live: Live | undefined;
function Inside() {
  const { ready, authenticated, user, logout } = usePrivy(),
    { sendCode, loginWithCode } = useLoginWithEmail(),
    { initOAuth } = useLoginWithOAuth();
  live = {
    ready,
    authenticated,
    user,
    logout,
    ...useCreateWallet(),
    ...useSignRawHash(),
    sendCode,
    loginWithCode,
    initOAuth,
  };
  return <Captcha />;
}

const until = async <T,>(what: () => T | undefined | null | false, seconds: number): Promise<T> => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) {
    const x = what();
    if (x) return x;
  }
  throw new Error("Privy did not answer");
};
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (h: string) => Uint8Array.from(h.replace(/^0x/, "").match(/../g) ?? [], (x) => parseInt(x, 16));

const addressOf = () => {
  const mine = (live!.user?.linkedAccounts ?? []) as { type: string; chainType?: string; address?: string }[];
  return mine.find((a) => a.type === "wallet" && a.chainType === "stellar")?.address;
};
/** Making an account twice would leave a treasury behind, so everyone waits for the same one. */
let making: Promise<unknown> | undefined;
async function account(): Promise<Account> {
  if (!addressOf())
    await (making ??= live!.createWallet({ chainType: "stellar" }).finally(() => {
      making = undefined;
    }));
  const address = await until(addressOf, 20);
  return {
    address,
    email: live!.user?.email?.address ?? live!.user?.google?.email ?? "",
    sign: async (hash) =>
      bytes((await live!.signRawHash({ address, chainType: "stellar", hash: `0x${hex(hash)}` })).signature),
  };
}

/** Which ways in the app has on. It is public, and Privy's own code asks for the same. */
const hasGoogle = (appId: string) =>
  fetch(`https://auth.privy.io/api/v1/apps/${appId}`, { headers: { "privy-app-id": appId } })
    .then((r) => r.json())
    .then(
      (a) => a.google_oauth === true,
      () => false,
    );

export async function open(appId: string): Promise<Door> {
  const google = hasGoogle(appId);
  createRoot(document.body.appendChild(document.createElement("div"))).render(
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: (await google) ? ["email", "google"] : ["email"],
        embeddedWallets: { showWalletUIs: false, ethereum: { createOnLogin: "off" }, solana: { createOnLogin: "off" } },
      }}
    >
      <Inside />
    </PrivyProvider>,
  );
  await until(() => live?.ready, 25);
  const came = async () => {
    await until(() => live!.authenticated && live!.user, 20);
    return account();
  };
  return {
    ...((await google) && { google: () => live!.initOAuth({ provider: "google" }) }),
    back: came,
    sendCode: (email) => live!.sendCode({ email }),
    enter: async (code) => {
      await live!.loginWithCode({ code });
      return came();
    },
    who: async () => (live!.authenticated && live!.user ? account() : null),
    leave: () => live!.logout(),
  };
}
