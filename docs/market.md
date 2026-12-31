# Market: figures, arithmetic and limits

Checked on 28 and 29 December 2026. "Read" means we opened the source itself. Where we could not, it says so.

## The arithmetic

| | Calculation | Result |
|---|---|---|
| Payments in the TAM | 226,000,000,000 | 226,000,000,000 a year |
| Payments in the SAM: in USDC, on the six networks where Starly works | 226,000,000,000 × 20 % × 14,750,261,879 ÷ 69,176,677,267 | 9,637,812,000 a year |
| One small team | 23,800,000 a month × 12 ÷ 1,500 teams | 190,400 a year in payments |
| TAM, if every company moves 5 million and pays 200 a month | 226,000,000,000 ÷ 5,000,000 × 2,400 | 108,480,000 a year |
| TAM, if all are small teams that pay 30 a month | 226,000,000,000 ÷ 190,400 × 360 | 427,311,000 a year |
| SAM, the same two ways | 9,637,812,000 ÷ 5,000,000 × 2,400, and ÷ 190,400 × 360 | 4,626,000 and 18,223,000 a year |
| Of that, what corresponds to Stellar today | 45,200,000,000 × 472,807,872 ÷ 69,176,677,267, the same two ways | 148,000 and 584,000 a year |
| SOM | 150 small teams × 360 | 54,000 a year |

All of them measure what Starly would earn at our price, which no customer has paid yet: 30 dollars a month for a company that pays up to 25,000 a month, and 200 above that. Nobody publishes how many companies there are behind those payments, so we divide the payments by two sizes of company and show both results. They are two examples, not a lowest and a highest: a company that pays just above 25,000 a month also pays us 200, and would make the figure bigger, and one much larger than 5 million would make it smaller.

### What one team would gain

An invented team, with real rates: 60,000 dollars that wait and 10 payments abroad of 2,000 dollars each month.

| | Calculation | Result |
|---|---|---|
| The money that waits, at a bank | 60,000 × 0.07 % | 42 a year |
| The same, in Blend's USDC pool on Stellar | 60,000 × 1.235 % and × 6.031 % | 741 and 3,618 a year |
| 120 wires | 120 × 40 | 4,800 a year |
| 120 payments with Request Finance, 20,000 a month | 10 × 50 billed yearly, or 12 × 50 | 500 or 600 a year |
| 120 payments with Starly | 12 × 30 + 120 × 0.087 | 370 a year |

The yield has a limit that we have to say. If 150 teams put 60,000 each to work, that is 9 million, and the pool held 4.1 million on 29 December. More money makes the rate fall: it was 1.2 % on 24 December, with 14.5 million in the pool, and 6.0 % the day after, with 3.3. So the agent compares several places, and our price does not depend on the yield.

## The price, and why

We compared five ways to charge, for three sizes of company. Dollars a year:

| | A team that pays 190,400 | A company that pays 360,000 | A company that pays 5 million | What goes wrong |
|---|---|---|---|---|
| A flat fee of 30 a month | 360 | 360 | 360 | The largest pays the same as the smallest |
| 0.30 % of each payment, our first idea | 571 | 1,080 | 15,000 | Request Finance charges the largest 6,000 to 7,200, and others send digital dollars for a flat fee |
| 30 a month with 10,000 included, and 0.10 % above | 430 | 600 | 5,240 | Nobody knows the bill in advance, and we would earn more when the agent pays more |
| 10 cents for each signature, 20 payments a month | 24 | 24 | 24 | Companies make few and large payments. It fits a wallet, not a treasury |
| **30 a month up to 25,000 in payments a month, and 200 above** | 360 | 2,400 | 2,400 | It jumps at once. A company just above 25,000 feels it most |

What others charge, read on 29 December 2026:

