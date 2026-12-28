# ADR 3: Dollars leave for other networks from inside the contract

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

Paying on another network with Circle's CCTP means burning dollars on Stellar and naming who receives them.

## Options

1. The contract gives the money to the agent, and the agent burns it.
2. A bridge with its own pool of money.
3. The contract burns it, and reads the recipient from the approved list.

## Decision

Option 3.

## Consequences

- **Good**: The agent never holds the money and cannot change the destination.
- **Bad**: We depend on Circle for the delivery, and networks without CCTP, like BNB Chain, stay out.

## How we know it still holds

`npm run pay:e2e` pays on five networks and tries to break each rule. The contract refuses with `BurnMismatch` if Circle's contract takes a different amount.
