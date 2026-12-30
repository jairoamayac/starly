/**
 * How the console talks. On the public page the gateway runs right here, with the treasuries
 * and keys of this browser. When your own server serves this page, the same calls go to it.
 */
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { createGateway, newSecret, type Reply } from "../../../agent/src/treasury/gateway";
import {
  markPaid,
  newProject,
  type ApiKey,
  type Call,
  type Day,
  type NetworkRules,
  type Project,
  type Store,
} from "../../../agent/src/treasury/keys";
import { EXAMPLE, createStarly, type NetworkId, type Unsigned } from "../../../agent/src/treasury/sdk";
import { signWith } from "../../../agent/src/treasury/core";
import { ownerOf } from "../treasury/session";
import { onServer, projects, type Demo } from "../treasury/store";

export { onServer };
export type Key = Omit<ApiKey, "hash"> & { expired: boolean; spentToday: number };
export type Net = NetworkRules & { network: NetworkId; spentToday: number };
export type Usage = { days: Record<string, Day>; calls: Call[] };
export type Listed = { id: string; name: string; canMove: boolean; keys: number };

const PREFIX = "starly_project_";
/** What the treasury's page paid, whoever signed it: the keys of this browser must not pay it again. */
function withPaid(id: string, p: Project | null): Project | null {
  const trips = projects.all().find((d) => d.id === id)?.transfers ?? [],
    q = p ?? newProject();
  for (const x of trips) {
    const reference = (x.agent ?? x.bill)?.reference,
      to = /^0x/i.test(x.to) ? x.to.toLowerCase() : x.to;
    if (reference) markPaid(q, { network: x.net, to, reference, amount: x.amount });
  }
  return p || q.paid ? q : null;
}
const browser: Store = {
  list: () =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .map((k) => k.slice(PREFIX.length)),
  load: (id) => {
    try {
      return withPaid(id, JSON.parse(localStorage.getItem(PREFIX + id) ?? "null"));
    } catch {
      return null;
    }
  },
  save: (id, p) => localStorage.setItem(PREFIX + id, JSON.stringify(p)),
};
/** Always what this browser has now: a treasury opened a moment ago is already here. */
const agents = new Proxy({} as Record<string, string>, {
  get: (_, id) => projects.all().find((d) => d.id === id)?.agent,
  has: (_, id) => projects.all().some((d) => d.id === id),
  ownKeys: () => projects.all().map((d) => d.id),
  getOwnPropertyDescriptor: (_, id) => {
    const value = projects.all().find((d) => d.id === id)?.agent;
    return value ? { value, enumerable: true, configurable: true } : undefined;
  },
});
const local = onServer ? null : newSecret("admin");
const gateway = local && createGateway({ starly: createStarly(), agents, adminKey: local, store: browser });

/** The admin key of your server stays in this tab and goes away with it. */
export const session = {
  get: () => local ?? sessionStorage.getItem("starly_admin") ?? "",
  set: (key: string) => sessionStorage.setItem("starly_admin", key.trim()),
  clear: () => sessionStorage.removeItem("starly_admin"),
};

export type Answer = Reply & { ms: number };
/** One request, exactly as your backend would make it. */
export async function call(method: string, path: string, body?: unknown, key = session.get()): Promise<Answer> {
  const began = performance.now(),
    text = body === undefined ? "" : JSON.stringify(body);
  const send = async (): Promise<Reply> => {
    if (gateway) return gateway.handle(method, path, `Bearer ${key}`, text);
    const r = await fetch(path, {
      method,
      headers: { authorization: `Bearer ${key}`, ...(text && { "content-type": "application/json" }) },
      ...(text && { body: text }),
    });
    return { status: r.status, body: await r.json() };
  };
  // The app may be moving this same money in another tab: they share the lock.
  const id = path.match(/C[A-Z2-7]{55}/)?.[0],
    moves = method === "POST" && /\/(payments|review|transactions)$/.test(path);
  const reply =
    gateway && moves && navigator.locks
      ? await navigator.locks.request(`starly-${id}`, { ifAvailable: true }, async (free) =>
          free
            ? send()
            : {
                status: 423,
                body: {
                  error: { code: "busy", message: "Another tab is moving this money. Try again when it finishes" },
                },
              },
        )
      : await send();
  return { ...reply, ms: performance.now() - began };
}
export class Failed extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
/** The same, for the console itself: what is not a yes becomes an error to show. */
export async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await call(method, path, body),
    e = (r.body as { error?: { code: string; message: string } })?.error;
  if (r.status >= 400) throw new Failed(r.status, e?.code ?? "", e?.message ?? `Error ${r.status}`);
  return r.body as T;
}
/** The project this tab was looking at. */
export const seen = {
  get: () => sessionStorage.getItem("starly_console_project") ?? "",
  set: (id: string) => sessionStorage.setItem("starly_console_project", id),
};
export const home = (id: string) => `/v1/treasuries/${id}`;
export const rename = (id: string, name: string) => ask("PATCH", home(id), { name });

/** The public address of the agent this browser has for a treasury. */
export const agentOf = (d: Demo) => Keypair.fromSecret(d.agent).publicKey();
/** The owner's signature, when they are in this browser: a demo, or someone who signed in. */
export async function signHere(u: Unsigned, d: Demo): Promise<string> {
  const tx = TransactionBuilder.fromXDR(u.xdr, u.networkPassphrase);
  await signWith(ownerOf(d), tx);
  return tx.toXDR();
}
export async function listProjects(): Promise<Listed[]> {
  const all = (await ask<Listed[]>("GET", "/v1/treasuries")).filter((p) => p.canMove);
  return onServer ? all : [...all, { id: EXAMPLE, name: "", canMove: false, keys: 0 }];
}
