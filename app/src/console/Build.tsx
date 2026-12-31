/**
 * What a developer needs: every call made for real from the page, next to the code that makes
 * it. The reference is drawn from openapi.json, which a test keeps equal to the server's
 * routes, so neither can promise something the other does not do.
 */
import { useEffect, useRef, useState } from "react";
import { amountOf } from "../treasury/amount";
import spec from "../../../agent/openapi.json";
import { REFUSALS } from "../../../agent/src/treasury/core";
import { STELLAR, networkOf, throwaway, validAddress } from "../../../agent/src/treasury/crosschain";
import { NETWORK_IDS, type NetworkId } from "../../../agent/src/treasury/sdk";
import { reasonIn } from "../treasury/copy";
import { cfg, showcase } from "../treasury/store";
import { secrets } from "./Keys";
import { call as request, home, onServer, session, type Key } from "./service";
import { Code, Field, Head, Part, Spin, paintAll, useJob, useRead, type Copy, type Ctx } from "./ui";

const SITE = "https://jairoamayac.github.io/starly",
  API = onServer ? location.origin : "http://127.0.0.1:8788";
/** With one of yours, the server makes an agent for it and waits for your yes. Without, it opens a new treasury. */
const start = (mine: string | null) =>
  `git clone https://github.com/jairoamayac/starly.git\ncd starly/app && npm install && npm run build   # this console\ncd ../agent && npm install\n${mine ? `npm run treasury -- join ${mine} && npm run api` : "npm run treasury -- create                      # a treasury with test dollars\nnpm run api                                     # http://127.0.0.1:8788"}`;
const INSTALL = `npm install ${SITE}/sdk/starly-sdk.tgz`;
const first = (id: string) => `import { createStarly } from "starly-sdk";

const treasury = createStarly().treasury("${id}");
const { balance, limits } = await treasury.state();
console.log(balance.total, limits.left);`;
const curl = (method: string, path: string, body?: object, key = "$STARLY_API_KEY") =>
  `curl ${method === "GET" ? "" : `-X ${method} `}${API}${path} \\\n  -H "Authorization: Bearer ${key}"${body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body).replaceAll("'", "'\\''")}'` : ""}`;

type CallId = keyof Copy["play"]["calls"];
type Entry = { n: number; at: Date; call: CallId; result: string; ok: boolean; ms: number };
const MOVES: CallId[] = ["pay", "review"];

export function Try({ c, lang, id, canMove, view, reload, onNew }: Ctx) {
  const p = c.play;
  const [call, setCall] = useState<CallId>("check");
  const [keys] = useRead<Key[]>(`${home(id)}/keys`),
    [using, setUsing] = useState("admin"),
    [pasted, setPasted] = useState("");
  const known = keys?.filter((k) => k.state === "on" && secrets.has(k.id)) ?? [];
  const secret = using === "admin" ? session.get() : using === "paste" ? pasted : secrets.get(using)!;
  const [who, setWho] = useState("0");
  const [other, setOther] = useState<{ network: NetworkId; to: string }>({ network: "stellar", to: "" });
  const [stranger] = useState(() => ({ network: "base" as NetworkId, to: throwaway(networkOf("base")) }));
  const [amount, setAmount] = useState("5"),
    [hold, setHold] = useState("0");
  const [reference, setReference] = useState(() => `API-${Math.floor(1000 + Math.random() * 9000)}`);
  const sent = showcase?.transfers?.find((x) => x.net !== "stellar" && x.agent);
  const [follow, setFollow] = useState<{ tx: string; network: NetworkId }>({
    tx: sent?.tx ?? "",
    network: sent?.net ?? "base",
  });
  const [answer, setAnswer] = useState<{ ok: boolean; status: string; body: unknown; said: string } | null>(null);
  const [busy, setBusy] = useState(false),
    [log, setLog] = useState<Entry[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const people = view?.recipients ?? [];
  const target =
    who === "stranger"
      ? stranger
      : who === "other"
        ? other
        : people[Number(who)]
          ? { network: people[Number(who)].network as NetworkId, to: people[Number(who)].to }
          : { network: "base" as NetworkId, to: "0x…" };
  const payment = { network: target.network, to: target.to, amount: amountOf(amount), reference };
  const holding = amountOf(hold) || 0;
  const moves = MOVES.includes(call),
    blocked = moves && !canMove;
  const line: Record<CallId, string> = {
    state: "treasury.state()",
    activity: "treasury.activity()",
    review: `treasury.review(${holding || ""})`,
    arrival: `starly.arrival("${follow.tx}", "${follow.network}")`,
    check: `treasury.check(${JSON.stringify(payment, null, 2)})`,
    pay: `treasury.pay(${JSON.stringify(payment, null, 2)})`,
  };
  const js = `import { createStarly } from "starly-sdk";

