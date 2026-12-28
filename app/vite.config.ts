import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The treasury module is shared with the agent (../agent/src/treasury). It must use this
// app's copy of the Stellar SDK, whether or not the agent's dependencies are installed.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@stellar/stellar-sdk": here("./node_modules/@stellar/stellar-sdk") } },
  server: { port: 5173, fs: { allow: [here("..")] } },
});
