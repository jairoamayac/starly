# Architecture

Starly has one job: let software move a company's money without trusting the software. Everything else follows from that.

## Who talks to whom

```mermaid
flowchart TB
  owner([Owner]) -- "sets limits, approves people" --> up[Starly]
  up -- "holds the money and the rules on" --> st[(Stellar)]
  up -- "earns on" --> y[Blend and DeFindex]
  up -- "asks the dollar's price to" --> r[Reflector]
  up -- "pays on other networks through" --> c[Circle CCTP]
  c --> sup([Suppliers])
  st --> sup
  up -- "buys from" --> x[x402 services]
  apps([Other apps and agents]) -- "API key or SDK" --> up
```

## The parts

```mermaid
flowchart LR
  subgraph browser [Browser]
    app[App and console, React]
  end
  subgraph yours ["A developer's server"]
    api["api.ts and mcp.ts: HTTP, and MCP for an AI. Keys in a file"]
  end
  subgraph terminal [Terminal]
    cli[Agent that runs all day]
  end
  subgraph shared [Shared code, agent/src/treasury]
    rules["rules.ts and trip.ts: what to do, why, and how far it got. They import nothing"]
    gate["gateway.ts: every route. keys.ts and risk.ts: what each key may do, and what each limit exposes"]
    ports["core.ts, network.ts, people.ts, addresses.ts, crosschain.ts, pay.ts, x402.ts: talk to the networks"]
  end
  app -. "only when someone signs in" .-> door["wallets.ts and account/: a wallet or Privy keeps the owner's key and returns signatures"]
  app --> ports
  app --> gate
  api --> gate
  gate -- "sdk.ts" --> ports
  cli --> ports
  ports --> rules
  ports -- "signed orders" --> contract["policy-treasury: holds the money, has the last word"]
```

The rules are checked twice on purpose. `rules.ts` checks so that the agent can explain why it waits. The contract checks because the agent may be lying. API keys add one more check, `keys.ts`, which can only be stricter: whoever gets past it still meets the contract.

## What it has to withstand

| When this happens | It must | How it is checked |
|---|---|---|
| Someone steals the agent's key | Lose nothing to a stranger, and never more than the calculated worst case | `npm run theft:e2e`: 250 calculated, 250 left, 0 stolen |
| The agent is given the same bill twice | Pay it once | Contract test and a refused transaction with `AlreadyPaid` |
| The answer gets lost after the owner pays | Pay it once | `verdict` test, and the connection cut in the real app |
| Someone steals an API key | Pay only the people, networks and amounts of that key, until it is revoked | `api.test.ts` and `npm run api:e2e` |
| An assistant reads a bill with hidden orders, and obeys them | Pay nobody the owner did not approve, and nothing over its key | `api.test.ts` and `npm run ai:e2e -- obedient` |
| A person takes minutes to approve in their wallet, and the answer gets lost | Wait until that signature cannot be used before paying again | `core.test.ts` and `trip.test.ts` |
| The network cuts while a transaction is being sent | Send that same one again, never another, and say which one to look for if there is no answer | `core.test.ts` |
| Someone steals the owner's key | Change nothing and take out nothing, if there are two people | `npm run people:e2e`: six tries, 500 dollars still there |
| An order hides something from the second person | Not let them sign it | `people.test.ts` |
| Someone signs in from a new computer | Find their treasuries and leave the old agent without power | `npm run signin:e2e` |
| The answer to a payment by API gets lost, and the retry fails too | Keep it inside the key's daily limit until nothing can still pay it | `api.test.ts` |
| Two payments ask for the last dollars of a key at once | Let one through | `api.test.ts` counts before sending |
| A lending place or Circle takes a different amount | Undo the whole move | Contract tests for `VenueMismatch` and `BurnMismatch` |
| The dollar loses its value, or its price stops arriving | Stop new moves | Contract tests for `PriceTooLow` and `NoFreshPrice` |
| A button stops working, or there is no way back to the home page | Notice before publishing | `npm run walk` in `app/`, by hand |
| Someone changes a rule in the code | Notice before it is published | `architecture.test.ts` and CI |

## Decisions

1. [The limits live in the contract, and nobody can replace it](adr/0001-limits-in-the-contract.md)
2. [The treasury is an account that signs](adr/0002-treasury-as-contract-account.md)
3. [Dollars leave for other networks from inside the contract](adr/0003-burn-inside-the-contract.md)
4. [The agent follows fixed rules, kept apart from the network](adr/0004-rules-without-a-language-model.md)
5. [No server of ours](adr/0005-no-server-of-ours.md)
6. [Write a payment down before sending it](adr/0006-write-down-before-sending.md)
7. [API keys are a second fence, and the console runs what your server runs](adr/0007-keys-as-a-second-fence.md)
8. [Owners who sign in, with their key somewhere else](adr/0008-owners-who-sign-in.md)
9. [An AI asks through a key with limits, and never holds the agent's](adr/0009-an-ai-with-a-limited-key.md)
10. [A lock: pay only the bills that the supplier signed](adr/0010-bills-signed-by-the-supplier.md)
11. [Two people behind the owner, with Stellar's own signatures](adr/0011-two-people-behind-the-owner.md)
12. [Signed bills for suppliers on Stellar, paid at a desk](adr/0012-signed-bills-paid-on-stellar.md)

## Known risks

| Risk | What we do today | What would change it |
|---|---|---|
| A bug in a contract that cannot be patched | Tests that break every rule, and the owner can always withdraw | An audit, before mainnet |
| The owner's key | One is enough until the owner asks for a second person ([ADR 11](adr/0011-two-people-behind-the-owner.md)). In a demo it stays in the browser. Who signs in keeps it in their wallet or with Privy | Asking for two from the first real dollar |
| A treasury can approve 16 recipients in its life | The README and the contract say so | Letting the owner remove one, in the next contract |
| The API keeps its keys in one file | It is written aside and renamed, and one process uses it | A database, when somebody needs two servers |
| What happens after a button is only tested on testnet | What the screens do (`useBoard.ts`) is apart from how they look (`Board.tsx`, `Cards.tsx`). The money logic and what each screen says have tests, and `npm run walk` presses the buttons in a real Chrome | Unit tests of `useBoard.ts`, without a network |
| The first module (`agent/src/bridge/`, `app/src/bridge/`, `#bridge`) is older code | It is separate, and the treasury does not use it | Remove it once cash in and out is rebuilt |