const starly = createStarly();${call === "arrival" ? "" : `\nconst treasury = starly.treasury("${id}"${moves ? ", { agent: process.env.TREASURY_AGENT_SECRET }" : ""});`}
const answer = await ${line[call]};`;
  const at = home(id);
  const http: Record<CallId, [string, string, object?]> = {
    state: ["GET", at],
    activity: ["GET", `${at}/activity`],
    check: ["POST", `${at}/payments/check`, payment],
    pay: ["POST", `${at}/payments`, payment],
    review: ["POST", `${at}/review`, holding ? { hold: holding } : {}],
    arrival: ["GET", `${at}/arrivals/${follow.tx}?network=${follow.network}`],
  };

  async function send() {
    setBusy(true);
    setAnswer(null);
    const { status, body, ms } = (await request(
      ...((http[call].length === 3 ? http[call] : [...http[call], undefined]) as [string, string, object?]),
      secret,
    ).catch((e) => ({ status: 0, body: { error: { code: "offline", message: e?.message || c.offline } }, ms: 0 }))) as {
      status: number;
      body: any;
      ms: number;
    };
    if (!alive.current) return;
    const ok = status > 0 && status < 400 && body.allowed !== false,
      code =
        body.error?.code ??
        (body.allowed === true ? "allowed" : (body.code ?? body.status ?? body.state ?? body.do ?? "ok"));
    if (body.status === "paid" && target.network !== "stellar") setFollow({ tx: body.tx, network: target.network });
    const why = body.error?.message ?? body.reason,
      because = why ? ` ${reasonIn(lang, why)}.` : "",
      s = p.said;
    const said = body.error
      ? `${s.refused}${because}`
      : call === "check"
        ? body.allowed
          ? s.yes
          : `${s.no}${because}`
        : call === "pay"
          ? body.status === "paid"
            ? s.paid
            : body.status === "already_paid"
              ? s.already
              : `${s.notPaid}${because}`
          : call === "review"
            ? body.do === "wait"
              ? `${s.wait}${because}`
              : s.moved
            : s.done;
    setAnswer({ ok, said, status: `${status || ""} ${code}`.trim(), body });
    setBusy(false);
    setLog((l) =>
      [{ n: l.length, at: new Date(), call, result: `${status || ""} ${code}`.trim(), ok, ms }, ...l].slice(0, 30),
    );
    if (moves) reload();
  }

  const text = (label: string, value: string, set: (v: string) => void, more = {}) => (
    <label className="ub-field">
      <span>{label}</span>
      <div>
        <input value={value} onChange={(e) => set(e.target.value)} {...more} />
      </div>
    </label>
  );
  const nets = (value: NetworkId, set: (n: NetworkId) => void, all = true) => (
    <label className="ub-field">
      <span>{p.network}</span>
      <div>
        <select value={value} onChange={(e) => set(e.target.value as NetworkId)}>
          {NETWORK_IDS.filter((n) => all || n !== "stellar").map((n) => (
            <option key={n} value={n}>
              {networkOf(n).name}
            </option>
          ))}
        </select>
      </div>
    </label>
  );
  const link = (answer?.body as any)?.link;
  return (
    <>
      <Head h={p.h} lead={p.lead} />
      <div className="ub-try">
        <form
          className="ub-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && !blocked) send();
          }}
        >
          <label className="ub-field">
            <span>{p.key}</span>
            <div>
              <select
                value={using}
                onChange={(e) => {
                  setUsing(e.target.value);
                  setAnswer(null);
                }}
              >
                <option value="admin">{p.admin}</option>
                {known.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} · …{k.hint}
                  </option>
                ))}
                <option value="paste">{p.paste}</option>
              </select>
            </div>
          </label>
          {using === "paste" && (
            <Field
              label={p.pasted}
              value={pasted}
              onChange={(v) => setPasted(v.trim())}
              type="password"
              autoComplete="off"
              placeholder="starly_test_…"
            />
          )}
          <div className="ub-calls" role="radiogroup" aria-label={p.call}>
            {(Object.keys(p.calls) as CallId[]).map((k) => (
              <button
                type="button"
                role="radio"
                key={k}
                aria-checked={call === k}
                disabled={busy}
                onClick={() => {
                  setCall(k);
                  setAnswer(null);
                }}
              >
                {p.calls[k]}
              </button>
            ))}
          </div>
          {(call === "check" || call === "pay") && (
            <>
              <label className="ub-field">
                <span>{p.who}</span>
                <div>
                  <select value={who} onChange={(e) => setWho(e.target.value)}>
                    {people.map((x, i) => (
                      <option key={i} value={i}>
                        {x.name} · {networkOf(x.network)?.name}
                      </option>
                    ))}
                    <option value="stranger">{p.stranger}</option>
                    <option value="other">{p.other}</option>
                  </select>
                </div>
              </label>
              {who === "other" && (
                <>
                  {nets(other.network, (network) => setOther({ ...other, network }))}
                  {text(p.to, other.to, (to) => setOther({ ...other, to: to.trim() }), { spellCheck: false })}
                </>
              )}
              <div className="ub-fields">
                {text(p.amount, amount, setAmount, { inputMode: "decimal" })}
                {text(p.reference, reference, setReference, { maxLength: 64 })}
              </div>
            </>
          )}
          {call === "review" && text(p.hold, hold, setHold, { inputMode: "decimal" })}
          {call === "arrival" && (
            <>
              {text(p.tx, follow.tx, (tx) => setFollow({ ...follow, tx: tx.trim() }), { spellCheck: false })}
              {nets(follow.network, (network) => setFollow({ ...follow, network }), false)}
            </>
          )}
          {blocked ? (
            <>
              <p className="ub-muted">{p.needs}</p>
              <button type="button" className="ub-btn gold full" onClick={onNew}>
                {c.open}
              </button>
            </>
          ) : (
            <button className="ub-btn gold full" disabled={busy}>
              <Spin on={busy} />
              {busy ? p.running : p.run}
            </button>
          )}
        </form>
        <div className="ub-side">
          <Code
            c={c}
            tabs={[
              ["SDK", js],
              ["cURL", curl(...(http[call] as [string, string, object?]))],
            ]}
          />
          {answer && (
            <p className={`ub-said ${answer.ok ? "" : "no"}`} role="status">
              {answer.said}
            </p>
          )}
          <div className="ub-code answer" aria-live="polite">
            <div>
              <b>{p.response}</b>
              {answer && <em className={answer.ok ? "ok" : "no"}>{answer.status}</em>}
              {link && (
                <a href={link} target="_blank" rel="noreferrer">
                  {p.proof}
                </a>
              )}
            </div>
            {answer ? (
              <pre tabIndex={0}>
                <code>{paintAll(JSON.stringify(answer.body, null, 2))}</code>
              </pre>
            ) : (
              <p>{busy ? p.running : p.empty}</p>
            )}
          </div>
        </div>
      </div>
      <Part h={p.log}>
        {log.length ? (
          <div className="ub-scroll">
            <table>
              <thead>
                <tr>
                  <th>{p.when}</th>
                  <th>{p.call}</th>
                  <th>{p.result}</th>
                  <th>{p.took}</th>
                </tr>
              </thead>
              <tbody>
                {log.map((x) => (
                  <tr key={x.n}>
                    <td>{x.at.toLocaleTimeString(lang === "es" ? "es-CO" : "en-US")}</td>
                    <td>{p.calls[x.call]}</td>
                    <td>
                      <em className={x.ok ? "ok" : "no"}>{x.result}</em>
                    </td>
                    <td>{(x.ms / 1000).toFixed(1)} s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ub-muted">{p.logEmpty}</p>
        )}
      </Part>
    </>
  );
}

export function Sdk({ c, id, view }: Ctx) {
  const s = c.sdk,
    r = view?.recipients.find((x) => x.allowed),
    bill = `{ network: "${r?.network ?? "base"}", to: "${r?.to ?? "0x…"}", amount: 20, reference: "INV-001" }`;
  return (
    <>
      <Head h={s.h} lead={s.lead} />
      <Part h={s.build}>
        <ul className="ub-uses">
          {s.uses.map(([h, t]) => (
            <li key={h}>
              <b>{h}</b>
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </Part>
      <Part h={s.install} lead={s.installLead}>
        <Code c={c} text={INSTALL} />
        <p className="ub-muted">{s.browser}</p>
        <Code c={c} text={`import { createStarly } from "${SITE}/sdk/starly.js";`} />
      </Part>
      <Part h={s.read} lead={s.readLead}>
        <Code
          c={c}
          text={`${first(id)}\n\nconst answer = await treasury.check(${bill});\nif (!answer.allowed) console.log(answer.reason);`}
        />
      </Part>
      <Part h={s.pay} lead={s.payLead}>
        <Code
          c={c}
          text={`const treasury = starly.treasury(id, { agent: process.env.TREASURY_AGENT_SECRET });\n\nconst result = await treasury.pay(${bill});\n// "paid", "already_paid" or "not_paid" with a code and a reason\nif (result.status === "paid") console.log(result.link);`}
        />
      </Part>
      <Part h={s.owner} lead={s.ownerLead}>
        <Code
          c={c}
          text={`import { signTransaction } from "@stellar/freighter-api";\n\nconst { xdr, networkPassphrase } = await treasury.prepare({\n  do: "approve", network: "base", to: "0x…", name: "Design studio",\n});\nconst { signedTxXdr } = await signTransaction(xdr, { networkPassphrase });\nawait starly.submit(signedTxXdr);`}
        />
      </Part>
      <Part h={s.create} lead={s.createLead}>
        <Code
          c={c}
          text={`const { id } = await starly.create({\n  owner: "G…", // your user's account\n  agent: process.env.TREASURY_AGENT_SECRET,\n  limits: { cap: 500, maxPayment: 100, minIdle: 50 },\n});`}
        />
      </Part>
      <Part h={s.safe}>
        <ul className="ub-notes">
          {s.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Part>
    </>
  );
}

