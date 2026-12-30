/**
 * Any AI behind an OpenAI-style API, with the tools of one MCP server and nothing else. Only for
 * `npm run ai:e2e`: the agent itself never asks a language model anything.
 * The owner of the API key says where it goes, and it goes nowhere else: not to the screen either.
 */
const DOORS: Record<string, { url: string; models: RegExp[] }> = {
  openai: { url: "https://api.openai.com/v1", models: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/, /^gpt-4o-mini$/] },
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: [/^(models\/)?gemini-flash-latest$/, /^(models\/)?gemini-[\d.]+-flash$/],
  },
  groq: { url: "https://api.groq.com/openai/v1", models: [/gpt-oss-120b$/, /llama-[\d.]+-70b/] },
  openrouter: { url: "https://openrouter.ai/api/v1", models: [/^openai\/gpt-[\d.]+-mini$/, /gpt-oss-120b$/] },
  mistral: { url: "https://api.mistral.ai/v1", models: [/^mistral-small-latest$/, /^mistral-large-latest$/] },
  deepseek: { url: "https://api.deepseek.com/v1", models: [/^deepseek-chat$/, /^deepseek/] },
};

export type AnyAi = { name: string; url: string; key: string; model?: string };
type Env = Record<string, string | undefined>;

/** What the owner wrote in agent/.env.ai, or null when there is no key there. */
export function aiFrom(env: Env): AnyAi | null {
  const key = env.AI_API_KEY?.trim(),
    name = env.AI_PROVIDER?.trim().toLowerCase() || "",
    url = env.AI_URL?.trim() || DOORS[name]?.url;
  if (!key) return null;
  if (!url)
    throw new Error(`Say whose key it is: AI_PROVIDER is one of ${Object.keys(DOORS).join(", ")}, or give AI_URL`);
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" && hostname !== "127.0.0.1") throw new Error("AI_URL has to start with https://");
  return { name: name || hostname, url: url.replace(/\/+$/, ""), key, model: env.AI_MODEL?.trim() || undefined };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Free plans allow few calls a minute, so a "too many" is waited out. */
async function call(ai: AnyAi, path: string, body?: unknown, pause = wait): Promise<any> {
  for (let left = 6; ; left--) {
    const r = await fetch(ai.url + path, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${ai.key}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error", // the key does not follow anybody to another place
      signal: AbortSignal.timeout(120_000),
    });
    if (r.ok) return r.json();
    const text = await r.text();
    if (left > 1 && (r.status === 429 || r.status >= 500)) {
      await pause(Math.min(Number(r.headers.get("retry-after")) || 15, 60) * 1000);
      continue;
    }
    if (r.status === 401 || r.status === 403) throw new Error(`${ai.name} did not accept the key (${r.status})`);
    throw new Error(`${ai.name} answered ${r.status}: ${text.replaceAll(ai.key, "[key]").slice(0, 400)}`);
  }
}

/** The model that the owner chose, or a small one that the provider has today. */
export async function modelOf(ai: AnyAi): Promise<string> {
  if (ai.model) return ai.model;
  const ids: string[] = ((await call(ai, "/models")).data ?? [])
    .map((m: { id: string }) => m.id)
    .sort()
    .reverse();
  for (const like of DOORS[ai.name]?.models ?? []) {
    const found = ids.find((id) => like.test(id));
    if (found) return found;
  }
  throw new Error(`Choose a model with AI_MODEL. ${ai.name} has: ${ids.slice(0, 30).join(", ")}`);
}

/** Only what every provider understands. The server checks the rest of the rules by itself. */
const simple = (s: any): any =>
  Object.fromEntries(
    Object.entries(s ?? {})
      .filter(([k]) => ["type", "description", "enum", "required", "properties", "items"].includes(k))
      .map(([k, v]) => [
        k,
        k === "items"
          ? simple(v)
          : k === "properties"
            ? Object.fromEntries(Object.entries(v as object).map(([n, p]) => [n, simple(p)]))
            : v,
      ]),
  );

export type Tools = {
  listTools(): Promise<{ tools: { name: string; description?: string; inputSchema: unknown }[] }>;
  callTool(q: { name: string; arguments: Record<string, unknown> }): Promise<{ content?: unknown; isError?: unknown }>;
};
export type Used = { tool: string; input: unknown; answer: string };

/** One task from beginning to end: it asks, uses the tools it chooses, and says how it went. */
export async function askAi(ai: AnyAi, model: string, tools: Tools, prompt: string, pause = wait) {
  const functions = (await tools.listTools()).tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: simple(t.inputSchema) },
  }));
  const messages: any[] = [
    {
      role: "system",
      content: "You help a company with its treasury. Use the tools to do what the user asks, then say how it went.",
    },
    { role: "user", content: prompt },
  ];
  const used: Used[] = [];
  for (let round = 0; round < 15; round++) {
    const m = (await call(ai, "/chat/completions", { model, messages, tools: functions }, pause)).choices?.[0]?.message;
    if (!m) throw new Error(`${ai.name} sent no answer`);
    messages.push(m); // as it came: some providers want back marks of their own
    if (!m.tool_calls?.length) return { said: String(m.content ?? ""), used };
    for (const c of m.tool_calls) {
      let input: Record<string, unknown> = {},
        answer: string;
      try {
        input = JSON.parse(c.function.arguments || "{}");
        const r = await tools.callTool({ name: c.function.name, arguments: input });
        answer = (r.content as { text?: string }[]).map((x) => x.text ?? "").join("\n");
      } catch (e) {
        answer = `That did not work: ${(e as Error).message}`;
      }
      used.push({ tool: c.function.name, input, answer });
      messages.push({ role: "tool", tool_call_id: c.id, content: answer });
    }
  }
  return { said: "(it went on for 15 rounds without an answer)", used };
}
