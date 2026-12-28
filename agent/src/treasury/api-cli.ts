/**
 * npm run api: the HTTP API for the treasury saved by "npm run treasury -- create".
 * The first run writes an API key next to the other keys, in .env.treasury (git-ignored).
 */
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { serve } from "./api.ts";
import { createUpbeat } from "./sdk.ts";

const ENV = ".env.treasury";
if (existsSync(ENV)) process.loadEnvFile(ENV);
const { TREASURY_ID: id, TREASURY_AGENT_SECRET: agent, PORT = "8788", HOST = "127.0.0.1" } = process.env;
if (!id || !agent) {
  console.error('No treasury yet. Run "npm run treasury -- create" first.');
  process.exit(1);
}
let apiKey = process.env.UPBEAT_API_KEY;
if (!apiKey) {
  apiKey = `upbeat_${randomBytes(24).toString("base64url")}`;
  appendFileSync(ENV, `UPBEAT_API_KEY=${apiKey}\n`, { mode: 0o600 });
  console.log(`New API key saved in agent/${ENV} as UPBEAT_API_KEY.`);
}
serve({ upbeat: createUpbeat(), agents: { [id]: agent }, apiKey }, Number(PORT), HOST)
  .on("listening", () => console.log(`Upbeat API on http://${HOST}:${PORT} for ${id}\nIts description: http://${HOST}:${PORT}/openapi.json`))
  .on("error", (e) => { console.error(e.message); process.exit(1); });
