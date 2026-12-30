/**
 * Every call of the HTTP API, without the HTTP: a project is a treasury with its keys, their
 * limits and what they used. The server (api.ts) answers requests with it, and the console on
 * the public page runs it in the browser, so what you see there is what your server will do.
 */
import spec from "../../openapi.json" with { type: "json" };
import {
  CONSOLE,
  KEY_DEFAULTS,
  NETWORK_OPEN,
  hold,
  nameOf,
  networkFrom,
  newProject,
  note,
  refusal,
  rulesFrom,
  settle,
  spent,
  markPaid,
  wasPaid,
  type End,
  type ApiKey,
  type Can,
  type No,
  type Project,
  type Store,
} from "./keys.ts";
import { BadRequest, NETWORK_IDS, Refused, billOf, type NetworkId, type Payment, type Upbeat } from "./sdk.ts";

export type Reply = { status: number; body: unknown };
export type GatewayOptions = {
  upbeat: Pick<Upbeat, "treasury" | "arrival" | "submit">;
  /** The agent's key of each treasury that may be moved from here. Never the owner's. */
  agents: Record<string, string>;
  /** Opens everything, including the keys. Only for the console. */
  adminKey: string;
  store: Store;
  now?: () => number;
};
type Call = { id: string; key: string; by: ApiKey | null; body: any; query: URLSearchParams };
type Route = { can: Can | "manage"; run: (c: Call) => Promise<Reply> | Reply };

class Stop extends Error {
  constructor(readonly no: No) {
    super(no.reason);
  }
}
const fail = (status: number, code: string, message: string, more = {}): Reply => ({
  status,
  body: { error: { code, message, ...more } },
});
export const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
const random = (bytes: number) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const newSecret = (kind: "key" | "admin") => `upbeat_${kind === "admin" ? "admin" : "test"}_${random(24)}`;
/** What keys.ts says is wrong with a request is the caller's mistake. */
const asked = <T>(f: () => T): T => {
  try {
    return f();
  } catch (e) {
    throw new BadRequest((e as Error).message);
  }
};

