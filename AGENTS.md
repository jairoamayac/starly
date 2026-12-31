# For agents working in this repository

Starly is a treasury on Stellar testnet. The contract holds the money and the rules; the agent only proposes. Read [README.md](README.md) for the product.

## Run it and check it

Needs Node.js 22+. For contracts, also Rust with the `wasm32v1-none` target and Stellar CLI 27.

```bash
cd agent && npm ci && npx tsc && npm test    # rules of the agent, no network
npm run pay:e2e                                   # about 2.5 min, testnet: "all checks passed"
npm run x402:e2e                                  # about 1 min
npm run x402:stellar                              # under 1 min, and it needs the Foundation's demo to be up
npm run orbit:e2e                                 # about 1 min
npm run treasury:e2e                              # about 2 min
npm run theft:e2e                                 # about 1.5 min, a thief with the agent's key
npm run bill:e2e                                  # about 1.5 min, the same thief when only signed bills are paid
npm run desk:e2e                                  # about 1.5 min, the same with a supplier who signs on Stellar
npm run people:e2e                                # about 1.5 min, a thief with the owner's key, when two people have to agree
npm run api:e2e                                   # about 2 min, the HTTP API with a key that has limits
npm run ai:e2e -- obedient                        # about 1 min, an assistant that obeys the orders hidden in a bill
npm run signin:e2e                                # about 1.5 min, an owner who signs in and comes back from another computer
npm run proofs                                    # seconds: every transaction in the README, asked to its network
cd ../app && npm ci && npm test && npm run build    # what each screen says, typecheck and bundle
npm run walk                                      # about 3 min, testnet: presses the buttons in a real Chrome, on a phone and a computer
npm run dev                                       # http://localhost:5173
cd ../contracts && cargo test --locked && stellar contract build
```

The testnet scripts create and fund their own accounts, so they need no keys, and they can run at the same time. They print one line per check with a link to the transaction, exit with 1 if any check fails, and save results in `agent/artifacts/`.

If one fails with a timeout or "faucet did not answer", testnet is busy: run it again before changing code. If the dispenser of test dollars is empty, a demo opens with less than $500 and some checks fail: `npm run treasury -- refill until 40000` tops it up.

## Drive a treasury yourself

From `agent/`:

```bash
npm run treasury -- create                                  # the agent's key goes to .env.treasury, the owner's to .env.owner; git ignores both
npm run treasury -- join ID                                 # or work for a treasury that exists: its owner approves this agent
npm run treasury -- approve base 0xADDRESS "Design studio"  # signed by the owner
npm run treasury -- bill "Design studio" 20 INV-001         # leave a bill for the agent
npm run treasury -- bill "Design studio" 20 INV-002 2027-01-15   # one that waits for its day
npm run treasury -- agent                                   # reviews once a minute, pays or explains
npm run treasury -- agent once                              # does what there is to do and ends, for a clock (docs/always-on.md)
npm run treasury -- history                                 # every move with its reason
```

Networks: `stellar`, `base`, `solana`, `arc`, `arbitrum`, `avalanche`.

Over HTTP: `npm run api` starts the API for that treasury and saves two keys in `.env.treasury`, one for the console (`STARLY_ADMIN_KEY`) and one for your code (`STARLY_API_KEY`). It does not start if the owner's key is in `.env.treasury`, or if `.env.owner` is next to it and `HOST` lets other computers in. It also does what `treasury -- agent` does, so run one or the other, not both: they would sign with the same account at once. `GET /openapi.json` describes every route and needs no key. Ask with `POST /v1/treasuries/{id}/payments/check` before you pay, and send the same `reference` again if an answer never comes: a bill that was paid from there is not paid again. If you paid one another way, say so with `POST /v1/treasuries/{id}/payments/mark-paid` and the admin key. The SDK alone, without the API, asks the network, and Stellar remembers a payment for about a day (other networks, forever).

## Where things are

