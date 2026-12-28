# ADR 4: The agent follows fixed rules, kept apart from the network

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

An agent that can be talked into a payment is the problem we want to solve. The app and the terminal also need to decide the same thing.

## Options

1. A language model that decides each payment.
2. Fixed rules mixed with the code that talks to the network.
3. Fixed rules in one file that imports nothing (`rules.ts`), used by the app, the terminal and the tests.

## Decision

Option 3. A language model can read an invoice and propose it, never approve it. [ADR 9](0009-an-ai-with-a-limited-key.md) is how.

## Consequences

- **Good**: The same numbers always give the same move, and each rule is tested in milliseconds.
- **Bad**: The agent cannot handle a case nobody wrote. It waits and asks the owner.

## How we know it still holds

`architecture.test.ts` fails if `rules.ts` imports anything or if modules import each other in a circle.
