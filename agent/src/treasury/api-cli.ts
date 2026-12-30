/**
 * npm run api: the HTTP API and its console, for the treasury saved by "npm run treasury -- create"
 * or "join". It also does the agent's own work, once a minute: idle money goes to earn.
 * The first run makes an admin key, for the console, and a first key for your code. Both stay in
 * .env.treasury. The keys you create later live in .starly-api.json, only as hashes. Git ignores both.
 * The owner's key is in another file. This never opens it, and does not start if it finds it in
 * its own, or if other computers can reach it while the owner's key is in this same folder. It cannot
 * see other folders.
 */
import { appendFileSync, chmodSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import { fileStore, isLocal, serve } from "./api.ts";
import { createGateway, newSecret } from "./gateway.ts";
import { OWNER_ENV, SERVER_ENV as ENV, holdsOwner } from "./owner.ts";
import { NETWORK_IDS, createStarly } from "./sdk.ts";

const SITE = fileURLToPath(new URL("../../../app/dist", import.meta.url));
const stop = (why: string) => {
  console.error(why);
  process.exit(1);
};
if (process.env.TREASURY_OWNER_SECRET || (existsSync(ENV) && holdsOwner(readFileSync(ENV, "utf8"))))
  stop(
    `The owner's key is within reach of this server, and it must not be. Run "npm run treasury -- status" once: it moves it from agent/${ENV} to a file of its own.`,
  );
if (existsSync(ENV)) process.loadEnvFile(ENV);
const {
  TREASURY_ID: id = "",
  TREASURY_AGENT_SECRET: agent = "",
  PORT = "8788",
  HOST = "127.0.0.1",
  REVIEW = "on",
} = process.env;
if (!id || !agent) stop('No treasury yet. Run "npm run treasury -- create" first.');
if (existsSync(OWNER_ENV)) {
  // Whoever takes this computer would take both keys, and then the contract's limits are worth nothing.
  if (!isLocal(HOST))
    stop(
      `The owner's key is on this computer, in agent/${OWNER_ENV}, and with HOST=${HOST} others can reach this server. Move that file to the owner's computer, or run the server on another one: npm run treasury -- join ${id}`,
    );
  console.error(
    `Fine to try it, not for real money: the owner's key is on this same computer, in agent/${OWNER_ENV}. This server never opens it, but whoever takes the computer takes both. For real use, run the server on another one: npm run treasury -- join ${id}`,
  );
}
const keep = (name: string, value: string) => {
  appendFileSync(ENV, `${name}=${value}\n`);
  chmodSync(ENV, 0o600);
  console.log(`${name} saved in agent/${ENV}`);
  return value;
};
const adminKey = process.env.STARLY_ADMIN_KEY ?? keep("STARLY_ADMIN_KEY", newSecret("admin"));
const starly = createStarly(),
  store = fileStore(".starly-api.json");
const gateway = createGateway({ starly, agents: { [id]: agent }, adminKey, store });
if (!store.load(id)?.keys.length) {
  const r = await gateway.handle(
    "POST",
    `/v1/treasuries/${id}/keys`,
    `Bearer ${adminKey}`,
    JSON.stringify({
      name: "First key",
      can: ["read", "check", "pay"],
      networks: NETWORK_IDS,
      maxPayment: 50,
      daily: 100,
    }),
  );
  keep("STARLY_API_KEY", (r.body as { secret: string }).secret);
  console.log("That first key pays up to $50 at once and $100 a day. Change it in the console.");
}
starly
  .treasury(id)
  .state()
  .then(
    (s) => {
      if (s.agent !== Keypair.fromSecret(agent).publicKey())
        console.error(
          "Another agent works for this treasury now, so this server can look but not pay. To give it the work: npm run treasury -- join " +
            id,
        );
    },
    () => {},
  );

/** Once a minute, and says it only when something moved or changed. */
let said = "";
async function work() {
  const line = await gateway.review(id).then(
    (r) => ("tx" in r && r.tx ? `${r.do}: ${r.reason} ${r.link}` : `waiting: ${r.reason}`),
    (e) => `could not review: ${(e as Error).message}`,
  );
  if (line !== said) console.log(new Date().toISOString(), (said = line));
  setTimeout(work, 60_000);
}
const site = existsSync(`${SITE}/index.html`) ? SITE : undefined;
serve(gateway, Number(PORT), HOST, site)
  .on("listening", () => {
    console.log(
      `Starly API on http://${HOST}:${PORT} for ${id}\n${site ? `Console: http://${HOST}:${PORT}/#console   (it asks for STARLY_ADMIN_KEY)` : "For the console, build the app once: cd ../app && npm install && npm run build"}`,
    );
    if (REVIEW !== "off") void work();
  })
  .on("error", (e) => stop(e.message));
