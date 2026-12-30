import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { aiFrom, askAi, modelOf, type AnyAi } from "./any-ai.ts";

/** A stand-in for a provider: it answers what the test says, in order, and keeps what it was asked. */
async function provider(answers: { status?: number; body: unknown }[]) {
  const asked: { path: string; key: string; body: any }[] = [];
  const s = createServer(async (q, r) => {
    let b = "";
    for await (const x of q) b += x;
    asked.push({ path: q.url!, key: q.headers.authorization!, body: b && JSON.parse(b) });
    const a = answers.shift()!;
    r.writeHead(a.status ?? 200, { "content-type": "application/json" }).end(JSON.stringify(a.body));
  }).listen(0, "127.0.0.1");
  await once(s, "listening");
  const ai: AnyAi = { name: "groq", url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, key: "secret-key-1" };
  return { ai, asked, close: () => s.close() };
}
const say = (content: string) => ({ body: { choices: [{ message: { role: "assistant", content } }] } });
const use = (name: string, args: unknown) => ({
  body: {
    choices: [
      {
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "c1", type: "function", function: { name, arguments: JSON.stringify(args) } }],
          extra: "a mark of the provider",
        },
      },
    ],
  },
});
const paid: unknown[] = [],
  tools = {
    listTools: async () => ({
      tools: [
        {
          name: "pay",
          description: "Pays",
          inputSchema: {
            $schema: "x",
            type: "object",
            additionalProperties: false,
            required: ["to"],
            properties: { to: { type: "string", pattern: "^0x", description: "Who" } },
          },
        },
      ],
    }),
    callTool: async (q: { arguments: Record<string, unknown> }) => {
      paid.push(q.arguments);
      return { content: [{ type: "text", text: "not_paid: nobody approved them" }] };
    },
  };

test("the key goes only where its owner says", () => {
  assert.equal(aiFrom({}), null);
  assert.equal(aiFrom({ AI_PROVIDER: "groq", AI_API_KEY: " " }), null);
  assert.throws(() => aiFrom({ AI_API_KEY: "k" }), /AI_PROVIDER/);
  assert.throws(() => aiFrom({ AI_API_KEY: "k", AI_URL: "http://example.com/v1" }), /https/);
  assert.equal(aiFrom({ AI_API_KEY: "k", AI_PROVIDER: "Gemini" })!.url.startsWith("https://generativelanguage."), true);
  assert.equal(aiFrom({ AI_API_KEY: "k", AI_URL: "https://ai.example.com/v1/" })!.url, "https://ai.example.com/v1");
});

test("it uses the tools, hears the refusal and tells how it went", async () => {
  const p = await provider([use("pay", { to: "0xabc" }), say("They refused it.")]);
  const r = await askAi(p.ai, "m", tools, "Pay this");
  p.close();
  assert.deepEqual(paid, [{ to: "0xabc" }]);
  assert.equal(r.said, "They refused it.");
  assert.match(r.used[0].answer, /nobody approved/);
  const [first, second] = p.asked.map((x) => x.body);
  assert.deepEqual(first.tools[0].function.parameters, {
    type: "object",
    required: ["to"],
    properties: { to: { type: "string", description: "Who" } },
  });
  assert.equal(second.messages.at(-2).extra, "a mark of the provider");
  assert.equal(second.messages.at(-1).tool_call_id, "c1");
});

test("a full free plan is waited out, and the key never comes back in an error", async () => {
  const waits: number[] = [],
    p = await provider([
      { status: 429, body: {} },
      say("ok"),
      { status: 400, body: { error: "bad key secret-key-1" } },
      { status: 401, body: { error: "secret-key-1" } },
    ]);
  const ask = () => askAi(p.ai, "m", tools, "hi", async (ms) => void waits.push(ms));
  assert.equal((await ask()).said, "ok");
  assert.deepEqual(waits, [15_000]);
  await assert.rejects(ask, (e: Error) => /400/.test(e.message) && !e.message.includes("secret-key-1"));
  await assert.rejects(ask, (e: Error) => /did not accept/.test(e.message) && !e.message.includes("secret-key-1"));
  p.close();
});

test("without a chosen model it takes a small one that answers today, or asks", async () => {
  const p = await provider([
    { body: { data: [{ id: "whisper" }, { id: "openai/gpt-oss-120b" }, { id: "llama-4-70b" }] } },
    { status: 503, body: { error: "high demand" } },
    say("ok"),
    { body: { data: [{ id: "whisper" }] } },
  ]);
  assert.equal(await modelOf(p.ai), "llama-4-70b");
  await assert.rejects(modelOf(p.ai), /AI_MODEL.*whisper/);
  assert.equal(await modelOf({ ...p.ai, model: "mine" }), "mine");
  p.close();
});
