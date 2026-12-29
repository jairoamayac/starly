# ADR 11: Two people behind the owner, with Stellar's own signatures

- **Status**: accepted, as an option that is off until the owner turns it on. Not audited
- **Written**: 29 December 2026, after building it and trying to break it on testnet

## Context

Every limit of the contract is for the agent. The owner can change them and withdraw, so whoever steals the owner's key takes everything. Companies already know this problem: the person who prepares a payment is not the one who approves it.

## Options

1. A list of owners in the next version of the treasury.
2. A smart account with its own rules as the owner, such as the ones of OpenZeppelin.
3. The signers and thresholds that every Stellar account has had since the beginning.

## Decision

Option 3, in `agent/src/treasury/people.ts`. The contract asks for the owner's authorization, and for a classic account the network only gives it when the signatures reach the account's medium threshold. So the owner's account gets more signers of weight 1 and asks for 2, and it works with treasuries that already exist and with no new code on the network.

The first person signs and gets a link with the whole order after the `#`, which browsers do not send to the server that hosts the page. The hash of a transaction does not depend on its signatures, so the first page waits for that hash and sees it finish, with nothing of ours in between.

The second person's page shows only what it reads **in the order**: one call to a treasury, one of the nine it can explain, by its owner's account, with permission for that call and nothing below it. Anything else has no button. A warning would not be enough, because people skip warnings.

An order is good for 30 minutes. Whoever asked can cancel it with one signature, which uses up its sequence number.

## Consequences

- **Good**: No single key takes the money out. With the lock of signed bills ([ADR 10](0010-bills-signed-by-the-supplier.md)), that is true for the agent's key too. It is the network's own feature, older than contracts on Stellar, and any other wallet understands it.
- **Bad**: Pausing also takes two, because the contract only knows one kind of order from the owner. The limits hold in the meantime. A pause that one person can order alone is for the next contract.
- With two people, losing one key leaves the treasury without orders. With three, any two are enough, as `npm run people:e2e` shows. The app adds only one for now; `askForTwo` takes several.
- One stolen key can still cancel an order that waits, and spend the little XLM of the owner's account on fees.
- The owner stops paying one by one from the app. Going to another network by hand takes several orders, and each one would need the other person: the agent pays the bills.

## How we know it still holds

`people.test.ts` builds orders that hide something: two calls in one, permission for more than what they say, a deposit for another amount, a change of signers with something extra. All of them are refused. `npm run people:e2e` runs the theft on testnet. `npm run walk -- people` does it in a real Chrome with two tabs, one for each person.
