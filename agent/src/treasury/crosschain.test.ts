/** Circle's fee is asked again when Circle stumbles, and a real outage is told. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createCrosschain, networkByDomain } from "./crosschain.ts";

const base = networkByDomain(6)!,
  quote = [{ finalityThreshold: 2000, forwardFee: { low: 1, med: 1, high: 52_620 } }];
const ask = async (t: any, ...answers: (() => Response)[]) => {
  let asked = 0;
  t.mock.method(globalThis, "fetch", async () => answers[Math.min(asked++, answers.length - 1)]());
  const fee = await createCrosschain({} as any)
    .fee(base)
    .catch((e: Error) => e.message);
  return { fee, asked };
};
const good = () => Response.json(quote),
  busy = () => new Response("busy", { status: 503 }),
  empty = () => Response.json([]);
const cut = () => {
  throw new TypeError("fetch failed");
};

test("one stumble of Circle does not stop a payment", async (t) => {
  for (const stumble of [busy, empty, cut]) assert.deepEqual(await ask(t, stumble, good), { fee: 0.05262, asked: 2 });
});

test("if Circle keeps failing, it stops asking and says so", async (t) => {
  assert.deepEqual(await ask(t, busy), { fee: "Circle did not quote a fee. Try again in a moment.", asked: 3 });
});

test("a payment inside Stellar asks nobody", async (t) => {
  let asked = 0;
  t.mock.method(globalThis, "fetch", async () => {
    asked++;
    return good();
  });
  assert.equal(await createCrosschain({} as any).fee({ kind: "stellar" } as any), 0);
  assert.equal(asked, 0);
});
