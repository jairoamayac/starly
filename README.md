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

**For startups and remote teams that hold digital dollars and pay suppliers abroad.** Their money waits in an account that pays almost nothing, somebody sends each payment by hand, and nobody dares to give an agent the keys.

Upbeat lets the agent do both jobs: it puts the idle dollars to work and pays the bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

**We gave the agent's key to a thief.** The first screen said that 250 dollars could leave, and only to an approved supplier. Exactly 250 left, and [the thief got 0](#we-stole-the-agents-key).

**Try it:** [the app](https://truway-xyz.github.io/upbeat/) opens your own demo treasury with test dollars in about half a minute. No wallet, no account.

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon. Upbeat is independent and is not endorsed by Stellar.

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## What the judges ask

| | What you can check | What is still missing |
|---|---|---|
| **Working product**, 30 | [Open a demo](https://truway-xyz.github.io/upbeat/) and follow the [seven steps](#how-to-run). Or do not trust this page: [a clean machine on GitHub ran everything](https://github.com/truway-xyz/upbeat/actions/runs/52422620714), seven full runs on testnet and the whole app in a real browser, and `npm run proofs` asks each network about every transaction we link | An audit, mainnet and more than one owner |
| **Innovation**, 25 | A twist, not a first. The event's list of ideas asks for a "cross-chain treasury agent" under a policy that a human sets. This is that idea, with the policy in a contract and [one limit for yield, payments and purchases](#what-already-exists-and-what-we-add). Then [we attacked it](#we-stole-the-agents-key) | The limits of an API key live in the API, a weaker place than the contract |
| **Market fit**, 25 | [The problem](#the-problem) with its sources, [the numbers](#business-model-and-market) with the evidence against us, and who we can ask: two companies that move about 5.4 million dollars a year between them, by their own figures, are willing to use what we build. One signed a pilot of [Truway](https://truway.xyz), our other product; the other moves most of that money and has not signed | Users. Nobody uses Upbeat today, and no customer has confirmed the price |
| **Code quality**, 20 | Every rule of the contract has a test that breaks it. A payment is [cut at every step](agent/src/treasury/trip.test.ts), the network [fails on purpose](agent/src/treasury/core.test.ts), and a test keeps the [design](docs/architecture.md) from drifting. `npm run walk` presses the buttons in a real Chrome, on a phone in Spanish and on a computer in English. An [SDK, an API and a console](#for-developers) to build on it | Unit tests of the screens. [We start the testnet runs by hand](.github/workflows/testnet.yml), because a slow network would turn every change red |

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
npm run treasury -- create && npm run treasury -- agent     # your own, without the API, reviewed once a minute
```

Tests: `cargo test` in `contracts/` (38 for the treasury, and every refusal has one that causes it) and `npm test` in `agent/`, which also checks that the [architecture](docs/architecture.md) holds. If you are an agent, start with [AGENTS.md](AGENTS.md).

## The problem

**Companies want an agent to handle their money, and do not dare to hand it over.**

In a December 2026 study of 300 finance leaders in the UK and Spain, [91 % expect AI agents to raise profits, and among those in the UK only 3 % trust AI to work without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). The fear is reasonable: in May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. No contract was broken. The agent simply had the power to do it, and limits written in its own code or prompt do not help once the agent is the one that fails.

Meanwhile the money waits. An ordinary checking account that pays interest gives [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps) in the United States, and [64 % of small and medium companies in the UK](https://cfotech.co.uk/story/uk-smes-leave-cash-in-current-accounts-survey-finds) keep reserves in a current account.

Two findings about people shaped the design. Losing hurts about twice as much as winning pleases, so the first screen shows **what you cannot lose**, not only what you earn. And people accept an imperfect machine if they can adjust it, so every limit is the owner's, and a bill that does not fit waits for them. [The studies, and what they do not prove](docs/market.md#the-research-on-people).

## What Upbeat gives you

- **Idle money works, and bills get paid.** You approve each recipient and each place once. The agent brings back from the yield only what a bill needs.
- **The limits are not in the agent.** They are in the contract: who, how much at once, how much a day, what must stay ready, the highest fee, the lowest dollar price.
- **You know the worst case.** At any second you see the most that could leave if the agent failed or its key were stolen.
- **It explains itself, and you can always leave.** Every move is public and says why. The owner can pause the agent, bring everything back and withdraw at any time.

| | Pays while you sleep | Idle money earns | If the agent's key is stolen |
|---|---|---|---|
| Bank account and a person | No | Rarely | There is no agent |
| Shared account where several people sign | No, someone signs each payment | By hand | There is no agent |
| Agent with its own funded account | Yes | If programmed | Everything in that account can go |
| Agent with an allowance | Yes | No, the money stays with you | Everything up to the allowance can go, to anyone |
| **Upbeat** | Yes, to people you approved | Yes | A stranger gets 0, and there is a ceiling for the rest |

## What already exists and what we add

Agents with limits are not a new idea on Stellar, and we did not invent it. The closest to us, by their own descriptions:

- [Melo](https://github.com/amdonatusprince/melo-ai-treasury-on-stellar), in this same event: a vault pays approved suppliers and invests what is spare. It is ahead of us in three things: a budget for each supplier, a contract that refuses a repeated bill on Stellar for good, and a proof of the risk of each investment. Its README lists test adapters as the places to invest, and no payments to other networks.
- [GuardRailXLM](https://github.com/anggiatlandoo/guardrailxlm), also in this event: dollars from Stellar to Base under a cap and a list. There the contract authorizes and a separate program burns; here the contract burns. Its README does not mention yield.
- [EXODUS](https://github.com/John-Capzz/exodus-treasury-arena) and [Rollcall](https://github.com/tokyob12/Stellar-Rollcall), also in this event: their contracts burn the dollars through Circle by themselves, as ours does. Rollcall lets each person sign where they want their money, which we do not have.
- [CriPay](https://dorahacks.io/buidl/42669) pays utility bills through x402 and earns on idle funds, with spending limits. [Eunomia](https://lumenloop.com/projects/eunomia) has capped keys that the contract itself checks, one step stronger than ours.

[The full list](docs/prior-art.md) has the rest, and where each one is ahead of us. Each piece exists somewhere. What we add is having them together:

1. **One limit for everything.** Yield, bills on six networks and x402 purchases share the same daily limit, the same minimum that stays ready and the same price check. There is no side door between modules. [That has a cost](#one-limit-and-what-it-costs).
2. **Money abroad obeys that same limit.** The contract burns the dollars through Circle itself, to a recipient read from the approved list. The agent never holds them, not even for a second.
3. **The worst case is a number on the first screen,** and we attacked our own treasury to see if it was true.

We searched the public record of Stellar hackathon projects on 28 December 2026 and did not find those three together. That is a search, not a proof.

## Business model and market

> **DRAFT, still to be validated with customers.** A fee of 0.30 % of each payment made by the agent, and 0 % of the yield, because a share of it would reward taking more risk. Nothing is charged today, and the contract has no fee.

**What one team would gain**, with real rates and an invented team: 60,000 dollars it does not need this week, and 10 suppliers abroad paid 2,000 dollars each, every month.

| In a year | At the bank | With Upbeat on mainnet |
|---|---|---|
| The 60,000 that wait | 42, at [0.07 %](https://www.fdic.gov/national-rates-and-rate-caps) | 741 to 3,618, at the [1.2 % to 6.0 %](https://defillama.com/yields/pool/08651fa6-6277-5b46-98ae-b71998b6ce69) that Blend's dollar pool on Stellar paid from 24 to 28 December |
| The 120 payments | 4,800, at 40 dollars a wire ([Bankrate](https://www.bankrate.com/banking/wire-transfer-fees/) lists 0 to 75, often 50 or more) | 730: 720 of our draft fee, and 10 for Circle, which [quotes 9 cents](https://iris-api.circle.com/v2/burn/USDC/fees/27/6?forward=true) for each delivery from Stellar to Base |

It assumes suppliers who accept digital dollars, and leaves out what it costs to change them into local money. Lending can also lose money, which a bank account does not.

| What we would earn in a year at that 0.30 % | |
|---|---|
| **TAM**, the 226 billion that companies pay each other in digital dollars | 678 million |
| **SAM**, the share that corresponds to Stellar today, 0.67 % of the USDC that exist | 914,000 |
| **SOM**, a first goal of 150 companies like the ones that already use a similar product | 86,000 |

The last one is the size of a first proof, not of a business. What we expect to grow is the second: a month ago there were 332 million USDC on Stellar, and now there are 466. [Every source, its limits and the arithmetic](docs/market.md).

**What the evidence says against us.** In the study above, [43 % want the last step of a payment to stay with a person](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains). That is why the owner sets the size of every permission, down to zero. And the Cleveland Fed asked [148 firms in its district and one used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). So we do not start with the average company, but with teams that already hold them.

**Who we ask first.** The team builds [Truway](https://truway.xyz), where every payment has its receipt and a second person approves it. We have talked with more than 40 organizations about it, and two signed pilots in December 2026. One of those two and another company, which is willing to use what we build and has not signed, **move about 5.4 million dollars a year between them**, by their own figures. That is their money, not our revenue. We are also in conversations with cattle ranchers and oil palm growers in Colombia and Venezuela: as we understand it, their money arrives with each sale and waits for the next purchase, which is the gap Upbeat fills. No money has moved in the pilots yet, and nobody uses Upbeat today.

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
| Daily limit | One allowance [shared by payments and yield](#one-limit-and-what-it-costs). Bringing money back does not restore it. It starts again all at once, one day after the treasury was created or after the first move of the last period |
| Ready money | A minimum always stays in the treasury |
| Highest fee | What Circle may keep from a payment |
| Dollar price | The agent stops if Reflector says a dollar is worth less than the owner's floor, or has no recent price |
| One bill, one payment | On other networks, a bill that the agent paid is refused the second time. On Stellar the contract does not see bill numbers: our agent avoids the repeat, and a thief is held only by the limits |

The contract cannot be upgraded, and has no function that lets the agent withdraw.

### One limit, and what it costs

Putting money to work uses up the same daily limit as paying. In a new demo of 500 dollars the agent invests 400, and until the limit starts again only 100 are left for new bills.

So set the limit for **what you pay in a day, not for what you have**. The team of the example above could set 5,000: its 60,000 would be at work in about 12 days, and a thief could send 5,000 in each period, only to its suppliers. In a hurry, the owner can raise it for one day. Two limits, one to pay and one to invest, are the first thing we would change in the next contract.

### The rest of the pieces

- **Payments to other networks.** The contract itself burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), and Circle delivers them and takes its fee from the amount. Dollars sent back land in the treasury and are booked as a deposit, not as interest.
- **Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the agent signs with the official client, unmodified, and the dollar contract asks the treasury if it agrees. It only agrees to one transfer of its own dollar, to an approved account, inside the same limits.
- **The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules that anyone can read, with no language model: the same numbers always give the same move. The app and the terminal share this code.
- **Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in one place, and a transaction confirms in seconds. Other networks are only destinations.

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

**The rules said 250 of 500 could leave. Exactly 250 left, all to the approved supplier. The thief ended with 0 of the treasury's dollars, and the owner took out the rest.**

**The honest limits of the idea.** A stolen key can still pay the wrong bill to the right person, and spend the little XLM that the agent holds for network fees. And the number is for one period. When the daily limit starts again, the whole limit can leave again, even minutes later if the thief waits for that moment, and so on each period until the owner pauses the agent. The app shows that second figure next to the first. This treasury had a daily limit of 250. The app starts with 500, so there a new demo says "up to $450".

## For developers

Each treasury is a project in [the console](https://truway-xyz.github.io/upbeat/#console): one key per app, with its own permissions, networks, limits and expiry date; its calls and refusals; the risk and the yield of moving a limit; and every call of the API, to make it for real next to its code.

There are two fences, and the console says which one you are touching. The **contract** keeps the treasury's limits, and nobody can skip them. The **API** checks each key's own limits, always inside the contract's. If someone takes your server, they get past the second fence and not the first: the server has the agent's key and never the owner's.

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
npm run treasury -- approve base 0x8ba1f109551bD432803012645Ac136ddd64DBA72 "Design studio"
npm run api                    # http://127.0.0.1:8788, with the console at /#console
```

Until the owner approves someone, every payment is refused. That is what the third command is for. Now pay them, from another terminal in `agent/`:

```bash
source .env.treasury
curl http://127.0.0.1:8788/v1/treasuries/$TREASURY_ID/payments \
  -H "Authorization: Bearer $UPBEAT_API_KEY" \
  -d '{"network":"base","to":"0x8ba1f109551bD432803012645Ac136ddd64DBA72","amount":20,"reference":"INV-001"}'
```

Send it twice and the second answer is `already_paid`. The first key pays up to $50 at once and $100 a day, until you change it. Once a minute the server also does the agent's own work and puts idle money to earn (`REVIEW=off` turns that off). The owner's key goes to a file of its own, `agent/.env.owner`, that the server never opens. For real use, keep it on another computer.

**Already have a treasury from the page?** Use `npm run treasury -- join ID` instead of `create`. It makes a new agent on your server and shows its public address. You approve it as the owner in the console, in "Connect an AI". From then on your server moves that treasury and the browser stops. No secret key travels.

**What it guards, exactly.** The server does not start if the owner's key is in its own file, or if it is in the same folder and other computers can reach the server. It cannot see other folders. A bill that the agent paid is not paid again, even if its number comes back with other capitals, dashes or marks that nobody sees. A bill that you paid yourself, from the page, is unknown to your server until you tell it: `POST /v1/treasuries/ID/payments/mark-paid`, with the admin key.

The keys you create on the public page work only in that browser, to try them. Every route is described in [`openapi.json`](agent/openapi.json), and a test keeps it equal to the server.

## Connect an AI

Claude, or any assistant that speaks [MCP](https://modelcontextprotocol.io), can read a bill, check it and pay it. With `npm run api` running, create a key for it in the console and paste this:

```bash
claude mcp add --transport http upbeat http://127.0.0.1:8788/mcp --header "Authorization: Bearer YOUR_KEY"
```

Then ask: "Pay this bill from our treasury and send me the proof."

A bill can carry hidden orders for the assistant, so what protects the money is not its judgement: an address the owner never approved gets nothing, and its key stops at the amount you set. It could still be fooled into paying an approved recipient too soon or too much, up to those limits ([decision](docs/adr/0009-an-ai-with-a-limited-key.md)). `npm run api:e2e` checks that fence on testnet with the official MCP client. **Not tested yet:** a real Claude in front of a bill with hidden orders. That test is written, `npm run ai:e2e`, and needs somebody's own Claude session.

## Signing in with a wallet or an email

A demo treasury belongs to one browser: close it and it is gone. For people who want to come back, the owner can sign in with a Stellar wallet, or with an email and a code. The page never gets their key, only signatures: the wallet keeps it, or [Privy](https://www.privy.io) if they use an email. The list of treasuries is written on the owner's own Stellar account, so any computer can find them with no server of ours ([decision](docs/adr/0008-owners-who-sign-in.md)).

`npm run signin:e2e` checks it on testnet, and `npm run walk` tries both doors with a simulated wallet extension and a [stand-in](app/walk/door.js) for Privy, because a real code goes to a real inbox. To switch the email on in your copy, follow [`.env.example`](app/.env.example).

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator |
| **Simulated** | The money is test money. Suppliers and bills are examples. The x402 service that sells is ours and runs on your computer |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |
| **Rates** | Testnet rates say nothing about mainnet rates |

**Limits today**

- Not audited, one owner, one agent at a time, and a demo keeps its throwaway keys in your browser.
- A treasury can approve up to 16 recipients in its whole life, and the contract cannot be upgraded. Enough for a small team's suppliers, not for a big payroll.
- The limits of an API key and of each network are checked by the API, not by the contract. The API keeps its keys in a file, so it runs as one process.
- The daily limit renews all at once, as in [Stellar's guide](https://developers.stellar.org/docs/build/guides/contract-accounts/advanced-patterns).
- The contract blocks a repeated bill forever on other networks, and for about a day on Stellar. After that day, the API, the app and the terminal remember it in their own file. The SDK alone does not.
- x402 depends on a public service, x402.org, which failed several times on 28 December. The agent asks the network if it paid, and does not pay again if nobody can say.
- The dollar price stops new moves. It does not protect money that is already lent out, and Blend can only return what is not lent at that moment.

[The smaller ones](docs/limits.md): places that are off and why, the networks left out, and how to get the same bytes from the code.

**What is new.** Everything here was written during the hackathon, from 14 December 2026: a first module for cash in and out (20 December, older code that lives apart in its own `bridge` folders, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December). The treasury is what we present.

**Next, in this order.** Several owners who approve, an audit, two separate limits, and mainnet with small amounts.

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

[Every transaction](docs/transactions.md): the agent pays on Base, Solana, Arc, Arbitrum and Avalanche, eleven orders that the contract refuses, payments with x402, dollars that come back from Arc, and an owner who signs in. They come from full runs on 28 December 2026 with that exact code, and `npm run proofs` asks each network about all of them. For example, [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos of Stellar and of each network belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md). Upbeat is independent and is not endorsed by any of them.

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
