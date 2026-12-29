/** The connection fails at every step, before or after the network gets the order. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { travel, type Trip } from "./trip.ts";

type Signed = (hash: string, since: number) => void;
const SINCE = Date.now() + 240_000; // a wallet: signed now, good for five minutes
/** A small network: it knows what it received, and fails once where it is told. */
function network(cut?: { at: string; lost: boolean }) {
  const seen = new Set<string>(),
    count: Record<string, number> = {};
  let n = 0,
    down = cut;
  const order = async (kind: string, signed?: Signed) => {
    const hash = `${kind}-${++n}`,
      fail = down?.at === kind;
    signed?.(hash, SINCE);
    if (!fail || down!.lost) {
      seen.add(hash);
      count[kind] = (count[kind] ?? 0) + 1;
    }
    if (fail) {
      down = undefined;
      throw Object.assign(new Error("cut"), { hash });
    }
    return hash;
  };
  return {
    count,
    outcome: async (h: string) => (seen.has(h) ? ("done" as const) : ("never" as const)),
    withdraw: (s: Signed) => order("withdraw", s),
    prepare: () => order("prepare"),
    burn: async (s: Signed) => {
      await order("approve");
      return order("burn", s);
    },
  };
}

for (const at of ["none", "withdraw", "prepare", "approve", "burn"])
  for (const lost of [false, true])
    test(`cut at ${at}, ${lost ? "the answer is lost" : "it never left"}: one payment, no phantom`, async () => {
      const net = network({ at, lost }),
        saved = new Map<string, Trip>();
      const go = () =>
        travel(
          [...saved.values()][0] ?? null,
          net,
          (x) => saved.set(x.id, x),
          (id) => saved.delete(id),
        );
      const first = await go().then(
        () => "ok",
        () => "cut",
      );
      assert.equal(first, at === "none" ? "ok" : "cut");
      if (first === "cut") {
        assert.ok(
          [...saved.values()].every((x) => x.stage !== "sent"),
          "it never says sent without knowing",
        );
        await go();
      }
      assert.equal(net.count.withdraw, 1);
      assert.equal(net.count.burn, 1);
      assert.equal(saved.size, 1);
      const [x] = saved.values();
      assert.equal(x.stage, "sent");
      assert.equal(await net.outcome(x.tx!), "done");
    });

test("when the network cannot say, nothing is sent again and the trip is kept", async () => {
  for (const at of ["withdraw", "burn"]) {
    const net = network({ at, lost: true }),
      saved = new Map<string, Trip>();
    const go = (outcome = net.outcome) =>
      travel(
        [...saved.values()][0] ?? null,
        { ...net, outcome },
        (x) => saved.set(x.id, x),
        (id) => saved.delete(id),
      );
    await assert.rejects(go());
    const before = { ...net.count };
    await assert.rejects(
      go(async () => {
        throw new Error("unknown");
      }),
    );
    assert.deepEqual(net.count, before);
    assert.equal(saved.size, 1);
    assert.equal((await go()).stage, "sent"); // and once it can say, the trip ends
    assert.deepEqual([net.count.withdraw, net.count.burn], [1, 1]);
  }
});

test("an order the network rejects for sure leaves nothing behind", async () => {
  const saved = new Map<string, Trip>(),
    net = {
      ...network(),
      withdraw: async (s: Signed) => {
        s("w", SINCE);
        throw new Error("rejected");
      },
    };
  await assert.rejects(
    travel(
      null,
      net,
      (x) => saved.set(x.id, x),
      (id) => saved.delete(id),
    ),
  );
  assert.equal(saved.size, 0);
});

test("what a wallet signed is asked about from its own last minute, not from when it was signed", async () => {
  for (const at of ["withdraw", "burn"]) {
    const net = network({ at, lost: true }),
      saved = new Map<string, Trip>(),
      asked: number[] = [];
    const go = () =>
      travel(
        [...saved.values()][0] ?? null,
        {
          ...net,
          outcome: (h, since) => {
            asked.push(since);
            return net.outcome(h);
          },
        },
        (x) => saved.set(x.id, x),
        (id) => saved.delete(id),
      );
    await assert.rejects(go());
    await go();
    assert.ok(asked.includes(SINCE), at);
  }
});
