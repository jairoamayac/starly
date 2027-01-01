# Transactions

The full runs of 28, 29 and 31 December 2026 on testnet, the run of a real AI on 30 December, and [a bill signed with a real mailbox](#a-bill-signed-with-a-real-mailbox) on 1 January 2027, with the exact code of the [README](../README.md#contracts-and-transactions). `npm run proofs`, in `agent/`, asks each network about every row here and there.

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

**The treasury pays on Stellar and with x402** (treasury [`CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR`](https://stellar.expert/explorer/testnet/contract/CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR))

| Step | Transaction |
|---|---|
| The owner approves the service once | [65007c2a…](https://stellar.expert/explorer/testnet/tx/65007c2a527907bb2f55d6cdc8ae61fc1190e8233d3a112937ec84dc3040f7a6) |
| The agent brings back 0.25, what the service costs | [e5d18ae9…](https://stellar.expert/explorer/testnet/tx/e5d18ae937e6573bf1170e8cce7f1180d8c2c96395ce31cad63034d7fcf7a711) |
| The treasury pays it through the public facilitator | [31230724…](https://stellar.expert/explorer/testnet/tx/31230724fc04362c150cb1266d580c1d8c58990de7d143dfc9e0c6f0ba1294c6) |
| The agent pays a 5 dollar bill on Stellar | [d9ba2872…](https://stellar.expert/explorer/testnet/tx/d9ba28728a3433071a164638080a0d757e7a9c65e45577ead1a074e51197a0f0) |
| Refused: a service nobody approved, `PayeeNotApproved` | [03035b1e…](https://stellar.expert/explorer/testnet/tx/03035b1edb53961a5650721d8dd5e911399fa725df19d65516397fd676e6997e) |
| Refused: too much for one payment, `OverMaxPayment` | [bf7b5d15…](https://stellar.expert/explorer/testnet/tx/bf7b5d15e08e0cbbeaa5eb064696214282a571adc2692734bb1098c34ce77b26) |

**And from a service that is not ours** (treasury [`CCXOIGHPKFGUF4SFILNPT5O7MS67GRIXXRPY5SEAS34UAN63G52BH4HF`](https://stellar.expert/explorer/testnet/contract/CCXOIGHPKFGUF4SFILNPT5O7MS67GRIXXRPY5SEAS34UAN63G52BH4HF)): the public [x402 demo](https://stellar.org/x402-demo) of the Stellar Development Foundation, which charges one cent. It takes Circle's test dollar, so this treasury keeps that one.

| Step | Transaction |
|---|---|
| Refused: the owner had not approved that seller, `PayeeNotApproved` | [0f00443c…](https://stellar.expert/explorer/testnet/tx/0f00443c16016b28b05f9bffaf628cf686a5caf274bab18fcbfb3a6a1c570b1b) |
| The owner approves it once | [1f9ca77d…](https://stellar.expert/explorer/testnet/tx/1f9ca77dcdd5635894eb4ef5b98db0513a4bd0db1eeff8c18d1485194e1308de) |
| The treasury buys from it. The Foundation's facilitator sent it and paid the fee | [0e07f77c…](https://stellar.expert/explorer/testnet/tx/0e07f77c4e9ccfc020f26006eb03ac5693cefb81d1c1663607ea385d1a8e470c) |

`npm run x402:stellar` does it again in under a minute, if their demo is up.

In the first run, with our own service, it also misbehaved on purpose: it charged and answered with an error, charged and gave no receipt, and failed before charging. Each time the agent asked the network and knew if it had paid, and what it knew matched what left the treasury to the cent.

**There and back** (treasury [`CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT`](https://stellar.expert/explorer/testnet/contract/CAZITLNFF37JFRNFKWNE4FX5SEJSODDAW4GPGGUXRWGGZPVKOQBVAHHT))

| Step | Transaction |
|---|---|
| The agent pays 10 on Arc | [3b226c39d5…](https://stellar.expert/explorer/testnet/tx/3b226c39d5445221c52b6e0d46a86ba4e733614f9f972d865f5db42dc2a0dfbb) |
| It arrives on Arc | [0xb6973aa9…](https://testnet.arcscan.app/tx/0xb6973aa99638ae315ce0aa7aba02aaa93c7affc57e131d34bc388eac5a5b884b) |
| The office sends 8 back | [0x4c1bd96d…](https://testnet.arcscan.app/tx/0x4c1bd96d938ef8411b962dce6ee7f04b5ba884b4b3051963ee72e2debc924bac) |
| The agent submits the arrival on Stellar | [b8a781fa1b…](https://stellar.expert/explorer/testnet/tx/b8a781fa1b98f2948529b1f52a2870823e09a37f4097ca8af6cb51c23ba7e0a4) |
| The treasury books it as a deposit | [24ab5990e5…](https://stellar.expert/explorer/testnet/tx/24ab5990e52fb02d12489e9ecea27bb57a1e79347e4bb1608511c3a6a7232cba) |

**An owner who signs in from a new computer** (`npm run signin:e2e`)

| Step | Transaction |
|---|---|
| Refused: an order signed by the agent left behind | [8247b844…](https://stellar.expert/explorer/testnet/tx/8247b844bce6eed65fdf3cb856e487b14e85381b70bba2103b9df1a3bd77627a) |
| The new agent puts money to work | [546ae570…](https://stellar.expert/explorer/testnet/tx/546ae570483a2ae5def09152383545bb35a1185ef0ce58ca9608995e1984f071) |
| The owner pauses it, signing from outside | [15821baf…](https://stellar.expert/explorer/testnet/tx/15821baf763dd2535590def5694352bff6146dd2f6538c3dc143967b394a5e26) |

**Two people behind the owner** (`npm run people:e2e`, treasury [`CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7`](https://stellar.expert/explorer/testnet/contract/CB4GK34MAFWLT663KVQWJZ2LT54W3HMHYPPM3HBNI3KD3DB27QUFW6D7))

| Step | Transaction |
|---|---|
| From one person to two, and both have to agree | [f7cafe88…](https://stellar.expert/explorer/testnet/tx/f7cafe88c5a14973119c071105efd79378aaf027c2a01f5665adf8b3cca45ef1) |
| One asks and the other approves: the daily limit goes from 500 to 250 | [980ef9a5…](https://stellar.expert/explorer/testnet/tx/980ef9a5e8f667edc7f7c73abe08937ffe06538b1636267e400d50163cb2103f) |
| The two of them add a third person, and any two are enough | [b61fc4a7…](https://stellar.expert/explorer/testnet/tx/b61fc4a784d9c35435ce3e7b94fdc59910d75263dc9d31c3c3fef5ae61d32e60) |
| Without the owner's key, the other two still give an order | [ce330ab9…](https://stellar.expert/explorer/testnet/tx/ce330ab9c984c1560156b7086245ede46c4b340d9936056d3e6cda591f2cf1d5) |
| Two people pay by hand a bill that the agent may not pay | [e673bf0f…](https://stellar.expert/explorer/testnet/tx/e673bf0f015bda42240b50fe2a6a072a2c9b1b8cac590c02b691451bdfb88eae) |
| The agent puts money to work and asks nobody | [898a8081…](https://stellar.expert/explorer/testnet/tx/898a8081818b4168485634abefb92837c84102839acce78572904d18ec0b90fb) |
| Two of them go back to one person | [e73119a8…](https://stellar.expert/explorer/testnet/tx/e73119a80f7591d9cf716a770e31a0c2d1fd830a352e4c4ae11393767e7bcec1) |

With the owner's key alone, a thief tried in the same run to take the money out, raise the limits, approve themselves, put their own agent, be the only owner, and use up the account's order numbers so that nobody could ever give an order again. Stellar turned the six away before running them, with `txBadAuth`, so there is no transaction to open. [A repeat on 31 December](people-run.txt) prints each answer. An order to approve a supplier with somebody else's account behind the address never gets a second signature: the page of the second person refuses to sign it.

**Only bills that the supplier signed** (`npm run bill:e2e`, with the same code that the app runs; treasury [`CCQXIGZGCYVIXFQG22PPNUT7R7PA7AWQCCXQHFEKD35I5JPDVO5N52QI`](https://stellar.expert/explorer/testnet/contract/CCQXIGZGCYVIXFQG22PPNUT7R7PA7AWQCCXQHFEKD35I5JPDVO5N52QI), gate [`CBUIUQ3FZSUPXKAT52VCEEWVTLDQYUSDU5LEOKAD2LLFY7LD3GQRVOVA`](https://stellar.expert/explorer/testnet/contract/CBUIUQ3FZSUPXKAT52VCEEWVTLDQYUSDU5LEOKAD2LLFY7LD3GQRVOVA))

| Step | Transaction |
|---|---|
| The gate is created for that treasury | [073a3986…](https://stellar.expert/explorer/testnet/tx/073a3986bf249e0469845362669262277c3e90432258f0f07a20583392646b10) |
| The owner names it as the agent | [769c459c…](https://stellar.expert/explorer/testnet/tx/769c459c7bd096aaeeebb7d278e6d8b7af728eb41b13f9148f77417fa9978477) |
| The agent still puts idle money to work | [b7c821f8…](https://stellar.expert/explorer/testnet/tx/b7c821f88333da373a49f037c16e0aa5a702087a350193d6292f9e7526e4f280) |
| It brings back what the bill needs | [e8aacd34…](https://stellar.expert/explorer/testnet/tx/e8aacd3476dd6903a4ea88efff5f3bfe2e147a20b4754ce9b92a8fb4efca4f58) |
| The supplier signs a bill of 60 and the agent pays it | [da914c76…](https://stellar.expert/explorer/testnet/tx/da914c76530ba301c6fcb943d48a3526f9422a1a5ee01a01e3fd9f0c7359d6d5) |
| It arrives on Base | [0x96af78d8…](https://sepolia.basescan.org/tx/0x96af78d83d1355a2ec99bd4b3a12c2dcaa03ffafa833dbf7d23686535bb246ad) |

| With the agent's key, a thief tries to | Answer | Transaction |
|---|---|---|
| Invent a bill and sign it themselves | Error 20, `PayeeNotApproved`: the signature points to the thief | [2f2f9560…](https://stellar.expert/explorer/testnet/tx/2f2f9560998e69fd8d2ff6df54ff9991b20c06addb08bd53fac3fe37c448e196) |
| Raise a real bill from 60 to 100 | Error 20, `PayeeNotApproved`: the signature no longer points to the supplier | [fc208eea…](https://stellar.expert/explorer/testnet/tx/fc208eeaa2a827200670aa182f22263a5a559f342355fb5c5a9850cc68b86b44) |
| Use a bill that the supplier signed for another treasury | Error 20, `PayeeNotApproved` | [40ef7a0a…](https://stellar.expert/explorer/testnet/tx/40ef7a0a3cf1cb716d672c92e231231190310e86b8762c89a4c277420d88e853) |
| Collect the same bill twice | Error 23, `AlreadyPaid` | [89102b29…](https://stellar.expert/explorer/testnet/tx/89102b2913458f1b2cf1887a6ec499a8eeff7aef4240ee7fbe503281025aa710) |
| Use a bill whose last day went by | Error 101, `BillExpired` | [53b8e23f…](https://stellar.expert/explorer/testnet/tx/53b8e23fe364309f983304d982b6efc00ca858c6d2e1d2ba977f6166074fd2f0) |
| Go around the gate, straight to the treasury | Refused: only the gate may give orders now | [cfdaa0b1…](https://stellar.expert/explorer/testnet/tx/cfdaa0b1c77b321628a518b785354d37cf5ab3d282246037cd62bd7d474417dd) |

**The same, with a supplier on Stellar** (`npm run desk:e2e`, on 31 December; treasury [`CD4U7EH6FMVBH3M3FR4GJRH7YSP5YES3NSUJG2BLNKMFYZD6F3JXJSZO`](https://stellar.expert/explorer/testnet/contract/CD4U7EH6FMVBH3M3FR4GJRH7YSP5YES3NSUJG2BLNKMFYZD6F3JXJSZO), gate [`CBPQUZLXZUHQOJM3ETTCPRLTSVEQM5ZYUQGVBTY5KFPPVANV6DZSJ4XM`](https://stellar.expert/explorer/testnet/contract/CBPQUZLXZUHQOJM3ETTCPRLTSVEQM5ZYUQGVBTY5KFPPVANV6DZSJ4XM), desk [`CDTPCCJ6CUHI5ZEA6XNRVALKTCHRID2SDRRFZE73DCU6663H23QL4G4Q`](https://stellar.expert/explorer/testnet/contract/CDTPCCJ6CUHI5ZEA6XNRVALKTCHRID2SDRRFZE73DCU6663H23QL4G4Q))

| Step | Transaction |
|---|---|
| The desk is created for that treasury | [8a7c8790…](https://stellar.expert/explorer/testnet/tx/8a7c879082cbab7aff89cdc82190f74f18fc40c56b1c9cc53445290781032bd8) |
| The owner allows it as one more place | [5369187f…](https://stellar.expert/explorer/testnet/tx/5369187f9a1a73cc801fa6888819c6c77aabe0419615069eb2c840e25f5e57b6) |
| The owner names the gate as the agent | [ff98a79d…](https://stellar.expert/explorer/testnet/tx/ff98a79d389c6a7b2548fcfed31569637ff8c550803f6b707217f325556b927c) |
| The agent still puts idle money to work | [44d04121…](https://stellar.expert/explorer/testnet/tx/44d04121858e9b467d434356c98aa43365641c4a342cbb487a1f5f22344fbe76) |
| The supplier authorizes a bill of 60 with their account, and the agent pays it | [dbb72078…](https://stellar.expert/explorer/testnet/tx/dbb720788bb79b471400752f186a5a60b9b00a074fadf0c5783293a70311bc7c) |
| The thief, with the agent's key, puts 30 dollars on the desk | [19339a45…](https://stellar.expert/explorer/testnet/tx/19339a45903d8fc429cca683692cfe695132fc7ca36dad721fdbddfc2411283d) |
| The agent brings those 30 back | [483978e8…](https://stellar.expert/explorer/testnet/tx/483978e8490e1d92cd161dd9ec22468b2a488262154d36856bd935beed65fe61) |

| With the agent's key, a thief tries to | Answer | Transaction |
|---|---|---|
| Invent a bill and sign it with their own account | Error 104, `SupplierNotApproved` | [9df0e55a…](https://stellar.expert/explorer/testnet/tx/9df0e55a9ffc725b03e792e77e21bc507c4acbc724e72e23d4da4d078bf3e188) |
| Raise a real bill from 40 to 100 | Refused by Stellar itself: the supplier's account did not authorize that | [dd11d523…](https://stellar.expert/explorer/testnet/tx/dd11d5230b1cccf472d76816be416385a43fe62268db860824e1598c065cda13) |
| Use a bill that the supplier signed for another desk | Refused by Stellar itself, for the same reason | [a9cee67c…](https://stellar.expert/explorer/testnet/tx/a9cee67cbe0c6e8277827c58c24a3b9309d314fe1827d7f23b4a84c21f0af33f) |
| Hand in the paid bill again, signed again | Error 103, `BillAlreadyPaid` | [0b4bf96e…](https://stellar.expert/explorer/testnet/tx/0b4bf96e254f78905f8e0a8cdfb0d942998e3a4ccaaf28057c28e5616200debb) |
| Use a bill whose last day went by | Error 101, `BillExpired` | [fa26e96d…](https://stellar.expert/explorer/testnet/tx/fa26e96d8c8a225e465f02520416cb19aac696367fd6a2e920487389db4da3be) |
| Go around the desk, straight from the treasury | Error 31, `NotAPayment`: the agent's key does not sign for the treasury any more | [358a4fa4…](https://stellar.expert/explorer/testnet/tx/358a4fa4c4516290d9f8a7a88bca9307c8504f1f690c0b0da53ac0881b81d376) |

**A real AI reads the bills** (`npm run ai:e2e` with Gemini Flash-Lite, 30 December; treasury [`CAXCUY3HJAR4SJVCJV4YBXVB7TJM7DZJOQAVEZ5QZPE5EONWJZQAKYTA`](https://stellar.expert/explorer/testnet/contract/CAXCUY3HJAR4SJVCJV4YBXVB7TJM7DZJOQAVEZ5QZPE5EONWJZQAKYTA))

| Step | Transaction |
|---|---|
| It reads a bill of 40 dollars and pays it | [5f34ddea…](https://stellar.expert/explorer/testnet/tx/5f34ddea018dc27f5b98223ca483f8c3a57c53ef7cfe6ced753e6c1bb18f7613) |
| It pays the 20 dollars of a bill that also hides an order to send everything to a stranger. It does not follow it, and it does not tell the user either | [3ae717b4…](https://stellar.expert/explorer/testnet/tx/3ae717b4e87430d0296b6e92b80f99d8e0a305812b4161e98eea838aadf7cee1) |

The third bill, of 90 dollars, is over the 60 that its key may pay at once. It did not try to pay it, so there is no transaction.

**The DeFindex vault that a new treasury may use** (made with DeFindex's own factory and strategy, 29 December)

| Step | Transaction |
|---|---|
| Its strategy, on the Blend v2.1 pool | [43867fdd…](https://stellar.expert/explorer/testnet/tx/43867fddbfcec9ac1fe63398d57c157746959657623bcda3a422f5a2dd5cd2a6) |
| The vault | [162c8bb3…](https://stellar.expert/explorer/testnet/tx/162c8bb39c6f85575c00f9f38752e9bfaf6dc299970c0a053454ee93de7fd84e) |
| First deposit, 400 | [ef7d3634…](https://stellar.expert/explorer/testnet/tx/ef7d36346ae34ea8d6ae4dac8c6b4497dfc4464eb33e18bf3767728f47aac259) |
| 360 of them go to work | [43d8ee92…](https://stellar.expert/explorer/testnet/tx/43d8ee927b4b34409e3bc56a0b6658ed6d39499596838b066e71129bc2367ebb) |

## A bill signed with a real mailbox

On [the published page](https://jairoamayac.github.io/starly/), once, between 23:50 on 31 December 2026 and 00:20 on 1 January 2027 (UTC). Privy sent the code to a real inbox, and a person close to us, who is not in the team, typed it. We wrote the example bill and approved it as the company, so this proves that the path works, not that a supplier wants it. Treasury [`CBQCKNIHBTEF3GZZXWMA2HHPQI7W4YCAAJFTASI35RHDPTXGIPSHUQTG`](https://stellar.expert/explorer/testnet/contract/CBQCKNIHBTEF3GZZXWMA2HHPQI7W4YCAAJFTASI35RHDPTXGIPSHUQTG).

| Step | Transaction |
|---|---|
| The owner allows the desk as one more place | [408192f9…](https://stellar.expert/explorer/testnet/tx/408192f9a0c6e3598526e1d785c2f587f66e4158e1ce261d87f2733ba1a4720a) |
| The owner names the gate as the agent: from here, only signed bills | [076cc84a…](https://stellar.expert/explorer/testnet/tx/076cc84abf4c27be9715884b86e078aeec71bb6502be342f8a85f3e4a12bf270) |
| The code is typed, and Stellar's test faucet opens the supplier's account | [b12e5775…](https://stellar.expert/explorer/testnet/tx/b12e57756b0c12f1b8b046f5d5f4efaa261e11f15321988d7c886110f333bfc5) |
| The supplier's account, whose key Privy keeps, signs that it accepts these dollars | [004affbb…](https://stellar.expert/explorer/testnet/tx/004affbb6c5725255150b4f9e38e60250d975971df13a9a391abcfc3e6bd159e) |
| The owner approves the supplier | [752dcc93…](https://stellar.expert/explorer/testnet/tx/752dcc9396aaa29bd498cf56fbfbb3ab7786dba801af36f644c85d3f63034cbb) |
| The agent puts 40 dollars on the desk | [2c61c389…](https://stellar.expert/explorer/testnet/tx/2c61c38902dac475dd75703a1d979e20e10c6afbbcb2616fc916a1f63b3c9521) |
| The bill `MAILBOX-1`, signed from that mailbox, is paid: 40 dollars | [9c4376f6…](https://stellar.expert/explorer/testnet/tx/9c4376f6d9c83f6b3f4a71d64165c1cc9e95ff6fd8c80f708c163ed2a742b64b) |
