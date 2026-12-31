/** What a treasury has to know about the network where it lives. The values are in agent/treasury.json. */
import type { Policy, VenueInfo } from "./rules.ts";

export type TreasuryConfig = {
  rpcUrl: string;
  passphrase: string;
  explorer: string;
  friendbot: string;
  wasmHash: string;
  /** The lock of signed bills: contracts/bill-gate. */
  billGate: string;
  /** Where that lock pays suppliers on Stellar: contracts/bill-desk. */
  billDesk: string;
  asset: { code: string; issuer: string; contract: string };
  xlm: string;
  swapRouter: string;
  /** Testnet only: hands each new account the same amount, once. */
  testDollars: string;
  /** How payments leave Stellar. `exchange` is testnet only: Blend's test dollar for Circle's. */
  cctp: { messenger: string; usdc: string; exchange: string };
  /** Reflector, the SEP-40 oracle that prices the dollar. */
  oracle: string;
  venues: VenueInfo[];
  /** The DeFindex vaults we know, and the Blend pool that each one lends through. */
  vaults: Record<string, string>;
  policy: Policy;
};
