/**
 * Builds what developers take from the published page, after the app itself:
 *   dist/sdk/starly-sdk.tgz   for npm install URL, with types
 *   dist/sdk/starly.js        one file for a page, with everything inside
 *   dist/openapi.json         the description of the HTTP API
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const agent = JSON.parse(readFileSync(here("../agent/package.json"), "utf8"));
const out = here("dist/sdk");
mkdirSync(out, { recursive: true });

const pkg = mkdtempSync(here("dist/.pkg-"));
try {
  execFileSync(
    process.execPath,
    [here("node_modules/typescript/bin/tsc"), "-p", here("tsconfig.sdk.json"), "--outDir", join(pkg, "lib")],
    { stdio: "inherit" },
  );
  copyFileSync(here("../LICENSE"), join(pkg, "LICENSE"));
  writeFileSync(
    join(pkg, "README.md"),
    "# Starly SDK\n\nA Stellar treasury with limits, for your app. Testnet, not audited.\n\nGuide and playground: https://jairoamayac.github.io/starly/#developers\n",
  );
  writeFileSync(
    join(pkg, "package.json"),
    JSON.stringify(
      {
        name: "starly-sdk",
        version: agent.version,
        description: "Payments and yield from a Stellar treasury, inside limits a contract enforces.",
        license: "Apache-2.0",
        type: "module",
        repository: { type: "git", url: "git+https://github.com/jairoamayac/starly.git" },
        homepage: "https://jairoamayac.github.io/starly/#developers",
        exports: { ".": { types: "./lib/src/treasury/sdk.d.ts", default: "./lib/src/treasury/sdk.js" } },
        sideEffects: false,
        engines: { node: ">=22" },
        // The rest is for the server, like what an AI connects to.
        dependencies: Object.fromEntries(
          ["@noble/ed25519", "@stellar/stellar-sdk"].map((d) => [d, agent.dependencies[d]]),
        ),
      },
      null,
      2,
    ),
  );
  const [{ filename }] = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", out], {
      cwd: pkg,
      encoding: "utf8",
    }),
  );
  renameSync(join(out, filename), join(out, "starly-sdk.tgz"));
} finally {
  rmSync(pkg, { recursive: true, force: true });
}

await build({
  configFile: here("vite.config.ts"),
  logLevel: "warn",
  publicDir: false,
  build: {
    outDir: out,
    emptyOutDir: false,
    lib: { entry: here("../agent/src/treasury/sdk.ts"), formats: ["es"], fileName: () => "starly.js" },
    chunkSizeWarningLimit: 2000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
copyFileSync(here("../agent/openapi.json"), here("dist/openapi.json"));
