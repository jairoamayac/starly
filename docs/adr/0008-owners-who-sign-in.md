# ADR 8: Owners who sign in, with their key somewhere else

- **Status**: accepted, not switched on in the public page
- **Written**: 28 December 2026, after building it

## Context

A demo keeps the owner's key in the browser. That is good for trying it in half a minute and bad for everything else: close the browser and the treasury is gone, and whoever reads that browser is the owner.

## Options

1. Ask for a wallet extension.
2. Passkeys, with a contract that checks them.
3. An email and a code, with the key kept by a specialist (Privy).

## Decision

Option 3, next to the demo and not instead of it.

- An owner is now a `Signer`: an address and something that signs. A key is one, and a person who signed in is another. Nothing else in the engine knows the difference.
- Privy lives in its own package, [`account/`](../../account). The app loads it when somebody signs in, so the page weighs the same for the rest, and nobody installs it to build or test Upbeat.
- The treasuries of an owner are written on their own Stellar account: the contract and where it began. We keep no list.
- The agent's key never travels. On a new computer the owner names a new agent, and the old one stops working.

## Consequences

- **Good**: The owner's key is never in the page, and people can come back from any computer.
- **Bad**: Privy is one more company to trust with the owner's key, and to be available. A treasury has one agent at a time, so two computers cannot work at once. An account can note up to 10 treasuries.
- Option 2 depends on nobody and needs a new version of the contract. It is the next step before real money.

## How we know it still holds

`core.test.ts` checks that a signature from somewhere else is the same as one made here, and that one from another key is refused. `npm run signin:e2e` opens a treasury on testnet with an owner whose key the code never sees, finds it again with nothing saved, and checks that the old agent is refused.
