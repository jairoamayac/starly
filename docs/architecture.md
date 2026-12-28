# Architecture

Upbeat has one job: let software move a company's money without trusting the software. Everything else follows from that.

## Who talks to whom

```mermaid
flowchart TB
  owner([Owner]) -- "sets limits, approves people" --> up[Upbeat]
  up -- "holds the money and the rules on" --> st[(Stellar)]
  up -- "earns on" --> y[Blend and DeFindex]
  up -- "asks the dollar's price to" --> r[Reflector]
  up -- "pays on other networks through" --> c[Circle CCTP]
  c --> sup([Suppliers])
  st --> sup
  up -- "buys from" --> x[x402 services]
```

## The parts

```mermaid
flowchart LR
  subgraph browser [Browser]
    app[App, React]
  end
  subgraph terminal [Terminal]
    cli[Agent that runs all day]
  end
  subgraph shared [Shared code, agent/src/treasury]
    rules["rules.ts and trip.ts: what to do, why, and how far it got. They import nothing"]
    ports["core.ts, crosschain.ts, pay.ts, x402.ts: talk to the networks"]
  end
  app --> ports
  cli --> ports
  ports --> rules
  ports -- "signed orders" --> contract["policy-treasury: holds the money, has the last word"]
```

The rules are checked twice on purpose. `rules.ts` checks so that the agent can explain why it waits. The contract checks because the agent may be lying.

## What it has to withstand

| When this happens | It must | How it is checked |
|---|---|---|
| Someone steals the agent's key | Lose nothing to a stranger, and never more than the calculated worst case | `npm run theft:e2e`: 250 calculated, 250 left, 0 stolen |
| The agent is given the same bill twice | Pay it once | Contract test and a refused transaction with `AlreadyPaid` |
| The answer gets lost after the owner pays | Pay it once | `verdict` test, and the connection cut in the real app |
| A lending place or Circle takes a different amount | Undo the whole move | Contract tests for `VenueMismatch` and `BurnMismatch` |
| The dollar loses its value, or its price stops arriving | Stop new moves | Contract tests for `PriceTooLow` and `NoFreshPrice` |
| Someone changes a rule in the code | Notice before it is published | `architecture.test.ts` and CI |

## Decisions

1. [The limits live in the contract, and nobody can replace it](adr/0001-limits-in-the-contract.md)
2. [The treasury is an account that signs](adr/0002-treasury-as-contract-account.md)
3. [Dollars leave for other networks from inside the contract](adr/0003-burn-inside-the-contract.md)
4. [The agent follows fixed rules, kept apart from the network](adr/0004-rules-without-a-language-model.md)
5. [No server of ours](adr/0005-no-server-of-ours.md)
6. [Write a payment down before sending it](adr/0006-write-down-before-sending.md)

## Known risks

| Risk | What we do today | What would change it |
|---|---|---|
| A bug in a contract that cannot be patched | Tests that break every rule, and the owner can always withdraw | An audit, before mainnet |
| One owner key | It stays in the browser and holds test money only | Passkeys and several approvers |
| `Board.tsx` coordinates too much in one file | The money logic is out of it, in tested modules | Split it by screen when the next screen arrives |
| The first module (`agent/src/*.ts`, `#bridge`) is older code | It is separate, and the treasury does not use it | Remove it once cash in and out is rebuilt |
