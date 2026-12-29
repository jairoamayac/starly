import { defineConfig } from "vite";

// One file the app loads by its address, and the pieces that Privy asks for later. It goes to
// the app's public folder, so it is published with it but never mixed into its code.
export default defineConfig({
  base: "./",
  define: { global: "globalThis" },
  publicDir: false,
  build: {
    outDir: "../app/public/account",
    emptyOutDir: true,
    assetsDir: "",
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      input: "src/index.tsx",
      preserveEntrySignatures: "strict",
      output: { entryFileNames: "index.js", chunkFileNames: "[name]-[hash].js" },
    },
  },
});
