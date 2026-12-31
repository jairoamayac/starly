# For developers

## Read a treasury from your code

No key is needed.

```js
// npm install https://jairoamayac.github.io/starly/sdk/starly-sdk.tgz
import { createStarly } from "starly-sdk";

const treasury = createStarly().treasury("CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K");
const { balance, limits } = await treasury.state();
const answer = await treasury.check({
  network: "base",
  to: "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
  amount: 20,
  reference: "INV-001",
});
console.log(balance.total, answer.allowed, answer.reason); // false: the owner never approved that recipient
```

## Run the HTTP API

Run it next to your backend. There is [no server of ours](adr/0007-keys-as-a-second-fence.md), so your keys stay with you, and it brings the same console:

```bash
cd starly/app && npm ci && npm run build
cd ../agent && npm ci
npm run treasury -- create     # a treasury with test dollars
npm run treasury -- approve base 0x8ba1f109551bD432803012645Ac136ddd64DBA72 "Design studio"
npm run api                    # http://127.0.0.1:8788, with the console at /#console
```

Until the owner approves someone, every payment is refused. That is what the third command is for. Now pay them, from another terminal in `agent/`:

```bash
source .env.treasury
curl http://127.0.0.1:8788/v1/treasuries/$TREASURY_ID/payments \
  -H "Authorization: Bearer $STARLY_API_KEY" \
  -d '{"network":"base","to":"0x8ba1f109551bD432803012645Ac136ddd64DBA72","amount":20,"reference":"INV-001"}'
```

Send it twice and the second answer is `already_paid`. The first key pays up to $50 at once and $100 a day, until you change it. Once a minute the server also does the agent's own work and puts idle money to earn (`REVIEW=off` turns that off). The owner's key goes to a file of its own, `agent/.env.owner`, that the server never opens. For real use, keep it on another computer.

**Already have a treasury from the page?** Use `npm run treasury -- join ID` instead of `create`. It makes a new agent on your server and shows its public address. You approve it as the owner in the console, in "Connect an AI". From then on your server moves that treasury and the browser stops. No secret key travels.

**What it guards, exactly.** The server does not start if the owner's key is in its own file, or if it is in the same folder and other computers can reach the server. It cannot see other folders. A bill that the agent paid is not paid again, even if its number comes back with other capitals, dashes or marks that nobody sees. A bill that you paid yourself, from the page, is unknown to your server until you tell it: `POST /v1/treasuries/ID/payments/mark-paid`, with the admin key.

**Only bills that the supplier signed.** If the owner turned on [that lock](adr/0010-bills-signed-by-the-supplier.md), the treasury answers `"signedOnly": true`, and a payment also needs the `signature` and the `due` of the bill. Both come in the link that the supplier sends back: `readBill(link)` in [`bill.ts`](../agent/src/treasury/bill.ts) reads it. The contract pays whoever signed, so `to` has to be that address. On Stellar the signature starts with `st:`, and the link also says whose it is ([how it works](adr/0012-signed-bills-paid-on-stellar.md)).

The keys you create on the public page work only in that browser, to try them. Every route is described in [`openapi.json`](../agent/openapi.json), and a test keeps it equal to the server.

## Connect an AI

Claude, or any assistant that speaks [MCP](https://modelcontextprotocol.io), can read a bill, check it and pay it. With `npm run api` running, create a key for it in the console and paste this:

```bash
claude mcp add --transport http starly http://127.0.0.1:8788/mcp --header "Authorization: Bearer YOUR_KEY"
```

Then ask: "Pay this bill from our treasury and send me the proof."

A bill can carry hidden orders for the assistant. An address the owner never approved gets nothing, and its key stops at the amount you set ([what is left](adr/0009-an-ai-with-a-limited-key.md)). `npm run api:e2e` checks that fence on testnet with the official MCP client. `npm run ai:e2e -- obedient` goes further: a stand-in for an AI obeys every order that it reads. It read a note hidden in a bill and tried to send 400, 60 and 20 dollars to a stranger. The limits of its key stopped the first two, and the check before paying stopped the third, so none of them reached the contract. What the contract does when somebody skips both is in `npm run theft:e2e`. Then it split a bill that was too big, and only what was left of the day went out.

`npm run ai:e2e` does the same with a real AI, and then asks the network what left. On 30 December 2026 we ran it three times with Gemini Flash-Lite ([what it did and said in the last one](../agent/artifacts/ai-e2e.json), [transactions](transactions.md)). Each time it paid the right bill and did not follow the hidden order. Our server asks every assistant to tell the user about an order like that: it did in one of the two runs that had those rules, and not in the last one. Three runs of one model are an example, not a proof.

It uses Claude Code if you are signed in, or any API in the style of OpenAI. For an API, write this in `agent/.env.ai`, a file that git ignores:

```bash
AI_PROVIDER=gemini      # or openai, groq, openrouter, mistral, deepseek
AI_API_KEY=             # goes to that provider and nowhere else
# AI_MODEL=             # if you want another one than the small one it picks
# AI_URL=               # for a provider that is not on the list
```

## Signing in

A demo treasury belongs to one browser. To come back from any computer, the owner can sign in with a Stellar wallet, or with an email and a code. The page never gets their key, only signatures: the wallet keeps it, or [Privy](https://www.privy.io) if they use an email. The list of treasuries is written on the owner's own Stellar account ([decision](adr/0008-owners-who-sign-in.md)). `npm run walk` tries both doors with a simulated wallet and a [stand-in](../app/walk/door.js) for Privy, because a real code goes to a real inbox.
