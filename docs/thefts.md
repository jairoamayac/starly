# The two thefts, and the two locks

We gave our own keys to a thief, on testnet, and wrote down what happened. `npm run proofs` asks the network about every row.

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

## One more lock: only bills that the supplier signed

In that test 250 dollars still left with made-up bills. So the owner can turn on one more lock: the agent only pays a bill that its supplier signed, with the wallet that gets paid.

The company sends a link. The supplier opens it, writes the bill, signs it with a wallet like MetaMask and sends a link back. No account, and no server of ours in between.

[`contracts/bill-gate`](../contracts/bill-gate/src/lib.rs) checks it: a small contract that takes the agent's place in the treasury. It reads from the signature who made the bill, and that is the only address it asks to pay. An invented bill points to a stranger, and the treasury refuses it.

`npm run bill:e2e` gives the agent's key to the same thief. With the lock on, the supplier's bill of 60 dollars [was paid](https://stellar.expert/explorer/testnet/tx/da914c76530ba301c6fcb943d48a3526f9422a1a5ee01a01e3fd9f0c7359d6d5) and arrived on Base, a bill that the thief invented [was refused](https://stellar.expert/explorer/testnet/tx/2f2f9560998e69fd8d2ff6df54ff9991b20c06addb08bd53fac3fe37c448e196), and so were [five other tricks](transactions.md). **Only those 60 left.**

**And suppliers on Stellar.** There the network itself can ask for a signature. The money of the bill goes to [a small desk](../contracts/bill-desk/src/lib.rs) that belongs to the treasury, and it only leaves with an authorization that the supplier signs with their own account, for that desk, amount, number and day. `npm run desk:e2e` repeats the theft there. The thief managed to put 30 dollars on the desk and could not take them out: [their six orders were refused](transactions.md), and the agent brought the 30 back ([decision](adr/0012-signed-bills-paid-on-stellar.md)).

**What it does not do.** It starts off, and nobody has audited it. It only works for suppliers on Stellar, with a wallet or an email, and on Base, Arbitrum, Arc and Avalanche, with a wallet. Whoever gets into the mailbox of a supplier who signs with an email can sign as them ([how it works](#how-an-email-signs-a-bill)). And a supplier who helps the thief can still sign false bills, up to the limits ([decision](adr/0010-bills-signed-by-the-supplier.md)).

### How an email signs a bill

Only for suppliers on Stellar. The email itself signs nothing:

1. The supplier types their email, and [Privy](https://www.privy.io) sends them a code.
2. The code opens a Stellar account made for them. Privy keeps its key: our page never sees it, and no server of ours signs for anyone.
3. That account authorizes one exact payment: this company, this amount, this bill number, until this day. Stellar checks it and accepts it once.
4. The money arrives in that account. From the same page they send it to another Stellar account that already accepts these dollars, not to a bank yet, nor to an exchange that asks for a memo.

So whoever steals the agent's key still cannot sign, but whoever gets into the supplier's mailbox can. A wallet is safer, and the page tells both sides. It is also new: with a real mailbox it has been done [only once](transactions.md#a-bill-signed-with-a-real-mailbox), by a person close to us.

Of the Stellar wallets that our page offers, only Varial and Hana can sign a bill today.

## Then we stole the owner's key

The owner can change the limits and take everything out, so with one owner that key is the whole treasury, and the app says so. The other lock in Rules asks for a second person. Stellar itself can ask an account for two signatures, so this needs no new contract.

One person asks for a change and copies a link. The other opens it and sees what changes. That page reads it **inside the order they are going to sign**, not in the link's words, and an order that hides something more has no button to sign it. The agent goes on working alone.

`npm run people:e2e` gives the owner's key to a thief (treasury [`CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7`](https://stellar.expert/explorer/testnet/contract/CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7)). They tried to take the money out, raise the limits, approve themselves, put their own agent, be the only owner and leave the treasury without orders for ever. **The network turned the six away, and the 500 dollars stayed.** Stellar does not let those tries in, so there is no transaction to open. The order that turns the lock on also takes out any key that a thief had left on the account before. Then two people [changed a limit](https://stellar.expert/explorer/testnet/tx/980ef9a5e8f667edc7f7c73abe08937ffe06538b1636267e400d50163cb2103f), and the agent [went on working](https://stellar.expert/explorer/testnet/tx/898a8081818b4168485634abefb92837c84102839acce78572904d18ec0b90fb) without asking anybody.

These are the answers of a repeat, on 31 December, on a clean machine of GitHub. [Here is all that it printed](people-run.txt).

| With the owner's key alone, a thief tries to | Answer of the network |
|---|---|
| Take the money out | Not accepted: one signature is not enough |
| Raise the limits | Not accepted, for the same reason |
| Approve themselves | Not accepted, for the same reason |
| Put their own agent | Not accepted, for the same reason |
| Be the only owner | Not accepted, for the same reason |
| Leave the treasury without orders for ever | Not accepted, for the same reason |
| *Then we look at the treasury* | Nothing changed, and the 500 dollars are still there |

**What it does not do.** Pausing the agent also takes two. With only two people, losing one key leaves the treasury without orders, so real money needs three, any two of them, [as in that run](https://stellar.expert/explorer/testnet/tx/b61fc4a784d9c35435ce3e7b94fdc59910d75263dc9d31c3c3fef5ae61d32e60). Collecting signatures with a link is not new: [Refractor](https://lumenloop.com/projects/refractor) does it on Stellar for any transaction ([decision](adr/0011-two-people-behind-the-owner.md)).
