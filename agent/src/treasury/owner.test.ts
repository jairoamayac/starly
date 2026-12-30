/** The owner's key stays apart from the server, and signs only what it read. Run: npm test */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { holdsOwner, readCall, shown, splitOwner } from "./owner.ts";
import { EXAMPLE, checkAction } from "./sdk.ts";

const OTHER = "CDEKEMAFP5TTZX6XANQ6GI4STQOPOFAVXLCUAYLB6L5K3F764CXGBQLR",
  owner = Keypair.random(),
  agent = Keypair.random().publicKey();
const paper = (ops: any[], who = owner.publicKey()) => {
  const b = new TransactionBuilder(new Account(who, "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET });
  ops.forEach((o) => b.addOperation(o));
  return b.setTimeout(60).build().toXDR();
};
const read = (x: string) => readCall(x, Networks.TESTNET, EXAMPLE, owner.publicKey());
const set = new Contract(EXAMPLE).call("set_agent", new Address(agent).toScVal());

test("the owner's key leaves the server's file, with its treasury, and nothing else moves", () => {
  const old =
    "TREASURY_ID=C1\nTREASURY_OWNER_SECRET=one\nTREASURY_AGENT_SECRET=a1\nSTARLY_API_KEY=k\nTREASURY_ID=C2\nTREASURY_OWNER_SECRET=two\nTREASURY_AGENT_SECRET=a2\n";
  const { server, owner: apart } = splitOwner(old);
  assert.equal(
    server,
    "TREASURY_ID=C1\nTREASURY_AGENT_SECRET=a1\nSTARLY_API_KEY=k\nTREASURY_ID=C2\nTREASURY_AGENT_SECRET=a2\n",
  );
  assert.equal(apart, "TREASURY_OWNED=C1\nTREASURY_OWNER_SECRET=one\nTREASURY_OWNED=C2\nTREASURY_OWNER_SECRET=two\n");
  assert.ok(holdsOwner(old) && !holdsOwner(server));
  assert.deepEqual(splitOwner(server), { server, owner: "" });
});
test("the server does not start with the owner's key in its file or around it", () => {
  const dir = mkdtempSync(join(tmpdir(), "starly-owner-")),
    run = (env = {}) =>
      spawnSync(
        process.execPath,
        ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("./api-cli.ts", import.meta.url))],
        { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: "utf8", timeout: 30_000 },
      );
  try {
    writeFileSync(
      join(dir, ".env.treasury"),
      `TREASURY_ID=${EXAMPLE}\nTREASURY_OWNER_SECRET=${owner.secret()}\nTREASURY_AGENT_SECRET=${Keypair.random().secret()}\n`,
    );
    const env = `TREASURY_ID=${EXAMPLE}\nTREASURY_AGENT_SECRET=${Keypair.random().secret()}\n`;
    for (const r of [run(), (rmSync(join(dir, ".env.treasury")), run({ TREASURY_OWNER_SECRET: owner.secret() }))]) {
      assert.equal(r.status, 1);
      assert.match(r.stderr, /owner's key is within reach/);
      assert.ok(!r.stderr.includes(owner.secret()) && !r.stdout.includes(owner.secret()));
    }
    // Apart, but on the same computer: other computers must not reach it.
    writeFileSync(join(dir, ".env.treasury"), env);
    writeFileSync(join(dir, ".env.owner"), `TREASURY_OWNER_SECRET=${owner.secret()}\n`);
    const open = run({ HOST: "0.0.0.0" });
    assert.equal(open.status, 1);
    assert.match(open.stderr, /owner's key is on this computer/);
    assert.ok(!open.stderr.includes(owner.secret()));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("the owner reads what they sign, and only signs for their own treasury", () => {
  assert.deepEqual(read(paper([set])), { method: "set_agent", args: [agent] });
  assert.equal(shown([500n, new Uint8Array([1, 171]), "Ana"]), '["500","01ab","Ana"]');
  const move = Operation.payment({ destination: agent, asset: Asset.native(), amount: "1" });
  assert.throws(() => read(paper([move])), /not one call/);
  assert.throws(() => read(paper([set, move])), /not one call/);
  assert.throws(() => read(paper([new Contract(OTHER).call("set_paused", nativeToScVal(true))])), /another contract/);
  assert.throws(
    () => read(paper([new Contract(EXAMPLE).call("allocate", nativeToScVal(1))])),
    /not something the owner signs/,
  );
  assert.throws(() => read(paper([set], agent)), /not from this owner/);
});
test("giving the work to another agent needs a real account", () => {
  checkAction({ do: "agent", to: agent });
  for (const to of [EXAMPLE, "G", "", undefined, owner.secret()])
    assert.throws(() => checkAction({ do: "agent", to } as any), /public address/);
});
