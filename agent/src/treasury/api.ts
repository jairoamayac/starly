/**
 * Upbeat over HTTP, for any language. You run it, next to your own backend: it holds the
 * agent's key, never the owner's, and the contract keeps the limits even if this server is
 * taken over. The routes are described in openapi.json. Start it with: npm run api
 */
import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import spec from "../../openapi.json" with { type: "json" };
import { BadRequest, NETWORK_IDS, Refused, type NetworkId, type Upbeat } from "./sdk.ts";

export type Reply = { status: number; body: unknown };
type Call = { body: any; query: URLSearchParams; id: string };
export type ApiOptions = {
  upbeat: Pick<Upbeat, "treasury" | "arrival" | "submit">;
  /** The agent's key of each treasury this server may move. */
  agents: Record<string, string>;
  /** What callers send as "Authorization: Bearer ...". */
  apiKey: string;
};

class NoKey extends Error {}
const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };
const fail = (status: number, code: string, message: string, more = {}): Reply => ({ status, body: { error: { code, message, ...more } } });

export function createApi({ upbeat, agents, apiKey }: ApiOptions) {
  if (apiKey.length < 24) throw new Error("The API key needs at least 24 characters");
  // One object per treasury, so that its payments keep going one after another.
  const open = new Map<string, ReturnType<Upbeat["treasury"]>>();
  const treasury = (id: string) => {
    if (!Object.hasOwn(agents, id)) return upbeat.treasury(id); // only to read
    if (!open.has(id)) open.set(id, upbeat.treasury(id, { agent: agents[id] }));
    return open.get(id)!;
  };
  /** Moving money needs the key of that treasury, and this server may not have it. */
  const mine = (id: string) => { if (!Object.hasOwn(agents, id)) throw new NoKey("This server has no agent key for that treasury: it can only read it"); return treasury(id); };
  const ok = async (p: Promise<unknown>): Promise<Reply> => ({ status: 200, body: await p });
  const routes: Record<string, (c: Call) => Promise<Reply>> = {
    "GET /v1/treasuries/{id}": (c) => ok(treasury(c.id).state()),
    "GET /v1/treasuries/{id}/activity": (c) => ok(treasury(c.id).activity()),
    "POST /v1/treasuries/{id}/payments/check": (c) => ok(treasury(c.id).check(c.body)),
    "POST /v1/treasuries/{id}/payments": async (c) => { const r = await mine(c.id).pay(c.body); return { status: r.status === "not_paid" ? 409 : 200, body: r }; },
    "POST /v1/treasuries/{id}/review": (c) => ok(mine(c.id).review(c.body.hold)),
    "POST /v1/treasuries/{id}/owner-actions": (c) => ok(treasury(c.id).prepare(c.body)),
    "POST /v1/transactions": (c) => { if (typeof c.body?.xdr !== "string") throw new BadRequest("xdr is missing"); return ok(upbeat.submit(c.body.xdr)); },
    "GET /v1/arrivals/{id}": (c) => {
      const n = c.query.get("network");
      if (!/^[0-9a-f]{64}$/.test(c.id)) throw new BadRequest("That is not a transaction of Stellar");
      if (n && !NETWORK_IDS.includes(n as NetworkId)) throw new BadRequest(`network must be one of ${NETWORK_IDS.join(", ")}`);
      return ok(upbeat.arrival(c.id, (n as NetworkId) ?? undefined));
    },
  };
  const table = Object.entries(routes).map(([k, run]) => { const [method, path] = k.split(" "); return { method, run, test: new RegExp(`^${path.replace("{id}", "([A-Za-z0-9]+)")}$`) }; });

  async function handle(method: string, url: string, auth = "", text = ""): Promise<Reply> {
    const { pathname, searchParams: query } = new URL(url, "http://local");
    if (method === "GET" && pathname === "/openapi.json") return { status: 200, body: spec };
    if (!same(auth, `Bearer ${apiKey}`)) return fail(401, "unauthorized", "Send your API key as: Authorization: Bearer KEY");
    const here = table.filter((r) => r.test.test(pathname)), route = here.find((r) => r.method === method);
    if (!route) return here.length ? fail(405, "method_not_allowed", `Use ${here[0].method}`) : fail(404, "not_found", "No such route. See /openapi.json");
    let body: any;
    try { body = text ? JSON.parse(text) : {}; } catch { return fail(400, "bad_request", "The body is not JSON"); }
    if (body === null || typeof body !== "object" || Array.isArray(body)) return fail(400, "bad_request", "The body must be a JSON object");
    try {
      return await route.run({ body, query, id: pathname.match(route.test)![1] });
    } catch (e: any) {
      if (e instanceof NoKey) return fail(403, "no_agent_key", e.message);
      if (e instanceof BadRequest) return fail(400, "bad_request", e.message);
      if (e instanceof Refused) return fail(409, e.code, e.message);
      // It was sent and the answer never came: repeating the request is safe, and the hash says where to look.
      if (e?.hash) return fail(504, "unknown", "It was sent, but the network has not answered. Send the same request again: a bill is never paid twice.", { tx: e.hash });
      return fail(502, "network", String(e?.message ?? "The network did not answer").slice(0, 200));
    }
  }
  return { handle, routes: Object.keys(routes) };
}

const LIMIT = 16_384;
export function serve(options: ApiOptions, port: number, host = "127.0.0.1") {
  const { handle } = createApi(options);
  return createServer((req, res) => {
    const parts: Buffer[] = [];
    let size = 0;
    const answer = (r: Reply) => { if (!res.headersSent) res.writeHead(r.status, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(r.body)); };
    req.on("data", (d: Buffer) => { size += d.length; if (size <= LIMIT) parts.push(d); });
    req.on("end", () => {
      if (size > LIMIT) return answer(fail(413, "too_large", "The body is over 16 KB"));
      handle(req.method ?? "GET", req.url ?? "/", req.headers.authorization, Buffer.concat(parts).toString("utf8")).then(answer, () => answer(fail(500, "internal", "Something went wrong here")));
    });
  }).listen(port, host);
}
