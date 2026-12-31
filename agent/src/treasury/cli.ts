/**
 * Starly from the terminal (testnet).
 *
 *   npm run treasury -- create         new treasury with fresh testnet keys (the owner's goes to .env.owner)
 *   npm run treasury -- join ID        a new agent, made here, for a treasury you already have; its owner approves it
 *   npm run treasury -- status [ID]    balance, places, rates and what the agent would do
 *   npm run treasury -- history [ID]   every move with its reason
 *   npm run treasury -- agent [ID]     run the agent; one review a minute until you stop it
 *   npm run treasury -- agent once     do what there is to do now and end, for a clock that calls it (docs/always-on.md)
 *   npm run treasury -- refill [N]     top up the demo dispenser (1,000 each time) and the test exchange
 *   npm run treasury -- refill until 40000    the same, only as many times as it takes to hold that much
 *   npm run treasury -- approve NETWORK ADDRESS "NAME"    the owner lets the agent pay someone
 *   npm run treasury -- sign TRANSACTION    shows what the console prepared and, if you say yes, the owner signs it
 *   npm run treasury -- bill "NAME" AMOUNT REFERENCE      hand the agent a bill; "agent" pays it
 *   npm run treasury -- upload         publish the built contracts and point treasury.json at them
 *   npm run treasury:e2e               full cycle against the real Blend and DeFindex contracts
 *   npm run pay:e2e                    the agent pays on other networks, and is refused (pay-e2e.ts)
 *   npm run x402:e2e                   the treasury buys from a paid service (x402-e2e.ts)
 *   npm run theft:e2e                  the agent's key is stolen: how much can leave (theft-e2e.ts)
 *   npm run proofs                     checks on each network every transaction in the README
 */