| Product | Price |
|---|---|
| [Request Finance](https://www.requestfinance.com/pricing), bills and payroll in digital dollars, the closest | 50 a month for up to 25,000 in payments, 300 for up to 250,000, 600 for up to a million. Two months free if billed yearly. The API starts in the plan of 600. Its page announces "yield rewards" as something to come |
| OneSafe, accounts for companies in digital dollars | 29 and 99 a month, and sending USDC is free in both. In [its own comparison](https://www.onesafe.io/blog/request-finance-pricing), of 24 December |
| [Meow](https://www.meow.com/perspectives/request-to-spend-model-ai-agent-finance), a business account that an AI can use | We did not find its price. An AI prepares each payment, and a person approves it. A company can also let it pay alone, inside limits. As we read it, its platform keeps them |
| [Turnkey](https://www.turnkey.com/pricing), wallets for agents | 25 signatures a month free and then 10 cents each, or 99 a month and 5 cents each. Down to 0.15 cents for the largest |
| [Mercury](https://mercury.com/pricing), a bank account for startups | 0, 29.90 and 299 a month |
| [Safe](https://safe.global/pricing), shared accounts | 189 and 669 euros a month |
| [Rho](https://www.rho.co/help-center/treasury), cash that earns | 0.15 % to 0.60 % a year of what is invested |

So sending digital dollars is close to free, and we do not expect anybody to pay us a percentage for it. The price has to rest on what the first two do not offer, as far as we found: an agent inside limits that a contract enforces, idle money that earns, and an API from the first plan.

### Next to the two closest

| In a month | Starly | [Request Finance](https://www.requestfinance.com/pricing) | [OneSafe](https://www.onesafe.io/blog/request-finance-pricing) |
|---|---|---|---|
| Paying 25,000 in digital dollars | 30 | 50, or 42 billed yearly | 29 |
| Paying 417,000, 5 million a year | 200 | 600, or 500 | 29 |
| Your own apps and agents can pay, through an API | Included | From the plan of 600 | We did not find it |
| Idle dollars earn | Yes | Announced, not ready | We did not find it |
| The limits hold if our software fails | Yes, in the contract | We did not find it | We did not find it |

Both are live and send money to banks, which we do not. **If a company only wants to send dollars, OneSafe is cheaper. If it only wants yield on money that nobody will touch for months, [Mercury or USDY pay a steadier rate](#a-company-that-only-wants-its-idle-money-to-earn).** What it would pay us for is the money in between, that earns until the day of a bill, with an agent it does not have to trust.

And next to what a company does today:

| | Pays on its own | Idle money earns | If the agent's key is stolen |
|---|---|---|---|
| Bank account and a person | No | Rarely | There is no agent |
| Agent with its own funded account | Yes | If programmed | Everything in that account can go |
| Agent with an allowance | Yes | No, the money stays with you | Everything up to the allowance can go, to anyone |
| **Starly** | Yes, to people you approved, while the page is open or [your server](developers.md#run-the-http-api) runs. A free clock [can invest the idle part](always-on.md) | Yes | A stranger gets 0, and there is a ceiling for the rest |

### A company that only wants its idle money to earn

That is what the two companies that signed with our team are willing to use. It pays the same price, by what it pays in a month: 30 dollars if that is up to 25,000. Before it gains anything, the yield has to cover that price:

| Price | At 6.031 %, the rate of 25 December | At 1.235 %, the rate of the day before |
|---|---|---|
| 30 a month, 360 a year | 5,969 dollars waiting | 29,150 |
| 200 a month, 2,400 a year | 39,794 | 194,332 |

**With less than that waiting, Starly does not pay for itself with the yield alone.** We do not know yet how much money each of the two has waiting: 5 million and 360,000 is what they move in a year. We have to ask them before we charge anybody.

What else such a company can use:

| | What it pays | Who can use it | Who holds the money |
|---|---|---|---|
| [Mercury Treasury](https://mercury.com/treasury), read on 29 December 2026 | After its fee, from 250,000 dollars: 3.60 %, 3.85 % or 4.15 %, by where it is invested. More with larger balances | A company of the United States with more than 250,000 dollars in Mercury, located in one of 12 countries. Colombia and Venezuela are not among them | A broker. Not insured by the FDIC. SIPC covers up to 500,000 if the broker fails |
| [Coinbase Business](https://www.coinbase.com/business/treasury) | 3.60 %, in a search result. Its page did not let us in, so check it | We could not confirm the countries | Coinbase, which sets the rate |
| [USDY, from Ondo](https://docs.ondo.finance/general-access-products/usdy/at-a-glance), which is [on Stellar](https://stellar.org/press/ondo-finance-launches-usdy-on-stellar) too | [3.85 %](https://ondo.finance/usdy) on 29 December 2026, with no fee of its own | Not for the United States, Canada or Venezuela, among [others](https://docs.ondo.finance/ondo-stocks/eligibility). Colombia is on neither of its lists. On Stellar you ask its support team, from 5,000 dollars, and they review each request | An issuer in the British Virgin Islands, backed by Treasury bills and bank deposits |
| Blend or DeFindex, by hand | The same as Starly, without our price | Anybody who holds USDC on Stellar | The same contracts. Somebody of the company has to watch the rates and sign each move |
| Starly, with Blend's USDC pool | 1.2 % one day and 6.0 % the next, less our price | Anybody who holds USDC on Stellar | A contract. Nobody insures it, and lending can lose money |

So **a company of the United States with 250,000 dollars to spare is better off with the first one**: it pays a steadier rate and takes less risk. And **money that nobody will touch for months, outside the United States, is better off in USDY**, for the same two reasons, if Ondo accepts the company.

Starly is for the money in between: the dollars that will pay suppliers next week or next month. They earn until the day of the bill, an agent watches them and pays, and nobody has to trust it. USDY could be one more place inside the treasury. It is not today: on Stellar each entry and exit goes through a person, and an agent cannot wait for that to pay a bill.

### And for developers

Somebody who builds an app where agents pay is not a company with 20 bills a month. Its agents may make thousands of small payments, so a price by the month does not fit: ten payments of one dollar would cost 30. Building and testing is free, with all the keys they need. With real money they would pay for each payment, and nothing else. **We have not set that price.** What others charged on their own pages on 29 December 2026:

| Product | Free | After that |
|---|---|---|
| [Crossmint](https://crossmint.com/pricing), wallets and purchases for agents | 5,000 wallets and 1,000 purchases a month | 1 cent for each wallet and 5 cents for each purchase |
| [Privy](https://www.privy.io/pricing), wallets inside an app | Up to 499 users a month | 299 a month up to 2,499 users, and 499 up to 9,999 |
| [Turnkey](https://www.turnkey.com/pricing), wallets for agents | 25 signatures a month | 10 cents for each signature, or 99 a month and 5 cents each |

There is a hole to close first. A company with ten large bills could take the price for developers and pay cents instead of 30 dollars. The contract already has a limit for each payment, so that price can be only for treasuries where the limit is small.

**What we do not know.** If anybody pays it. The first company that pays 30 dollars will say more than this table.

## Where each figure comes from

| Figure | Source | Read? | Limits |
|---|---|---|---|
| 226 billion a year between companies, up 733 % | [McKinsey and Artemis](https://www.mckinsey.com/industries/financial-services/our-insights/stablecoins-in-payments-what-the-raw-transaction-numbers-miss) | No: the page did not open for us. We read it in [PaymentsJournal](https://www.paymentsjournal.com/stablecoins-expand-in-payments-yet-most-activity-remains-internal/), which cites it | It is an estimate for 2025, and other studies measure it in other ways. Artemis estimated only [36 billion a year](https://www.theblock.co/post/356231/b2b-stablecoin-payments-surge-to-36-billion-annual-pace-survey-finds) in May 2025, with a narrower sample. With that one, every TAM, SAM and Stellar figure above would be six times smaller |
| About 80 % moves in USDT | [Artemis, May 2025](https://about.artemis.ai/resources/what-are-stablecoins-used-for) | Yes | A sample of 20 payment firms, early 2025. The remaining 20 % is not all USDC, so our SAM may be high for that sample. Other reports give USDC a bigger share |
| 473 million USDC on Stellar, 14,750 million on the six networks where Starly pays, and 69,177 million in total. On Stellar there were 332 million a month before | [DefiLlama](https://defillama.com/stablecoin/usd-coin), from its public API on 29 December 2026 | Yes | It says where dollars are, not where they are paid. Using it as a share of payments is our assumption. The six are Stellar, Base, Solana, Arc, Arbitrum and Avalanche |
| 23.8 million in January 2026, in 4,034 payments | [Request Finance](https://www.request.finance/post/request-finance-in-numbers-january-2026) | No: the site refuses automated reading. From the text a search engine shows | Published by the company itself |
| More than 1,500 finance teams | [Request Finance](https://request.finance/) | No, same reason | No date, and not all may be active. If fewer are, each one moves more than we assume |
| 1.5 % to accept digital dollars | [Stripe](https://stripe.com/pricing) | Yes | It is a fee for charging customers, not for paying suppliers. It shows what companies already pay, not an equal service |
| 1.2 % to 6.0 % in Blend's USDC pool v2.1 | [DefiLlama](https://defillama.com/yields/pool/08651fa6-6277-5b46-98ae-b71998b6ce69), from its public API on 28 December 2026 | Yes | Five days, all the history that page has, and 5.2 % on the last one. It changes every day, nobody guarantees it, and the pool held 4.1 million dollars |
| 40 dollars a wire | [Bankrate](https://www.bankrate.com/banking/wire-transfer-fees/), January 2026 | Yes | Our round number. It lists eleven banks in the United States, from 0 to 75 dollars for a wire to another country, and says it often costs 50 or more. The exchange rate the bank applies is not counted |
| 0.087 dollars for each delivery to Base | [Circle's public API](https://iris-api.circle.com/v2/burn/USDC/fees/27/6?forward=true), mainnet, 28 December 2026 | Yes | The highest of its three quotes, 86,757 millionths of a dollar. It changes with the network, and a payment that stays on Stellar does not pay it |

## The need

| Figure | Source | Read? | Limits |
|---|---|---|---|
| 91 % expect profits, 3 % trust AI without oversight, 51 % would let it use a surplus at night, 49 % ask for a record, 47 % for approvals | Embat, in [FF News](https://ffnews.com/news/ai-in-finance-embat-research-report-972c3114) and [ITBrief](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains) | Yes | 300 leaders in the UK and Spain. Embat sells treasury software. The two articles word the 3 % differently, and it refers to the UK |
| 43 % want the final step of a payment under human control, 55 % financing and investment decisions | The same study, in [ITBrief](https://itbrief.co.uk/story/finance-leaders-back-ai-profits-but-trust-gap-remains) | Yes | It counts against us: an agent that pays on its own is not what these leaders ask for first |
| 4 % of regular users give AI full autonomy, and 54 % approve every action | [Tipalti](https://tipalti.com/blog/state-of-ai-in-finance/), September 2026 | Yes | 370 regular users in the US, Canada and the UK. Tipalti sells payment software |
| 4.01 trillion dollars earn nothing | [FDIC data, in FRED](https://fred.stlouisfed.org/series/QBPBSTLKDPDOFFDPNIDP), third quarter of 2026 | Yes | Deposits without interest in offices in the United States, of 19.13 trillion in all: 21 %. Companies and people together, and part of it has to be there to pay this week |
| 0.07 % interest | [FDIC](https://www.fdic.gov/national-rates-and-rate-caps), 21 December 2026 | Yes | Average of interest checking accounts. Many business accounts pay nothing, and some pay much more |
| 64 % keep reserves in a current account | [CFOtech](https://cfotech.co.uk/story/uk-smes-leave-cash-in-current-accounts-survey-finds), May 2026 | Yes | 400 decision makers, UK only |
| 74 % faced email fraud | [Nacha](https://www.nacha.org/news/business-email-compromise-attempts-rose-sharply-2025-report-finds) on the AFP survey | Yes | Attempts, not only losses |
| 81 % are likely to add or improve automatic checks of new suppliers within 12 months, and 75 % the check of a bank account before each payment | PYMNTS Intelligence with Bottomline, in [PYMNTS](https://www.pymnts.com/cybersecurity/fraud-prevention/2026/what-fraud-data-says-about-where-payment-security-is-headed/), 22 October 2026 | Yes, the article | 150 treasury and finance executives in the United States, in companies that sell 100 million dollars or more a year, larger than ours. It is about knowing the supplier, and it does not ask about signed bills. Bottomline sells payment software |
| 3,046,598,558 dollars lost to business email compromise in 2025, in 24,768 complaints | [FBI, IC3 report](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf), pages of losses and of complaints by type | Yes | What victims reported. It covers bank transfers to a false account of any kind, not only false bills, and almost none of it with agents |
| 1 of 148 firms uses digital dollars | [Cleveland Fed](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins) | Yes | One region of the United States, asked in September 2025. It is the best evidence against us |
| 42 % already pay abroad with digital dollars, and 88 % think it likely within a year | Cybrid, in [Cointelegraph](https://cointelegraph.com/news/42-of-businesses-surveyed-use-stablecoins-for-cross-border-payments-cybrid-report), June 2026 | Yes, the article | 468 executives in technology, finance and online shops, in the US, Canada and the UK. Cybrid sells this infrastructure, and the sectors are the ones most likely to use it |
| 71 % in Latin America use them for payments between countries | [Fireblocks](https://www.fireblocks.com/report/state-of-stablecoins/), May 2025 | Yes | 295 people in total, all from banks and payment companies. It does not say how many were in the region, so we leave it out of the README |
| A business account on digital dollars went from 200 million dollars in payments in its first months to a pace of 1,700 million a year | Altitude, on Solana, in [The Block](https://www.theblock.co/news/deals/2026-04-29-solana-ventures-squads-funding-stablecoin-altitude-399386), April 2026, and in [Solana Compass](https://solanacompass.com/news/altitude-reaches-20b-in-annualized-stablecoin-transfer-volume-on-solana), September 2026 | Yes | Its own count, not audited, and the two figures do not measure the same. It shows that companies do pay this way, and also that a strong competitor is years ahead |
| Agents that buy on their own moved about 1.6 million dollars in 30 days, not the 24 million that was reported | [a16z crypto](https://a16zcrypto.com/posts/article/ai-agent-payments-honest-number), 2026 | Yes | After removing payments that wallets made to themselves. It counts against x402 as a business, so our customer is a company that pays suppliers, and x402 is an extra |
| Searches for "stablecoins" on Google fell from May to June 2026 | [The Block](https://www.theblock.co/news/ecosystems/2026-06-25-stablecoin-google-searches-down-54-supply-growth-stalls-after-2025-boom-405856) | Yes | From 98 to about 45, estimated before the month ended. Curiosity is not growing, so we do not use searches as a sign of demand |

## The research on people

- [Tom, Fox, Trepel and Poldrack, *Science*, 2007](https://pubmed.ncbi.nlm.nih.gov/17255512/). Read in full; the free copy we used is no longer online, so the link goes to the abstract, which does not carry these figures. 16 people, bets with small amounts. Median loss aversion 1.93, from 0.99 to 6.75: it varies a lot from one person to another.
- [Dietvorst, Simmons and Massey, *Management Science*, 2018](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/Dietvorst-Overcoming-Algorithm-Aversion.pdf). Read. 288 people forecasting school grades. 32 % used the model when they could not change it, 73 % and 76 % in the two versions that allowed limited changes.

What we did with them:

| What was measured | What we did with it |
|---|---|
| **Losing hurts about twice as much as winning pleases.** In a brain-imaging study people wanted a possible gain 1.93 times bigger than the possible loss, and the reward areas of the brain followed the same pattern ([Tom et al., *Science*, 2007](https://pubmed.ncbi.nlm.nih.gov/17255512/), 16 people) | The home screen shows what you cannot lose, not only what you earn: **the most that could leave if someone stole the agent's key right now**, and that a stranger would get 0 |
| **People accept an imperfect machine if they can adjust it, even a little.** 32 % chose to rely on a forecasting model they could not touch, and 76 % when they could correct it slightly ([Dietvorst et al., *Management Science*, 2018](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/Dietvorst-Overcoming-Algorithm-Aversion.pdf), 288 people) | Every limit is the owner's and can change at any moment. When a bill does not fit, the agent asks, and the owner can **pay that one personally** without loosening the rules |

Neither study is about companies, agents or payments. We use them to choose what to show first, not as proof of demand.

## What is still missing

More conversations with teams that hold digital dollars and pay abroad, and the first one that uses it with real money. No survey replaces them.

What we do have comes from Truway, our other product: conversations with more than 40 organizations. Two companies have signed with our team and are willing to use this agent to make the idle money of their own treasuries earn: one moves 5 million dollars a year and the other 360,000. The figures are what they told us, and they are what the companies move, not what sits idle. Who they are and what they signed stays private. Being willing is not buying: neither has paid for Starly, and no real money has moved yet. We are also in conversations with cattle ranchers and oil palm growers in Colombia and Venezuela, and none of them has signed. Others already sell this need on Stellar: [Bando](https://lumenloop.com/projects/bando), by its own description, puts the idle pesos of companies in Mexico into government debt. All this shows that we can reach organizations that care about controlling payments, and that two of them want this. Only real use will prove the demand.
