# ADR 9: An AI asks through a key with limits, and never holds the agent's

- **Status**: accepted
- **Written**: 28 December 2026, after building it

## Context

People want to say "pay this bill" to the assistant they already use. An assistant reads whatever it is given, and a bill can carry orders written for it. [ADR 4](0004-rules-without-a-language-model.md) keeps language models away from approving payments, and that has to stay true.

## Options

1. A model of ours inside the agent, with our key or the user's.
2. Give the assistant the agent's key.
3. Let any assistant ask the API, over [MCP](https://modelcontextprotocol.io), with an API key of its own.

## Decision

Option 3. `npm run api` also answers at `/mcp`. The tools an assistant sees are the ones its key allows, and each call goes through the same gateway as any other app: the limits of the key, then the fixed rules, then the contract.

## Consequences

- **Good**: We keep no model and no model key. Any assistant that speaks MCP works. If one is fooled, it can only pay who the owner approved, up to what its key has left, and a bill that the agent paid is not paid again: the contract remembers it on other networks, and our API on Stellar, where the network forgets after a day.
- **Bad**: Inside those limits it can still be fooled: it could pay an approved recipient a bill that is not real. A key for an AI should be small, and the owner reads the record. It also needs the server running, because the public page has none.
- The text we give it about distrusting bills helps, and we do not count on it.

## How we know it still holds

`api.test.ts` checks that an assistant sees only what its key may do, that its limits count, and that the door stays shut to the administrator's key, to web pages and to other hosts. `npm run api:e2e` connects with the official MCP client on testnet, pays, and is stopped by its limits. We also connected Claude Code with the command of the console. `npm run ai:e2e` lets an AI decide by itself, with a bill that carries hidden orders. We ran it with Gemini Flash-Lite ([what happened](../developers.md#connect-an-ai)). With Claude Code, which has to be signed in, **we have not run it to the end yet**.
