/** Sends real testnet dollars from Stellar to every network and waits for each to land. */
import { readFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { createTreasury } from "./core.ts";
import { NETWORKS, createCrosschain, throwaway } from "./crosschain.ts";

const t = createTreasury(JSON.parse(readFileSync(new URL("../../treasury.json", import.meta.url), "utf8")));
const x = createCrosschain(t);
const only = process.argv.slice(2);
const results = await Promise.all(
  NETWORKS.filter((n) => !only.length || only.includes(n.id)).map(async (n) => {
    const began = Date.now();
    try {
      const from = Keypair.random();
      await t.fund(from.publicKey());
      await t.getTestDollars(from, 5000);
      const fee = await x.fee(n);
      await x.prepare(from, 5);
      const to = throwaway(n);
      const tx = await x.burn(from, n, to, 5, fee);
      console.log(`${n.name}: left Stellar ${t.link(tx)} -> ${to} (fee up to $${fee})`);
      for (let i = 0; i < 40; i++) {
        const a = await x.arrival(tx);
        if (a.state === "failed") throw new Error(`Circle reports a failed delivery ${a.tx ?? ""}`);
        if (a.state === "arrived") {
          console.log(`ok   ${n.name} in ${Math.round((Date.now() - began) / 1000)} s: ${n.tx(a.tx!)}`);
          return true;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      throw new Error("it did not land in 2 minutes");
    } catch (e) {
      console.log(`FAIL ${n.name}: ${(e as Error).message}`);
      return false;
    }
  }),
);
process.exit(results.every(Boolean) ? 0 : 1);
