<p align="center">
  <a href="https://jairoamayac.github.io/starly/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="Starly, built on Stellar" height="72">
  </picture></a>
</p>

<h3 align="center">A cross-chain treasury that lives on Stellar: an agent earns on a company's idle dollars and pays its bills on six networks.<br>A Stellar contract decides how much can leave and to whom, and can ask for the supplier's signature on each bill.</h3>

<p align="center">
  <a href="https://jairoamayac.github.io/starly/"><b>Open the app</b></a> ·
  <a href="https://youtu.be/MpSh3iO4hPE"><b>Watch the video, 2:13</b></a> ·
  <a href="https://jairoamayac.github.io/starly/#console"><b>Developer console</b></a> ·
  <a href="#how-to-run"><b>How to run</b></a> ·
  <a href="#every-claim-its-code-and-its-proof"><b>Claims and proofs</b></a> ·
  <a href="docs/architecture.md"><b>Architecture</b></a>
</p>

<p align="center"><a href="https://jairoamayac.github.io/starly/"><img src="docs/img/home.webp" alt="The home page of Starly: Idle cash, shining" width="820"></a></p>

**For companies whose digital dollars wait between one bill and the next.** That money earns almost nothing, somebody sends each payment by hand, and nobody dares to give an agent the keys.

Starly gives the agent the work and not the money. The money lives on Stellar and earns there, on Blend and DeFindex, and the agent pays bills on Stellar, Base, Solana, Arc, Arbitrum and Avalanche. It makes micropayments too: it bought from an x402 service of the Stellar Foundation for one cent. A Soroban contract holds the dollars and checks every order. The owner can also ask it to pay **only the bills that the supplier signed**, which is the part we did not find anywhere else [together with money that earns](#what-is-new).

> Stellar testnet, not audited: do not use it with real funds. Built for Stellar Hacks: Full Orbit, and not submitted to any other hackathon.

## What happened when we stole the keys

We gave our own keys to a thief, on testnet. Each theft is a program that you can run again.

| The thief has | What happened | Again |
|---|---|---|
| The agent's key | The first screen had said that 250 of 500 dollars could leave, and only to an approved supplier. **250 left, all to that supplier, with made-up bills. The thief got 0** | `npm run theft:e2e` |
| The agent's key, and bills need the supplier's signature | Twelve tricks, such as inventing a bill or raising a real one. **Only what the supplier had signed left** | `npm run bill:e2e` and `desk:e2e` |
| The owner's key, and changes need two people | Six tries, from taking the money out to being the only owner. **Stellar turned the six away and the 500 stayed** | `npm run people:e2e` |

The first row is why the second lock exists: the limit held, and 250 dollars still went out for bills that nobody had sent. Both locks start off, and the owner turns them on. [Every step, with the transaction of each order that reached the network](docs/thefts.md).

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## How to run

Open [the page](https://jairoamayac.github.io/starly/), or run it yourself. You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone https://github.com/jairoamayac/starly.git
cd starly/app && npm ci && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares Blend and a DeFindex vault, the two places a new treasury allows, and moves money to the one that pays more. [The risk of lending](docs/limits.md).
3. **Let it pay a bill.** One press gives it a bill of 20 dollars. It pays on Base and you get the proof.
4. **Try to break a rule.** Four forbidden orders, signed with the agent's key, as a thief would. The network rejects each one and gives you the link.
5. **Be the thief again**, with the lock of signed bills on: a made-up bill is refused.
6. **Bring it all back.** The agent is paused and everything returns.

**[Steal with a false bill](https://jairoamayac.github.io/starly/#bills)**, in three presses that are really sent. Pay yourself: refused. Invent a bill from a supplier the company already pays: it gets through. Put the lock on and send another like it: refused.

**From a terminal**, in `agent/` after `npm ci`: `npm run proofs` asks each network about every transaction we link, in seconds. [All the runs and tests](AGENTS.md#run-it-and-check-it). On 31 December [a clean machine on GitHub](https://github.com/jairoamayac/starly/actions/runs/52997478750) did eleven of them on testnet, and the whole app in a real browser. CI runs the unit tests on every change. Anyone sees the result; GitHub asks you to sign in to read its logs.

## Every claim, its code and its proof

| What we say | Where the code does it | Proof |
|---|---|---|
| Nobody you did not approve is paid | [`PayeeNotApproved`](contracts/policy-treasury/src/lib.rs#L438) for other networks, and [`PayeeNotApproved`](contracts/policy-treasury/src/lib.rs#L668) again for Stellar | Refused: [a thief pays themselves](https://stellar.expert/explorer/testnet/tx/f8a600257e6635ce0e1ea1de4f0d32aae52948660fdaeb8545c15b0a767a7674) |
| Idle money goes to work only where the owner allowed | [`allocate`](contracts/policy-treasury/src/lib.rs#L385) | Stopped in a test: [`unlisted_and_switched_off_places_are_refused_but_money_comes_back`](contracts/policy-treasury/src/test.rs#L389). Done on testnet: [450 dollars put to work](https://stellar.expert/explorer/testnet/tx/3b5bb648030a038119ce353736922f86576975d159b48f7c250fec906d21e0be) |
| Yield, bills and x402 purchases share one daily limit, and a minimum always stays | [`spend`](contracts/policy-treasury/src/lib.rs#L805) | Refused: [one dollar over the limit](https://stellar.expert/explorer/testnet/tx/cff10d7a43b4b8a393ced497d67ab8be1bbd1e06d712a1d7e46a78902a28f724) |
| The agent cannot take money out or change a rule | [`withdraw`](contracts/policy-treasury/src/lib.rs#L348) and [`set_policy`](contracts/policy-treasury/src/lib.rs#L488) ask for the owner | Refused: [the agent's key tries to withdraw](https://stellar.expert/explorer/testnet/tx/47a63c50bc358f4b5a8827234c4b6c21000ef3f0a41517c36c80f30841bde09d) |
| The first screen shows the most that can leave if the agent's key is stolen | [`worstCase`](agent/src/treasury/rules.ts#L94) | It said 250 and 250 left: `npm run theft:e2e` |
| With the lock on, a bill needs the signature of the supplier who gets paid | [`signer`](contracts/bill-gate/src/lib.rs#L159) reads it from the bill, and on Stellar the desk's [`pay`](contracts/bill-desk/src/lib.rs#L89) asks the network for it | Paid: [a bill on Base](https://stellar.expert/explorer/testnet/tx/da914c76530ba301c6fcb943d48a3526f9422a1a5ee01a01e3fd9f0c7359d6d5) and [one on Stellar](https://stellar.expert/explorer/testnet/tx/dbb720788bb79b471400752f186a5a60b9b00a074fadf0c5783293a70311bc7c) |
| A bill that the thief signs is not paid | [`approved`](contracts/bill-desk/src/lib.rs#L188), and the treasury's own list | Refused: [on Base](https://stellar.expert/explorer/testnet/tx/2f2f9560998e69fd8d2ff6df54ff9991b20c06addb08bd53fac3fe37c448e196) and [on Stellar](https://stellar.expert/explorer/testnet/tx/9df0e55a9ffc725b03e792e77e21bc507c4acbc724e72e23d4da4d078bf3e188) |
| A signed bill is paid once | [`BillAlreadyPaid`](contracts/bill-desk/src/lib.rs#L113), and [`AlreadyPaid`](contracts/policy-treasury/src/lib.rs#L449) on other networks | Refused: [the same bill, signed again](https://stellar.expert/explorer/testnet/tx/0b4bf96e254f78905f8e0a8cdfb0d942998e3a4ccaaf28057c28e5616200debb) |
| With two people, the owner's key alone changes nothing | Stellar itself, which asks the owner's account for two signatures. [`twoToMove`](agent/src/treasury/people.ts#L31) reads it | [What the run printed](docs/people-run.txt): six tries that the network did not take. Done: [a change with both signatures](https://stellar.expert/explorer/testnet/tx/0f91a6ff24696b35b940c80997e728a84d336a0e99aa0c5121e41915e2e1318d) |
| The contract sends the dollars abroad, and the agent never holds them | [`burn`](contracts/policy-treasury/src/lib.rs#L854), through Circle's CCTP | Paid: [a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04) |
| It makes micropayments to x402 services, and even one cent counts against the same daily limit | [`__check_auth`](contracts/policy-treasury/src/lib.rs#L633) | Paid: [one cent to a service of the Stellar Foundation](https://stellar.expert/explorer/testnet/tx/0e07f77c4e9ccfc020f26006eb03ac5693cefb81d1c1663607ea385d1a8e470c) |
| If the owner's transfer to another network is cut halfway, trying again from the same browser does not send it twice | [`trip.ts`](agent/src/treasury/trip.ts) | [Cut at every step](agent/src/treasury/trip.test.ts), with a simulated network, in `npm test` |
| Thousands of random orders from the agent break no rule of the treasury | The whole treasury contract | [`thousands_of_random_orders_never_break_a_promise`](contracts/policy-treasury/src/test.rs#L978) |
| Every refusal of the treasury contract is named in its tests, and nobody can replace its code | No upgrade function | [A test that reads the contract](agent/src/treasury/architecture.test.ts) |

**What is still missing, by the four questions of this event:**

| | |
|---|---|
| **Working product** | An audit and mainnet. An email that signs has been tried [only once with a real mailbox](https://stellar.expert/explorer/testnet/tx/9c4376f6d9c83f6b3f4a71d64165c1cc9e95ff6fd8c80f708c163ed2a742b64b) |
| **Innovation** | No real supplier has signed a bill yet: the person who used that mailbox is close to us |
| **Market fit** | Nobody has paid for it or moved real money with it |
| **Code quality** | [We start the testnet runs by hand](.github/workflows/testnet.yml). The code of our [first module](docs/bridge.md) is still here, apart |

## Who it is for

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves 5 million dollars a year and the other 360,000, by their own figures: that is movement, not idle money. Who they are and what they signed stays private. Being willing is not buying: neither has paid for Starly. We also build [Truway](https://truway.xyz), and more than 40 organizations have talked with us about controlling their spending.

- **They want the agent and do not trust it.** Of 300 finance leaders in the UK and Spain, [91 % expect AI agents to raise profits, and in the UK only 3 % trust AI without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). In May 2026 [a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) made an agent send away tokens worth 150,000 to 200,000 dollars.
- **They want to know who they pay before the money moves.** Of 150 finance executives of large companies in the United States, [81 % are likely to add or improve automatic checks of new suppliers within a year](https://www.pymnts.com/cybersecurity/fraud-prevention/2026/what-fraud-data-says-about-where-payment-security-is-headed/). People there reported losing [3,046 million dollars](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf) to false payment orders by email in 2025.
- **Meanwhile the money waits.** An ordinary checking account in the United States pays [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps).

> **Price on mainnet**, that no customer has paid yet: **30 dollars** a month for a company that pays up to 25,000 a month, and **200** above that. 0 % of the payments and 0 % of the yield, because a share would reward taking more risk. Trying it is free. For developers the price is not set yet.

| In a month | Starly | [Request Finance](https://www.requestfinance.com/pricing) | [OneSafe](https://www.onesafe.io/blog/request-finance-pricing) |
|---|---|---|---|
| Paying 25,000 in digital dollars | 30 | 50, or 42 billed yearly | 29 |
| Paying 417,000, 5 million a year | 200 | 600, or 500 | 29 |
| Idle dollars earn | Yes | Announced, not ready | We did not find it |
| The limits hold if our software fails | Yes, in the contract | We did not find it | We did not find it |

Both are live and send money to banks, which we do not. If a company only wants to send dollars, OneSafe is cheaper.

With the rates of Blend's USDC pool in December, 1.2 % one day and 6.0 % the next, those 30 dollars are covered when [5,969 to 29,150 dollars are waiting](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn). With less, the yield alone does not pay for Starly. Lending can lose money and nobody insures it.

**The size of it**, if every customer were a small team or every one moved 5 million: TAM, 427 or 108 million dollars a year. SAM, 18 or 4.6 million. SOM, 54,000, from a first goal of 150 small teams. **The evidence against us:** [43 % of those finance leaders want the last step of a payment to stay with a person](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains), and [one of 148 firms asked by the Cleveland Fed used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). [Sources, arithmetic, and when another product suits you better](docs/market.md).

## What is new

Agents with limits are not new on Stellar, and neither is asking for a signature before paying. We did not invent either one. In this event the closest project, by its own description, is [Melo](https://github.com/amdonatusprince/melo-ai-treasury-on-stellar), which is ahead of us with a budget for each supplier. [Who did each part first, and where they are ahead of us](docs/prior-art.md).

A limit only answers how much. **It cannot know if a bill is false, and neither can an AI, because a false bill reads just as well.** The supplier knows what they sent. So here the bill itself carries their signature, a contract checks it, and the money of that bill can earn until the day it is paid. We did not find the two together, last searched on 31 December 2026: that is a search, not a proof. The closest contracts:

| | What an agent pays | Who has to sign |
|---|---|---|
| [Beaver402](https://github.com/emirykl/Beaver402), on mainnet | Purchases from a paid service, on Stellar | The seller |
| [QuoteLock](https://github.com/dcityuknow/quotelock), in this event | Purchases from a paid service, on Stellar | The seller, or the owner when the seller does not sign |
| [Pakta](https://github.com/devmondoss/pakta), which also checks the order and the receipt | A company's bills, on Stellar | Its own checker, not the supplier |
| [CounterSign](https://github.com/OlsOls4/countersign), in this event | A company's invoices, on Stellar | The supplier, with a new key made for this |
| [Clear to Pay](https://github.com/joezzy-web3/ctp-stellar), in this event | One order at a time, with its money locked, on Stellar | The supplier, with their account on Stellar |
| **Starly, with the lock on** | A company's bills, on Stellar and four other networks | **The supplier**, from the account where they get paid |

The signature does not prove that the work was done, and a supplier who helps the thief can still sign false bills, up to the limits.

[The event's own list of ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) asks for an agent wallet with real limits, a yield router, and a treasury agent that crosses networks under a policy a person sets. Starly joins the three in one treasury. Its router uses only two places today, a Blend pool and a DeFindex vault, and Circle's CCTP is its only way across.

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

**The treasury** ([`contracts/policy-treasury`](contracts/policy-treasury/src/lib.rs)) checks every order of the agent. If one rule says no, nothing moves:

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

- **The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules, with no language model: the same numbers always give the same move.
- **Signed bills.** The company sends a link. The supplier signs the bill with a wallet (on Stellar, of those our page offers, only Varial and Hana can do it today), or on Stellar with only an email: a code opens an account that Privy keeps, and that account authorizes one exact payment. Our page never sees the key. Whoever gets into that mailbox could sign too, so a wallet is safer, and the money that arrives there can only go on to another Stellar account, not to a bank. It works for suppliers on Stellar, Base, Arbitrum, Arc and Avalanche, and not on Solana yet. With this lock on, the agent does not buy from x402 services either. [How an email signs](docs/thefts.md#how-an-email-signs-a-bill).
- **Two people.** Stellar itself asks the owner's account for two signatures, and the second person reads what changes inside the order they sign. With this on, pausing the agent takes two as well. With only two people, losing one key leaves the treasury without orders, so real money needs three, any two of them.
- **Why Stellar.** Yield, price, limits, signature and payment are checked by contracts on one network, in seconds. Other networks are only destinations.

[Architecture, and twelve decisions with what each one costs](docs/architecture.md).

## For developers

Each treasury is a project in [the console](https://jairoamayac.github.io/starly/#console): one key per app, with its own permissions, networks, limits and expiry date. The **contract** keeps the treasury's limits and nobody can skip them. The **API** checks each key's own limits, inside those.

- **[SDK](docs/developers.md#read-a-treasury-from-your-code)**, to read a treasury without a key, and **[HTTP API](docs/developers.md#run-the-http-api)**, next to your backend, with every route in [`openapi.json`](agent/openapi.json). There is [no server of ours](docs/adr/0007-keys-as-a-second-fence.md).
- **[MCP, for an AI](docs/developers.md#connect-an-ai).** A bill can carry hidden orders for it. A script that obeys everything it reads tried to send 400 dollars to a stranger, and the stranger got 0. A real model, Gemini Flash-Lite, [paid a bill](https://stellar.expert/explorer/testnet/tx/3ae717b4e87430d0296b6e92b80f99d8e0a305812b4161e98eea838aadf7cee1) and did not follow the hidden order in any of our three tries, though it warned the user only once. [The last one is saved](agent/artifacts/ai-e2e.json).

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator, and a purchase from the Stellar Foundation's own x402 service |
| **Simulated** | The money is test money, and its rates say nothing about mainnet. Suppliers and bills are examples. In our automatic tests, the supplier who signs with an email uses a stand-in for Privy. With a real mailbox it was done once, on the published page: the code arrived, a person close to us typed it, and [the agent paid their example bill](https://stellar.expert/explorer/testnet/tx/9c4376f6d9c83f6b3f4a71d64165c1cc9e95ff6fd8c80f708c163ed2a742b64b). In `npm run x402:e2e` the service that sells is ours, so that it can misbehave |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |

**Limits today.** Testnet only, and no audit. It does not send money to banks. A demo keeps its throwaway keys in your browser, and its agent works while the page is open or [your server or a clock](docs/always-on.md) runs it. The number on the first screen is for one period: when the daily limit starts again, it can all leave again, until the owner pauses the agent. One agent at a time, and up to 16 recipients in a treasury's whole life. The price of the dollar stops new moves, and does not protect money already lent out. [All of them](docs/limits.md).

**What is new code.** Everything was written during the hackathon, which opened on 14 December 2026: a first module for cash in and out (20 December, apart in its own `bridge` folders) and the treasury, agent, payments and app (28 December), which is what we present.

**Next, in this order.** An audit, mainnet with small amounts, two separate limits and a pause that one person can order alone, signed bills on Solana, and [a place for companies that do not want to lend](docs/limits.md).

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

[Every transaction](docs/transactions.md) comes from full runs on 28, 29 and 31 December 2026 with that exact code, except the two of the real AI, from 30 December, and [the bill signed with a real mailbox](docs/transactions.md#a-bill-signed-with-a-real-mailbox), from 1 January 2027, and `npm run proofs` asks each network about all of them. For example, [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md).

Starly is independent and is not endorsed by Stellar. It was called Upbeat until 30 December 2026, and the bills that suppliers sign still carry that name, because it is written in the contract that checks them.

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
