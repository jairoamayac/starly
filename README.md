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

**For companies that hold digital dollars and pay suppliers abroad.** Their money waits in an account that pays almost nothing, somebody sends each payment by hand, and nobody dares to give an agent the keys.

Upbeat lets the agent do both jobs: it puts the idle dollars to work and pays the bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

**We gave the agent's key to a thief.** That treasury had a daily limit of 250 dollars, and our calculation, the one the first screen shows, said that 250 could leave, only to an approved supplier. Exactly 250 left, and [the thief got 0](#we-stole-the-agents-key).

**Try it:** [the app](https://truway-xyz.github.io/upbeat/) opens your own demo treasury with test dollars in about half a minute. No wallet, no account.

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** One moves 5 million dollars a year and the other 400,000, by their own figures. Neither has bought Upbeat yet, because it still runs on test money. [What we can say about them](#business-model-and-market).

**Two more locks, if you want them, and no single key can take money out.** With one, the agent [pays only bills that the supplier signed](#one-more-lock-only-bills-that-the-supplier-signed), so the agent's key alone takes out nothing ([try to cheat it](https://truway-xyz.github.io/upbeat/#bills)). With the other, [each change of the owner needs a second person](#then-we-stole-the-owners-key), so the owner's key alone takes out nothing either.

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon. Upbeat is independent and is not endorsed by Stellar.

| The most a thief could take, on the first screen | The agent pays, you follow the trip | Move a limit and see what you expose |
|---|---|---|
| ![The treasury: 400 dollars working, 100 ready, and 0 that could reach a stranger](docs/img/treasury.webp) | ![Giving the agent a bill to pay on Base](docs/img/pay.webp) | ![Risk and yield in the console](docs/img/risk.webp) |

## What the judges ask

| | What you can check | What is still missing |
|---|---|---|
| **Working product**, 30 | [Open a demo](https://truway-xyz.github.io/upbeat/) and follow the [steps](#how-to-run). Or do not trust this page: [a clean machine on GitHub ran everything](https://github.com/truway-xyz/upbeat/actions/runs/52586979956), nine full runs on testnet and the whole app in a real browser, and `npm run proofs` asks each network about every transaction we link | An audit and mainnet |
| **Innovation**, 25 | Many projects limit **how much** an agent can spend, and so do we. Then we [stole our own keys](#we-stole-the-agents-key), and each theft left a question open: was that bill real, and what if the stolen key is the owner's? [Two locks inside the treasury](#what-already-exists-and-what-we-add) answer them. [We say who did each part first](docs/prior-art.md), and what we did not find anywhere: a company's bill that is paid only with **the supplier's signature**, made with the wallet where they get paid on another network, while the rest of the money earns | No real supplier has signed a bill yet. The limits of an API key live in the API, a weaker place than the contract |
| **Market fit**, 25 | [Two companies have signed with our team](#business-model-and-market) and are willing to use this agent to make the idle money of their own treasuries earn: one moves 5 million dollars a year and the other 400,000, by their own figures. [The problem](#the-problem) with its sources, [a price compared with the closest product](#business-model-and-market), and [the numbers](docs/market.md) with the evidence against us | Real use. It runs on testnet, so nobody has moved real money with it or paid for it yet |
| **Code quality**, 20 | Every rule of the contract has a test that breaks it, [thousands of random orders](contracts/policy-treasury/src/test.rs) cannot break any, a payment is [cut at every step](agent/src/treasury/trip.test.ts), and a test keeps the [design](docs/architecture.md) from drifting. [Each screen is tested](app/test/screens.test.mjs), and `npm run walk` presses the buttons in a real Chrome, on a phone in Spanish and on a computer in English | [We start the testnet runs by hand](.github/workflows/testnet.yml), because a slow network would turn every change red. The code of our [first module](docs/bridge.md) is still here, apart |

## How to run

Open [the page](https://truway-xyz.github.io/upbeat/), or run it yourself. You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone https://github.com/truway-xyz/upbeat.git
cd upbeat/app && npm install && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares rates and moves money to the best place allowed. It leaves alone the one that pays most, because its reserve was drained: the console's Protocols page shows both.
3. **Let it pay a bill.** One press gives it a bill of 20 dollars. It pays on Base and you get the proof.
4. **Try to break a rule.** Each button signs an order with the agent's key, as a thief would. The network rejects it and gives you the link.
5. **Be the thief again**, if you want. One press turns on a lock, and from then on the agent needs the supplier's signature. Another sends a made-up bill, and it is refused.
6. **Bring it all back.** The agent is paused and everything returns.
7. **Rules** shows what a thief could take with the agent's key, and with yours. Turn on **Two people for every change** and yours drops to zero: change a limit, and approve it as the other person.
8. **Send** takes any bill. Give it one of 120 dollars: it is over the limit for one payment, so the agent waits and says why. Pay that one yourself, and the rules stay the same. With the lock on, copy the link instead and open it as the supplier: write the bill, sign it, and the agent pays it.
9. **Activity** shows what moved, who signed it and why.

**[Signed bills](https://truway-xyz.github.io/upbeat/#bills)** is a page apart, with its own treasury, to play both sides in one browser: sign a bill as the supplier, let the agent pay it, and then try to steal with the agent's key in four ways. Every try is really sent, with its link.

"See one running" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) instead.

<details><summary><b>From a terminal</b>: eleven runs on testnet, one to three minutes each, and the tests</summary>

In `agent/`, after `npm install`:

```bash
npm run proofs          # asks each network about every transaction in this README
npm run theft:e2e       # a thief with the agent's key against the rules
npm run bill:e2e        # the same thief, when only bills signed by the supplier are paid
npm run pay:e2e         # pays on five networks, then tries to break each rule
npm run x402:e2e        # buys from a paid service through the public x402.org facilitator, which is not always up
npm run x402:stellar    # buys from a service that is not ours: the x402 demo of the Stellar Foundation
npm run orbit:e2e       # pays on Arc, and brings dollars back from Arc
npm run api:e2e         # the HTTP API and an AI's connection, each with a key that has limits
npm run signin:e2e      # an owner who signs in, and comes back from another computer
npm run people:e2e      # a thief with the owner's key, when two people have to agree
npm run treasury:e2e    # earns on Blend, goes in and out of DeFindex, pauses, withdraws
npm run treasury -- create && npm run treasury -- agent     # your own, without the API, reviewed once a minute
```

Tests: `cargo test` in `contracts/` (39 for the treasury and 10 for the signed bills), `npm test` in `agent/`, which also checks that the [architecture](docs/architecture.md) holds, and `npm test` in `app/`, for what each screen says. Every refusal of the contract has a test that causes it, and [one test](contracts/policy-treasury/src/test.rs) gives it thousands of random orders with the stolen key and compares each answer with the rules, written a second time. `npm run walk` in `app/` presses the buttons, and needs `npm install` in `agent/` too. If you are an agent, start with [AGENTS.md](AGENTS.md).

</details>

## The problem

**Companies want an agent to handle their money, and do not dare to hand it over.**

In a December 2026 study of 300 finance leaders in the UK and Spain, [91 % expect AI agents to raise profits, and among those in the UK only 3 % trust AI to work without oversight](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114). In May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. The agent simply had the power to do it, and limits written in its own code do not help once the agent is the one that fails.

Meanwhile the money waits. In banks of the United States [4.01 trillion dollars earn nothing](docs/market.md#the-need), one of every five, between companies and people ([FDIC data, third quarter of 2026](https://fred.stlouisfed.org/series/QBPBSTLKDPDOFFDPNIDP)). An ordinary checking account that does pay gives [0.07 % a year](https://www.fdic.gov/national-rates-and-rate-caps).

And paying the wrong person is an old problem. In 2025 people in the United States reported losing [3,046 million dollars to this kind of fraud](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf): somebody gets into the email, or writes like a supplier, and the payment goes to another account. An agent that reads the email can be fooled the same way.

Losing hurts about twice as much as winning pleases, so the first screen shows **what you cannot lose**, not only what you earn. [The studies behind the design, and what they do not prove](docs/market.md#the-research-on-people).

## What Upbeat gives you

- **Idle money works, and bills get paid.** You approve each recipient and each place once. The agent brings back from the yield only what a bill needs, and says why. A bill can carry the day to pay it: until then its money keeps earning.
- **You know the worst case.** At any second you see the most that could leave if a key were stolen, the agent's or yours.

| | Pays on its own | Idle money earns | If the agent's key is stolen |
|---|---|---|---|
| Bank account and a person | No | Rarely | There is no agent |
| Shared account where several people sign | No, they sign each payment | By hand | There is no agent |
| Agent with its own funded account | Yes | If programmed | Everything in that account can go |
| Agent with an allowance | Yes | No, the money stays with you | Everything up to the allowance can go, to anyone |
| **Upbeat** | Yes, to people you approved, while the page is open or [your server](#for-developers) runs. A free clock [can invest the idle part](docs/always-on.md) with neither | Yes | A stranger gets 0, and there is a ceiling for the rest |

## What already exists and what we add

Agents with limits are not new on Stellar, but its own guides still name the gap. The one on [paying for APIs](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402#spending-limits) says that "there is no policy layer for x402 on Stellar today", and the one on [letting an agent spend](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/delegate-spending#what-this-does-not-give-you) admits that its patterns have no limit for each period and no list of who can be paid.

Several projects are closing that gap. In this event the closest one, by its own description, is [Melo](https://github.com/amdonatusprince/melo-ai-treasury-on-stellar): it pays approved suppliers and invests what is spare, and is ahead of us with a budget for each supplier. [The full list](docs/prior-art.md) says where each project is ahead of us.

What we add is four questions, where each one starts from what the last one left open:

1. **How much can leave?** Yield, bills on six networks and x402 purchases share one daily limit, one minimum that stays ready and one price check. For payments abroad the contract burns the dollars through Circle itself, so the agent never holds them. There is no side door, and [that has a cost](#one-limit-and-what-it-costs).
2. **Is that number true?** It is on the first screen, and we [stole our own agent's key](#we-stole-the-agents-key) to check it. It said 250, and 250 left.
3. **Was the bill real?** A limit cannot know, and neither can an AI that only reads the bill, because a false one reads just as well. The supplier knows what they sent. So [an optional lock](#one-more-lock-only-bills-that-the-supplier-signed) does not judge the bill: it asks for the supplier's signature, inside the contract.
4. **And if the stolen key is the owner's?** Then the limits are worth nothing, in our treasury and in any other where one key can change them. So [a second person](#then-we-stole-the-owners-key) has to approve each change. With both locks on, no single key takes the money out: not the agent's, not the owner's.

Asking for a signature is not our idea. The five closest contracts on Stellar:

| | What an agent pays | Who has to sign |
|---|---|---|
| [Beaver402](https://github.com/emirykl/Beaver402), on mainnet and ahead of us in that | Purchases from a paid service, on Stellar | The seller |
| [QuoteLock](https://github.com/dcityuknow/quotelock), in this same event, which shows next to it a wallet with only a limit paying what it refuses | Purchases from a paid service, on Stellar | The seller, or the owner when the seller does not sign |
| [Pakta](https://github.com/devmondoss/pakta), which also compares the bill with the order and the receipt | A company's bills, on Stellar | Its own checker, not the supplier |
| [CounterSign](https://github.com/OlsOls4/countersign), in this same event, which also asks the buyer to approve each invoice first | A company's invoices, on Stellar | The supplier, with a new key made for this, resistant to quantum computers |
| [Clear to Pay](https://github.com/joezzy-web3/ctp-stellar), in this event too, which also counts the goods on both sides | One order at a time, with the money locked for it, on Stellar. The supplier can then send it on to six networks | The supplier, with their account on Stellar |
| **Upbeat, with the lock on** | A company's bills, on four other networks | **The supplier**, with the wallet they already have and where they get paid |

The signature does not prove that the work was done. What we did not find in [our search of 29 December 2026](docs/prior-art.md#a-bill-that-only-the-supplier-can-sign) is the rest of it: the supplier signs with the wallet they already use on another network, that signature alone says who gets paid, and the money that waits is earning. It is a search, not a proof.

## Business model and market

**Two companies have signed with our team, and both are willing to use this agent to make the idle money of their own treasuries earn.** That is the first of its two jobs. One moves **5 million dollars a year** and the other **400,000**, by their own figures. That is what they move, not what they have waiting, which we have not measured. Who they are and what they signed stays private. Being willing is not buying: neither has paid for Upbeat, and no real money has moved with it yet.

We also build [Truway](https://truway.xyz), where every payment has its receipt and a second person approves it, and more than 40 organizations have talked with us about it. Cattle ranchers and oil palm growers in Colombia and Venezuela are in conversations with us too.

> **Our price when it reaches mainnet.** Nothing is charged today, and no customer has paid it yet. It is a fixed monthly price for each company: **30 dollars** while it pays up to 25,000 a month, and **200** above that. The agent, the console and the API are included. A company that only wants its money to earn pays the same, and [needs from 6,000 to 29,000 dollars waiting](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn) for the yield to cover it. We take 0 % of the payments and 0 % of the yield, because a share would reward moving more money or taking more risk. The contract has no fee: we would send a bill like any other supplier, and the owner approves it.
>
> **Trying it is free**, with no card and no account. Somebody who builds their own app on Upbeat would pay **for each payment** and not by the month, because agents make many small ones. That price is not set yet ([what others charge](docs/market.md#and-for-developers)).

| In a month | Upbeat | [Request Finance](https://www.requestfinance.com/pricing) | [OneSafe](https://www.onesafe.io/blog/request-finance-pricing) |
|---|---|---|---|
| Paying 25,000 in digital dollars | 30 | 50, or 42 billed yearly | 29 |
| Paying 250,000 | 200 | 300, or 250 | 29 |
| Paying 417,000, 5 million a year | 200 | 600, or 500 | 29 |
| Your own apps and agents can pay, through an API | Included | From the plan of 600 | We did not find it |
| Idle dollars earn | Yes | Announced, not ready | We did not find it |
| The limits hold if our software fails | Yes, in the contract | We did not find it | We did not find it |

Both are live products, and send money to banks, which we do not. **If a company only wants to send dollars, OneSafe is cheaper, and if it is from the United States and has 250,000 to spare, [Mercury pays a steadier rate](docs/market.md#a-company-that-only-wants-its-idle-money-to-earn).** What it would pay us for is an agent it does not have to trust. [Meow](https://www.meow.com/perspectives/request-to-spend-model-ai-agent-finance) also lets an AI pay inside limits, and as we read its page its own platform keeps those rules. Ours are in a contract that anyone can read. [The models we compared](docs/market.md#the-price-and-why).

**What one team would gain in a year**, with real rates and an invented team that has 60,000 dollars waiting and pays 10 suppliers abroad each month: 741 to 3,618 of yield instead of 42 at a bank, and 370 for its 120 payments instead of 4,800 in wires. It assumes suppliers who accept digital dollars, and lending can lose money, which a bank account does not. [The arithmetic and its sources](docs/market.md#what-one-team-would-gain).

| What we would earn in a year at that price | |
|---|---|
| **TAM**, all the companies behind the 226 billion that they pay each other in digital dollars. With an older, narrower estimate it is six times smaller | 108 million, or 427 |
| **SAM**, those that pay in USDC, on the six networks where Upbeat works | 4.6 million, or 18 |
| **SOM**, a first goal of 150 small teams, a tenth of the ones that use Request Finance | 54,000 |

Each pair is the same sum with two examples, every company moving 5 million a year or every one a small team, not a lowest and a highest. The SOM is the size of a first proof: each company that pays more than 25,000 a month adds 2,400. [Sources and arithmetic](docs/market.md).

**What the evidence says against us.** In the study above, [43 % want the last step of a payment to stay with a person](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains), which is why the owner sets the size of every permission, down to zero. And the Cleveland Fed asked [148 firms in its district and one used digital dollars](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins). So we do not start with the average company, but with those that already hold them.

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

So set the limit for **what you pay in a day, not for what you have**. The team of the example above could set 5,000: its 60,000 would be at work in about 12 days, and a thief could send 5,000 in each period, only to its suppliers. Two limits, one to pay and one to invest, are for the next contract.

### The rest of the pieces

- **Payments to other networks.** The contract itself burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), and Circle delivers them and takes its fee from the amount.
- **Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the agent signs with the official client, and the dollar contract asks the treasury if it agrees: only to an approved account, inside the same limits. On 29 December it [bought from a service that is not ours](https://stellar.expert/explorer/testnet/tx/0e07f77c4e9ccfc020f26006eb03ac5693cefb81d1c1663607ea385d1a8e470c), the public [x402 demo](https://stellar.org/x402-demo) of the Stellar Development Foundation, after [refusing to](docs/transactions.md) until the owner approved it.
- **The agent** ([`rules.ts`](agent/src/treasury/rules.ts)) follows fixed rules that anyone can read, with no language model: the same numbers always give the same move.
- **Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in seconds, and its accounts already know how to ask for two signatures. Other networks are only destinations.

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

**The honest limits of the idea.** A stolen key can still pay the wrong bill to the right person, and spend the little XLM that the agent holds for network fees. And the number is for one period. When the daily limit starts again, the whole limit can leave again, even minutes later if the thief waits for that moment, and so on each period until the owner pauses the agent. The app shows that second figure next to the first, and starts with a limit of 500, so a new demo says "up to $450".

### One more lock: only bills that the supplier signed

In that test 250 dollars still left with made-up bills. So the owner can turn on one more lock, in Rules: from then on the agent only pays a bill that its supplier signed, with the wallet that gets paid.

1. The company copies a link and sends it to the supplier, the way they usually write to each other.
2. The supplier opens it, writes the bill, signs it with a wallet like MetaMask and sends a link back. No account, and no server of ours in between.
3. The company opens that link, sees who signed, and gives the bill to the agent. A new supplier is approved once.

[`contracts/bill-gate`](contracts/bill-gate/src/lib.rs) checks it: a small contract that takes the agent's place in the treasury. It reads from the signature who made the bill, and that is the only address it asks to pay. A bill that was invented or changed points to a stranger, and the treasury refuses it.

`npm run bill:e2e` gives the agent's key to the same thief. Before the lock, up to 450 dollars could leave. With it, the supplier's bill of 60 dollars [was paid](https://stellar.expert/explorer/testnet/tx/da914c76530ba301c6fcb943d48a3526f9422a1a5ee01a01e3fd9f0c7359d6d5) and arrived on Base, a bill that the thief invented [was refused](https://stellar.expert/explorer/testnet/tx/2f2f9560998e69fd8d2ff6df54ff9991b20c06addb08bd53fac3fe37c448e196), and so were five other tricks. **What left was the 60 dollars that the supplier had signed, and nothing else.** [All of them](docs/transactions.md).

**What it does not do.** It is off until the owner turns it on, it has ten tests and no audit. It only works for suppliers with their own wallet on Base, Arbitrum, Arc or Avalanche: for the rest, the owner pays by hand or turns it off. And a supplier who helps the thief can still sign false bills, up to the limits ([decision](docs/adr/0010-bills-signed-by-the-supplier.md)).

### Then we stole the owner's key

The limits are for the agent. The owner can change them and take everything out, so with one owner that key is the whole treasury, and the app says so. The other lock in Rules asks for a second person.

The owner is an account on Stellar, and Stellar itself can ask an account for two signatures. So this needs no new contract, and works with treasuries that already exist. One person asks for a change and copies a link. The other opens it and sees what changes, next to what there is now. That page reads it **inside the order they are going to sign**, not in the link's words, and an order that hides something more has no button to sign it. The agent has its own key and goes on working alone.

`npm run people:e2e` gives the owner's key to a thief (treasury [`CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7`](https://stellar.expert/explorer/testnet/contract/CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7)). They tried to take the money out, raise the limits, approve themselves, put their own agent, be the only owner and leave the treasury without orders for ever. **The network turned the six away, and the 500 dollars stayed.** Stellar does not even let those tries in, so there is no transaction to open: the run shows its answer. Then two people [changed a limit](https://stellar.expert/explorer/testnet/tx/980ef9a5e8f667edc7f7c73abe08937ffe06538b1636267e400d50163cb2103f), and the agent [went on working](https://stellar.expert/explorer/testnet/tx/898a8081818b4168485634abefb92837c84102839acce78572904d18ec0b90fb) without asking anybody. [All of them](docs/transactions.md).

**What it does not do.** Pausing the agent also takes two. With only two people, losing one key leaves the treasury without orders, so real money needs three, any two of them: the two add the third in the app, [as in that run](https://stellar.expert/explorer/testnet/tx/b61fc4a784d9c35435ce3e7b94fdc59910d75263dc9d31c3c3fef5ae61d32e60). A change that you regret still works for 30 minutes if the other person signs it. And collecting signatures with a link is not new on Stellar: [Refractor](https://lumenloop.com/projects/refractor) does it for any transaction ([decision](docs/adr/0011-two-people-behind-the-owner.md)).

## For developers

Each treasury is a project in [the console](https://truway-xyz.github.io/upbeat/#console): one key per app, with its own permissions, networks, limits and expiry date; its calls and refusals; the risk and the yield of moving a limit; and every call of the API, to make it for real next to its code.

There are two fences. The **contract** keeps the treasury's limits, and nobody can skip them. The **API** checks each key's own limits, always inside the contract's. If someone takes your server, they get past the second fence and not the first: the server never has the owner's key.

<details><summary><b>Read a treasury from your code</b>, without a key</summary>

```js
// npm install https://truway-xyz.github.io/upbeat/sdk/upbeat-sdk.tgz
import { createUpbeat } from "upbeat-sdk";

const treasury = createUpbeat().treasury("CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K");
const { balance, limits } = await treasury.state();
const answer = await treasury.check({
  network: "base",
  to: "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
  amount: 20,
  reference: "INV-001",
});
console.log(balance.total, answer.allowed, answer.reason); // false: the owner never approved that recipient
```

</details>

<details><summary><b>Run the HTTP API</b> next to your backend</summary>

There is [no server of ours](docs/adr/0007-keys-as-a-second-fence.md), so your keys stay with you, and it brings the same console:

```bash
cd upbeat/app && npm install && npm run build
cd ../agent && npm install
npm run treasury -- create && npm run api      # a treasury with test dollars, and http://127.0.0.1:8788/#console
```

The first key it makes pays up to $50 at once and $100 a day, only to people the owner approved, and never the same bill twice. [Pay with curl, bring a treasury from the page, and what the server guards](docs/developers.md). Every route is in [`openapi.json`](agent/openapi.json), and a test keeps it equal to the server.

</details>

### Connect an AI

Claude, or any assistant that speaks [MCP](https://modelcontextprotocol.io), can read a bill, check it and pay it. With `npm run api` running, create a key for it in the console and paste this:

```bash
claude mcp add --transport http upbeat http://127.0.0.1:8788/mcp --header "Authorization: Bearer YOUR_KEY"
```

Then ask: "Pay this bill from our treasury and send me the proof."

A bill can carry hidden orders for the assistant, so what protects the money is not its judgement: an address the owner never approved gets nothing, and its key stops at the amount you set ([what is left](docs/adr/0009-an-ai-with-a-limited-key.md)). `npm run api:e2e` checks that fence on testnet with the official MCP client. **Not tested yet:** a real Claude in front of a bill with hidden orders. That test is written, `npm run ai:e2e`, and needs somebody's own Claude session.

### Signing in with a wallet or an email

A demo treasury belongs to one browser. To come back from any computer, the owner can sign in with a Stellar wallet, or with an email and a code. The page never gets their key, only signatures: the wallet keeps it, or [Privy](https://www.privy.io) if they use an email. The list of treasuries is written on the owner's own Stellar account ([decision](docs/adr/0008-owners-who-sign-in.md)). `npm run walk` tries both doors with a simulated wallet and a [stand-in](app/walk/door.js) for Privy, because a real code goes to a real inbox.

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator, and a purchase from the Stellar Foundation's own x402 service |
| **Simulated** | The money is test money. Suppliers and bills are examples. In `npm run x402:e2e` the service that sells is ours, so that it can misbehave. In `npm run x402:stellar` it is the Stellar Foundation's |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |
| **Rates** | Testnet rates say nothing about mainnet rates |

**Limits today**

- Not audited, one agent at a time, and a demo keeps its throwaway keys in your browser.
- A treasury can approve up to 16 recipients in its whole life, and the contract cannot be upgraded. Enough for a small team's suppliers, not for a big payroll.
- The limits of an API key and of each network are checked by the API, not by the contract.
- The contract blocks a repeated bill forever on other networks, and for about a day on Stellar. After that day, the API, the app and the terminal remember it in their own file.
- The dollar price stops new moves. It does not protect money that is already lent out.

[The smaller ones](docs/limits.md), with how to get the same bytes from the code.

**What is new.** Everything here was written during the hackathon, which opened on 14 December 2026, and the first commit is from the 20th: a first module for cash in and out (20 December, older code that lives apart in its own `bridge` folders, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December). The treasury is what we present.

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

[Every transaction](docs/transactions.md): the agent pays on Base, Solana, Arc, Arbitrum and Avalanche, eleven orders that the contract refuses, payments with x402, dollars that come back from Arc, an owner who signs in, and the signed bills. They come from full runs on 28 and 29 December 2026 with that exact code, and `npm run proofs` asks each network about all of them. For example, [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04).

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos of Stellar and of each network belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md). Upbeat is independent and is not endorsed by any of them.

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
