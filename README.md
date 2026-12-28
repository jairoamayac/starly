# Upbeat

[![License](https://img.shields.io/badge/License-Apache_2.0-585B62)](LICENSE)

**A treasury on Stellar that an agent can run and nobody can drain.**

The agent puts idle dollars to work and pays the bills, on Stellar and on five other networks. A Soroban contract holds the money and enforces the owner's limits. If the agent is wrong, tricked or stolen, the limits still hold.

> Stellar testnet. Not audited. Do not use it with real funds. Built for Stellar Hacks: Full Orbit; not submitted to any other hackathon.

**Check it without installing anything:** [the agent pays a supplier on Base](https://stellar.expert/explorer/testnet/tx/00ad40b6c2232325504b434e04506df1209e70cec3cf5ec76e6911a3b045cd04), [the contract refuses a wallet nobody approved](https://stellar.expert/explorer/testnet/tx/e1970fdde97febefac9c9ba408daa451cd1dc1f60f316653480c65a981ff335e), [the treasury buys from an x402 service](https://stellar.expert/explorer/testnet/tx/a386b806e2c9acf6694ceff5bf15bf0047b645a53d4b06686a08ab646d378dd7). Every step has its transaction [below](#contracts-and-transactions).

## The problem

A young company keeps months of runway in dollars and pays people in several countries. Two chores never end: making idle money earn, and paying each bill on the network the other person uses.

Software agents can do both, but only if someone hands them the keys. In May 2026 an attacker [tricked an agent with a hidden message](https://oecd.ai/en/incidents/2026-05-04-4a73) into sending away tokens worth 150,000 to 200,000 dollars. No contract was broken: the agent simply had the power to do it. Limits written in the agent's own code or prompt do not help once the agent is the one that fails.

The money at stake is growing: McKinsey and Artemis put stablecoin payments at about [390 billion dollars a year, 226 billion of them between businesses](https://www.mckinsey.com/featured-insights/week-in-charts/stablecoins-find-their-niche).

## What Upbeat gives you

- **Idle money works.** The agent moves it to the best rate among the places you allow.
- **Bills get paid.** You approve each recipient once. The agent pays them on Stellar, Base, Solana, Arc, Arbitrum or Avalanche, and brings back from the yield only what the bill needs.
- **The limits are not in the agent.** They are in the contract: who, how much at once, how much a day, what must stay ready, the highest fee, the lowest dollar price.
- **It explains itself.** Every move is public with its reason. When it cannot pay, it waits and says why.
- **You can always leave.** The owner can pause the agent, bring everything back and withdraw at any time.

It is for startups and remote teams that hold dollars and pay suppliers and contractors abroad.

## Business model

> **DRAFT, still to be validated with customers.** Nothing is charged today, and the contract has no fee.

| | Draft price | Why |
|---|---|---|
| **Monthly plan** | 49 dollars per company | The agent running all day, several users, statements for the accountant |
| **Fee per payment made by the agent** | 0.30 %, at most 5 dollars | We earn when a bill gets paid |
| **Yield** | 0 % | A share of the yield would reward taking more risk |

Example: a team that pays 20,000 dollars a month in ten bills would pay at most 99 dollars.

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
| Daily limit | One allowance shared by payments and yield. Bringing money back does not restore it |
| Ready money | A minimum always stays in the treasury |
| Highest fee | What Circle may keep from a payment |
| Dollar price | The agent stops if Reflector says a dollar is worth less than the owner's floor, or has no recent price |
| One bill, one payment | The same bill to the same recipient is refused the second time |

The contract cannot be upgraded, and has no function that lets the agent withdraw.

**Payments to other networks.** The contract itself burns the dollars through Circle's [CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers), so the agent never touches them. The recipient is read from the approved list, not from the order. Circle delivers on the other side and takes its fee from the amount. The owner can also send to those networks directly, with their own signature.

**Payments on Stellar, and x402.** The treasury is also a [contract account](https://developers.stellar.org/docs/build/guides/contract-accounts). When a service asks for money with [x402](https://developers.stellar.org/docs/build/agentic-payments/x402), the agent signs with the official client, unmodified, and the dollar contract asks the treasury if it agrees. It only agrees to one transfer, of its own dollar, to an approved account, inside the same limits. Most x402 buyers keep limits in the client, where a stolen key can skip them; here they are checked when the money moves.

**Dollars coming back.** Dollars sent from another network land in the treasury itself. The agent submits the arrival and the contract books it as a deposit, not as interest.

**The agent** ([`core.ts`](agent/src/treasury/core.ts), [`pay.ts`](agent/src/treasury/pay.ts)) follows fixed rules, with no language model: the same numbers always give the same move. The app and the terminal share this code.

**Why Stellar.** Yield, price, limits and the payment are checked by contracts on one network, in one place, and a transaction confirms in seconds. Other networks are only destinations.

## Moonshot

**Any company can hire an agent as its treasurer, without having to trust it.**

Today a contract limits one agent, one dollar and one owner. The same idea can become the standard account for software that handles money: the company signs a policy once, any agent from any provider can work inside it, and every order it gives is either within the policy or refused in public. Stellar holds the money and the rules, and the rest of the networks become places to pay.

The path, none of it built yet:

1. Several approvers for the owner's side, and passkeys instead of keys kept in a browser.
2. Fixed-term rates and other currencies, so payroll goes out in what each person uses.
3. The policy as an open standard, so that a wallet, an exchange or a bank can read what an agent is allowed to do.
4. An audit, a published match between code and contract, and mainnet with small limits.

## How to run

You need Node.js 22 or later. Nothing else: no wallet, no account, no API key.

```bash
git clone -b feat/policy-treasury https://github.com/truway-xyz/confluence.git
cd confluence/app && npm install && npm run dev     # http://localhost:5173
```

1. **Open a demo treasury.** In about half a minute your browser creates test accounts, deploys your own contract and deposits test dollars.
2. **Put it to work.** The agent compares rates and moves money to the best place allowed.
3. **Send → The agent pays.** Give it the bill. It brings back what is missing, pays on Base and you follow the trip.
4. **Pay a wallet you never approved.** This signs an order with the agent's key, as a thief would. The network rejects it and gives you the link.
5. **Approve someone** on Stellar or Solana, and pay them. Ask for more than the daily limit and the agent waits and says why.
6. **Activity** shows what moved, who signed it and why.

"See one already running" opens [this treasury](https://stellar.expert/explorer/testnet/contract/CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K) instead.

From a terminal, in `agent/` after `npm install`. Each one uses new testnet accounts and takes one to three minutes:

```bash
npm run pay:e2e         # pays on five networks, then tries to break each rule
npm run x402:e2e        # buys from a paid service through the public x402.org facilitator
npm run orbit:e2e       # pays on Arc, and brings dollars back from Arc
npm run treasury:e2e    # earns on Blend and DeFindex, pauses, withdraws
npm run treasury -- create && npm run treasury -- agent     # your own, reviewed once a minute
```

Tests: `cargo test` in `contracts/` (36 for the treasury, at least one per rule) and `npm test` in `agent/`. If you are an agent, start with [AGENTS.md](AGENTS.md).

## What is real and what is simulated

| | |
|---|---|
| **Real, on testnet** | The contract, every move and refusal, Circle's CCTP and each delivery, Blend and DeFindex, the Reflector price, the x402.org facilitator |
| **Simulated** | The money is test money. Suppliers and bills are examples. The x402 service that sells is ours and runs on your computer |
| **Only on testnet** | Blend's test dollar and Circle's test dollar are different tokens, so our [exchange](contracts/test-exchange) swaps them one to one inside the payment. On mainnet both are the same USDC and this step is off |
| **Rates** | Testnet rates say nothing about mainnet rates |

**Limits today**

- Not audited, one owner key, and demo keys live in your browser. They are throwaway test keys.
- In the app, the agent works while the page is open. In a terminal it runs all day.
- For payments on Stellar, the same bill is blocked for about one day. For other networks, forever.
- The dollar price stops new moves. It does not protect money that is already lent out, and Blend can only return what is not lent at that moment.
- BNB Chain is missing because CCTP does not carry USDC there.
- Next: publish the match between this code and the contract. Today you can check it yourself: `stellar contract build` gives the hash below (Rust 1.96, Stellar CLI 27.1).

**What is new.** Everything here was written during the hackathon, from 14 December 2026: a first module for cash in and out (20 December, now at `#bridge`, [docs](docs/bridge.md)) and the treasury, agent, payments and app (28 December). The treasury is what we present.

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

These come from the last full run, on 28 December 2026, with that exact code. The raw results are in [`agent/artifacts`](agent/artifacts).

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

**The treasury pays on Stellar and with x402** (treasury [`CDWUJFHBIEMVUMU73GDZ3TG7BA5X7633LQQLNPSYL6FULW6RTGS6YH2A`](https://stellar.expert/explorer/testnet/contract/CDWUJFHBIEMVUMU73GDZ3TG7BA5X7633LQQLNPSYL6FULW6RTGS6YH2A))

| Step | Transaction |
|---|---|
| The owner approves the service once | [d9a832f8…](https://stellar.expert/explorer/testnet/tx/d9a832f831741621a542778e1a01a54db337ab2d7f8b803cce5e32e381e74143) |
| The agent brings back 0.25, what the service costs | [ca990d94…](https://stellar.expert/explorer/testnet/tx/ca990d9403031c1032daba9e0f59225d9c8db22ccd0fc05544ced6585f770d46) |
| The treasury pays it through the public facilitator | [a386b806…](https://stellar.expert/explorer/testnet/tx/a386b806e2c9acf6694ceff5bf15bf0047b645a53d4b06686a08ab646d378dd7) |
| The agent pays a 5 dollar bill on Stellar | [77e9796c…](https://stellar.expert/explorer/testnet/tx/77e9796c2b5caaa3a36337e7e1c33f9a0ba8e61f9593aed882394d89a14f284e) |
| Refused: a service nobody approved, `PayeeNotApproved` | [bdca62b1…](https://stellar.expert/explorer/testnet/tx/bdca62b18d822d07f74a266d6f0e8c18735d1c17f671488849cb7ee28e94b6b4) |
| Refused: too much for one payment, `OverMaxPayment` | [16c4a068…](https://stellar.expert/explorer/testnet/tx/16c4a068e65a34d8b2deff55b0f6e9c5c0ef1151bb4acd5351ad0005b97d724f) |

**There and back** (treasury [`CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT`](https://stellar.expert/explorer/testnet/contract/CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT))

| Step | Transaction |
|---|---|
| The agent pays 10 on Arc | [3b226c39d5…](https://stellar.expert/explorer/testnet/tx/3b226c39d5445221c52b6e0d46a86ba4e733614f9f972d865f5db42dc2a0dfbb) |
| It arrives on Arc | [0xb6973aa9…](https://testnet.arcscan.app/tx/0xb6973aa99638ae315ce0aa7aba02aaa93c7affc57e131d34bc388eac5a5b884b) |
| The office sends 8 back | [0x4c1bd96d…](https://testnet.arcscan.app/tx/0x4c1bd96d938ef8411b962dce6ee7f04b5ba884b4b3051963ee72e2debc924bac) |
| The agent submits the arrival on Stellar | [b8a781fa1b…](https://stellar.expert/explorer/testnet/tx/b8a781fa1b98f2948529b1f52a2870823e09a37f4097ca8af6cb51c23ba7e0a4) |
| The treasury books it as a deposit | [24ab5990e5…](https://stellar.expert/explorer/testnet/tx/24ab5990e52fb02d12489e9ecea27bb57a1e79347e4bb1608511c3a6a7232cba) |

## Credits

The character and scenes are ours, modelled in code in [`app/src/treasury/world`](app/src/treasury/world). Logos of Stellar and of each network belong to their owners, are used unmodified only to name them, and are listed in [SOURCES.md](app/public/networks/SOURCES.md). Upbeat is independent and is not endorsed by any of them.

Built by [Truway](https://truway.xyz) on Stellar. Apache 2.0.
