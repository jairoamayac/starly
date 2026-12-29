# Limits today, in full

The [README](../README.md#what-is-real-and-what-is-simulated) has the ones that matter most. Here are all of them.

- A treasury can approve up to 16 recipients in its whole life. They can be switched off, not deleted, and the contract cannot be upgraded: after that it needs a new treasury. Enough for a small team's suppliers, not for a marketplace or a big payroll. Removing one is the first change of the next contract.
- x402 depends on a public service, x402.org, which failed several times on 28 December. The agent does not trust the answer of the service: it asks the network if its signature was used, and waits until it can no longer be used. If the network itself cannot say, the agent says so and does not try again.
- A payment you make yourself is not marked as paid in the contract. The app takes the bill away from the agent, and the keys of the same browser do not pay it. A server of yours does not know until you tell it: `POST /v1/treasuries/ID/payments/mark-paid`, with the admin key.
- The daily limit renews all at once, as in [Stellar's guide](https://developers.stellar.org/docs/build/guides/contract-accounts/advanced-patterns). A limit that renews little by little is the next version of the contract.
- The limits of an API key and of each network are checked by the API, not by the contract. In the contract, a network is switched off by switching off the people approved there.
- The API keeps its keys in a file, so it runs as one process.
- Not audited, one owner, and the keys of a demo live in your browser. They are throwaway test keys.
- A treasury opens with two places allowed, Blend v2.1 and a DeFindex vault, and the agent uses the one that pays more. Blend v2, the older version, is off because its safety reserve was drained in August 2026: it pays far more on testnet, and the agent leaves it alone.
- DeFindex's own vault on testnet lends through that same Blend v2 pool, and had nothing invested. So we made [another one](transactions.md) with DeFindex's official factory and strategy, on Blend v2.1. It invests nine tenths and keeps the rest at hand, so today it pays a little less than Blend v2.1. Nobody can change it: we did not keep the key that made it. Treasuries opened before 29 December, like the public example, have the older vault.
- [Bills signed by the supplier](adr/0010-bills-signed-by-the-supplier.md) are an experiment, on [their own page](https://truway-xyz.github.io/upbeat/#bills) and with their own treasury. The supplier signs there, in the same browser: there is no link to send them yet. It is only for wallets on Base, Arbitrum, Arc and Avalanche, and a supplier who helps a thief can still sign false ones, up to the limits.
- In the app, the agent works while the page is open. In a terminal it runs all day.
- For payments on Stellar, the network blocks the same bill for about one day. For other networks, the contract blocks it forever. After that day the API, the app and the terminal still refuse it, because each one keeps the list of what it paid. They do not share that list, and the SDK alone has none.
- The agent signs a payment on Stellar for a day, because that signature is how the network knows a repeated bill. If the network refuses one, the signature is still good that day: approve that recipient within the day and anyone could send it again, once, inside the limits. So the API keeps the room of a payment that was sent and not seen paid.
- A thief who takes the agent's key also gets the little XLM that the agent holds for network fees.
- If a payment on Stellar was sent, never answered, and a day went by, the API refuses to send it again: nobody can say any more whether it was paid.
- Putting money to work uses up the same daily limit as paying ([what that costs](../README.md#one-limit-and-what-it-costs)). Two separate limits are for the next contract.
- `npm audit` warns about axios if you install our SDK, because the official Stellar SDK asks for an exact older version. In this repo the agent uses the corrected one.
- The dollar price stops new moves. It does not protect money that is already lent out, and Blend can only return what is not lent at that moment.
- BNB Chain is missing because CCTP does not carry USDC there.
- The code and the contract match on a Mac with an Apple chip: from a fresh clone, `stellar contract build` gives the hash below (Rust 1.96, Stellar CLI 27.1). On Linux the same source gives different bytes. [A clean machine on GitHub got the same hash](https://github.com/truway-xyz/upbeat/actions/runs/52376325569) on 28 December. Next: a build that is identical everywhere, published where explorers show it.
