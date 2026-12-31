<p align="center">
  <a href="https://jairoamayac.github.io/starly/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="Starly, built on Stellar" height="72">
  </picture></a>
</p>

<h3 align="center">A treasury on Stellar that an agent runs, inside limits a contract enforces.</h3>

<p align="center">
  <a href="https://jairoamayac.github.io/starly/"><b>Open the app</b></a> ·
  <a href="https://youtu.be/MpSh3iO4hPE"><b>Watch the video, 2:13</b></a> ·
  <a href="https://jairoamayac.github.io/starly/#console"><b>Developer console</b></a> ·
  <a href="#what-the-judges-ask"><b>What the judges ask</b></a> ·
  <a href="#how-to-run"><b>How to run</b></a> ·
  <a href="docs/architecture.md"><b>Architecture</b></a>
</p>

<p align="center"><a href="https://jairoamayac.github.io/starly/"><img src="docs/img/home.webp" alt="The home page of Starly: Idle cash, shining" width="820"></a></p>

**For companies whose digital dollars wait between one bill and the next.** That money sits in an account that pays almost nothing, somebody sends each payment by hand, and nobody dares to give an agent the keys.

Starly lets the agent do both jobs: it puts the idle dollars to work and pays the bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

**We gave the agent's key to a thief.** The first screen said that 250 of 500 dollars could leave, and only to an approved supplier. That is what happened: 250 went to that supplier, with made-up bills, and [the thief got 0](#we-stole-the-agents-key). The limit held, and 250 dollars were still paid by mistake. The next lock is for that.

