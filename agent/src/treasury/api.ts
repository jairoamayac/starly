/**
 * Upbeat over HTTP, for any language, with the console to manage it. You run it, next to your
 * own backend: it holds the agent's key, never the owner's, and the contract keeps the limits
 * even if this server is taken over. Start it with: npm run api
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { createGateway, type GatewayOptions, type Reply } from "./gateway.ts";
import type { Project, Store } from "./keys.ts";

/** Projects in one file. It is written aside and then renamed, so a crash never leaves half of it. */
export function fileStore(path: string): Store {
  const all: Record<string, Project> = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  return {
    list: () => Object.keys(all),
    load: (id) => (Object.hasOwn(all, id) ? structuredClone(all[id]) : null),
    save: (id, p) => { all[id] = p; writeFileSync(`${path}.new`, JSON.stringify(all), { mode: 0o600 }); renameSync(`${path}.new`, path); },
  };
}

const LIMIT = 16_384;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json" };

/** `site` is the built app. With it, the console opens on this same address and talks to this server. */
export function serve(options: GatewayOptions, port: number, host = "127.0.0.1", site?: string) {
  const { handle } = createGateway(options), root = site && resolve(site);
  const file = (path: string) => {
    if (!root) return null;
    const full = resolve(root, `.${path === "/" ? "/index.html" : path}`), type = TYPES[extname(full)];
    if (!full.startsWith(root + sep) || !type || !existsSync(full)) return null;
    const body = readFileSync(full);
    return { type, body: full.endsWith("index.html") ? Buffer.from(body.toString("utf8").replace("<head>", '<head><meta name="upbeat-server" content="1">')) : body };
  };
  return createServer((req, res) => {
    const parts: Buffer[] = [];
    let size = 0;
    const answer = (r: Reply) => { if (!res.headersSent) res.writeHead(r.status, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(r.body)); };
    const broken = () => answer({ status: 500, body: { error: { code: "internal", message: "Something went wrong here" } } });
    req.on("data", (d: Buffer) => { size += d.length; if (size <= LIMIT) parts.push(d); });
    req.on("end", () => {
      try {
        const url = req.url ?? "/", path = decodeURIComponent(url.split("?")[0]);
        const f = req.method === "GET" && !path.startsWith("/v1/") && path !== "/openapi.json" ? file(path) : null;
        if (f) return void res.writeHead(200, { "content-type": f.type, "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer" }).end(f.body);
        if (size > LIMIT) return answer({ status: 413, body: { error: { code: "too_large", message: "The body is over 16 KB" } } });
        handle(req.method ?? "GET", url, req.headers.authorization, Buffer.concat(parts).toString("utf8")).then(answer, broken);
      } catch { broken(); }
    });
  }).listen(port, host);
}
