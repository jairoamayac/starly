# More transactions

The rest of the full runs of 28 December 2026 on testnet, with the exact code of the [README](../README.md#contracts-and-transactions). `npm run proofs`, in `agent/`, asks each network about every row here and there.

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

In the same run the service also misbehaved on purpose: it charged and answered with an error, charged and gave no receipt, and failed before charging. Each time the agent asked the network and knew if it had paid, and what it knew matched what left the treasury to the cent.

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
