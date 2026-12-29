# Market: figures, arithmetic and limits

Checked on 28 December 2026. "Read" means we opened the source itself. Where we could not, it says so.

## The arithmetic

| | Calculation | Result |
|---|---|---|
| TAM | 226,000,000,000 × 0.30 % | 678,000,000 a year |
| In USDC, on every network | 226,000,000,000 × 20 % × 0.30 % | 135,600,000 a year |
| SAM, on Stellar | 45,200,000,000 × 466,397,899 ÷ 69,178,533,903 × 0.30 % | 914,000 a year |
| One team | 23,800,000 a month × 12 ÷ 1,500 teams | 190,400 a year in payments |
| SOM | 150 teams × 190,400 × 0.30 % | 85,680 a year |

All of them measure what Upbeat would earn if it charged 0.30 % of each payment. That price is a draft.

### What one team would gain

An invented team, with real rates: 60,000 dollars that wait and 10 payments abroad of 2,000 dollars each month.

| | Calculation | Result |
|---|---|---|
| The money that waits, at a bank | 60,000 × 0.07 % | 42 a year |
| The same, in Blend's USDC pool on Stellar | 60,000 × 1.235 % and × 6.031 % | 741 and 3,618 a year |
| 120 wires | 120 × 40 | 4,800 a year |
| 120 payments with Upbeat | 240,000 × 0.30 % + 120 × 0.087 | 730 a year |

## Where each figure comes from

| Figure | Source | Read? | Limits |
|---|---|---|---|
| 226 billion a year between companies, up 733 % | [McKinsey and Artemis](https://www.mckinsey.com/industries/financial-services/our-insights/stablecoins-in-payments-what-the-raw-transaction-numbers-miss) | No: the page did not open for us. We read it in [PaymentsJournal](https://www.paymentsjournal.com/stablecoins-expand-in-payments-yet-most-activity-remains-internal/), which cites it | It is an estimate for 2025, and other studies measure it in other ways. Artemis estimated only [36 billion a year](https://www.theblock.co/post/356231/b2b-stablecoin-payments-surge-to-36-billion-annual-pace-survey-finds) in May 2025, with a narrower sample. With that one, the first three rows above would be six times smaller |
| About 80 % moves in USDT | [Artemis, May 2025](https://about.artemis.ai/resources/what-are-stablecoins-used-for) | Yes | A sample of 20 payment firms, early 2025. The remaining 20 % is not all USDC, so our SAM is a ceiling for that sample. Other reports give USDC a bigger share |
| 466 million USDC on Stellar, of 69,179 million in total, and 332 million a month before | [DefiLlama](https://defillama.com/stablecoin/usd-coin), from its public API on 28 December 2026 | Yes | It says where dollars are, not where they are paid. Using it as a share of payments is our assumption. Dollars that arrive through Circle from other networks are left out |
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
| 0.07 % interest | [FDIC](https://www.fdic.gov/national-rates-and-rate-caps), 21 December 2026 | Yes | Average of interest checking accounts. Many business accounts pay nothing, and some pay much more |
| 64 % keep reserves in a current account | [CFOtech](https://cfotech.co.uk/story/uk-smes-leave-cash-in-current-accounts-survey-finds), May 2026 | Yes | 400 decision makers, UK only |
| 74 % faced email fraud | [Nacha](https://www.nacha.org/news/business-email-compromise-attempts-rose-sharply-2025-report-finds) on the AFP survey | Yes | Attempts, not only losses |
| 1 of 148 firms uses digital dollars | [Cleveland Fed](https://www.clevelandfed.org/publications/economic-commentary/2026/ec-202622-will-us-firms-adopt-stablecoins) | Yes | One region of the United States, asked in September 2025. It is the best evidence against us |
| 42 % already pay abroad with digital dollars, and 88 % think it likely within a year | Cybrid, in [Cointelegraph](https://cointelegraph.com/news/42-of-businesses-surveyed-use-stablecoins-for-cross-border-payments-cybrid-report), June 2026 | Yes, the article | 468 executives in technology, finance and online shops, in the US, Canada and the UK. Cybrid sells this infrastructure, and the sectors are the ones most likely to use it |
| 71 % in Latin America use them for payments between countries | [Fireblocks](https://www.fireblocks.com/report/state-of-stablecoins/), May 2025 | Yes | 295 people in total, all from banks and payment companies. It does not say how many were in the region, so we leave it out of the README |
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

Conversations with teams that hold digital dollars and pay abroad. No survey replaces them, and we do not count any here until they happen.

What we do have comes from Truway, our other product: conversations with more than 40 organizations and two pilots signed in December 2026, with no money moved yet. One of those two and another company that is willing to use what we build move about 5.4 million dollars a year between them. The figure is what they told us, most of it is from the one that has not signed, and we keep their names private. We are also in conversations with cattle ranchers and oil palm growers in Colombia and Venezuela, and none of them has signed. All this shows that we can reach organizations that care about controlling payments. It does not prove demand for Upbeat.
