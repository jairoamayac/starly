# ADR 2: The treasury is an account that signs

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

Services that charge with x402 expect a signed transfer from the buyer. Giving the agent its own balance for that would put money outside the limits.

## Options

1. A small balance for the agent.
2. A function of the contract for each kind of payment.
3. The treasury as a contract account: the dollar asks it whether it agrees (`__check_auth`).

## Decision

Option 3 for payments on Stellar and x402. It agrees to one thing only: a transfer of its own dollar, to an approved account, inside the limits.

## Consequences

- **Good**: The official x402 client works unmodified, and the limits are checked when the money moves.
- **Bad**: The network remembers a used signature for about a day, so on Stellar the same bill is blocked for a day and not forever.

## How we know it still holds

`npm run x402:e2e`, and the contract tests that expect `NotAPayment`.
