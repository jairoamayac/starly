/**
 * npm run api: the HTTP API and its console, for the treasury saved by "npm run treasury -- create".
 * The first run makes an admin key, for the console, and a first key for your code. Both stay in
 * .env.treasury. The keys you create later live in .upbeat-api.json, only as hashes. Git ignores both.
 * The owner's key is in another file, and this does not start if it finds it here.
 */
import { appendFileSync, chmodSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import { fileStore, serve } from "./api.ts";
import { createGateway, newSecret } from "./gateway.ts";
import { SERVER_ENV as ENV, holdsOwner } from "./owner.ts";
import { NETWORK_IDS, createUpbeat } from "./sdk.ts";

const SITE = fileURLToPath(new URL("../../../app/dist", import.meta.url));
if (process.env.TREASURY_OWNER_SECRET || (existsSync(ENV) && holdsOwner(readFileSync(ENV, "utf8")))) {
  console.error(
    `The owner's key is within reach of this server, and it must not be. Run "npm run treasury -- status" once: it moves it from agent/${ENV} to a file of its own.`,
  );
  process.exit(1);
}
if (existsSync(ENV)) process.loadEnvFile(ENV);
const { TREASURY_ID: id, TREASURY_AGENT_SECRET: agent, PORT = "8788", HOST = "127.0.0.1" } = process.env;
if (!id || !agent) {
  console.error('No treasury yet. Run "npm run treasury -- create" first.');
  process.exit(1);
}
const keep = (name: string, value: string) => {
  appendFileSync(ENV, `${name}=${value}\n`);
  chmodSync(ENV, 0o600);
  console.log(`${name} saved in agent/${ENV}`);
  return value;
};
const adminKey = process.env.UPBEAT_ADMIN_KEY ?? keep("UPBEAT_ADMIN_KEY", newSecret("admin"));
const upbeat = createUpbeat(),
  options = { upbeat, agents: { [id]: agent }, adminKey, store: fileStore(".upbeat-api.json") };
if (!options.store.load(id)?.keys.length) {
  const r = await createGateway(options).handle(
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
  keep("UPBEAT_API_KEY", (r.body as { secret: string }).secret);
  console.log("That first key pays up to $50 at once and $100 a day. Change it in the console.");
}
upbeat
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
const site = existsSync(`${SITE}/index.html`) ? SITE : undefined;
serve(options, Number(PORT), HOST, site)
  .on("listening", () =>
    console.log(
      `Upbeat API on http://${HOST}:${PORT} for ${id}\n${site ? `Console: http://${HOST}:${PORT}/#console   (it asks for UPBEAT_ADMIN_KEY)` : "For the console, build the app once: cd ../app && npm install && npm run build"}`,
    ),
  )
  .on("error", (e) => {
    console.error(e.message);
    process.exit(1);
  });
