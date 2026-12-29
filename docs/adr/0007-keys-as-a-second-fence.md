# ADR 7: API keys are a second fence, and the console runs what your server runs

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

Other products want to use a treasury from their own code. A company wants to give each app its own key, see what it does and take it back. We still want no server of ours ([ADR 5](0005-no-server-of-ours.md)).

## Options

1. A service of ours that keeps everyone's keys.
2. Put each key's limits in the contract, as several agents.
3. An API the developer runs, with keys that have limits inside the contract's.

## Decision

Option 3. `gateway.ts` answers every route without knowing about HTTP or files. The server uses it with a file, and the public page uses it in the browser with that browser's storage. The console talks to one or the other in the same way.

A key never gets what belongs to the owner. The API prepares that transaction and the owner signs it.

The server has the agent's key and not the owner's. At first one file held both, so whoever took the server took the owner too, and the first fence was worth nothing there. An independent review found it. Now each key has its file. The server does not start if the owner's is in its own file, or if it is on the same computer and other computers can reach the server. On a computer only its owner can reach, to try things, it starts and says what is wrong with that. And `treasury -- sign` shows what it is about to sign and refuses anything that is not a call of the owner to their own treasury.

A treasury made on the page moves to a server without its keys moving: the server makes a new agent and the owner approves it. The contract has one agent at a time, so the old one stops, and it says so with `agent_replaced`.

## Consequences

- **Good**: Nothing of ours to trust, and what you try on the page is what your server does. A stolen key is worth its own limits. A stolen server is worth the contract's.
- **Bad**: A key's limits are only as safe as the server that checks them. Keys made on the page do not work outside it. Two servers cannot share one file.
- Option 2 is stronger and needs a new version of the contract. It is worth it when a company wants two agents that do not trust each other.

## How we know it still holds

`architecture.test.ts` checks that the gateway never needs Node, and that keys and risk need no network. `owner.test.ts` checks the three cases of the owner's key. `api.test.ts` checks every limit and that the description matches the server. `npm run api:e2e` does it on testnet.
