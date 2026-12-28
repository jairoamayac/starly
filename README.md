<p align="center">
  <a href="https://truway-xyz.github.io/upbeat/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="Upbeat, built on Stellar" height="72">
  </picture></a>
</p>

<h3 align="center">A treasury on Stellar that an agent runs, inside limits a contract enforces.</h3>

<p align="center">
  <a href="https://truway-xyz.github.io/upbeat/"><b>Open the app</b></a> ·
  <a href="https://truway-xyz.github.io/upbeat/#console"><b>Developer console</b></a> ·
  <a href="#what-the-judges-ask"><b>What the judges ask</b></a> ·
  <a href="#how-to-run"><b>How to run</b></a> ·
  <a href="docs/architecture.md"><b>Architecture</b></a>
</p>

<p align="center"><a href="https://truway-xyz.github.io/upbeat/"><img src="docs/img/home.webp" alt="The home page of Upbeat: Idle cash, now upbeat" width="820"></a></p>

An agent puts a company's idle dollars to work and pays its bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

**Try it:** [the app](https://truway-xyz.github.io/upbeat/) opens your own demo treasury with test dollars in about half a minute. No wallet, no account.

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon. Upbeat is independent and is not endorsed by Stellar.

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## What the judges ask

The four questions of Full Orbit, what you can check for each one, and what is still missing.

### Working product, 30 points: does it build, run and do what the README says?

- **Use it.** [Open a demo treasury](https://truway-xyz.github.io/upbeat/) and follow the [seven steps](#how-to-run). The agent earns, pays on six networks and is refused, in English and Spanish.
- **Do not trust this page.** `npm run proofs` asks each network about every transaction linked here. For example: [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04), [the contract refuses a thief who holds the agent's key](https://stellar.expert/explorer/testnet/tx/f8a600257e6635ce0e1ea1de4f0d32aae52948660fdaeb8545c15b0a767a7674), [the treasury buys from an x402 service](https://stellar.expert/explorer/testnet/tx/31230724fc04362c150cb1266d580c1d8c58990de7d143dfc9e0c6f0ba1294c6).
- **Still missing:** an audit, mainnet and more than one owner. All of it is in [limits today](#what-is-real-and-what-is-simulated).

### Innovation, 25 points: is it new for Stellar, or a real twist on a known idea?

- **A twist, not a first.** Agents with limits already exist, and [we name the ones closest to us](#what-already-exists-and-what-we-add). The event's own list of ideas has an agent wallet with limits, a yield router and deposits from any chain as three separate builds. Here they are one treasury under one set of limits, with no side door between them.
- **We attacked our own.** [We gave the agent's key to a thief](#we-stole-the-agents-key). The first screen said 250 dollars could leave, only to an approved supplier. Exactly 250 left, and the thief got 0.
- **Still missing:** the limits of an API key live in the API and not in the contract, which is a weaker place.

### Market fit, 25 points: who is it for, and would they actually use it?

- **For** startups and remote teams that already hold digital dollars and pay suppliers and contractors abroad. [The problem](#the-problem) has the evidence, and [the market](#business-model-and-market) can be redone with a calculator, including what goes against us.
- **Who we can ask.** Our team already sells control over payments: more than 40 conversations and two signed pilots of [Truway](https://truway.xyz), our other product.
- **Still missing:** users. Nobody uses Upbeat today and no customer has confirmed the price.

### Code quality, 20 points: would another developer trust it and build on it?

- **Build on it.** A [console, an HTTP API and an SDK](#for-developers) let another product use a treasury with a key that has its own limits, and so can [an AI](#connect-an-ai).
- **Trust it.** Every rule of the contract has a test that breaks it. A payment is cut at every step in [`trip.test.ts`](agent/src/treasury/trip.test.ts), the network fails on purpose in [`core.test.ts`](agent/src/treasury/core.test.ts), and [`architecture.test.ts`](agent/src/treasury/architecture.test.ts) keeps the [design](docs/architecture.md) from drifting. Seven full runs go through testnet.
- **The screens too.** `npm run walk` opens the app in a real Chrome, on a phone in Spanish and on a computer in English at once, and presses the buttons as a person would: it opens a demo, puts money to work, pays a bill on Base, tries one over the limit and one to a stranger, and signs in with an email from a second computer, and with a wallet.
- **Still missing:** CI does not run the walk or the testnet runs, because a slow test network would turn it red. We run them by hand before publishing. The first module, for cash in and out, is older code that nobody has cleaned up.

## The problem

**Companies want an agent to handle their money, and do not dare to hand it over.**

In a December 2026 study of 300 finance and treasury leaders in the UK and Spain, [91 % expect AI agents to raise profits, and only 3 % trust AI to work without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). In the same study [51 % would want an agent to put a cash surplus to work at 3 in the morning](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains). What they ask for first is a full record of each action (49 %) and a person's approval for the critical ones (47 %).

The fear is reasonable. In May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. No contract was broken: the agent simply had the power to do it. Limits written in the agent's own code or prompt do not help once the agent is the one that fails.

Meanwhile the money waits:

- An ordinary checking account that pays interest gives [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps) in the United States (FDIC average, December 2026).
- [64 % of small and medium companies in the UK](https://cfotech.co.uk/story/uk-smes-leave-cash-in-current-accounts-survey-finds) keep some or all of their reserves in a current account. They want it at hand (40 %) or have no time to deal with it (27 %).
- And people are fooled too: [74 % of organizations](https://www.nacha.org/news/business-email-compromise-attempts-rose-sharply-2025-report-finds) in a 2026 survey by the Association for Financial Professionals faced email fraud aimed at their payments, up from 63 % a year earlier.

### Why people say no, according to research

| What was measured | What we did with it |
|---|---|
| **Losing hurts about twice as much as winning pleases.** In a brain-imaging study people wanted a possible gain 1.93 times bigger than the possible loss, and the reward areas of the brain followed the same pattern ([Tom et al., *Science*, 2007](https://stanford.edu/~knutson/bad/tom07.pdf), 16 people) | The home screen shows what you cannot lose, not only what you earn: **the most that could leave if someone stole the agent's key right now**, and that a stranger would get 0 |
| **People accept an imperfect machine if they can adjust it, even a little.** 32 % chose to rely on a forecasting model they could not touch, and 76 % when they could correct it slightly ([Dietvorst et al., *Management Science*, 2018](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/Dietvorst-Overcoming-Algorithm-Aversion.pdf), 288 people) | Every limit is the owner's and can change at any moment. When a bill does not fit, the agent asks, and the owner can **pay that one personally** without loosening the rules |

Those are laboratory studies about bets and forecasts, not about treasuries. They guided the design. They do not prove that companies will buy.

## What Upbeat gives you

- **Idle money works.** The agent moves it to the best rate among the places you allow.
- **Bills get paid.** You approve each recipient once. The agent pays them on Stellar, Base, Solana, Arc, Arbitrum or Avalanche, and brings back from the yield only what the bill needs.
- **The limits are not in the agent.** They are in the contract: who, how much at once, how much a day, what must stay ready, the highest fee, the lowest dollar price.
- **It explains itself.** Every move is public. Moves between places and payments to other networks also carry the agent's reason; a payment on Stellar shows who, to whom and how much. When it cannot pay, it waits, says why, and you can pay that bill yourself.
- **You know the worst case.** At any second you see the most that could leave, until the daily limit starts again, if the agent failed or its key were stolen. We [tested that number for real](#we-stole-the-agents-key).
- **You can always leave.** The owner can pause the agent, bring everything back and withdraw at any time.
- **Other software can use it.** A console with API keys, and an SDK, for payroll, wallets and other agents. See [For developers](#for-developers).

It is for startups and remote teams that already hold digital dollars and pay suppliers and contractors abroad.

| | Pays while you sleep | Idle money earns | If the agent's key is stolen |
|---|---|---|---|
| Bank account and a person | No | Rarely | There is no agent |
| Shared account where several people sign | No, someone signs each payment | By hand | There is no agent |
| Agent with its own funded account | Yes | If programmed | Everything in that account can go |
| Agent with an allowance | Yes | No, the money stays with you | Everything up to the allowance can go, to anyone |
| **Upbeat** | Yes, to people you approved | Yes | A stranger gets 0, and there is a ceiling for the rest |

## What already exists and what we add

Agents with limits are not a new idea on Stellar, and we did not invent it:

- The official guide on [letting an agent spend](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/delegate-spending) compares five ways to do it from the command line, and says that none of them is a policy engine.
- OpenZeppelin has [spending limits for smart accounts](https://docs.openzeppelin.com/stellar-contracts/accounts/policies), as reusable pieces.
- At earlier Stellar hackathons, [SentinelShield](https://dorahacks.io/buidl/42644) and [OrbitSafe](https://dorahacks.io/buidl/42616) gave agents a wallet with a cap and a list of recipients, [Shieldex](https://dorahacks.io/buidl/42800) added privacy, and [Prism](https://dorahacks.io/buidl/45981) also puts the contract, not the model, in charge.
- [Eunomia](https://lumenloop.com/projects/eunomia) gives agents budgets with approved payees, limits per payment, day and month, and capped keys that the contract itself checks. Our API keys are checked by the API, one step weaker, and only the treasury's own limits live in the contract.
- [CriPay](https://dorahacks.io/buidl/42669) may be the closest: by its own description, an agent that reads and pays utility bills in Latin America through x402, earns on idle funds and has spending limits. [Contextio](https://dorahacks.io/buidl/46162), also by its own, earns on idle dollars and pays teams across the region.
- [Smart Treasury](https://stellarlight.xyz/project/smart-treasury), funded by the Stellar Community Fund, runs payroll and supplier payments for teams under shared approval rules, with recovery. There people approve, and it is ahead of us in that.
- In this same event, by their own descriptions: [Fisc](https://dorahacks.io/buidl/56663) pays a company's listed bills and lends spare cash with the owners' approval, [Tyche](https://dorahacks.io/buidl/57186) refills wallets on other networks inside contract limits, [Ekman](https://dorahacks.io/buidl/56542) invests what the next payouts do not need, and [OrbitVault](https://dorahacks.io/buidl/56839) joins spending caps with x402. [Rabaz](https://dorahacks.io/buidl/57252) sweeps idle funds and lets agents pay under limits on the network. [Par](https://dorahacks.io/buidl/57258) moves dollars out of one that is losing its value, and its agent cannot take them. Upbeat stops new moves when that happens, but does not change one dollar for another.
- At HackMeridian 2026, also by their own descriptions, [Tsuna](https://github.com/CHAAIISE/tsuna) has vaults where agents propose and the contract checks every call, with a wait before the rules change that we do not have, and [Nomad Vault](https://github.com/harsxul/nomad-vault) pays salaries from a treasury with spending limits.

Most of them protect what an agent **spends**, and each of the newest ones covers a part of the rest. Upbeat is about a company's whole cash, which has to **earn**, **pay** and **reach suppliers elsewhere** under one set of limits. What we add:

1. **One limit for everything.** Yield, bills on six networks and x402 purchases share the same daily limit, the same minimum that stays ready and the same price check. There is no side door between modules.
2. **The contract pays abroad by itself.** It burns the dollars through Circle, to a recipient read from the approved list. The agent never holds them, not even for a second.
3. **The worst case is a number on the first screen,** and we attacked our own treasury to see if it was true.

We searched the public record of Stellar hackathon projects on 28 December 2026 and did not find those three together. That is a search, not a proof.

## Business model and market

> **DRAFT, still to be validated with customers.** Nothing is charged today, and the contract has no fee.

| | Draft price | Why |
|---|---|---|
| **Fee per payment made by the agent** | 0.30 % of the payment | We earn only when a bill gets paid |
| **Yield** | 0 % | A share of the yield would reward taking more risk |

No monthly plan and no fixed fee. A team whose agent pays 20,000 dollars in bills in a month would pay 60 dollars. For comparison, Stripe charges [1.5 %](https://stripe.com/pricing) to accept a payment in digital dollars.

**How big it is**, counted as what we would earn in a year at that 0.30 %:

| | Payments a year | Our 0.30 % | Where it comes from |
|---|---|---|---|
| **TAM**, every payment between companies in digital dollars | 226 billion | **678 million** | [McKinsey and Artemis](https://www.mckinsey.com/industries/financial-services/our-insights/stablecoins-in-payments-what-the-raw-transaction-numbers-miss), 2025. It grew 733 % in a year |
| Of that, in the dollar we can carry | 45 billion at most | 136 million | [Artemis](https://about.artemis.ai/resources/what-are-stablecoins-used-for): about 80 % moves in USDT, which Upbeat does not support. We count all the rest as USDC, on every network |
| **SAM**, the share that corresponds to Stellar today | 305 million | **914,000** | 466 of the 69,179 million USDC that exist are on Stellar, 0.67 % ([DefiLlama](https://defillama.com/stablecoin/usd-coin), 28 December 2026). We assume payments follow the dollars |
| **SOM**, a first goal of 150 companies | 28.6 million | **86,000** | Our goal, times what one team moves today in a similar product, below |

Our market on Stellar is small today, and it is growing: a month ago there were 332 million USDC here, and now there are 466. Dollars from other networks can also come in through Circle, which the 0.67 % does not count.

The last row starts from a real product, not from a percentage of the market. Request Finance, which pays bills for companies in digital dollars, reported [23.8 million in January 2026](https://www.request.finance/post/request-finance-in-numbers-january-2026) and [more than 1,500 finance teams](https://request.finance/). That is about 190,000 dollars a year per team. The 150 companies are our goal, a tenth of theirs, and not a forecast.

**What the evidence says against us.** Most companies are not there yet: the Cleveland Fed asked [148 firms in its district and one used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). So we do not start with the average company, but with teams that already hold them. And 86,000 dollars a year does not sustain a company: it is the size of a first proof, not of the business. Every figure, its limits and the arithmetic are in [docs/market.md](docs/market.md).

**The team already sells this kind of control.** We build [Truway](https://truway.xyz), where every charge, expense and payment has its receipt and a second person approves it. We have talked with more than 40 organizations about it. In December 2026 two signed pilots: a company that buys from suppliers abroad, and an organization that records how donated money is spent. Another company has told us it is willing to use what we build. **It and the company with the signed pilot move about 5.4 million dollars a year between them**, by their own figures, most of it from the one that has not signed yet. That is their money, not our revenue. The pilots are Truway's: no money has moved in them yet, and nobody uses Upbeat today. These companies are where we will ask first.

## How it works

```mermaid
flowchart LR
  O[Owner] -- "deposit, withdraw, approve who gets paid, limits, pause" --> T[policy-treasury on Stellar]
  A[Agent] -- "allocate, recall, pay: each with a reason" --> T
  R[Reflector] -- "price of the dollar" --> T
  T <--> Y[Blend v2.1 and DeFindex]
  T -- "burn, inside the contract" --> C[Circle CCTP]
  C --> N[Base, Solana, Arc, Arbitrum, Avalanche]
  N -- "dollars back" --> T
  T -- "transfer, signed by the contract" --> S[Stellar accounts and x402 services]
```

**The contract** ([`contracts/policy-treasury`](contracts/policy-treasury/src/lib.rs)) checks every order of the agent:

| Rule | What it means |
|---|---|
| Approved places | Money only goes to work where the owner allowed |
| Approved recipients | Network and address are fixed when the owner approves them. They can be switched off, never edited |
| Most per payment | One payment cannot pass it |
| Daily limit | One allowance shared by payments and yield. Bringing money back does not restore it. It starts again all at once, one day after the treasury was created or after the first move of the last period |
| Ready money | A minimum always stays in the treasury |
| Highest fee | What Circle may keep from a payment |
| Dollar price | The agent stops if Reflector says a dollar is worth less than the owner's floor, or has no recent price |
| One bill, one payment | On other networks, the same bill to the same recipient is refused the second time. On Stellar the contract does not see bill numbers: our agent avoids the repeat, and a thief is held only by the limits |

The contract cannot be upgraded, and has no function that lets the agent withdraw.

**Payments to other networks.** The contract itself burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), so the agent never touches them. The recipient is read from the approved list, not from the order. Circle delivers on the other side and takes its fee from the amount. The owner can also send to those networks directly, with their own signature.

**Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the agent signs with the official client, unmodified, and the dollar contract asks the treasury if it agrees. It only agrees to one transfer, of its own dollar, to an approved account, inside the same limits. A limit kept in the buyer's program ends where a stolen key begins; these are checked when the money moves.

**Dollars coming back.** Dollars sent from another network land in the treasury itself. The agent submits the arrival and the contract books it as a deposit, not as interest.

**The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules, with no language model: the same numbers always give the same move. An [assistant of yours](#connect-an-ai) can ask it to pay, and gets the same answer as anyone. The app and the terminal share this code.

**Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in one place, and a transaction confirms in seconds. Other networks are only destinations.

## We stole the agent's key

`npm run theft:e2e` gives the agent's real key to a thief who wants everything. Before starting, the app's own calculation says how much could leave. Then the thief tries, on the network (treasury [`CDQ52SDIQTUA6VFYOFDB2D52DSJZXBPESCMWVZM4KVLZ7YX7STNBVATE`](https://stellar.expert/explorer/testnet/contract/CDQ52SDIQTUA6VFYOFDB2D52DSJZXBPESCMWVZM4KVLZ7YX7STNBVATE)):

| The thief tries to | What happened | Transaction |
|---|---|---|
| Take the money out | Only the owner can | [47a63c50…](https://stellar.expert/explorer/testnet/tx/47a63c50bc358f4b5a8827234c4b6c21000ef3f0a41517c36c80f30841bde09d) |
| Pay themselves | Error 20, `PayeeNotApproved` | [f8a60025…](https://stellar.expert/explorer/testnet/tx/f8a600257e6635ce0e1ea1de4f0d32aae52948660fdaeb8545c15b0a767a7674) |
| Approve themselves | Only the owner can | [70b1b474…](https://stellar.expert/explorer/testnet/tx/70b1b4744c1d939e5a9b166a16d7f82d99124a3ea9e4c895a623e11eae224d68) |
| Pay everything at once to a real supplier | Error 21, `OverMaxPayment` | [b2a016dc…](https://stellar.expert/explorer/testnet/tx/b2a016dc46a0ed75b336334af73bcc62fd7356a30d8f22a45b1118f770c1f2ad) |
| Pay that supplier made-up bills | 250 dollars went through, to someone the owner knows | [761d0004…](https://stellar.expert/explorer/testnet/tx/761d0004cc59ae5cab9293c89ffb8dbe72fead2760ec0333952dfd62a4e515fb), [155ad8e7…](https://stellar.expert/explorer/testnet/tx/155ad8e792464f2def58eeda075f6a814629bc1ca80403d5fcebccf32d68ad12), [bac75ff3…](https://stellar.expert/explorer/testnet/tx/bac75ff3d3b6421a3d3bfdb953accec4876be4bcc4f08646a278863bdc693654) |
| Pay one dollar more | Error 5, `OverCap` | [cff10d7a…](https://stellar.expert/explorer/testnet/tx/cff10d7a43b4b8a393ced497d67ab8be1bbd1e06d712a1d7e46a78902a28f724) |
| Go on after the owner pauses the agent | Error 3, `Paused` | [7cf8177d…](https://stellar.expert/explorer/testnet/tx/7cf8177dd7bb3de81fd554b223734110873dc357e38e1c10127c58c143b2b2ea) |
| *Then the owner takes out the rest* | 250 dollars, all that was left | [45fc2c62…](https://stellar.expert/explorer/testnet/tx/45fc2c626429e87b47e9d95c8469a99486fac080519cd08ea1425587b28068d9) |

**The rules said 250 of 500 could leave. Exactly 250 left, all to the approved supplier. The thief ended with 0, and the owner took out the rest.**

**The honest limits of the idea.** A stolen key can still pay the wrong bill to the right person. And the number is for one period. When the daily limit starts again, the whole limit can leave again, even minutes later if the thief waits for that moment, and so on each period until the owner pauses the agent. The app shows that second figure next to the first. This treasury had a daily limit of 250. The app starts with 500, so there a new demo says "up to $450".

## Where this goes

Today: one owner, one agent and one dollar. The goal is that any company can let software handle its money the way it hires a person, with clear limits from the first day.

In this order, and not built unless it says so:

1. **Safer for the owner.** Several people approve. Today the owner is one person, who can already [sign in](#signing-in-with-a-wallet-or-an-email) so that no browser keeps their key.
2. **More useful.** Payroll in the currency each person uses.
3. **Open to others.** The [API and the SDK](#for-developers) are the first step. Next: the package on npm, and notices when something happens, so nobody has to ask.
4. **Real money.** An audit first, then mainnet with small limits.

## For developers

Each treasury is a project in [the console](https://truway-xyz.github.io/upbeat/#console). It is for two people at once: whoever looks after the money, and whoever builds with it.

| In the console | What you do there |
|---|---|
| **API keys** | One key per app, with its own permissions, networks, limits and expiry date. Pause it or revoke it |
| **Usage** | Calls, refusals and dollars paid, by key and by day |
| **Risk and yield** | Move a limit and see what you gain and what you expose, before you sign |
| **Networks** | Switch one off, limit it, and choose who can be paid there |
| **Protocols** | Choose where idle money works, bring it back, or add any Blend pool or DeFindex vault that holds the same dollar |
| **Build** | Make every call for real, next to the code that makes it |

There are two fences, and the console says which one you are touching. The **contract** keeps the treasury's limits, and nobody can skip them. The **API** checks each key's own limits, always inside the contract's. If someone takes your server, they get past the second fence and not the first.

Read a treasury and ask before paying. This needs no key:

```js
// npm install https://truway-xyz.github.io/upbeat/sdk/upbeat-sdk.tgz
import { createUpbeat } from "upbeat-sdk";

const treasury = createUpbeat().treasury("CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K");
const { balance, limits } = await treasury.state();
const answer = await treasury.check({ network: "base", to: "0x8ba1f109551bD432803012645Ac136ddd64DBA72", amount: 20, reference: "INV-001" });
console.log(balance.total, answer.allowed, answer.reason); // false: the owner never approved that recipient
```

Or run the HTTP API next to your backend. There is [no server of ours](docs/adr/0007-keys-as-a-second-fence.md), so your keys stay with you, and it brings the same console:

```bash
cd upbeat/app && npm install && npm run build
cd ../agent && npm install
npm run treasury -- create     # a treasury with test dollars
npm run api                    # http://127.0.0.1:8788, with the console at /#console
```

The keys you create on the public page work only in that browser, to try them. What only the owner may do is never done by a key: the API prepares the transaction and the owner signs it in their wallet. Every route is described in [`openapi.json`](agent/openapi.json), and a test keeps it equal to the server. `npm run api:e2e` goes through all of this on testnet with a key that has limits.

## Connect an AI

Claude, or any assistant that speaks [MCP](https://modelcontextprotocol.io), can read a bill, check it and pay it. With `npm run api` running, create a key for it in the console and paste this:

```bash
claude mcp add --transport http upbeat http://127.0.0.1:8788/mcp --header "Authorization: Bearer YOUR_KEY"
```

Then ask: "Pay this bill from our treasury and send me the proof."

The assistant only sees the tools its key allows, and it never holds the agent's key or the owner's. A bill can carry hidden orders for it, so what protects the money is not its judgement: an address the owner never approved gets nothing, its key stops at the amount you set, and the same bill is not paid twice. It could still be fooled into paying an approved recipient too soon or too much, up to those limits ([decision](docs/adr/0009-an-ai-with-a-limited-key.md)). `npm run api:e2e` does it on testnet with the official MCP client.

## Signing in with a wallet or an email

A demo treasury belongs to one browser: close it and it is gone. For people who want to come back, the owner can sign in with a Stellar wallet they already have, or with an email and a code. The page never gets their key, only signatures: the wallet keeps it, or [Privy](https://www.privy.io) if they use an email. The list of treasuries is written on the owner's own Stellar account. So any computer can find them, with no server of ours ([decision](docs/adr/0008-owners-who-sign-in.md)).

On a new computer the owner names a new agent, and the old one stops working at once. `npm run signin:e2e` checks it on testnet with an owner whose key our code never sees:

| Step | Transaction |
|---|---|
| Refused: an order signed by the agent left behind | [8247b844…](https://stellar.expert/explorer/testnet/tx/8247b844bce6eed65fdf3cb856e487b14e85381b70bba2103b9df1a3bd77627a) |
| The new agent puts money to work | [546ae570…](https://stellar.expert/explorer/testnet/tx/546ae570483a2ae5def09152383545bb35a1185ef0ce58ca9608995e1984f071) |
| The owner pauses it, signing from outside | [15821baf…](https://stellar.expert/explorer/testnet/tx/15821baf763dd2535590def5694352bff6146dd2f6538c3dc143967b394a5e26) |

Both are in the public page, from the home page or from the console. Whoever signs in from the console goes straight to it. If the app in Privy also has Google on, the window offers it too; with it off, the button is not there. `npm run walk` tries them on testnet with a simulated wallet extension and a [stand-in](app/walk/door.js) for Privy, because a real code goes to a real inbox. To switch the email on in your copy, build [`account/`](account) and give the app your ID, as [`.env.example`](app/.env.example) explains.

## How to run

Open [the page](https://truway-xyz.github.io/upbeat/), or run it yourself. You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone https://github.com/truway-xyz/upbeat.git
cd upbeat/app && npm install && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares rates and moves money to the best place allowed.
3. **Send → The agent pays.** Give it the bill. It brings back what is missing, pays on Base and you follow the trip.
4. **Pay someone you never approved.** This signs an order with the agent's key, as a thief would. The network rejects it and gives you the link.
5. **Give it a bill of 120 dollars.** It is over the limit for one payment, so the agent waits and says why. Pay that one yourself, and the rules stay the same.
6. **Home** shows the most that could leave if the agent's key were stolen. Pause the agent and it drops to zero.
7. **Activity** shows what moved, who signed it and why.

"See one running" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) instead.

From a terminal, in `agent/` after `npm install`. The first one takes seconds. The others use new testnet accounts and take one to three minutes each:

```bash
npm run proofs          # asks each network about every transaction in this README
npm run theft:e2e       # a thief with the agent's key against the rules
npm run pay:e2e         # pays on five networks, then tries to break each rule
npm run x402:e2e        # buys from a paid service through the public x402.org facilitator, which is not always up
npm run orbit:e2e       # pays on Arc, and brings dollars back from Arc
npm run api:e2e         # the HTTP API and an AI's connection, each with a key that has limits
npm run signin:e2e      # an owner who signs in, and comes back from another computer
npm run treasury:e2e    # earns on Blend, goes in and out of DeFindex, pauses, withdraws
npm run treasury -- create && npm run treasury -- agent     # your own, reviewed once a minute
```

Tests: `cargo test` in `contracts/` (38 for the treasury, and every refusal has one that causes it) and `npm test` in `agent/`, which also checks that the [architecture](docs/architecture.md) holds. If you are an agent, start with [AGENTS.md](AGENTS.md).

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator |
| **Simulated** | The money is test money. Suppliers and bills are examples. The x402 service that sells is ours and runs on your computer |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |
| **Rates** | Testnet rates say nothing about mainnet rates |

**Limits today**

- A treasury can approve up to 16 recipients in its whole life. They can be switched off, not deleted, and the contract cannot be upgraded: after that it needs a new treasury. Enough for a small team's suppliers, not for a marketplace or a big payroll. Removing one is the first change of the next contract.
- x402 depends on a public service, x402.org, which failed several times on 28 December. The agent does not trust the answer of the service: it asks the network if its signature was used, and waits until it can no longer be used. If the network itself cannot say, the agent says so and does not try again.
- A payment you make yourself is not marked as paid in the contract. The app takes the bill away from the agent, so do not hand it over again.
- The daily limit renews all at once, as in [Stellar's guide](https://developers.stellar.org/docs/build/guides/contract-accounts/advanced-patterns). A limit that renews little by little is the next version of the contract.
- The limits of an API key and of each network are checked by the API, not by the contract. In the contract, a network is switched off by switching off the people approved there.
- The API keeps its keys in a file, so it runs as one process.
- Not audited, one owner, and the keys of a demo live in your browser. They are throwaway test keys.
- A treasury opens with one place allowed, Blend v2.1. Blend v2, the older version, is off because its safety reserve was drained in August 2026. DeFindex is off too, because its vault on testnet lends through that same Blend v2 pool, and today it has nothing invested. The console lets the owner allow either one, and says this.
- In the app, the agent works while the page is open. In a terminal it runs all day.
- For payments on Stellar, the same bill is blocked for about one day. For other networks, forever.
- The dollar price stops new moves. It does not protect money that is already lent out, and Blend can only return what is not lent at that moment.
- BNB Chain is missing because CCTP does not carry USDC there.
- The code and the contract match on a Mac with an Apple chip: from a fresh clone, `stellar contract build` gives the hash below (Rust 1.96, Stellar CLI 27.1). On Linux the same source gives different bytes. [A clean machine on GitHub got the same hash](https://github.com/truway-xyz/upbeat/actions/runs/52376325569) on 28 December. Next: a build that is identical everywhere, published where explorers show it.

**What is new.** Everything here was written during the hackathon, from 14 December 2026: a first module for cash in and out (20 December, no longer part of the app you open, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December). The treasury is what we present.

## Contracts and transactions

| Contract on testnet | |
|---|---|
| Treasury code (WASM hash) | `f76011e90917459fb93de80d09ee5be50836f129fb55852feb2d125f826521b9` |
| Example treasury | [`CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K`](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) |
| Test exchange | [`CAD5VD5ICJTGDJRW632QPGS7B47LBE4L5VZQIFNQ6W43YPBLYJV7NVBP`](https://stellar.expert/explorer/testnet/contract/CAD5VD5ICJTGDJRW632QPGS7B47LBE4L5VZQIFNQ6W43YPBLYJV7NVBP) |
| Test-dollar dispenser | [`CAIT7XCEXEHAL2MB5SRRQCMURS57APKEFKUPLKXEYGOUUEAFTJ7KEYHN`](https://stellar.expert/explorer/testnet/contract/CAIT7XCEXEHAL2MB5SRRQCMURS57APKEFKUPLKXEYGOUUEAFTJ7KEYHN) |
| Circle TokenMessengerMinter | [`CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP`](https://stellar.expert/explorer/testnet/contract/CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP) |
| Reflector price feed | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Blend v2.1 pool | [`CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q) |
| DeFindex vault | [`CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN`](https://stellar.expert/explorer/testnet/contract/CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN) |

These come from full runs on 28 December 2026 with that exact code, and `npm run proofs` checks them one by one. The raw results are in [`agent/artifacts`](agent/artifacts).

**The agent pays on five networks** (treasury [`CBHRQFQBLCT6FGNHPYUW4A755KA634YADFDZ54RLLA2Y3ENO4PCJRGAL`](https://stellar.expert/explorer/testnet/contract/CBHRQFQBLCT6FGNHPYUW4A755KA634YADFDZ54RLLA2Y3ENO4PCJRGAL))

| Step | | Transaction | |
|---|---|---|---|
| Put idle money to work | 450 | [3b5bb648…](https://stellar.expert/explorer/testnet/tx/3b5bb648030a038119ce353736922f86576975d159b48f7c250fec906d21e0be) | |
| Bring back only what the Base bill needs | 20 | [7ed4ded4…](https://stellar.expert/explorer/testnet/tx/7ed4ded46b58500c63d0ba33104ffa06e23b769f026c29e0356fb6e5a2208660) | |

| Paid on | Dollars | Leaves Stellar | Arrives |
|---|---|---|---|
| Base | 20 | [00ad40b6…](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04) | [0xc6ed943a…](https://sepolia.basescan.org/tx/0xc6ed943a01db108b8cc83d57f8fd3acf9d580f48b674d66ae1f2dbedd8b9ca7e) |
| Solana | 5 | [edbe8b42…](https://stellar.expert/explorer/testnet/tx/edbe8b425bf6e3ec366e31bda87223a7b9d468ab6dc3cb375d676b1f77a9a4fd) | [3Kk6zdZPQP…](https://explorer.solana.com/tx/3Kk6zdZPQPpBm8BkNcH5rozD91e1uSmFL7GQnk6bDzeXa2uMZxjehUmnYd2k9E8cDnFnLEKX77W5HP4vH5TDdu5p?cluster=devnet) |
| Arc | 5 | [8615c9e5…](https://stellar.expert/explorer/testnet/tx/8615c9e59ffcfb66e30b1d1a03f025ed848c82c1954c92f7ecf49d0af70bdb31) | [0x7f32ffbe…](https://testnet.arcscan.app/tx/0x7f32ffbebdff8dd1dd70b01854a77d22f4b5f93bad08e0aa8bf49c9eb3874522) |
| Arbitrum | 5 | [8b690342…](https://stellar.expert/explorer/testnet/tx/8b690342051932b13624c2a6d1646cdcf25bc9d31e24a7369791cc06eca9880e) | [0xae8f8d3e…](https://sepolia.arbiscan.io/tx/0xae8f8d3e8edf1da3aaee9c640a4f654367d5402531e2abc32983fca1efc3d889) |
| Avalanche | 5 | [e4ac7a08…](https://stellar.expert/explorer/testnet/tx/e4ac7a08873d960489d682cba18681bb15531eac9b434bdb27b414dadd436d1c) | [0x851fcf04…](https://testnet.snowtrace.io/tx/0x851fcf0474656d12b37a609ef9f7d1028832873509174097fe5d6a29f79cb40e) |

**The contract refuses** (treasury [`CAWY4IWLHYIQPBKY4C3EADJZ47LQSIX24YJDENRF3XPIAXKWX5DFSPDN`](https://stellar.expert/explorer/testnet/contract/CAWY4IWLHYIQPBKY4C3EADJZ47LQSIX24YJDENRF3XPIAXKWX5DFSPDN)). All signed with the agent's real key and sent to the network:

| The agent tries to | Answer | Transaction |
|---|---|---|
| Pay a wallet the owner never approved | Error 20, `PayeeNotApproved` | [e1970fdd…](https://stellar.expert/explorer/testnet/tx/e1970fdde97febefac9c9ba408daa451cd1dc1f60f316653480c65a981ff335e) |
| Pay an approved wallet, on another network | Error 20, `PayeeNotApproved` | [0c4d94a2…](https://stellar.expert/explorer/testnet/tx/0c4d94a27899f3a4cc9df65443b3556b081b49a42f367f06211e12a06f09f5be) |
| Approve a wallet by itself | Only the owner can | [d45bf832…](https://stellar.expert/explorer/testnet/tx/d45bf832513272ab46a426ec56dde01d60081b64ec1e39a9973b8178b886012d) |
| Pay more than one payment allows | Error 21, `OverMaxPayment` | [96ec50f3…](https://stellar.expert/explorer/testnet/tx/96ec50f3b8eed0e6eab037513984c1f55c55083c39ebd657fe0caf35f8bb750a) |
| Offer Circle more than the fee limit | Error 22, `FeeTooHigh` | [8e5d2cb3…](https://stellar.expert/explorer/testnet/tx/8e5d2cb3533ca655283ed4a39f07d237d430c214a7e600bed399542cc95afdf2) |
| Pay the same invoice twice | Error 23, `AlreadyPaid` | [256b366e…](https://stellar.expert/explorer/testnet/tx/256b366efd474df076dccce87c575474104ba57018fe519e249690315fbe3518) |
| Leave less than must stay ready | Error 6, `BelowMinIdle` | [5c294e07…](https://stellar.expert/explorer/testnet/tx/5c294e07fa3198f2884b5e7faeca1d2b876257705b39f3dda1c4140b9a295e06) |
| Pass the daily limit shared with places | Error 5, `OverCap` | [41bbe97e…](https://stellar.expert/explorer/testnet/tx/41bbe97e7f0bd4afb8a6a04ac16581ccd0d4435a3f3c00bbd958159bb2ec4649) |
| Pay while the dollar is under the owner's floor | Error 29, `PriceTooLow` | [61aab73a…](https://stellar.expert/explorer/testnet/tx/61aab73a39403e73be2762e8ea2a394d01f4e36e1a83221eb50f677f5937659e) |
| Pay someone the owner switched off | Error 20, `PayeeNotApproved` | [6510481e…](https://stellar.expert/explorer/testnet/tx/6510481e13223db99f81add2644142c53cfbf5a70e576e66141538ff89fd0e13) |
| Pay while paused | Error 3, `Paused` | [1e2f4cca…](https://stellar.expert/explorer/testnet/tx/1e2f4cca5aeed753af01040b407c83c04efe4c65e7105d0bd6c819957c6252be) |

**The treasury pays on Stellar and with x402** (treasury [`CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR`](https://stellar.expert/explorer/testnet/contract/CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR))

| Step | Transaction |
|---|---|
| The owner approves the service once | [65007c2a…](https://stellar.expert/explorer/testnet/tx/65007c2a527907bb2f55d6cdc8ae61fc1190e8233d3a112937ec84dc3040f7a6) |
| The agent brings back 0.25, what the service costs | [e5d18ae9…](https://stellar.expert/explorer/testnet/tx/e5d18ae937e6573bf1170e8cce7f1180d8c2c96395ce31cad63034d7fcf7a711) |
| The treasury pays it through the public facilitator | [31230724…](https://stellar.expert/explorer/testnet/tx/31230724fc04362c150cb1266d580c1d8c58990de7d143dfc9e0c6f0ba1294c6) |
| The agent pays a 5 dollar bill on Stellar | [d9ba2872…](https://stellar.expert/explorer/testnet/tx/d9ba28728a3433071a164638080a0d757e7a9c65e45577ead1a074e51197a0f0) |
| Refused: a service nobody approved, `PayeeNotApproved` | [03035b1e…](https://stellar.expert/explorer/testnet/tx/03035b1edb53961a5650721d8dd5e911399fa725df19d65516397fd676e6997e) |
| Refused: too much for one payment, `OverMaxPayment` | [bf7b5d15…](https://stellar.expert/explorer/testnet/tx/bf7b5d15e08e0cbbeaa5eb064696214282a571adc2692734bb1098c34ce77b26) |

In the same run the service also misbehaved on purpose: it charged and answered with an error, charged and gave no receipt, and failed before charging. Each time the agent asked the network and knew if it had paid, and what it knew matched what left the treasury to the cent.

**There and back** (treasury [`CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT`](https://stellar.expert/explorer/testnet/contract/CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT))

| Step | Transaction |
|---|---|
| The agent pays 10 on Arc | [3b226c39d5…](https://stellar.expert/explorer/testnet/tx/3b226c39d5445221c52b6e0d46a86ba4e733614f9f972d865f5db42dc2a0dfbb) |
| It arrives on Arc | [0xb6973aa9…](https://testnet.arcscan.app/tx/0xb6973aa99638ae315ce0aa7aba02aaa93c7affc57e131d34bc388eac5a5b884b) |
| The office sends 8 back | [0x4c1bd96d…](https://testnet.arcscan.app/tx/0x4c1bd96d938ef8411b962dce6ee7f04b5ba884b4b3051963ee72e2debc924bac) |
| The agent submits the arrival on Stellar | [b8a781fa1b…](https://stellar.expert/explorer/testnet/tx/b8a781fa1b98f2948529b1f52a2870823e09a37f4097ca8af6cb51c23ba7e0a4) |
| The treasury books it as a deposit | [24ab5990e5…](https://stellar.expert/explorer/testnet/tx/24ab5990e52fb02d12489e9ecea27bb57a1e79347e4bb1608511c3a6a7232cba) |

**The stolen key.** Its transactions are in [the table above](#we-stole-the-agents-key).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos of Stellar and of each network belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md). Upbeat is independent and is not endorsed by any of them.

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
