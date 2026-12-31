# ADR 10: A lock, pay only the bills that the supplier signed

- **Status**: accepted, as an option that is off until the owner turns it on. Not audited
- **Written**: 29 December 2026, after building it, first as an experiment apart and the same day inside the app

## Context

The limits stop a thief from taking the money, and not from sending it to an approved supplier with made-up bills, up to the daily limit ([the test](../thefts.md)). The contract knows who may be paid. It does not know if they asked for it.

The treasury cannot be upgraded, and its code is the one that every transaction in the README ran.

## Options

1. Write the check in the next version of the treasury.
2. Let the agent, or our API, check the signature.
3. A second contract that takes the agent's place in a treasury and checks the signature before it passes the order on.

## Decision

Option 3, in `contracts/bill-gate`. The owner names it as the agent, with the function that already exists. The supplier signs the bill with the wallet that gets paid, as [EIP-712](https://eips.ethereum.org/EIPS/eip-712) data: treasury, network, amount, number and last day. The gate never says who should be paid. It reads from the signature who made it, and asks the treasury to pay **that** address. So a bill that was invented or changed points to a stranger, and the treasury's own list refuses it.

Turning it on creates the gate and names it as the agent in one more transaction. The same agent keeps working behind it: the engine reads from the network that the agent is one of our gates, by the hash of its code and the treasury written in it, and sends its orders there. Nothing is noted anywhere else, so any computer that opens the treasury knows.

The company and the supplier pass the bill in two links: one says which treasury pays, and the other brings back the bill and its signature. They go after the `#`, which browsers do not send to the server that hosts the page.

## Consequences

- **Good**: With the agent's key alone, nothing goes out. The treasury's code stays the same, and all its rules still apply after the signature. The gate has no owner and nothing to change: the owner takes it away with `set_agent`.
- **Bad**: The supplier has to sign each bill. This contract only works for people with their own Ethereum-style wallet, on Base, Arbitrum, Arc and Avalanche: not for wallets that are contracts, addresses of an exchange, Solana or x402. Suppliers on Stellar came two days later, with a second contract ([ADR 12](0012-signed-bills-paid-on-stellar.md)).
- With the lock on, a new agent needs a new gate, so the API refuses to change the agent until the owner turns it off.
- A supplier who helps the thief can sign false bills, up to the limits. And the thief can still use up the daily limit by moving money between allowed places, which stops payments until the owner pauses the agent.

## How we know it still holds

Ten tests in `contracts/bill-gate/src/test.rs`, against the real treasury contract. `npm run bill:e2e` runs the attack on testnet with a supplier who signs with viem, as any wallet would. `npm run walk -- signed` does the whole trip in a real Chrome: turn on the lock, open the link as the supplier, sign, change the amount on the way, approve and pay. `npm run walk -- bills` does the same with the page to try to cheat it. Both run once with a key made by the page, and once with an outside wallet that signs with viem. `bill.test.ts` checks the links and the agent's own rules.
