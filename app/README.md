# Starly app

React + Vite. The treasury (`src/treasury`) needs no server: it talks to the Stellar testnet and to Circle's test API from the browser.

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # typecheck + production bundle in dist/
```

## Pictures and video

The 3D character, its props and its scenes live in `src/treasury/world`. `studio.html` is a photo studio with the same models, used only in development.

```bash
npm run dev                                   # in one terminal
npm run art                                   # renders public/art/*.webp again
npm run art http://localhost:5173 send work   # only some shots
```

`poster-wide` and `poster-tall` are the opening scene as a picture. They show while the 3D loads, so render them again if that scene changes.

To make a new picture or a scene for a video, add a shot in `src/treasury/world/studio.tsx`.

## Keeping it fast

- The page opens with text, one font file and a picture. Scrolling and 3D load after that, and only with a real graphics card: without one the scene froze the page for seconds, so each chapter shows its picture instead (`Story.tsx`).
- The Stellar SDK loads when someone nears the rates or opens a treasury. Keep it out of `store.ts`, which the first screen uses; anything that needs it goes in `session.ts`.
- `World.tsx` names the pieces of three.js it uses in `extend`. A new kind of element has to be added there or it will not draw.
- The scene lowers its resolution on devices that cannot keep up, and stops drawing when it is off screen.

## The earlier cash in and out module (`#bridge`)

It is the front of the Confluence routing agent and talks only to its API (`VITE_API_URL`, default `http://localhost:8787`).

### Views

| View | What it shows |
|---|---|
| **Swap** | Cash in or cash out in VES, COP, CLP or BRL from one screen. Live quote from the agent: Reflector reference rate, all-in rate, the winning route and every route it compared (P2P agent, pool credit, ramps). Confirm runs the order on testnet and shows each step with explorer links. |
| **Dashboard** | Pool assets, liquidity, outstanding credit, fees earned, share value, bond coverage. Live supply APR from Blend and DeFindex on mainnet. Bonded agents with credit and corridors. Ramps. Recent orders. |
| **Developers** | curl examples and the endpoint list. |

### Wallets

Stellar Wallets Kit v2 (Freighter, xBull, Albedo, Lobstr, Rabet, Hana and more). With a wallet, every Trustless Work and router transaction where you are the payer is signed by you: the agent pauses at `awaiting_signature` and the app asks your wallet. Without a wallet, **demo mode** uses the agent's testnet wallets so anyone can watch a full order.

The app helps a new testnet account get ready: Friendbot XLM, the USDC trustline and test USDC from the testnet DEX, each signed by your wallet.

English and Spanish with the toggle in the header.
