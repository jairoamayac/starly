# ADR 12: Signed bills for suppliers on Stellar, paid at a desk

- **Status**: accepted, as part of the lock of [ADR 10](0010-bills-signed-by-the-supplier.md). Not audited
- **Written**: 31 December 2026, after a reviewer pointed out that the lock of a project on Stellar did not work for suppliers on Stellar

## Context

The gate of ADR 10 orders the treasury to `pay`, and `pay` burns dollars through Circle for another network. On Stellar the treasury pays in another way: the agent's own key signs the transfer ([ADR 2](0002-treasury-as-contract-account.md)). With the gate in the agent's place there is no such key, so with the lock on nobody on Stellar could be paid by the agent. The treasury cannot be upgraded.

## Options

1. A new version of the treasury, with a `pay` for Stellar that asks for the supplier's signature.
2. Let the supplier sign a text with their Stellar account ([SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md)), and check that signature in a contract. A signed text proves who holds one key. It does not say if that key can still sign for the account, or if the account asks for two.
3. Let the supplier **authorize the payment itself**, as Soroban already does for any call, and give the money a place where only that opens the door.

## Decision

Option 3, in `contracts/bill-desk`. Each treasury has its own desk. To the treasury it is one more place, like a DeFindex vault, so the owner allows it with the function that already exists, and money that goes there uses the same daily limit, the same minimum that stays ready, the same price check and the same pause.

Money leaves the desk in two ways: back to the treasury, or with `pay(supplier, amount, number, due)`. That call asks for the supplier's authorization, `supplier.require_auth()`. The supplier signs one entry that names that desk, that amount, that number and that day. The network checks it against their account and accepts it once. Then the desk asks the treasury if the owner approved them, if it is paused and how much one payment may be.

The agent does it in two transactions: it puts on the desk what the bill needs, and hands in the bill with the supplier's authorization. It checks the signature by itself first, so a false bill moves nothing.

## Consequences

- **Good**: The lock works on the network that this project is for. No code of ours checks a signature here: Stellar does, with the rules of each account. The treasury and the gate stay the same, byte for byte. The desk has no owner, and nothing in it can change.
- **Good**: A stolen key can put money on the desk, up to the daily limit, and not take it out. The agent brings back what no signed bill took.
- **Bad**: Two transactions for each bill, and one more order for the owner when they turn the lock on. A treasury that had the lock before has no desk: turning it off and on adds one.
- **Bad**: The page reads only the signature of an account that signs with one key. The desk accepts a normal Stellar account, also one with several signers, and refuses a supplier whose address is a contract, like a smart wallet: the treasury approves accounts by their key. And only some wallets can sign such an entry: of those in our list, Varial and Hana.
- **Good**: The supplier does not need a wallet. With an email, Privy opens a Stellar account for them and signs the same entry, and the page lets them take the money out.
- **Bad**: Whoever gets into that mailbox can sign as them. A wallet is safer, and the page says so.
- **Bad**: `pay` does not ask if the owner switched the desk off. Money already on it can still go to an approved supplier who signed. Pausing the treasury, or bringing the money back, does stop it.
- Suppliers on Solana and purchases with x402 are still outside: with the lock on, the owner pays those.

## How we know it still holds

Ten tests in `contracts/bill-desk/src/test.rs`, against the real treasury contract. `desk.test.ts` checks what the supplier signs, the links and the agent's rules. `npm run desk:e2e` gives the agent's key to a thief on testnet: they put money on the desk and send six forbidden orders, and [the network refuses each one](../transactions.md). `npm run walk -- signed` signs in a real Chrome, with a test account, with an email, and with a wallet from outside the page. In the walk the email is a stand-in for Privy: the real one asks a person for a code. That was done once, on 1 January 2027, and [the agent paid the bill](../transactions.md#a-bill-signed-with-a-real-mailbox).