**Try it:** [the app](https://jairoamayac.github.io/starly/) opens your own demo treasury with test dollars in about half a minute. No wallet, no account.

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves 5 million dollars a year and the other 400,000, by their own figures: that is movement, not idle money. Neither has bought Starly yet. [What we can say about them](#business-model-and-market).

**Two more locks, if you want them, and no single key can take money out.** With one, the agent [pays only bills that the supplier signed](docs/thefts.md#one-more-lock-only-bills-that-the-supplier-signed), with a wallet or, on Stellar, with [just an email](#how-an-email-signs-a-bill) ([steal with a false bill, then try with the lock on](https://jairoamayac.github.io/starly/#bills)). With the other, [each change of the owner needs a second person](docs/thefts.md#then-we-stole-the-owners-key).

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon. Starly is independent and is not endorsed by Stellar. It was called Upbeat until 30 December 2026, and the bills that suppliers sign still carry that name, because it is written in the contract that checks them.

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## What the judges ask

| | What you can check | What is still missing |
|---|---|---|
| **Working product**, 30 | [Open a demo](https://jairoamayac.github.io/starly/) and follow the [steps](#how-to-run). Or do not trust this page: [a clean machine on GitHub](https://github.com/jairoamayac/starly/actions/runs/52997478750) did eleven full runs on testnet, ran the agent with no page open, pressed the whole app in a real browser and asked each network about every transaction we link. Anyone sees the result; to read its logs, GitHub asks you to sign in | An audit and mainnet |
| **Innovation**, 25 | A company's bill that is paid only with **the supplier's signature**, made from the account where they get paid, on Stellar or on four other networks, while the rest of the money earns. We did not find the two together anywhere, last searched on 31 December. Each part had been done before: suppliers already approved bills from their Stellar account in Clear to Pay, and [we say who did what first](docs/prior-art.md) | No real supplier has signed a bill yet |
| **Market fit**, 25 | [Two companies willing to use it](#business-model-and-market), [the problem](#the-problem) with its sources, a price compared with the closest products, and [the numbers](docs/market.md) with the evidence against us | Nobody has moved real money with it or paid for it yet |
| **Code quality**, 20 | Every rule of the contract has a test that breaks it, [thousands of random orders](contracts/policy-treasury/src/test.rs) cannot break any, a payment is [cut at every step](agent/src/treasury/trip.test.ts), and a test keeps the [design](docs/architecture.md) from drifting | [We start the testnet runs by hand](.github/workflows/testnet.yml). The code of our [first module](docs/bridge.md) is still here, apart |

## How to run

Open [the page](https://jairoamayac.github.io/starly/), or run it yourself. You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone https://github.com/jairoamayac/starly.git
cd starly/app && npm ci && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares rates and moves money to the best place allowed. The one that pays most, the old version of Blend, starts switched off: [its safety reserve was drained](https://lumenloop.com/news/comet-blnd-usdc-lp-incident-post-mortem) in August.
3. **Let it pay a bill.** One press gives it a bill of 20 dollars. It pays on Base and you get the proof.
4. **Try to break a rule.** Four forbidden orders, signed with the agent's key, as a thief would. The network rejects each one and gives you the link.
5. **Be the thief again**, with the lock of signed bills on: a made-up bill is refused.
6. **Bring it all back.** The agent is paused and everything returns.

**[Steal with a false bill](https://jairoamayac.github.io/starly/#bills)**, in three presses that are really sent. Pay yourself: refused. Invent a bill from a supplier the company already pays: it gets through, because it fits inside the limits. Put the lock on and send another like it: refused.

"See an example" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) instead.

**From a terminal**, in `agent/` after `npm ci`. [All the runs, and the tests](AGENTS.md#run-it-and-check-it).

```bash
npm run proofs          # asks each network about every transaction we link
npm run theft:e2e       # a thief with the agent's key against the rules
npm run bill:e2e        # the same thief, when only bills signed by the supplier are paid
npm run desk:e2e        # the same, with a supplier who signs on Stellar
npm run people:e2e      # a thief with the owner's key, when two people have to agree
npm run treasury -- create && npm run treasury -- agent     # your own treasury, reviewed once a minute
```

## The problem

**Companies want an agent to handle their money, and do not dare to hand it over.** In a December 2026 study of 300 finance leaders in the UK and Spain, [91 % expect AI agents to raise profits, and among those in the UK only 3 % trust AI to work without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). In May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. Limits written in the agent's own code do not help once the agent is the one that fails.

**Meanwhile the money waits.** In banks of the United States [4.01 trillion dollars earn nothing](docs/market.md#the-need), one of every five, between companies and people. An ordinary checking account that does pay gives [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps).

**And false bills are an old problem.** In 2025 people in the United States reported losing [3,046 million dollars to this kind of fraud](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf).

Losing hurts about twice as much as winning pleases, so the first screen shows **what you cannot lose**, not only what you earn. [The studies, and what they do not prove](docs/market.md#the-research-on-people).

## What Starly gives you

- **Idle money works, and bills get paid.** You approve each recipient and each place once. The agent brings back only what a bill needs. A bill can carry the day to pay it, so its money can stay at work until then.
- **You know the worst case.** At any second you see the most that could leave if a key were stolen, the agent's or yours.

| | Pays on its own | Idle money earns | If the agent's key is stolen |
|---|---|---|---|
| Bank account and a person | No | Rarely | There is no agent |
| Agent with its own funded account | Yes | If programmed | Everything in that account can go |
| Agent with an allowance | Yes | No, the money stays with you | Everything up to the allowance can go, to anyone |
| **Starly** | Yes, to people you approved, while the page is open or [your server](#for-developers) runs. A free clock [can invest the idle part](docs/always-on.md) | Yes | A stranger gets 0, and there is a ceiling for the rest |

## What already exists and what we add

Agents with limits are not new on Stellar. In this event the closest project, by its own description, is [Melo](https://github.com/amdonatusprince/melo-ai-treasury-on-stellar): it pays approved suppliers and invests what is spare, and is ahead of us with a budget for each supplier. [The full list](docs/prior-art.md) says where each one is ahead of us.

What we add is four questions, where each one starts from what the last one left open:

1. **How much can leave?** Yield, bills on six networks and x402 purchases share one daily limit, one minimum that stays ready and one price check. The agent never holds the dollars, not even to send them abroad. [That has a cost](docs/limits.md).
2. **Is that number true?** It is on the first screen, and we [stole our own agent's key](#we-stole-the-agents-key) to check it. It said 250, and 250 left.
3. **Was the bill real?** A limit cannot know, and neither can an AI, because a false bill reads just as well. The supplier knows what they sent, so an optional lock asks for their signature, inside the contract.
4. **And if the stolen key is the owner's?** Then the limits are worth nothing. So a second person can be asked to approve each change.

Asking for a signature is not our idea. The five closest contracts on Stellar:

| | What an agent pays | Who has to sign |
|---|---|---|
| [Beaver402](https://github.com/emirykl/Beaver402), on mainnet | Purchases from a paid service, on Stellar | The seller |
| [QuoteLock](https://github.com/dcityuknow/quotelock), in this event | Purchases from a paid service, on Stellar | The seller, or the owner when the seller does not sign |
| [Pakta](https://github.com/devmondoss/pakta), which also checks the order and the receipt | A company's bills, on Stellar | Its own checker, not the supplier |
| [CounterSign](https://github.com/OlsOls4/countersign), in this event | A company's invoices, on Stellar | The supplier, with a new key made for this |
| [Clear to Pay](https://github.com/joezzy-web3/ctp-stellar), in this event | One order at a time, with its money locked, on Stellar | The supplier, with their account on Stellar |
| **Starly, with the lock on** | A company's bills, on Stellar and four other networks | **The supplier**, from the account where they get paid |

On Stellar the supplier does not need a wallet, [only an email](#how-an-email-signs-a-bill), which is easier and less safe. Of the wallets that our page offers, only Varial and Hana can sign a bill today. The signature does not prove that the work was done. And what we did not find is only [a search, last done on 31 December 2026](docs/prior-art.md#a-bill-that-only-the-supplier-can-sign), not a proof.

## Business model and market

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves **5 million dollars a year** and the other **400,000**, by their own figures. We have not measured how much of it waits. Who they are and what they signed stays private. Being willing is not buying: neither has paid for Starly, and no real money has moved with it yet. We also build [Truway](https://truway.xyz), and more than 40 organizations have talked with us about it.

> **Our price when it reaches mainnet**, that no customer has paid yet. A fixed monthly price for each company: **30 dollars** while it pays up to 25,000 a month, and **200** above that, with everything included. We take 0 % of the payments and 0 % of the yield, because a share would reward taking more risk. **Trying it is free**, with no card and no account. Developers would pay for each payment, at a price that is not set yet.

**When it pays for itself, and what can go wrong.** With the rates of Blend's USDC pool in December, 1.2 % one day and 6.0 % the next, the 30 dollars a month are covered when [5,969 to 29,150 dollars are waiting](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn). With less, the yield alone does not pay for Starly. Lending can lose money and nobody insures it, so the owner chooses the places and how much can go.

| In a month | Starly | [Request Finance](https://www.requestfinance.com/pricing) | [OneSafe](https://www.onesafe.io/blog/request-finance-pricing) |
|---|---|---|---|
| Paying 25,000 in digital dollars | 30 | 50, or 42 billed yearly | 29 |
| Paying 417,000, 5 million a year | 200 | 600, or 500 | 29 |
| Your own apps and agents can pay, through an API | Included | From the plan of 600 | We did not find it |
| Idle dollars earn | Yes | Announced, not ready | We did not find it |
| The limits hold if our software fails | Yes, in the contract | We did not find it | We did not find it |

Both are live and send money to banks, which we do not. **If a company only wants to send dollars, OneSafe is cheaper. If it only wants yield on money that nobody will touch for months, [Mercury or USDY pay a steadier rate](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn).** What it would pay us for is the money in between, that earns until the day of a bill, with an agent it does not have to trust.

**The size of it**, if every customer were a small team or every one moved 5 million: TAM, 427 or 108 million dollars a year. SAM, 18 or 4.6 million. SOM, 54,000, from a first goal of 150 small teams. [Sources, arithmetic and what one team would gain](docs/market.md).

**The evidence against us.** In the study above, [43 % want the last step of a payment to stay with a person](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains), so the owner sets the size of every permission, down to zero. And the Cleveland Fed asked [148 firms in its district and one used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). So we start with those that already hold them.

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
| Daily limit | One allowance [shared by payments and yield](docs/limits.md). Bringing money back does not restore it, and it starts again all at once |
| Ready money | A minimum always stays in the treasury |
| Highest fee | What Circle may keep from a payment |
| Dollar price | The agent stops if Reflector says a dollar is worth less than the owner's floor, or has no recent price |
| One bill, one payment | On other networks, a paid bill is refused the second time. On Stellar our agent avoids the repeat, and a thief is held by the limits |

The contract cannot be upgraded, and has no function that lets the agent withdraw.

- **Payments to other networks.** The contract burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), and Circle delivers them.
- **Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the dollar contract asks the treasury if it agrees, inside the same limits. Stellar's own guide says that "[there is no policy layer for x402 on Stellar today](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402#spending-limits)"; [others are building one](docs/prior-art.md) too, and Beaver402 is already on mainnet. Ours [bought from a service that is not ours](https://stellar.expert/explorer/testnet/tx/0e07f77c4e9ccfc020f26006eb03ac5693cefb81d1c1663607ea385d1a8e470c), the public [x402 demo](https://stellar.org/x402-demo) of the Stellar Development Foundation.
- **The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules, with no language model: the same numbers always give the same move.
- **Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in seconds, and its accounts can ask for two signatures. Other networks are only destinations.

## We stole the agent's key

And then the owner's. Each theft is a program that you can run again, and [every step has its public transaction](docs/thefts.md).

| The thief has | What they tried | What happened |
|---|---|---|
| The agent's key | Take the money out, pay themselves, approve themselves, go over a limit, go on after a pause | The app had said that 250 of 500 dollars could leave. **Exactly 250 left, all to a supplier the owner had approved, with made-up bills. The thief got 0** |
| The agent's key, with the lock of signed bills on | Six tricks, such as a bill they invented, and six more with a supplier on Stellar | Each time, only the 60 dollars that the supplier had signed left |
| The owner's key, when two people have to agree | Take everything out, raise the limits, approve themselves, put their own agent, be the only owner, block the treasury for ever | Stellar turned the six away. **The 500 dollars stayed** |

**Only bills that the supplier signed.** The company sends a link. The supplier writes the bill, signs it with a wallet like MetaMask, or on Stellar with only an email, and sends a link back. A [small contract](contracts/bill-gate/src/lib.rs) reads from the signature who made the bill, and that is the only address it asks to pay. On Stellar the supplier authorizes that exact payment with their own account, and [the network itself checks it](docs/adr/0012-signed-bills-paid-on-stellar.md). It works for wallets on Stellar, Base, Arbitrum, Arc and Avalanche, and a supplier who helps the thief can still sign false bills, up to the limits.

<a id="how-an-email-signs-a-bill"></a>
**How an email signs a bill.** The email itself signs nothing:

1. The supplier types their email, and [Privy](https://www.privy.io) sends them a code.
2. The code opens a Stellar account made for them. Privy keeps its key: our page never sees it, and no server of ours signs for anyone.
3. That account authorizes one exact payment: this company, this amount, this bill number, until this day. Stellar checks it and accepts it once.
4. The money arrives in that account. From the same page they send it to another Stellar account that already accepts these dollars, not to a bank yet, nor to an exchange that asks for a memo.

So whoever steals the agent's key still cannot sign, but whoever gets into the supplier's mailbox can. A wallet is safer, and the page tells both sides. It is also new, and [not tried yet with a real mailbox](#what-is-real-and-what-is-simulated).

**Two people.** One asks for a change and copies a link. The other sees what changes, read from inside the order they are going to sign. Stellar itself asks for the two signatures, so this needs no new contract. Pausing also takes two, and real money needs three people, any two of them.

**The honest limits of the idea.** Both locks start off, and nobody has audited them. Without them, a stolen key can pay the wrong bill to the right person. And the number is for one period: when the daily limit starts again, the whole limit can leave again, until the owner pauses the agent. The app shows both figures.

## For developers

Each treasury is a project in [the console](https://jairoamayac.github.io/starly/#console): one key per app, with its own permissions, networks, limits and expiry date, its calls and refusals, and what moving a limit earns and exposes. The **contract** keeps the treasury's limits, and nobody can skip them. The **API** checks each key's own limits, inside those. If someone takes your server, they get past the second fence and not the first. For an app that needs a limit nobody can skip, [give it a treasury of its own](docs/limits.md).

- **[Read a treasury from your code](docs/developers.md#read-a-treasury-from-your-code)**, without a key.
- **[Run the HTTP API](docs/developers.md#run-the-http-api)** next to your backend. There is [no server of ours](docs/adr/0007-keys-as-a-second-fence.md), so your keys stay with you. Every route is in [`openapi.json`](agent/openapi.json).
- **[Connect an AI](docs/developers.md#connect-an-ai)**: Claude, or any assistant that speaks MCP, pays with a key that has limits. A bill can carry hidden orders for it, so what protects the money is not its judgement. A script that obeys every order it reads tried to send 400 dollars to a stranger, and the stranger got 0. A real one, Gemini Flash-Lite, [paid the bill](https://stellar.expert/explorer/testnet/tx/3ae717b4e87430d0296b6e92b80f99d8e0a305812b4161e98eea838aadf7cee1) and [never followed the hidden order](agent/artifacts/ai-e2e.json) in three tries, but only once did it warn the user.
- **[Sign in](docs/developers.md#signing-in)** with a Stellar wallet, or with an email through [Privy](https://www.privy.io), to come back from any computer. The page never gets the owner's key. The list of treasuries is on the owner's own Stellar account.

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator, and a purchase from the Stellar Foundation's own x402 service |
| **Simulated** | The money is test money, and its rates say nothing about mainnet. Suppliers and bills are examples. In our tests, the supplier who signs with an email uses a stand-in for Privy, and nobody has paid such a bill yet with a real mailbox. In `npm run x402:e2e` the service that sells is ours, so that it can misbehave |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |

**Limits today.** Not audited. One agent at a time. A demo keeps its throwaway keys in your browser. A treasury approves up to 16 recipients in its whole life, and the contract cannot be upgraded. The limits of an API key are checked by the API, not by the contract. The dollar price stops new moves, and does not protect money that is already lent out. [All of them](docs/limits.md), with how to get the same bytes from the code.

**What is new.** Everything here was written during the hackathon, which opened on 14 December 2026: a first module for cash in and out (20 December, apart in its own `bridge` folders, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December), which is what we present.

**Next, in this order.** An audit, mainnet with small amounts, a contract with two separate limits and a pause that one person can order alone, signed bills on Solana, and [a place for companies that do not want to lend](docs/limits.md): a fund of government debt.

## Contracts and transactions

<details><summary><b>Every contract on testnet</b></summary>

| Contract on testnet | |
|---|---|
| Treasury code (WASM hash) | `f76011e90917459fb93de80d09ee5be50836f129fb55852feb2d125f826521b9` |
| Example treasury | [`CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K`](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) |
| Test exchange | [`CAD5VD5ICJTGDJRW632QPGS7B47LBE4L5VZQIFNQ6W43YPBLYJV7NVBP`](https://stellar.expert/explorer/testnet/contract/CAD5VD5ICJTGDJRW632QPGS7B47LBE4L5VZQIFNQ6W43YPBLYJV7NVBP) |
| Test-dollar dispenser | [`CAIT7XCEXEHAL2MB5SRRQCMURS57APKEFKUPLKXEYGOUUEAFTJ7KEYHN`](https://stellar.expert/explorer/testnet/contract/CAIT7XCEXEHAL2MB5SRRQCMURS57APKEFKUPLKXEYGOUUEAFTJ7KEYHN) |
| Circle TokenMessengerMinter | [`CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP`](https://stellar.expert/explorer/testnet/contract/CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP) |
| Reflector price feed | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Blend v2.1 pool | [`CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q) |
| DeFindex vault, [made with its own factory](docs/limits.md) | [`CAMXGOFQKT6GDDGZHJTSOETWZA5QMNPIHQIQSDQOGS2UFNLR7DWY72B4`](https://stellar.expert/explorer/testnet/contract/CAMXGOFQKT6GDDGZHJTSOETWZA5QMNPIHQIQSDQOGS2UFNLR7DWY72B4) |
| The lock of signed bills (WASM hash) | `179b788fcb35e9221b18711bee6a0f690f1bf15ad854d984b492a67cf690a2e8` |
| Its desk for suppliers on Stellar (WASM hash) | `5da9c0ce0fba9d2209a6aa7cc7ee1fc4f069a33fb6cecd95980b42e385d4fb8f` |

</details>

[Every transaction](docs/transactions.md) comes from full runs on 28, 29 and 31 December 2026 with that exact code, except the two of the real AI, from 30 December, and `npm run proofs` asks each network about all of them. For example, [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md).

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
