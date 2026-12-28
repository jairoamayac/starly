# ADR 6: Write a payment down before sending it

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

The network can take a payment and the answer can get lost: a closed tab, a cut connection. Paying again then pays twice. The contract stops a repeated bill of the agent, but the owner's own withdrawals have no bill number.

## Options

1. Tell the owner to check by hand.
2. Add bill numbers to withdrawals in the contract. It would mean a new contract and new proofs.
3. Save the transaction's hash before sending it, and ask the network about it before any new try.

## Decision

Option 3. A transaction carries a limit of 60 seconds. After it, if the network has no trace, it never happened and paying again is safe. If the network no longer remembers that moment, the app refuses to guess.

## Consequences

- **Good**: A late answer or a closed tab ends in one payment.
- **Bad**: It protects one browser. If two people pay the same bill from two computers, it goes out twice.

## How we know it still holds

The test of `verdict` covers each answer. We also cut the connection right after sending in the real app, on testnet, and tried again: one payment.
