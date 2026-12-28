# ADR 5: No server of ours

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

A demo has to open in seconds, and a server would be one more place to trust, pay for and keep running.

## Options

1. A backend with a database and keys.
2. The browser and the terminal talk to the network directly.

## Decision

Option 2. What happened is read from the network. The browser only keeps test keys and what has not finished yet.

## Consequences

- **Good**: Nothing of ours can go down or leak, and anyone can run it with two commands.
- **Bad**: In the app the agent works only while the page is open, and test keys live in the browser. Real money needs passkeys and an agent that runs on its own. That is the signal to add a service.

## How we know it still holds

`architecture.test.ts` checks that the app only uses the agent's modules.
