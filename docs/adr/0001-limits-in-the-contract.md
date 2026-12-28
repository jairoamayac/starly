# ADR 1: The limits live in the contract, and nobody can replace it

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

An agent can be wrong, tricked or stolen. A limit written in the agent fails together with the agent.

## Options

1. Limits in the agent or in its prompt. Simplest, and useless once the key is stolen.
2. A server of ours that signs with the agent. It moves the trust to us, and it can go down.
3. A Soroban contract that holds the money and checks every order.

## Decision

Option 3. The contract has no function to replace its own code, and none that lets the agent withdraw.

## Consequences

- **Good**: The worst case can be calculated in advance (`worstCase` in `rules.ts`) and tested for real.
- **Bad**: A bug in the contract cannot be patched. The owner has to withdraw and open a new treasury, so an audit matters more.

## How we know it still holds

`npm run theft:e2e` compares the calculation with what a thief really gets. `architecture.test.ts` fails if the contract gains a way to replace its code, or a refusal that no test breaks.