/** An AI with a key of its own. If one was made in this tab, the commands already carry it. */
export function Ai({ c, id, demo, away, act }: Ctx) {
  const [to, setTo] = useState(""),
    job = useJob();
  const a = c.ai,
    [keys] = useRead<Key[]>(`${home(id)}/keys`),
    mine = onServer ? keys?.find((k) => k.state === "on" && secrets.has(k.id)) : undefined;
  const key = mine ? secrets.get(mine.id)! : "YOUR_KEY",
    url = `${API}/mcp`;
  let n = 0; // on your own server, and with an example, there are fewer steps
  const step = (title: string) => `${++n}. ${title}`;
  const hand = async () => {
    if (!validAddress(STELLAR, to)) throw new Error(a.bad);
    await act({ do: "agent", to });
  };
  return (
    <>
      <Head h={a.h} lead={a.lead} />
      {!onServer && (
        <Part h={step(a.start)} lead={demo ? a.startLead : `${a.startLead} ${a.startNew}`}>
          <Code c={c} text={start(demo && id)} />
        </Part>
      )}
      {demo && (
        <Part h={step(a.join)} lead={away ? undefined : a.joinLead}>
          {away ? (
            <p className="ub-said" role="status">
              {a.joined}
            </p>
          ) : (
            <form
              className="ub-stack"
              onSubmit={(e) => {
                e.preventDefault();
                job.run("join", hand);
              }}
            >
              <Field
                label={a.address}
                value={to}
                onChange={(v) => setTo(v.trim())}
                placeholder="G…"
                spellCheck={false}
                autoComplete="off"
              />
              <div className="ub-row">
                <button className="ub-btn gold" disabled={!to || !!job.busy}>
                  <Spin on={!!job.busy} />
                  {a.approve}
                </button>
              </div>
              {job.fail("join")}
            </form>
          )}
        </Part>
      )}
      <Part h={step(a.key)} lead={mine ? a.keyReady(mine.name) : onServer ? a.keyLead : `${a.keyLead} ${a.keyThere}`}>
        {!mine && (
          <div className="ub-row">
            <a className="ub-btn small" href={onServer ? "#console/keys" : `${API}/#console/keys`}>
              {a.keyGo}
            </a>
          </div>
        )}
      </Part>
      <Part h={step(a.connect)} lead={a.connectLead}>
        <Code
          c={c}
          tabs={[
            [
              "Claude Code",
              `claude mcp add --transport http starly ${url} \\\n  --header "Authorization: Bearer ${key}"`,
            ],
            [
              a.others,
              JSON.stringify(
                { mcpServers: { starly: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } },
                null,
                2,
              ),
            ],
          ]}
        />
      </Part>
      <Part h={a.ask}>
        <ul className="ub-notes">
          {a.asks.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Part>
      <Part h={a.safe}>
        <ul className="ub-uses">
          {a.why.map(([h, t]) => (
            <li key={h}>
              <b>{h}</b>
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </Part>
    </>
  );
}

type Schema = {
  $ref?: string;
  type?: string | string[];
  enum?: string[];
  const?: string;
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};
const schemas = spec.components.schemas as unknown as Record<string, Schema>;
const solve = (s?: Schema): Schema => (s?.$ref ? schemas[s.$ref.split("/").pop()!] : (s ?? {}));
const typeOf = (s: Schema): string =>
  s.enum ? s.enum.join(" | ") : s.items ? `${typeOf(solve(s.items))}[]` : [s.type ?? "object"].flat().join(" | ");
export function Api({ c, id, demo }: Ctx) {
  const a = c.api;
  const all = Object.entries(spec.paths).flatMap(([path, ops]) =>
    Object.entries(ops as Record<string, any>).map(([m, o]) => ({ method: m.toUpperCase(), path, ...o })),
  );
  return (
    <>
      <Head h={a.h} lead={a.lead} />
      <Part h={a.start} lead={a.startLead}>
        <Code c={c} text={start(demo && id)} />
      </Part>
      <Part h={a.call}>
        <Code c={c} text={`source .env.treasury\n${curl("GET", `/v1/treasuries/$TREASURY_ID`)}`} />
      </Part>
      {[false, true].map((manage) => (
        <Part
          key={`${manage}`}
          h={manage ? a.manage : a.endpoints}
          side={
            !manage && (
              <a href={`${import.meta.env.BASE_URL}openapi.json`} download>
                {a.spec}
              </a>
            )
          }
        >
          <div>
            {all
              .filter((o) => (o.tags?.[0] === "Manage") === manage)
              .map((o) => {
                const body = solve(o.requestBody?.content["application/json"].schema),
                  example = o.requestBody?.content["application/json"].example,
                  sample = (o.responses["200"] ?? o.responses["201"]).content?.["application/json"].example;
                const rows: [string, Schema, boolean][] = [
                  ...o.parameters.map((x: any) => [x.name, { ...x.schema, description: x.description }, !!x.required]),
                  ...Object.entries(body.properties ?? {}).map(
                    ([k, v]) => [k, v, !!body.required?.includes(k)] as [string, Schema, boolean],
                  ),
                ];
                return (
                  <details key={o.operationId} className="ub-route">
                    <summary>
                      <b className={o.method}>{o.method}</b>
                      <code>{o.path}</code>
                      <span>{a.names[o.operationId] ?? o.summary}</span>
                    </summary>
                    <p>{o.description}</p>
                    {rows.length > 0 && (
                      <ul className="ub-args">
                        {rows.map(([k, v, must]) => (
                          <li key={k}>
                            <code>{k}</code>
                            <i>
                              {typeOf(solve(v))}
                              {must && ` · ${a.required}`}
                            </i>
                            {v.description && <span>{v.description}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    <Code
                      c={c}
                      text={curl(
                        o.method,
                        o.path
                          .replace("{id}", id)
                          .replace("{tx}", "TX")
                          .replace("{key}", "key_…")
                          .replace("{network}", "base"),
                        example,
                        manage ? "$STARLY_ADMIN_KEY" : undefined,
                      )}
                    />
                    <p className="ub-muted">{a.answers}</p>
                    <ul className="ub-args">
                      {Object.entries(o.responses as Record<string, any>).map(([k, v]) => (
                        <li key={k}>
                          <code>{k}</code>
                          <span>{v.description}</span>
                        </li>
                      ))}
                    </ul>
                    {sample && <Code c={c} text={JSON.stringify(sample, null, 2)} />}
                  </details>
                );
              })}
          </div>
        </Part>
      ))}
    </>
  );
}

export function OnChain({ c, id }: Ctx) {
  const k = c.contract;
  return (
    <>
      <Head h={k.h} lead={k.lead} />
      <section className="ub-card">
        <dl className="ub-facts">
          <div>
            <dt>{k.treasury}</dt>
            <dd>{id}</dd>
          </div>
          <div>
            <dt>{k.code}</dt>
            <dd>{cfg.wasmHash}</dd>
          </div>
        </dl>
        <a href={`${cfg.explorer}/contract/${id}`} target="_blank" rel="noreferrer">
          {k.explorer}
        </a>
      </section>
      <Part h={k.terminal} lead={k.terminalLead}>
        <Code
          c={c}
          text={`stellar contract invoke --network testnet --source YOUR_ACCOUNT --send=no \\\n  --id ${id} \\\n  -- state`}
        />
      </Part>
      <Part h={k.rust} lead={k.rustLead}>
        <Code
          c={c}
          text={`stellar contract fetch --network testnet --out-file policy_treasury.wasm \\\n  --wasm-hash ${cfg.wasmHash}`}
        />
        <Code
          c={c}
          text={`mod treasury {\n    soroban_sdk::contractimport!(file = "policy_treasury.wasm");\n}\n\nlet client = treasury::Client::new(&env, &treasury_id);\nlet ready: i128 = client.state().idle;\nlet paid: bool = client.is_paid(&domain, &wallet, &reference);`}
        />
      </Part>
      <Part h={k.errors} lead={k.errorsLead}>
        <ul className="ub-args two">
          {Object.entries(REFUSALS)
            .filter(([n]) => Number(n) < 200)
            .map(([n, name]) => (
              <li key={n}>
                <code>#{n}</code>
                <span>
                  <b>{name}</b> {k.why[name]}
                </span>
              </li>
            ))}
        </ul>
      </Part>
    </>
  );
}