import { appendFileSync, chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Horizon, Keypair, Operation, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { again, createTreasury, decide, toHex, worstCase } from "./core.ts";
import { PAY_NETWORKS, addressOf, createCrosschain, networkByDomain, payeeKey, validAddress } from "./crosschain.ts";
import { OWNER_ENV, SERVER_ENV, holdsOwner, readCall, shown, splitOwner } from "./owner.ts";
import { createPayer, held } from "./pay.ts";
import { billNumber, sameBill, type Bill } from "./rules.ts";

const save = (file: string, text: string) => {
  appendFileSync(file, text, { mode: 0o600 });
  chmodSync(file, 0o600);
};
if (existsSync(SERVER_ENV) && holdsOwner(readFileSync(SERVER_ENV, "utf8"))) {
  const { server, owner } = splitOwner(readFileSync(SERVER_ENV, "utf8"));
  save(OWNER_ENV, owner); // first, so that a crash in between never loses it
  writeFileSync(`${SERVER_ENV}.new`, server, { mode: 0o600 });
  renameSync(`${SERVER_ENV}.new`, SERVER_ENV);
  console.error(`The owner's key is now in agent/${OWNER_ENV}, apart from the server's.`);
}
for (const file of [SERVER_ENV, OWNER_ENV]) if (existsSync(file)) process.loadEnvFile(file);
const cfg = JSON.parse(readFileSync("treasury.json", "utf8"));
const t = createTreasury(cfg);
const x = createCrosschain(t);
const payer = createPayer(t, x);
/** The agent's inbox: bills it has not paid yet. */
const BILLS = ".bills.json";
/** Paid ones stay, marked: Stellar forgets which bills it paid after a day, and this file does not. */
type Saved = Bill & { paid?: boolean };
const saved = (): Saved[] => (existsSync(BILLS) ? JSON.parse(readFileSync(BILLS, "utf8")) : []);
const bills = () => saved().filter((b) => !b.paid);
const keepBills = (b: Saved[]) => writeFileSync(BILLS, JSON.stringify(b, null, 2));
const [cmd = "status", arg, ...rest] = process.argv.slice(2);
const usd = (n: number) => n.toFixed(4).padStart(12);

const key = (name: string) => {
  const s = process.env[name];
  if (!s) throw new Error(`${name} is missing: run "npm run treasury -- create" first`);
  return Keypair.fromSecret(s);
};

async function create() {
  const [owner, agent] = [Keypair.random(), Keypair.random()];
  await Promise.all([t.fund(owner.publicKey()), t.fund(agent.publicKey())]);
  const [cash, d] = await Promise.all([
    t.getTestDollars(owner, 5000),
    t.deploy(agent, owner.publicKey(), agent.publicKey()),
  ]);
  const dep = await t.deposit(owner, d.id, cash.amount);
  return { owner, agent, id: d.id, amount: cash.amount, hashes: { deploy: d.hash, deposit: dep.hash } };
}

/** Blend's faucet gives 1,000 test dollars to each new account; pass them on to the dispenser. */
/** `times`, or as many as it takes for the dispenser to hold `floor`. Each demo takes 500 from it. */
async function refill(times: number, floor = Infinity) {
  const { faucet } = JSON.parse(readFileSync("deployments.json", "utf8")).blend;
  const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
  const one = async () => {
    const kp = Keypair.random();
    await t.fund(kp.publicKey());
    const res = await fetch(`${faucet}?userId=${kp.publicKey()}`);
    if (!res.ok) throw new Error(`Blend faucet ${res.status}`);
    const tx = TransactionBuilder.fromXDR((await res.text()).trim(), cfg.passphrase);
    tx.sign(kp);
    await horizon.submitTransaction(tx);
    await t.give(kp, cfg.testDollars, 1000);
  };
  // The faucet signs from one account, so its transactions go one after another.
  let ok = 0;
  for (let i = 0; i < times && (await t.dollarsOf(cfg.testDollars)) < floor; i++)
    await one().then(
      () => ok++,
      (e) => console.error(`skipped: ${e.message}`),
    );
  console.log(`added ${ok * 1000}; the dispenser holds ${await t.dollarsOf(cfg.testDollars)}`);
  // The exchange too, so that payments to other networks do not have to buy first.
  const kp = Keypair.random();
  await t.fund(kp.publicKey());
  await x.stock(kp, 3000, 0);
  console.log("the exchange holds at least 3000");
}

/** Publishes what `stellar contract build` left in contracts/target, with a throwaway account. */
async function upload() {
  const wasm = (name: string) => readFileSync(`../contracts/target/wasm32v1-none/release/${name}.wasm`);
  const put = async (name: string) => {
    const code = wasm(name);
    const hash = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", code)));
    const r = await t.send(kp, Operation.uploadContractWasm({ wasm: code }));
    console.log(`${name} ${hash}  ${t.link(r.hash)}`);
    return hash;
  };
  const kp = Keypair.random();
  await t.fund(kp.publicKey());
  cfg.wasmHash = await put("policy_treasury");
  cfg.billGate = await put("bill_gate");
  cfg.billDesk = await put("bill_desk");
  if (!cfg.cctp.exchange) {
    const d = await t.deployContract(kp, await put("test_exchange"), [cfg.asset.contract, cfg.cctp.usdc]);
    cfg.cctp.exchange = d.id;
    console.log(`exchange ${d.id}  ${t.link(d.hash)}`);
  }
  await x.stock(kp, 1000);
  console.log(`the exchange holds ${await x.balance(cfg.cctp.exchange)} of Circle's test dollars`);
  writeFileSync("treasury.json", `${JSON.stringify(cfg, null, 2)}\n`);
}

async function e2e() {
  let failed = 0;
  const check = (name: string, ok: boolean, extra = "") => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? `  ${extra}` : ""}`);
    if (!ok) failed++;
  };
  const near = (a: number, b: number, by = 0.001) => Math.abs(a - b) <= by;

  const c = await create();
  console.log(`treasury ${c.id}`);
  check("deployed and funded", c.amount > 0, t.link(c.hashes.deposit));

  const s0 = await t.state(c.id);
  check("reads its own policy and balance", s0.cap === cfg.policy.cap && near(s0.idle, c.amount));
  const r1 = await t.step(c.agent, c.id);
  check("agent puts money to work", r1.plan.do === "allocate", r1.hash && t.link(r1.hash));
  const s1 = await t.state(c.id);
  check("total is unchanged by the move", near(s1.total, c.amount, 0.01), `total ${s1.total}`);
  check("limit used is recorded", s1.used > 0 && s1.idle >= s1.minIdle);
  const held = s1.venues.find((v) => v.value > 0)!;

  for (const [name, code, run] of [
    [
      "over the limit is refused on the network",
      "OverCap",
      () => t.attemptAllocate(c.agent, c.id, held.id, s1.left + 1),
    ],
    [
      "a place not allowed is refused on the network",
      "VenueNotAllowed",
      () => t.attemptAllocate(c.agent, c.id, "blend_v2", 1),
    ],
    ["the agent cannot take the money", "NotOwner", () => t.attemptTake(c.agent, c.id, 10)],
  ] as const) {
    const a = await run();
    check(name, a.refused && a.code === code, `${a.code} ${t.link(a.hash)}`);
  }

  // Both kinds of place, there and back, in a fresh allowance.
  await t.setPolicy(c.owner, c.id, { ...cfg.policy, cap: 10_000, minIdle: 0 });
  const go = {
    do: "allocate",
    code: "test",
    reason: "End to end check",
    name: "DeFindex",
    venue: "defindex",
    amount: 20,
  } as const;
  const put = await t.agentMove(c.agent, c.id, go);
  const s2 = await t.state(c.id);
  check(
    "DeFindex holds the money",
    near(s2.venues.find((v) => v.id === "defindex")!.value, 20, 0.05),
    t.link(put.hash),
  );
  const back = await t.agentMove(c.agent, c.id, {
    ...go,
    do: "recall",
    amount: s2.venues.find((v) => v.id === "defindex")!.value,
  });
  check(
    "DeFindex gives it back",
    near(back.result === undefined ? 0 : Number(back.result) / 1e7, 20, 0.05),
    t.link(back.hash),
  );

  // Interest accrues between simulation and execution; taking out everything must still work.
  await t.setPaused(c.owner, c.id, true);
  const s3 = await t.state(c.id);
  check("paused: the agent waits", decide(s3).do === "wait");
  const p = await t.attemptAllocate(c.agent, c.id, held.id, 1);
  check("paused: the network refuses the agent", p.refused && p.code === "Paused", t.link(p.hash));
  const h3 = s3.venues.find((v) => v.id === held.id)!;
  await t.ownerRecall(c.owner, c.id, held.id, h3.value, "Owner brings it back");
  const s4 = await t.state(c.id);
  check("paused: the owner still recalls everything", near(s4.idle, s4.total, 0.001));
  check("nothing was lost and interest is counted", s4.earned > -0.01, `earned ${s4.earned.toFixed(7)}`);
  const w = await t.withdraw(c.owner, c.id, c.owner.publicKey(), s4.idle);
  check("the owner withdraws it all", near((await t.state(c.id)).total, 0, 0.001), t.link(w.hash));
  const h = await t.history(c.id, (await t.server.getLatestLedger()).sequence - 200);
  check(
    "history explains every agent move",
    h.filter((m) => m.kind === "allocated" || m.kind === "recalled").every((m) => !!m.reason) && h.length >= 8,
    `${h.length} entries`,
  );
  console.log(failed ? `${failed} checks failed` : "all checks passed");
  process.exit(failed ? 1 : 0);
}

if (cmd === "sign") {
  const owner = key("TREASURY_OWNER_SECRET"),
    { method, args } = readCall(arg ?? "", cfg.passphrase, process.env.TREASURY_OWNED ?? "", owner.publicKey());
  // The signature goes to the output and everything else apart, so that it can be piped.
  console.error(`Treasury ${process.env.TREASURY_OWNED}\nThe owner signs: ${method}(${args.map(shown).join(", ")})`);
  if (rest[0] !== "--yes") {
    const ask = createInterface({ input: process.stdin, output: process.stderr }),
      said = await ask.question("Sign it? (y/N) ");
    ask.close();
    if (!/^(y|yes|s|si|sí)$/i.test(said.trim())) {
      console.error("Not signed.");
      process.exit(1);
    }
  }
  const tx = TransactionBuilder.fromXDR(arg!, cfg.passphrase);
  tx.sign(owner);
  console.log(tx.toXDR());
} else if (cmd === "create") {
  const c = await create();
  save(OWNER_ENV, `TREASURY_OWNED=${c.id}\nTREASURY_OWNER_SECRET=${c.owner.secret()}\n`);
  save(SERVER_ENV, `TREASURY_ID=${c.id}\nTREASURY_AGENT_SECRET=${c.agent.secret()}\n`);
  console.log(
    `treasury ${c.id} with ${c.amount} test dollars.\nThe agent's key is in agent/${SERVER_ENV}, for the server. The owner's is in agent/${OWNER_ENV}: do not copy that one to a server. Git ignores both.`,
  );
} else if (cmd === "join") {
  if (!arg || !StrKey.isValidContract(arg)) throw new Error("usage: join ID, the address of your treasury (C...)");
  // The same agent if it was asked before and the owner has not answered yet.
  const mine = process.env.TREASURY_ID === arg && process.env.TREASURY_AGENT_SECRET,
    agent = mine ? Keypair.fromSecret(mine) : Keypair.random();
  if ((await t.state(arg)).agent !== agent.publicKey()) {
    await t.fund(agent.publicKey());
    if (!mine) save(SERVER_ENV, `TREASURY_ID=${arg}\nTREASURY_AGENT_SECRET=${agent.secret()}\n`);
    console.log(
      `This server's agent is\n\n  ${agent.publicKey()}\n\nPaste it in the console, in "Connect an AI", and approve it as the owner. Waiting...`,
    );
    while ((await again(() => t.state(arg))).agent !== agent.publicKey()) await new Promise((r) => setTimeout(r, 4000));
  }
  console.log("Approved: this server moves that treasury now. Start it with: npm run api");
} else if (cmd === "refill") {
  if (arg !== "until") await refill(Number(arg ?? 5));
  else {
    const floor = Number(rest[0]);
    if (!(floor > 0 && floor <= 100_000)) throw new Error("usage: refill until AMOUNT, up to 100000");
    await refill(floor / 1000 + 10, floor); // ten more, for the ones that Blend's faucet turns away
    if ((await t.dollarsOf(cfg.testDollars)) < floor) throw new Error("The dispenser is still short. Try again later.");
  }
} else if (cmd === "upload") {
  await upload();
} else if (cmd === "e2e") {
  await e2e();
} else {
  const id =
    (["approve", "bill"].includes(cmd) || arg === "once" ? undefined : arg) ??
    process.env.TREASURY_ID ??
    cfg.showcase?.id;
  if (!id) throw new Error('no treasury yet: run "npm run treasury -- create"');
  if (cmd === "status") {
    const s = await t.state(id);
    console.log(
      `${id}${s.paused ? "  PAUSED" : ""}\n  total  ${usd(s.total)}   earned ${s.earned.toFixed(7)}\n  ready  ${usd(s.idle)}   limit ${s.used} of ${s.cap} used`,
    );
    for (const v of s.venues)
      console.log(
        `  ${v.name.padEnd(11)}${usd(v.value)}   ${v.rate ? `${v.rate.aprPct.toFixed(2)}%`.padStart(7) : "no rate"}  ${v.allowed ? "allowed" : "not allowed"}`,
      );
    console.log(
      `  dollar ${s.price ? `$${s.price.usd.toFixed(4)} (floor $${s.minPrice})` : "no price"}   up to ${s.maxPayment} per payment, delivery up to ${s.maxFee}`,
    );
    for (const p of s.payees)
      console.log(
        `  pays ${p.name}: ${networkByDomain(p.domain)?.name ?? p.domain} ${addressOf(p)}${p.allowed ? "" : "  OFF"}`,
      );
    const w = worstCase(s);
    console.log(
      `  if the agent's key were stolen now: 0 to a stranger, up to ${w.out.toFixed(2)} to ${w.people} approved, ${w.stays.toFixed(2)} stays; ${w.next.toFixed(2)} more when the limit starts again`,
    );
    for (const b of bills()) console.log(`  bill ${b.reference}: ${b.amount}`);
    console.log("  next: ", decide(s, held(s, bills())));
  } else if (cmd === "history") {
    for (const m of await t.history(id))
      console.log(
        m.at,
        m.kind.padEnd(11),
        (m.venue ?? "").padEnd(10),
        usd(m.amount ?? 0),
        m.reason ?? "",
        t.link(m.tx),
      );
  } else if (cmd === "approve") {
    const [address = "", name = ""] = rest;
    const net = PAY_NETWORKS.find((n) => n.id === arg);
    if (!net || !validAddress(net, address) || !name)
      throw new Error(`usage: approve ${PAY_NETWORKS.map((n) => n.id).join("|")} ADDRESS "NAME"`);
    console.log(t.link((await payer.approve(key("TREASURY_OWNER_SECRET"), id, net, address, name)).hash));
  } else if (cmd === "bill") {
    const [amount, reference, payOn] = [Number(rest[0]), rest[1], rest[2]];
    const p = (await t.state(id)).payees.find((q) => q.name === arg);
    if (!p || !(amount > 0) || !reference || (payOn && !(/^\d{4}-\d\d-\d\d$/.test(payOn) && Date.parse(payOn) > 0)))
      throw new Error('usage: bill "NAME OF AN APPROVED PAYEE" AMOUNT REFERENCE [DAY TO PAY IT, LIKE 2027-01-15]');
    const b = {
        domain: p.domain,
        wallet: p.wallet,
        amount: Math.floor(amount * 100) / 100,
        reference: billNumber(reference),
        ...(payOn && { payOn }),
      },
      before = saved().find((q) => sameBill(q, b));
    if (before)
      throw new Error(`Bill ${b.reference} from ${p.name} ${before.paid ? "was already paid" : "is already waiting"}`);
    keepBills([...saved(), b]);
    console.log(`saved; "npm run treasury -- agent" pays it`);
  } else if (cmd === "agent") {
    const agent = key("TREASURY_AGENT_SECRET");
    for (;;) {
      let more = false;
      try {
        // Bills go first, and what they need is not put to work.
        for (const b of bills()) {
          const r = await payer.settle(agent, id, b, (p, h) =>
            console.log(
              new Date().toISOString(),
              p.do,
              "amount" in p ? `${p.amount} ${p.name}` : "",
              p.reason,
              h ? t.link(h) : "",
            ),
          );
          if (r.done) keepBills(saved().map((q) => (sameBill(q, b) ? { ...q, paid: true } : q)));
        }
        const { plan, hash } = await t.step(agent, id, held(await t.state(id), bills()));
        console.log(
          new Date().toISOString(),
          plan.do,
          "venue" in plan ? `${plan.amount} ${plan.name}` : "",
          plan.reason,
          hash ? t.link(hash) : "",
        );
        more = plan.do !== "wait";
      } catch (e) {
        console.error(new Date().toISOString(), (e as Error).message);
        if (arg === "once") process.exitCode = 1;
      }
      if (arg !== "once") await new Promise((r) => setTimeout(r, 60_000));
      else if (!more) break;
    }
  } else throw new Error(`unknown command ${cmd}`);
}
