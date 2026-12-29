# ADR 10: An experiment, pay only the bills that the supplier signed

- **Status**: experimental, on a page of its own. The app's treasury does not use it
- **Written**: 29 December 2026, after building it

## Context

The limits stop a thief from taking the money, and not from sending it to an approved supplier with made-up bills, up to the daily limit ([the test](../../README.md#we-stole-the-agents-key)). The contract knows who may be paid. It does not know if they asked for it.

The treasury cannot be upgraded, and its code is the one that every transaction in the README ran.

## Options

1. Write the check in the next version of the treasury.
2. Let the agent, or our API, check the signature.
3. A second contract that takes the agent's place in a treasury and checks the signature before it passes the order on.

## Decision

Option 3, in `contracts/bill-gate`. The owner names it as the agent, with the function that already exists. The supplier signs the bill with the wallet that gets paid, as [EIP-712](https://eips.ethereum.org/EIPS/eip-712) data: treasury, network, amount, number and last day. The gate never says who should be paid. It reads from the signature who made it, and asks the treasury to pay **that** address. So a bill that was invented or changed points to a stranger, and the treasury's own list refuses it.

## Consequences

- **Good**: With the agent's key alone, nothing goes out. The treasury's code stays the same, and all its rules still apply after the signature. The gate has no owner and nothing to change: the owner takes it away with `set_agent`.
- **Bad**: The supplier has to sign each bill. [The page](https://truway-xyz.github.io/upbeat/#bills) does it in the same browser as the company. A link that the company sends to its supplier is the next step. It only works for people with their own Ethereum-style wallet, on Base, Arbitrum, Arc and Avalanche: not for wallets that are contracts, addresses of an exchange, Solana, Stellar or x402.
- A supplier who helps the thief can sign false bills, up to the limits. And the thief can still use up the daily limit by moving money between allowed places, which stops payments until the owner pauses the agent.

## How we know it still holds

Ten tests in `contracts/bill-gate/src/test.rs`, against the real treasury contract. `npm run bill:e2e` runs the attack on testnet with a supplier who signs with viem, as any wallet would. `npm run walk -- bills` presses the page's buttons in a real Chrome: once with a key made by the page, and once with an outside wallet that signs with viem.
