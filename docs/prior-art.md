# What already exists

What we found on 28 December 2026 in the public record of Stellar projects and hackathons, and in the pages of each project. We did not test their code.

Agents with limits are not a new idea on Stellar, and we did not invent it:

- The official guide on [letting an agent spend](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/delegate-spending) compares five ways to do it from the command line, and says that none of them is a policy engine.
- OpenZeppelin has [spending limits for smart accounts](https://docs.openzeppelin.com/stellar-contracts/accounts/policies), as reusable pieces.
- At earlier Stellar hackathons, [SentinelShield](https://dorahacks.io/buidl/42644) and [OrbitSafe](https://dorahacks.io/buidl/42616) gave agents a wallet with a cap and a list of recipients, [Shieldex](https://dorahacks.io/buidl/42800) added privacy, and [Prism](https://dorahacks.io/buidl/45981) also puts the contract, not the model, in charge.
- [Eunomia](https://lumenloop.com/projects/eunomia) gives agents budgets with approved payees, limits per payment, day and month, and capped keys that the contract itself checks. Our API keys are checked by the API, one step weaker, and only the treasury's own limits live in the contract.
- [CriPay](https://dorahacks.io/buidl/42669) may be the closest: by its own description, an agent that reads and pays utility bills in Latin America through x402, earns on idle funds and has spending limits. [Contextio](https://dorahacks.io/buidl/46162), also by its own, earns on idle dollars and pays teams across the region.
- [Smart Treasury](https://stellarlight.xyz/project/smart-treasury), funded by the Stellar Community Fund, runs payroll and supplier payments for teams under shared approval rules, with recovery. There people approve, and it is ahead of us in that.
- In this same event, by their own descriptions: [Fisc](https://dorahacks.io/buidl/56663) pays a company's listed bills and lends spare cash with the owners' approval, [Tyche](https://dorahacks.io/buidl/57186) refills wallets on other networks inside contract limits, [Ekman](https://dorahacks.io/buidl/56542) invests what the next payouts do not need, and [OrbitVault](https://dorahacks.io/buidl/56839) joins spending caps with x402. [Rabaz](https://dorahacks.io/buidl/57252) sweeps idle funds and lets agents pay under limits on the network. [Par](https://dorahacks.io/buidl/57258) moves dollars out of one that is losing its value, and its agent cannot take them. Upbeat stops new moves when that happens, but does not change one dollar for another.
- At HackMeridian 2026, also by their own descriptions, [Tsuna](https://github.com/CHAAIISE/tsuna) has vaults where agents propose and the contract checks every call, with a wait before the rules change that we do not have, and [Nomad Vault](https://github.com/harsxul/nomad-vault) pays salaries from a treasury with spending limits.

Most of them protect what an agent **spends**, and each of the newest ones covers a part of the rest. What Upbeat adds is in the [README](../README.md#what-already-exists-and-what-we-add).