| Path | What |
|---|---|
| `contracts/policy-treasury/src/lib.rs` | The contract: rules, payments and `__check_auth`. Its tests are in `test.rs` |
| `contracts/policy-treasury/src/cctp.rs`, `oracle.rs` | Interfaces of Circle and Reflector |
| `contracts/bill-gate`, `agent/src/treasury/bill.ts` | The lock of signed bills, off until the owner turns it on ([decision](docs/adr/0010-bills-signed-by-the-supplier.md)). `state().gate` says if it is on. In `app/src/bills`: `Sign.tsx` is the supplier's page, `Signed.tsx` the company's side, and `Bills.tsx` the page to try to cheat it |
| `contracts/bill-desk`, `agent/src/treasury/desk.ts` | Where signed bills of suppliers on Stellar are paid ([decision](docs/adr/0012-signed-bills-paid-on-stellar.md)). To the treasury it is one more place, called `bills`. `state()` takes it out of `venues` and gives it apart, as `desk`. `app/src/bills/stellar.ts` is the supplier's side |
| `agent/src/treasury/people.ts`, `app/src/people` | Two people behind the owner ([decision](docs/adr/0011-two-people-behind-the-owner.md)). `readOrder` says what an order does or refuses it, `Two.tsx` is the owner's side and `Approve.tsx` the second person's page |
| `contracts/test-exchange`, `contracts/test-dollars` | Only for testnet |
| `agent/src/treasury/rules.ts` | What to do and why. Pure functions, imports nothing |
| `agent/src/treasury/core.ts` | What a treasury can do: read it, review it, change its rules |
| `agent/src/treasury/network.ts` | Signing, sending and waiting, without sending twice. `Signer` is whoever can sign: a key, or a person who signed in |
| `agent/src/treasury/addresses.ts` | The networks, and what an address looks like on each one. No network calls, so the page that reads an order can use it |
| `agent/src/treasury/direct.ts`, `opening.ts` | Payments on Stellar itself, and opening a treasury with test money |
| `app/src/treasury/wallets.ts` | Signing in with a wallet. It loads only when somebody asks |
| `agent/src/treasury/mcp.ts` | What an AI can do with an API key, over MCP. Served at `/mcp` by `npm run api` |
| `account/` | Signing in with an email, with Privy. Its own package: only needed with `VITE_PRIVY_APP_ID` (see `app/.env.example`) |
| `agent/src/treasury/trip.ts` | Dollars the owner sends abroad: saves each step before sending it, imports nothing |
| `agent/src/treasury/pay.ts` | Paying bills, by the agent or by the owner |
| `agent/src/treasury/crosschain.ts` | Networks, addresses, Circle's fee and arrivals |
| `agent/src/treasury/x402.ts` | Buying from a paid service |
| `agent/src/treasury/sdk.ts` | What others import: named networks, plain numbers, and transactions ready for the owner to sign |
| `agent/src/treasury/keys.ts`, `risk.ts` | What each API key may do, and risk and yield with other limits. Pure functions |
| `agent/src/treasury/gateway.ts` | Every route of the API, without HTTP. The console runs it in the browser |
| `agent/src/treasury/api.ts`, `api-cli.ts`, `agent/openapi.json` | The server, its command and its description |
| `agent/src/treasury/theft-e2e.ts`, `proofs.ts` | The stolen key, and the check of every link in the README |
| `docs/architecture.md`, `docs/adr` | The parts, what they must withstand, and why each big decision was taken |
| `docs/market.md` | Every market figure, with its source, its limits and the arithmetic |
| `agent/treasury.json` | Contract addresses, WASM hash and default policy |
| `app/src/treasury` | The app. It imports the agent's code, so a change there reaches both |
| `app/src/console` | Projects, keys, usage, risk, networks, protocols and the pages for developers |
| `contracts/bridge-router`, `agent/src/bridge/`, `app/src/bridge/` | The first module, described in [docs/bridge.md](docs/bridge.md) |

## Rules for changes

- Testnet only. Never write, print or commit a secret key (`S…`) or a seed phrase.
- Before changing a decision in `docs/adr`, write a new record that replaces it. `architecture.test.ts` checks them.
- Before sending the owner's money, write the hash down, and ask `outcome` before trying again.
- A limit belongs in the contract. The agent may be stricter, never the only one checking.
- Every rule needs a test that breaks it and expects the exact error.
- Every order of the agent carries a reason, and when it does nothing it says why.
- The app shows people plain words: "account", "dollars", "proof". No blockchain terms, except in the console's Build pages. Text lives in `copy.ts`, in English and Spanish.
- A new route goes in `gateway.ts` and in `openapi.json`. The test fails if one is missing.
- After changing the contract: `cargo test`, `stellar contract build`, `npm run treasury -- upload`, run the testnet scripts, `npm run showcase`, and update the hashes in the README, then `npm run proofs`. They must all come from the same WASM.
- Commits in English, Conventional Commits.
