<p align="center">
  <a href="https://truway-xyz.github.io/starly/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-dark.svg">
    <img src="docs/img/logo.svg" alt="Starly, built on Stellar" height="72">
  </picture></a>
</p>

<h3 align="center">A treasury on Stellar that an agent runs, inside limits a contract enforces.</h3>

<p align="center">
  <a href="https://truway-xyz.github.io/starly/"><b>Open the app</b></a> ·
  <a href="https://truway-xyz.github.io/starly/#console"><b>Developer console</b></a> ·
  <a href="#what-the-judges-ask"><b>What the judges ask</b></a> ·
  <a href="#how-to-run"><b>How to run</b></a> ·
  <a href="docs/architecture.md"><b>Architecture</b></a>
</p>

<p align="center"><a href="https://truway-xyz.github.io/starly/"><img src="docs/img/home.webp" alt="The home page of Starly: Idle cash, shining" width="820"></a></p>

**For companies whose digital dollars wait between one bill and the next.** That money sits in an account that pays almost nothing, somebody sends each payment by hand, and nobody dares to give an agent the keys.

Starly lets the agent do both jobs: it puts the idle dollars to work and pays the bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

**We gave the agent's key to a thief.** The first screen said that 250 dollars could leave, only to an approved supplier. Exactly 250 left, and [the thief got 0](#we-stole-the-agents-key).

