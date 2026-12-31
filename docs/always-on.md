# An agent that is always on, without a server of your own

On the page, the agent works while the page is open. `npm run treasury -- agent` works all day, on a computer that is on all day. If you have neither, any clock can call it. This does what there is to do, says why, and ends:

```bash
npm run treasury -- agent once
```

It puts idle money to work, moves it when a place is no longer allowed or runs short of cash, and pays the bills in its file (`agent/.bills.json`). If it could not do its work, it ends with an error, so whoever calls it notices. Our [full run](../.github/workflows/testnet.yml) does this on a clean machine: one call invests, and the next one brings back 20 dollars and pays a bill.

## With GitHub, for free

1. **Make the agent**, from `agent/`: `npm run treasury -- join ID`, with the address of the treasury you opened on the page. It shows the agent's public address, and you approve it as the owner in the console, in "Connect an AI".
2. **Make a private repository** and save there two things from `agent/.env.treasury`: `TREASURY_ID` as a variable, and `TREASURY_AGENT_SECRET` as a secret (Settings, Secrets and variables, Actions).
3. **Add this file** to it, as `.github/workflows/agent.yml`:

```yaml
name: Treasury agent
on:
  schedule: [{ cron: "*/30 * * * *" }] # GitHub can start it a few minutes late
  workflow_dispatch:
concurrency: treasury-agent # never two at once
permissions: {}
jobs:
  agent:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    defaults: { run: { working-directory: agent } }
    steps:
      - uses: actions/checkout@v4
        with: { repository: jairoamayac/starly } # better, add `ref:` with the commit you reviewed
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npm run treasury -- agent once
        env:
          TREASURY_ID: ${{ vars.TREASURY_ID }}
          TREASURY_AGENT_SECRET: ${{ secrets.TREASURY_AGENT_SECRET }}
```

Each run starts on a clean machine, so it has no file of bills: this is for the money that waits. To pay bills all day, use the [HTTP API](developers.md) on a server.

**What you risk.** The agent's key now lives in GitHub. If somebody takes it, the contract still holds: no stranger gets a dollar, and what could leave is the figure on your first screen. The owner's key never goes there.
