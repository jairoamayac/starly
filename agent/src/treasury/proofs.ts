/**
 * Do not trust the README: npm run proofs
 *
 * Reads every transaction linked in it, in docs/thefts.md and in docs/transactions.md, and asks each network what happened. A row that says an
 * order was refused must have failed on the network, and every other row must have gone through.
 * It also asks Stellar which code each of our treasuries runs. No keys, about ten seconds.
 */
import { readFileSync } from "node:fs";
import { Address, rpc, xdr } from "@stellar/stellar-sdk";
import { toHex } from "./core.ts";

const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const lines = ["../README.md", "../docs/thefts.md", "../docs/transactions.md"].flatMap((f) =>
  readFileSync(f, "utf8").split("\n"),
);
let ok = 0,
  bad = 0;
const check = (name: string, good: boolean, extra = "") => {
  if (good) ok++;
  else {
    bad++;
    console.log(`FAIL ${name} ${extra}`);
  }
};

const ask = async (url: string, body?: object, tries = 4): Promise<any> => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(
        url,
        body && {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
        },
      );
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === tries) return { problem: (e as Error).message };
      await new Promise((f) => setTimeout(f, 700 * i));
    }
  }
};
/** A few at a time: these are public nodes. */
async function each<T>(list: T[], job: (x: T) => Promise<void>, at = 6) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: at }, async () => {
      for (let x = queue.shift(); x !== undefined; x = queue.shift()) await job(x);
    }),
  );
}
const find = (re: RegExp) => [...new Set(lines.flatMap((l) => [...l.matchAll(re)].map((m) => m[1])))];

// What each row claims. Only rows of tables make a claim; links in the text repeat them.
const claims = new Map<string, boolean>();
for (const l of lines.filter((x) => x.startsWith("|")))
  for (const m of l.matchAll(/testnet\/tx\/([0-9a-f]{64})/g))
    claims.set(m[1], !/Refused|Error \d+|Only the owner can/.test(l));
for (const h of find(/testnet\/tx\/([0-9a-f]{64})/g))
  if (!claims.has(h)) check(h, false, "is linked in the text but is in no table");
const refused = [...claims.values()].filter((x) => !x).length;

const EVM: [RegExp, string][] = [
  [/sepolia\.basescan\.org\/tx\/(0x\w{64})/g, "https://sepolia.base.org"],
  [/testnet\.arcscan\.app\/tx\/(0x\w{64})/g, "https://rpc.testnet.arc.io"],
  [/sepolia\.arbiscan\.io\/tx\/(0x\w{64})/g, "https://sepolia-rollup.arbitrum.io/rpc"],
  [/testnet\.snowtrace\.io\/tx\/(0x\w{64})/g, "https://api.avax-test.network/ext/bc/C/rpc"],
];
const arrivals = EVM.flatMap(([re, node]) => find(re).map((h) => ({ h, node })));
const solana = find(/explorer\.solana\.com\/tx\/(\w+)/g);
const treasuries = [
  ...new Set(
    ["pay", "x402", "orbit", "theft", "bill", "desk"].flatMap(
      (n) =>
        JSON.stringify(JSON.parse(readFileSync(`artifacts/${n}-e2e.json`, "utf8"))).match(/"treasury":"(C\w{55})"/g) ??
        [],
    ),
  ),
]
  .map((x) => x.slice(12, -1))
  .concat(cfg.showcase.id);
const server = new rpc.Server(cfg.rpcUrl);

await Promise.all([
  each([...claims], async ([h, through]) => {
    const r = await ask(`https://horizon-testnet.stellar.org/transactions/${h}`);
    check(
      h,
      r.successful === through,
      `the page says it ${through ? "went through" : "was refused"}; the network says ${r.successful ?? r.problem ?? r.title}`,
    );
  }),
  each(
    arrivals,
    async ({ h, node }) => {
      const r = await ask(node, { method: "eth_getTransactionReceipt", params: [h] });
      check(h, r.result?.status === "0x1", r.problem ?? "did not arrive");
    },
    3,
  ),
  each(solana, async (h) => {
    const r = await ask("https://api.devnet.solana.com", {
      method: "getSignatureStatuses",
      params: [[h], { searchTransactionHistory: true }],
    });
    const s = r.result?.value?.[0];
    check(h, !!s && s.err === null, r.problem ?? "did not arrive");
  }),
  each(treasuries, async (id) => {
    const key = xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: new Address(id).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent,
      }),
    );
    const e: any = (await server.getLedgerEntries(key)).entries[0];
    const code = e?.val.contractData?.val?.instance?.executable?.wasmHash?.value;
    check(id, !!code && toHex(code) === cfg.wasmHash, "runs other code");
  }),
]);
console.log(
  `${claims.size} transactions on Stellar (${refused} refused, as they should be), ${arrivals.length + solana.length} arrivals on other networks, ${treasuries.length} treasuries running ${cfg.wasmHash.slice(0, 8)}…`,
);
console.log(bad ? `${bad} of ${ok + bad} do not match` : `all ${ok} match`);
process.exit(bad ? 1 : 0);