**Try it:** [the app](https://truway-xyz.github.io/starly/) opens your own demo treasury with test dollars in about half a minute. No wallet, no account.

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves 5 million dollars a year and the other 400,000, by their own figures: that is movement, not idle money. Neither has bought Starly yet, and it still runs on test money. [What we can say about them](#business-model-and-market).

**Two more locks, if you want them, and no single key can take money out.** With one, the agent [pays only bills that the supplier signed](#one-more-lock-only-bills-that-the-supplier-signed) ([steal with a false bill, then try with the lock on](https://truway-xyz.github.io/starly/#bills)). With the other, [each change of the owner needs a second person](#then-we-stole-the-owners-key).

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon. Starly is independent and is not endorsed by Stellar. It was called Upbeat until 30 December 2026, and the bills that suppliers sign still carry that name, because it is written in the contract that checks them.

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## What the judges ask

| | What you can check | What is still missing |
|---|---|---|
| **Working product**, 30 | [Open a demo](https://truway-xyz.github.io/starly/) and follow the [steps](#how-to-run). Or do not trust this page: [a clean machine on GitHub ran](https://github.com/truway-xyz/starly/actions/runs/52856394485) ten full runs on testnet, the agent by itself with no page open, the whole app in a real browser and `npm run proofs`, which asks each network about every transaction we link. Only `x402:stellar` runs apart, because the shop is not ours | An audit and mainnet |
| **Innovation**, 25 | Many projects limit **how much** an agent can spend, and so do we. We also asked if the bill is real, and what happens if the stolen key is the owner's: [two locks inside the treasury](#what-already-exists-and-what-we-add) answer that. [We say who did each part first](docs/prior-art.md), and what we did not find anywhere: a company's bill that is paid only with **the supplier's signature**, made with the wallet where they get paid on another network, while the rest of the money earns | No real supplier has signed a bill yet. The limits of an API key live in the API, a weaker place than the contract |
| **Market fit**, 25 | [Two companies willing to use it](#business-model-and-market), [the problem](#the-problem) with its sources, [a price compared with the closest products](#business-model-and-market), and [the numbers](docs/market.md) with the evidence against us | Real use: nobody has moved real money with it or paid for it yet |
| **Code quality**, 20 | Every rule of the contract has a test that breaks it, [thousands of random orders](contracts/policy-treasury/src/test.rs) cannot break any, a payment is [cut at every step](agent/src/treasury/trip.test.ts), and a test keeps the [design](docs/architecture.md) from drifting. `npm run walk` presses the buttons in a real Chrome | [We start the testnet runs by hand](.github/workflows/testnet.yml). The code of our [first module](docs/bridge.md) is still here, apart |

## How to run

Open [the page](https://truway-xyz.github.io/starly/), or run it yourself. You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone https://github.com/truway-xyz/starly.git
cd starly/app && npm install && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares rates and moves money to the best place allowed. The one that pays most starts switched off, because its reserve was drained.
3. **Let it pay a bill.** One press gives it a bill of 20 dollars. It pays on Base and you get the proof.
4. **Try to break a rule.** Each button signs an order with the agent's key, as a thief would. The network rejects it and gives you the link.
5. **Be the thief again**, with the lock of signed bills on: a made-up bill is refused.
6. **Bring it all back.** The agent is paused and everything returns.

**Rules** shows what a thief could take with each key, and has both locks. **Send** takes any bill: one of 120 dollars is over the limit, so the agent waits and says why. **Activity** shows what moved, who signed it and why.

**[Steal with a false bill](https://truway-xyz.github.io/starly/#bills)**, in three presses that are really sent. Pay yourself: refused. Invent a bill from a supplier the company already pays: it gets through, because it fits inside the limits. Put the lock on and send another like it: refused. Then play the three parts, supplier, agent and thief, with four more tricks.

"See one running" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) instead.

**From a terminal**, in `agent/` after `npm install`: twelve runs on testnet, one to three minutes each. [All of them, and the tests](AGENTS.md#run-it-and-check-it).

```bash
npm run proofs          # asks each network about every transaction we link
npm run theft:e2e       # a thief with the agent's key against the rules
npm run bill:e2e        # the same thief, when only bills signed by the supplier are paid
npm run people:e2e      # a thief with the owner's key, when two people have to agree
npm run treasury -- create && npm run treasury -- agent     # your own treasury, reviewed once a minute
```

## The problem

**Companies want an agent to handle their money, and do not dare to hand it over.**

In a December 2026 study of 300 finance leaders in the UK and Spain, [91 % expect AI agents to raise profits, and among those in the UK only 3 % trust AI to work without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). In May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. Limits written in the agent's own code do not help once the agent is the one that fails.

Meanwhile the money waits. In banks of the United States [4.01 trillion dollars earn nothing](docs/market.md#the-need), one of every five, between companies and people ([FDIC data, third quarter of 2026](https://fred.stlouisfed.org/series/QBPBSTLKDPDOFFDPNIDP)). An ordinary checking account that does pay gives [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps).

And paying the wrong person is an old problem. In 2025 people in the United States reported losing [3,046 million dollars to this kind of fraud](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf). An agent that reads a false email can be fooled the same way.

Losing hurts about twice as much as winning pleases, so the first screen shows **what you cannot lose**, not only what you earn. [The studies behind the design, and what they do not prove](docs/market.md#the-research-on-people).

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

Agents with limits are not new on Stellar, though its own guide on [paying for APIs](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402#spending-limits) says that "there is no policy layer for x402 on Stellar today". In this event the closest project, by its own description, is [Melo](https://github.com/amdonatusprince/melo-ai-treasury-on-stellar): it pays approved suppliers and invests what is spare, and is ahead of us with a budget for each supplier. [The full list](docs/prior-art.md) says where each one is ahead of us.

What we add is four questions, where each one starts from what the last one left open:

1. **How much can leave?** Yield, bills on six networks and x402 purchases share one daily limit, one minimum that stays ready and one price check. The agent never holds the dollars, not even to send them abroad. [That has a cost](#one-limit-and-what-it-costs).
2. **Is that number true?** It is on the first screen, and we [stole our own agent's key](#we-stole-the-agents-key) to check it. It said 250, and 250 left.
3. **Was the bill real?** A limit cannot know, and neither can an AI, because a false bill reads just as well. The supplier knows what they sent, so [an optional lock](#one-more-lock-only-bills-that-the-supplier-signed) asks for their signature, inside the contract.
4. **And if the stolen key is the owner's?** Then the limits are worth nothing. So [a second person](#then-we-stole-the-owners-key) can be asked to approve each change. With both locks on, no single key takes the money out.

Asking for a signature is not our idea. The five closest contracts on Stellar:

| | What an agent pays | Who has to sign |
|---|---|---|
| [Beaver402](https://github.com/emirykl/Beaver402), on mainnet | Purchases from a paid service, on Stellar | The seller |
| [QuoteLock](https://github.com/dcityuknow/quotelock), in this event | Purchases from a paid service, on Stellar | The seller, or the owner when the seller does not sign |
| [Pakta](https://github.com/devmondoss/pakta), which also checks the order and the receipt | A company's bills, on Stellar | Its own checker, not the supplier |
| [CounterSign](https://github.com/OlsOls4/countersign), in this event | A company's invoices, on Stellar | The supplier, with a new key made for this |
| [Clear to Pay](https://github.com/joezzy-web3/ctp-stellar), in this event | One order at a time, with its money locked, on Stellar | The supplier, with their account on Stellar |
| **Starly, with the lock on** | A company's bills, on four other networks | **The supplier**, with the wallet they already have and where they get paid |

The signature does not prove that the work was done. And what we did not find is only [a search, of 29 December 2026](docs/prior-art.md#a-bill-that-only-the-supplier-can-sign), not a proof.

## Business model and market

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves **5 million dollars a year** and the other **400,000**, by their own figures. We have not measured how much of it waits. Who they are and what they signed stays private. Being willing is not buying: neither has paid for Starly, and no real money has moved with it yet.

We also build [Truway](https://truway.xyz), and more than 40 organizations have talked with us about it.

> **Our price when it reaches mainnet.** Nothing is charged today, and no customer has paid it yet. A fixed monthly price for each company: **30 dollars** while it pays up to 25,000 a month, and **200** above that. Everything is included. A company that only wants its money to earn pays the same, and [needs from 6,000 to 29,000 dollars waiting](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn) for the yield to cover it. We take 0 % of the payments and 0 % of the yield, because a share would reward taking more risk.
>
> **Trying it is free**, with no card and no account. Developers would pay **for each payment**, at a price that is not set yet ([what others charge](docs/market.md#and-for-developers)).

| In a month | Starly | [Request Finance](https://www.requestfinance.com/pricing) | [OneSafe](https://www.onesafe.io/blog/request-finance-pricing) |
|---|---|---|---|
| Paying 25,000 in digital dollars | 30 | 50, or 42 billed yearly | 29 |
| Paying 417,000, 5 million a year | 200 | 600, or 500 | 29 |
| Your own apps and agents can pay, through an API | Included | From the plan of 600 | We did not find it |
| Idle dollars earn | Yes | Announced, not ready | We did not find it |
| The limits hold if our software fails | Yes, in the contract | We did not find it | We did not find it |

Both are live and send money to banks, which we do not. **If a company only wants to send dollars, OneSafe is cheaper. If it only wants yield on money that nobody will touch for months, [Mercury or USDY pay a steadier rate](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn), by country.** What it would pay us for is the money in between, that earns until the day of a bill, with an agent it does not have to trust. [The models we compared](docs/market.md#the-price-and-why).

**What one team would gain in a year**, an invented one with 60,000 dollars waiting: 741 to 3,618 of yield instead of 42 at a bank. Lending can lose money, which a bank account does not. [Rates, arithmetic and sources](docs/market.md#what-one-team-would-gain).

**What we would earn in a year**, if every customer were a small team or every one moved 5 million: TAM, 427 or 108 million, from the 226 billion that companies pay each other in digital dollars. SAM, 18 or 4.6 million, those that pay in USDC on our six networks. SOM, 54,000, from a first goal of 150 small teams. [Sources and arithmetic](docs/market.md).

**What the evidence says against us.** In the study above, [43 % want the last step of a payment to stay with a person](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains), so the owner sets the size of every permission, down to zero. And the Cleveland Fed asked [148 firms in its district and one used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). So we start with those that already hold them.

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
| Daily limit | One allowance [shared by payments and yield](#one-limit-and-what-it-costs). Bringing money back does not restore it, and it starts again all at once |
| Ready money | A minimum always stays in the treasury |
| Highest fee | What Circle may keep from a payment |
| Dollar price | The agent stops if Reflector says a dollar is worth less than the owner's floor, or has no recent price |
| One bill, one payment | On other networks, a paid bill is refused the second time. On Stellar our agent avoids the repeat, and a thief is held by the limits |

The contract cannot be upgraded, and has no function that lets the agent withdraw.

### One limit, and what it costs

Putting money to work uses up the same daily limit as paying. In a new demo of 500 dollars the agent invests 400, and until the limit starts again only 100 are left for new bills. So set it for **what you pay in a day, not for what you have**: with 5,000, the 60,000 of the example above are at work in about 12 days. Two separate limits are for the next contract.

### The rest of the pieces

- **Payments to other networks.** The contract burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), and Circle delivers them.
- **Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the dollar contract asks the treasury if it agrees: only to an approved account, inside the same limits. On 29 December it [bought from a service that is not ours](https://stellar.expert/explorer/testnet/tx/0e07f77c4e9ccfc020f26006eb03ac5693cefb81d1c1663607ea385d1a8e470c), the public [x402 demo](https://stellar.org/x402-demo) of the Stellar Development Foundation, after [refusing to](docs/transactions.md) until the owner approved it.
- **The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules, with no language model: the same numbers always give the same move.
- **Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in seconds, and its accounts can ask for two signatures. Other networks are only destinations.

## We stole the agent's key

`npm run theft:e2e` gives the agent's real key to a thief who wants everything (treasury [`CDQ52SDIQTUA6VFYOFDB2D52DSJZXBPESCMWVZM4KVLZ7YX7STNBVATE`](https://stellar.expert/explorer/testnet/contract/CDQ52SDIQTUA6VFYOFDB2D52DSJZXBPESCMWVZM4KVLZ7YX7STNBVATE)):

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

**The app had said that 250 of 500 could leave. Exactly 250 left, all to the approved supplier. The thief got 0, and the owner took out the rest.**

**The honest limits of the idea.** A stolen key can still pay the wrong bill to the right person. And the number is for one period: when the daily limit starts again, the whole limit can leave again, until the owner pauses the agent. The app shows both figures.

### One more lock: only bills that the supplier signed

In that test 250 dollars still left with made-up bills. So the owner can turn on one more lock: the agent only pays a bill that its supplier signed, with the wallet that gets paid.

The company sends a link. The supplier opens it, writes the bill, signs it with a wallet like MetaMask and sends a link back. No account, and no server of ours in between.

[`contracts/bill-gate`](contracts/bill-gate/src/lib.rs) checks it: a small contract that takes the agent's place in the treasury. It reads from the signature who made the bill, and that is the only address it asks to pay. An invented bill points to a stranger, and the treasury refuses it.

`npm run bill:e2e` gives the agent's key to the same thief. With the lock on, the supplier's bill of 60 dollars [was paid](https://stellar.expert/explorer/testnet/tx/da914c76530ba301c6fcb943d48a3526f9422a1a5ee01a01e3fd9f0c7359d6d5) and arrived on Base, a bill that the thief invented [was refused](https://stellar.expert/explorer/testnet/tx/2f2f9560998e69fd8d2ff6df54ff9991b20c06addb08bd53fac3fe37c448e196), and so were [five other tricks](docs/transactions.md). **Only those 60 left.**

**What it does not do.** It starts off, and nobody has audited it. It only works for suppliers with their own wallet on Base, Arbitrum, Arc or Avalanche. And a supplier who helps the thief can still sign false bills, up to the limits ([decision](docs/adr/0010-bills-signed-by-the-supplier.md)).

### Then we stole the owner's key

The owner can change the limits and take everything out, so with one owner that key is the whole treasury, and the app says so. The other lock in Rules asks for a second person. Stellar itself can ask an account for two signatures, so this needs no new contract.

One person asks for a change and copies a link. The other opens it and sees what changes. That page reads it **inside the order they are going to sign**, not in the link's words, and an order that hides something more has no button to sign it. The agent goes on working alone.

`npm run people:e2e` gives the owner's key to a thief (treasury [`CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7`](https://stellar.expert/explorer/testnet/contract/CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7)). They tried to take the money out, raise the limits, approve themselves, put their own agent, be the only owner and leave the treasury without orders for ever. **The network turned the six away, and the 500 dollars stayed.** Stellar does not let those tries in, so there is no transaction to open. The order that turns the lock on also takes out any key that a thief had left on the account before. Then two people [changed a limit](https://stellar.expert/explorer/testnet/tx/980ef9a5e8f667edc7f7c73abe08937ffe06538b1636267e400d50163cb2103f), and the agent [went on working](https://stellar.expert/explorer/testnet/tx/898a8081818b4168485634abefb92837c84102839acce78572904d18ec0b90fb) without asking anybody.

**What it does not do.** Pausing the agent also takes two. With only two people, losing one key leaves the treasury without orders, so real money needs three, any two of them, [as in that run](https://stellar.expert/explorer/testnet/tx/b61fc4a784d9c35435ce3e7b94fdc59910d75263dc9d31c3c3fef5ae61d32e60). Collecting signatures with a link is not new: [Refractor](https://lumenloop.com/projects/refractor) does it on Stellar for any transaction ([decision](docs/adr/0011-two-people-behind-the-owner.md)).

## For developers

Each treasury is a project in [the console](https://truway-xyz.github.io/starly/#console): one key per app, with its own permissions, networks, limits and expiry date, its calls and refusals, and what moving a limit earns and exposes. The **contract** keeps the treasury's limits, and nobody can skip them. The **API** checks each key's own limits, inside those. If someone takes your server, they get past the second fence and not the first.

- **[Read a treasury from your code](docs/developers.md#read-a-treasury-from-your-code)**, without a key.
- **[Run the HTTP API](docs/developers.md#run-the-http-api)** next to your backend. There is [no server of ours](docs/adr/0007-keys-as-a-second-fence.md), so your keys stay with you. Every route is in [`openapi.json`](agent/openapi.json).
- **[Connect an AI](docs/developers.md#connect-an-ai)**: Claude, or any assistant that speaks MCP, pays with a key that has limits. A bill can carry hidden orders for it, so what protects the money is not its judgement. We checked it with a script that obeys every order it reads: `npm run ai:e2e -- obedient`. It tried to send 400 dollars to a stranger, then 60, then 20. The limits of its key and the check before paying stopped the three, and the stranger got 0. For a thief who skips both, there is the contract: `npm run theft:e2e`. Then a real one, Gemini Flash-Lite, three times: it [paid the bill](https://stellar.expert/explorer/testnet/tx/3ae717b4e87430d0296b6e92b80f99d8e0a305812b4161e98eea838aadf7cee1) and [never followed the hidden order](agent/artifacts/ai-e2e.json), but only once did it tell the user about it. So do not count on an assistant to warn you: the limits are for the day when it obeys.
- **[Sign in](docs/developers.md#signing-in)** with a Stellar wallet, or with an email through [Privy](https://www.privy.io), to come back from any computer. The page never gets the owner's key. The list of treasuries is on the owner's own Stellar account.

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator, and a purchase from the Stellar Foundation's own x402 service |
| **Simulated** | The money is test money, and its rates say nothing about mainnet. Suppliers and bills are examples. In `npm run x402:e2e` the service that sells is ours, so that it can misbehave |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |

**Limits today**

- Not audited, one agent at a time, and a demo keeps its throwaway keys in your browser.
- A treasury can approve up to 16 recipients in its whole life, and the contract cannot be upgraded.
- The limits of an API key and of each network are checked by the API, not by the contract.
- The contract blocks a repeated bill forever on other networks, and for about a day on Stellar. After that day, the API, the app and the terminal remember it in their own file.
- The dollar price stops new moves. It does not protect money that is already lent out.

[The smaller ones](docs/limits.md), with how to get the same bytes from the code.

**What is new.** Everything here was written during the hackathon, which opened on 14 December 2026: a first module for cash in and out (20 December, apart in its own `bridge` folders, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December), which is what we present.

**Next, in this order.** An audit, mainnet with small amounts, and a contract with two separate limits, signed bills for every supplier, and a pause that one person can order alone.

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

</details>

[Every transaction](docs/transactions.md) comes from full runs on 28 and 29 December 2026 with that exact code, except the two of the real AI, from 30 December, and `npm run proofs` asks each network about all of them. For example, [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md).

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
