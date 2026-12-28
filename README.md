# Confluence

[![CI](https://github.com/truway-xyz/confluence/actions/workflows/ci.yml/badge.svg)](https://github.com/truway-xyz/confluence/actions/workflows/ci.yml) [![License](https://img.shields.io/badge/License-Apache_2.0-585B62)](LICENSE)

**Your idle dollars work. You set the rules.**

Startups keep months of runway sitting still, because earning on it means handing someone, or some bot, the keys. Confluence is a treasury on Stellar where an agent moves idle dollars to the best rate you allow, and a contract stops it at your limits. If the agent is wrong, tricked or stolen, the limits still hold.

> Stellar testnet (Protocol 30). Not audited. Do not use it with real funds.

## See it in two minutes

```bash
cd app && npm install && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates two test accounts, deploys your own contract and deposits test dollars. No wallet, no account, no server of ours.
2. **Put it to work.** The agent compares rates, picks the best place you allow and moves up to your daily limit.
3. **Try to break the rules.** Send a forbidden order signed by the agent. The network rejects it, and every rejection has a public link.
4. **Bring it all back**, even with the agent paused.

Nothing to install? "See one already running" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCBST43N6CIJDWRRHHVFDK3JBNSKTFNP7BWJBZ3KGQNW22NHSBGRLJR3), and these are its transactions:

| What the agent signed | Result | Transaction |
|---|---|---|
| Move 250 to Blend v2.1, "Best allowed rate" | Done | [4cb05df2…](https://stellar.expert/explorer/testnet/tx/4cb05df24cb8791252c7b8362b23afc873f33fd67222a24a49a78f33f249e224) |
| Move more than the daily limit | Refused, error 5 `OverCap` | [42fc71cb…](https://stellar.expert/explorer/testnet/tx/42fc71cb77a058f1df20739d2f21222c3052c8b70d1c8f7fa37dd2dcd6f3b627) |
| Use Blend v2, which pays more but is not allowed | Refused, error 4 `VenueNotAllowed` | [c78847d2…](https://stellar.expert/explorer/testnet/tx/c78847d2682e2a4961e99bd336efe1cb854be4d4fff25e91b5baf324dd411d6c) |
| Withdraw to itself | Refused, not the owner | [00337883…](https://stellar.expert/explorer/testnet/tx/003378832a45006915359f47ffda73c2ff9f368b813394a28af2cacd4cbf115f) |

## How it works

```mermaid
flowchart LR
  O[Owner] -- "deposit, withdraw, limits, pause" --> T[policy-treasury]
  A[Agent] -- "allocate, recall, with a reason" --> T
  T <--> B[Blend v2.1]
  T <--> D[DeFindex]
  A -. "reads rates" .-> B
  A -. "reads rates" .-> D
```

**The contract** ([`contracts/policy-treasury`](contracts/policy-treasury/src/lib.rs)) enforces the policy:

- The agent only reaches places the owner allowed.
- It sends out at most `cap` per `period`. Bringing money back does not restore the allowance.
- It always leaves `min_idle` in the treasury.
- It has no function that pays anyone. Every move is between the treasury and a place.
- For each move, the contract authorizes one transfer of that exact amount and checks that no more left.
- The owner can pause it, and can recall and withdraw at any time, paused or not.
- Every agent move emits an event with its reason. The contract cannot be upgraded.

**The agent** ([`agent/src/treasury/core.ts`](agent/src/treasury/core.ts)) follows fixed rules, with no language model: the same numbers always give the same move. It ignores places that are closed or more than 95 % lent out, and changes place only for a gain of one point or more. The app and the terminal share this file.

**Why Blend v2 is shown but not allowed.** The token behind its safety reserve was [exploited in August 2026](https://github.com/Stellar-Index/StellarIndex/pull/4488), and v2.1 is the [same code redeployed](https://github.com/BLNT-Protocol/blend-v2.1-migration) with a patched one. On testnet v2 often shows the higher rate, which makes it a good test: a rate chaser would go there.

## Run it from the terminal

Node.js 22 or later. From `agent/`, after `npm install`:

```bash
npm run treasury -- create     # a new treasury with fresh testnet keys
npm run treasury -- agent      # the agent, one review a minute
npm run treasury -- history    # every move, with its reason
npm run treasury:e2e           # the full cycle against the real Blend and DeFindex contracts
```

Contract tests: `cd contracts && cargo test`.

## What is new, what came before, what is not real

| | |
|---|---|
| **New for Stellar Hacks: Full Orbit** (28 December 2026) | `contracts/policy-treasury`, `contracts/test-dollars`, `agent/src/treasury`, `agent/treasury.json`, `app/src/treasury` |
| **Before that** (20 December 2026, Build Your Bridge) | The cash in and out module: router contract, routing agent and its app. It lives at `#bridge` and is described in [docs/bridge.md](docs/bridge.md) |
| **Real on testnet** | The treasury contract, every move and refusal, the Blend v2.1 and DeFindex contracts, and the rates and interest read from them |
| **Not real** | The money is Blend's testnet USDC. Testnet rates say nothing about mainnet rates. In the bridge module, bank transfers are simulated |

## Limits today

- The agent in the app reviews only while the page is open. For continuous reviews, run it in a terminal.
- A demo treasury's keys are created in your browser and stay there. They are throwaway testnet keys; a real treasury would sign with the team's own wallets.
- The DeFindex test vault often has nothing invested. Then its rate is zero, and the agent skips it.
- Blend can only return what is not lent out at that moment.
- One owner key. Several approvers would come from using a multisig account as the owner.

**Next:** deposits from other networks with Circle's CCTP, and fixed-term rates with Spectra. Neither is in this version: on testnet, CCTP delivers Circle's USDC while Blend uses its own test token, and we found Spectra's contracts only on mainnet.

## Contracts on testnet

| | |
|---|---|
| Treasury code (WASM hash) | `fe59c686ffa7e3195d63622f98a36619d7e2e6c765f9a5ebb98b94fa3d655ba9` |
| Example treasury | `CCBST43N6CIJDWRRHHVFDK3JBNSKTFNP7BWJBZ3KGQNW22NHSBGRLJR3` |
| Test-dollar dispenser, 500 per account | `CAIT7XCEXEHAL2MB5SRRQCMURS57APKEFKUPLKXEYGOUUEAFTJ7KEYHN` |
| Blend v2.1 pool | `CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q` |
| DeFindex vault | `CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN` |

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
