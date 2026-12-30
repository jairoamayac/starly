# ADR 8: Owners who sign in, with their key somewhere else

- **Status**: accepted, and both ways in are in the public page
- **Written**: 28 December 2026, after building it

## Context

A demo keeps the owner's key in the browser. That is good for trying it in half a minute and bad for everything else: close the browser and the treasury is gone, and whoever reads that browser is the owner.

## Options

1. A Stellar wallet they already have.
2. Passkeys, with a contract of their own that checks them.
3. An email and a code, with the key kept by a specialist (Privy).

## Decision

Options 1 and 3, next to the demo and not instead of it. Whoever has a wallet uses it, and whoever does not uses an email.

- An owner is now a `Signer`: an address and something that signs. A key is one, and a person who signed in is another. Nothing else in the engine knows the difference.
- A wallet shows a transaction to a person before signing, so that one is good for five minutes instead of one. Whoever asks later what became of it counts from its last minute, so a slow signature is never paid twice ([ADR 6](0006-write-down-before-sending.md)).
- Opening a treasury asks a wallet for two approvals, only for what is the owner's to decide: to write it down on their account, and to approve the supplier.
- What a wallet returns is not trusted: only the signature is taken, and it has to be theirs and for the transaction we prepared.
- Google is one more way into the same Privy account: the button shows only when the app in Privy has it on, so the page never offers a door that is closed.
- Privy lives in its own package, [`account/`](../../account). The app loads it, or the wallets, when somebody signs in, so the page weighs the same for the rest, and nobody installs it to build or test Starly.
- The treasuries of an owner are written on their own Stellar account: the contract and where it began. We keep no list.
- The agent's key never travels. On a new computer the owner names a new agent, and the old one stops working.

## Consequences

- **Good**: The owner's key is never in the page, and people can come back from any computer.
- **Bad**: With an email, Privy is one more company to trust with the owner's key, and to be available. A treasury has one agent at a time, so two computers cannot work at once. An account can note up to 10 treasuries.
- Option 2 depends on nobody. The treasury only asks its owner's address to approve, so a standard smart account with a passkey could be the owner without changing the contract. We have not tried it: it is the next step before real money.

## How we know it still holds

`core.test.ts` checks that a signature from somewhere else is the same as one made here, and that one from another key, or for another transaction, is refused. `npm run walk` signs in with a simulated wallet extension that answers the messages a real one gets, and says no once. `npm run signin:e2e` opens a treasury on testnet with an owner whose key the code never sees, finds it again with nothing saved, and checks that the old agent is refused.
