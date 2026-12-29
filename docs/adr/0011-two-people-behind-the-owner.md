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

The second person's page shows only what it reads **in the order**: one call to a treasury, one of those it can explain, by its owner's account, with permission for that call and nothing below it. Anything else has no button. A warning would not be enough, because people skip warnings.

Three things in an order are true only somewhere else, so the page checks them. On Solana the dollars go to an account that belongs to the wallet: the page works out that account and refuses the order if it carries another one. And a contract in the agent's place is called the lock of signed bills only if the network says that it runs that code, for that treasury. And going back to one person is only that if everybody else leaves: an order says who goes, and only the account knows who is in. With three people, a stolen key could write one that leaves itself in, and the page said "only the owner". Now the page and the engine compare it with the account, and refuse it.

**The lock also has to know who had a key before.** An account can hold signers that nobody sees: a key that counts for two, or a secret word instead of a key. A thief who had the owner's key for a minute could leave one there, and the first version turned the lock on around it: the page said "two people" while that one took the money out alone. A reviewer did it on testnet. Now the order that turns the lock on also takes out whoever is not one of the two, the card names everybody who can sign, and it does not say that the lock is closed if one of them is enough alone.

Reviews found all of them. A test changes every part of every order to a treasury, and the page has to show the change or refuse it. Another one builds the order that keeps a stolen key, and `npm run people:e2e` tries it on testnet. Addresses are shown whole, because somebody can make one that starts and ends like the one you know. To compare a new person's account by phone, the page asks for the first eight letters and the last eight: matching sixteen by chance is out of reach, and matching six was not.

An order is good for 30 minutes and expires by itself. Nobody can cancel it with one signature, because one signature can do nothing at all. That is on purpose: every order uses the next number of the account, and with permission to use up numbers a stolen key could spend them all and leave the treasury without orders for ever. The first version had that hole. A reviewer tried it on testnet and it worked, so now the smallest thing that the account can do also takes two, and the run tries that attack. Whoever asked can stop waiting and ask for something else: both orders carry the same number, so only the first one with two signatures happens.

## Consequences

- **Good**: No single key takes the money out. With the lock of signed bills ([ADR 10](0010-bills-signed-by-the-supplier.md)), that is true for the agent's key too. It is the network's own feature, older than contracts on Stellar, and any other wallet understands it.
- **Bad**: Pausing also takes two, because the contract only knows one kind of order from the owner. The limits hold in the meantime. A pause that one person can order alone is for the next contract.
- With two people, losing one key leaves the treasury without orders. With three, any two are enough: the two add the third in the app, and `npm run people:e2e` does it on testnet. Opening the treasury in the app still needs the owner's key. If it is lost, the other two give orders with [the engine](../../agent/src/treasury/people.ts), as that run does, and not from a page yet.
- An order that somebody regrets still works for its 30 minutes if the other person signs it. The app says so.
- The owner stops paying one by one from the app. Going to another network by hand takes several orders, and each one would need the other person: the agent pays the bills. On Stellar it takes one, so two people can pay by hand a bill that the agent may not pay.

## How we know it still holds

`people.test.ts` leaves three kinds of signer on an account and checks that they are seen and leave. It also builds orders that hide something: two calls in one, permission for more than what they say, a deposit for another amount, a change of signers with something extra. All of them are refused. `npm run people:e2e` runs the theft on testnet, with two of those signers left there before the lock. `npm run walk -- people` does it in a real Chrome with two tabs, one for each person.