export function createGateway({ upbeat, agents, adminKey, store, now = Date.now }: GatewayOptions) {
  if (adminKey.length < 24) throw new Error("The admin key needs at least 24 characters");
  const admin = sha256(adminKey);
  // One object per treasury, so that its payments keep going one after another.
  const open = new Map<string, ReturnType<Upbeat["treasury"]>>();
  const treasury = (id: string) => {
    if (!Object.hasOwn(agents, id)) return upbeat.treasury(id); // only to read
    if (!open.has(id)) open.set(id, upbeat.treasury(id, { agent: agents[id] }));
    return open.get(id)!;
  };
  const mine = (id: string) => {
    if (!Object.hasOwn(agents, id))
      throw new Stop({
        status: 403,
        code: "no_agent_key",
        reason: "There is no agent key here for that treasury: it can only be read",
      });
    return treasury(id);
  };
  const project = (id: string) => store.load(id) ?? newProject();
  /** Reads the latest, changes it and saves, with nothing in between. */
  const change = <T>(id: string, f: (p: Project) => T): T => {
    const p = project(id),
      r = f(p);
    store.save(id, p);
    return r;
  };
  const ok = async (body: unknown): Promise<Reply> => ({ status: 200, body: await body });
  const shown = (p: Project, { hash: _, ...k }: ApiKey) => ({
    ...k,
    expired: !!k.expiresAt && Date.parse(k.expiresAt) <= now(),
    spentToday: spent(p, now(), { key: k.id }),
  });
  const networks = (p: Project) =>
    NETWORK_IDS.map((network) => ({
      network,
      ...(p.networks[network] ?? NETWORK_OPEN),
      spentToday: spent(p, now(), { network }),
    }));

  const routes: Record<string, Route> = {
    "GET /v1/treasuries/{id}": {
      can: "read",
      run: async (c) => {
        const state = await treasury(c.id).state();
        if (!c.by) return ok(state);
        const { maxPayment, daily, networks, id } = c.by,
          leftToday = daily === null ? null : Math.max(0, daily - spent(project(c.id), now(), { key: id }));
        return ok({ ...state, yourKey: { maxPayment, daily, leftToday, networks } });
      },
    },
    "GET /v1/treasuries/{id}/activity": { can: "read", run: (c) => ok(treasury(c.id).activity()) },
    "GET /v1/treasuries/{id}/risk": {
      can: "read",
      run: (c) =>
        ok(treasury(c.id).risk(Object.fromEntries([...c.query].map(([k, v]) => [k, v === "" ? NaN : Number(v)])))),
    },
    "GET /v1/treasuries/{id}/arrivals/{sub}": {
      can: "read",
      run: (c) => {
        const network = c.query.get("network");
        if (!/^[0-9a-f]{64}$/.test(c.key)) throw new BadRequest("That is not a transaction of Stellar");
        if (network && !NETWORK_IDS.includes(network as NetworkId))
          throw new BadRequest(`network must be one of ${NETWORK_IDS.join(", ")}`);
        return ok(upbeat.arrival(c.key, (network as NetworkId) ?? undefined));
      },
    },
    "POST /v1/treasuries/{id}/payments/check": {
      can: "check",
      run: async (c) => {
        const bill = paymentOf(c.body),
          p = project(c.id),
          no = refusal(p, c.by, "check", now(), bill);
        if (no) return ok({ allowed: false, code: no.code, reason: no.reason, fee: 0 });
        return ok(
          wasPaid(p, bill)
            ? { allowed: false, code: "already_paid", reason: `Bill ${bill.reference} is already paid`, fee: 0 }
            : treasury(c.id).check(bill),
        );
      },
    },
    "POST /v1/treasuries/{id}/payments": {
      can: "pay",
      run: async (c) => {
        const bill = paymentOf(c.body),
          t = mine(c.id);
        // Checked and counted in one go: two payments at once cannot use the same room.
        const before = change(c.id, (p) => {
          const no = refusal(p, c.by, "pay", now(), bill);
          if (no) throw new Stop(no);
          if (wasPaid(p, bill)) return true;
          hold(p, c.by?.id ?? CONSOLE, bill, now());
          return false;
        });
        if (before) return ok({ status: "already_paid" });
        const ended = (how: End) => change(c.id, (p) => settle(p, bill, how, now()));
        try {
          const r = await t.pay(bill);
          ended(r.status === "paid" ? "paid" : r.status === "already_paid" ? "before" : "unpaid");
          return { status: r.status === "not_paid" ? 409 : 200, body: r };
        } catch (e: any) {
          // On Stellar, one that was sent and refused leaves a signature that is still good today.
          ended(e?.hash || (e?.refused && bill.network === "stellar") ? "lost" : "unsent");
          throw e;
        }
      },
    },
    "POST /v1/treasuries/{id}/payments/mark-paid": {
      can: "manage",
      run: (c) => {
        const bill = paymentOf({ ...c.body, amount: 1 }); // which bill it is does not depend on how much
        change(c.id, (p) => markPaid(p, bill));
        return ok({ status: "already_paid", network: bill.network, to: bill.to, reference: bill.reference });
      },
    },
    "POST /v1/treasuries/{id}/review": { can: "review", run: (c) => ok(mine(c.id).review(c.body.hold)) },
    "POST /v1/treasuries/{id}/owner-actions": { can: "prepare", run: (c) => ok(treasury(c.id).prepare(c.body)) },
    "POST /v1/treasuries/{id}/transactions": {
      can: "prepare",
      run: (c) => {
        if (typeof c.body.xdr !== "string") throw new BadRequest("xdr is missing");
        return ok(upbeat.submit(c.body.xdr));
      },
    },

    "GET /v1/treasuries": {
      can: "manage",
      run: () =>
        ok(
          [...new Set([...Object.keys(agents), ...store.list()])].map((id) => ({
            id,
            name: project(id).name,
            canMove: Object.hasOwn(agents, id),
            keys: project(id).keys.filter((k) => k.state === "on").length,
          })),
        ),
    },
    "PATCH /v1/treasuries/{id}": {
      can: "manage",
      run: (c) => {
        const name = asked(() => nameOf(c.body.name));
        change(c.id, (p) => {
          p.name = name;
        });
        return ok({ id: c.id, name });
      },
    },
    "GET /v1/treasuries/{id}/keys": {
      can: "manage",
      run: (c) => {
        const p = project(c.id);
        return ok(p.keys.map((k) => shown(p, k)));
      },
    },
    "POST /v1/treasuries/{id}/keys": {
      can: "manage",
      run: async (c) => {
        const { name, ...rest } = asked(() => rulesFrom(c.body, NETWORK_IDS, now()));
        if (!name) throw new BadRequest("name is missing");
        const secret = newSecret("key"),
          hash = await sha256(secret);
        const key: ApiKey = {
          ...KEY_DEFAULTS,
          ...rest,
          name,
          id: `key_${random(6)}`,
          hint: secret.slice(-4),
          hash,
          createdAt: new Date(now()).toISOString(),
          state: "on",
          lastUsedAt: null,
        };
        return {
          status: 201,
          body: change(c.id, (p) => {
            if (p.keys.length >= 50) throw new BadRequest("A project can have up to 50 keys");
            p.keys.unshift(key);
            return { ...shown(p, key), secret };
          }),
        };
      },
    },
    "PATCH /v1/treasuries/{id}/keys/{sub}": {
      can: "manage",
      run: (c) => {
        const { state, ...rest } = c.body,
          rules = asked(() => rulesFrom(rest, NETWORK_IDS, now()));
        if (state !== undefined && !["on", "paused", "revoked"].includes(state))
          throw new BadRequest("state must be on, paused or revoked");
        return ok(
          change(c.id, (p) => {
            const k = p.keys.find((x) => x.id === c.key);
            if (!k) throw new Stop({ status: 404, code: "not_found", reason: "There is no such key" });
            if (k.state === "revoked")
              throw new Stop({
                status: 409,
                code: "key_revoked",
                reason: "A revoked key never comes back. Create another one",
              });
            Object.assign(k, rules, state && { state });
            return shown(p, k);
          }),
        );
      },
    },
    "GET /v1/treasuries/{id}/usage": {
      can: "manage",
      run: (c) => {
        const p = project(c.id);
        return ok({ days: p.days, calls: p.calls });
      },
    },
    "GET /v1/treasuries/{id}/networks": { can: "manage", run: (c) => ok(networks(project(c.id))) },
    "PATCH /v1/treasuries/{id}/networks/{sub}": {
      can: "manage",
      run: (c) => {
        const network = c.key as NetworkId;
        if (!NETWORK_IDS.includes(network)) throw new BadRequest(`network must be one of ${NETWORK_IDS.join(", ")}`);
        const rules = asked(() => networkFrom(c.body));
        return ok(
          change(c.id, (p) => {
            p.networks[network] = { ...(p.networks[network] ?? NETWORK_OPEN), ...rules };
            return networks(p).find((n) => n.network === network);
          }),
        );
      },
    },
  };
  const table = Object.entries(routes).map(([k, r]) => {
    const [method, path] = k.split(" ");
    return {
      method,
      ...r,
      name:
        r.can === "manage"
          ? "manage"
          : path
              .split("/")
              .pop()!
              .replace(/\{.*\}/, path.includes("arrivals") ? "arrival" : "read"),
      test: new RegExp(`^${path.replace("{id}", "(C[A-Z2-7]{55})").replace("{sub}", "([A-Za-z0-9_]{1,64})")}$`),
    };
  });

  /** Hashes are compared, never the keys, so how long this takes says nothing about them. */
  async function whose(auth: string) {
    const secret = auth.match(/^Bearer (\S{24,200})$/)?.[1],
      hash = secret && (await sha256(secret));
    return {
      secret,
      hash,
      owner: hash ? store.list().find((id) => project(id).keys.some((k) => k.hash === hash)) : undefined,
    };
  }
  /** The treasury a key opens and what it may do there. Nothing for the admin key, or for one that is off. */
  async function who(auth: string): Promise<{ key: string; treasury: string; can: Can[] } | null> {
    const { secret, hash, owner } = await whose(auth),
      key = owner && project(owner).keys.find((k) => k.hash === hash);
    return key && key.state === "on" && !(key.expiresAt && Date.parse(key.expiresAt) <= now())
      ? { key: secret!, treasury: owner!, can: key.can }
      : null;
  }

  /** When each key started its calls of the last minute. Counted at the start: at the end, a hundred at once would all fit. */
  const starts = new Map<string, number[]>();
  async function handle(method: string, url: string, auth = "", text = ""): Promise<Reply> {
    const { pathname, searchParams: query } = new URL(url, "http://local"),
      began = now();
    if (method === "GET" && pathname === "/openapi.json") return { status: 200, body: spec };
    const { hash, owner } = await whose(auth),
      boss = !!hash && hash === (await admin);
    if (!boss && !owner) return fail(401, "unauthorized", "Send your API key as: Authorization: Bearer KEY");

    const here = table.filter((r) => r.test.test(pathname)),
      route = here.find((r) => r.method === method);
    if (!route)
      return here.length
        ? fail(405, "method_not_allowed", `Use ${here.map((r) => r.method).join(" or ")}`)
        : fail(404, "not_found", "No such route. See /openapi.json");
    const [, id = "", key = ""] = pathname.match(route.test)!;
    if (owner && owner !== id) return fail(403, "other_project", "This key belongs to another project");
    const by = owner ? project(owner).keys.find((k) => k.hash === hash)! : null;

    let body: any;
    const reply = await (async (): Promise<Reply> => {
      try {
        body = text ? JSON.parse(text) : {};
      } catch {
        return fail(400, "bad_request", "The body is not JSON");
      }
      if (body === null || typeof body !== "object" || Array.isArray(body))
        return fail(400, "bad_request", "The body must be a JSON object");
      if (route.can === "manage") {
        if (by) return fail(403, "key_not_allowed", "Only the admin key manages the project");
      } else {
        const lately = by ? (starts.get(by.id) ?? []).filter((at) => began - at < 60_000) : [];
        const no = refusal(project(id), by, route.can, began, undefined, lately.length);
        if (no) return fail(no.status, no.code, no.reason);
        if (by) starts.set(by.id, [...lately, began]);
      }
      try {
        return await route.run({ id, key, by, body, query });
      } catch (e: any) {
        if (e instanceof Stop) return fail(e.no.status, e.no.code, e.no.reason);
        if (e instanceof BadRequest) return fail(400, "bad_request", e.message);
        if (e instanceof Refused) return fail(409, e.code, e.message);
        // It was sent and the answer never came: repeating the request is safe, and the hash says where to look.
        if (e?.hash)
          return fail(
            504,
            "unknown",
            "It was sent, but the network has not answered. Send the same request again: if it was paid, it is not paid again.",
            { tx: e.hash },
          );
        return fail(502, "network", String(e?.message ?? "The network did not answer").slice(0, 200));
      }
    })();
    // Managing is not usage, and neither is the console looking around. Everything else is
    // written down, with the reason when it did not go on.
    if (
      route.can !== "manage" &&
      (by || (route.can !== "read" && route.name !== "owner-actions")) &&
      (store.load(id) || Object.hasOwn(agents, id))
    ) {
      const r = reply.body as any,
        pays = route.can === "pay";
      change(id, (p) =>
        note(p, {
          at: began,
          key: by?.id ?? CONSOLE,
          action: route.name,
          status: reply.status,
          ms: now() - began,
          code: r?.error?.code ?? r?.code ?? r?.status ?? r?.state ?? "ok",
          ...(pays && typeof body?.amount === "number" && { amount: body.amount }),
          ...(typeof body?.network === "string" && { network: body.network.slice(0, 12) }),
          ...(typeof r?.tx === "string" && pays && { tx: r.tx }),
        }),
      );
    }
    return reply;
  }
  /** The agent's own work, for whoever runs the server to repeat: looks once and puts idle money to work. In turn with the payments. */
  const review = async (id: string) => mine(id).review();
  return {
    handle,
    who,
    review,
    routes: Object.keys(routes).map((r) =>
      r.replace("{sub}", r.includes("arrivals") ? "{tx}" : r.includes("networks") ? "{network}" : "{key}"),
    ),
  };
}
export type Gateway = ReturnType<typeof createGateway>;

/** Checked by the kit itself, and with the network always written. */
function paymentOf(body: any): Payment & { network: NetworkId } {
  const p = {
    to: body.to,
    amount: body.amount,
    reference: body.reference,
    network: body.network ?? "stellar",
    signature: body.signature,
    due: body.due,
  };
  const { reference } = billOf(p);
  // One way to write each address and each number, so that upper and lower case are the same bill.
  return { ...p, reference, to: /^0x/i.test(p.to) ? p.to.toLowerCase() : p.to };
}
