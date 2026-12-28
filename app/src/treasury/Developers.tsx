/**
 * The developers' dashboard: every call of the kit, made for real from the page, next to the
 * code that makes it. The reference is drawn from openapi.json, which a test keeps equal to
 * the server's routes, so neither can promise something the other does not do.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import spec from "../../../agent/openapi.json";
import { REFUSALS } from "../../../agent/src/treasury/core";
import { networkOf, throwaway } from "../../../agent/src/treasury/crosschain";
import { createUpbeat, type NetworkId, type View } from "../../../agent/src/treasury/sdk";
import { money, type Lang } from "./copy";
import { DEV } from "./dev-copy";
import { cfg, showcase, type Demo } from "./store";
import "./developers.css";

const upbeat = createUpbeat();
const SITE = "https://truway-xyz.github.io/upbeat", API = "http://127.0.0.1:8788";
const PAGES = ["home", "try", "sdk", "api", "contract"] as const;
type Page = (typeof PAGES)[number];
const ICONS: Record<Page, string> = {
  home: "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z", try: "M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14", sdk: "M7 5l-5 5 5 5M13 5l5 5-5 5",
  api: "M3 6h14M3 10h9M3 14h6M15 11v6M12 14h6", contract: "M5 2h7l4 4v12H5zM12 2v4h4M8 11h5M8 14h3",
};
const pageOf = (hash: string): Page => PAGES.find((p) => hash === `#developers/${p}`) ?? "home";

export default function Developers({ lang, demo, onOpen, onBack }: { lang: Lang; demo: Demo | null; onOpen: () => void; onBack: () => void }) {
  const c = DEV[lang];
  const [page, setPage] = useState(() => pageOf(location.hash));
  const [own, setOwn] = useState(!!demo);
  const mine = own && demo ? demo : null, id = mine?.id ?? showcase!.id;
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { const on = () => setPage(pageOf(location.hash)); addEventListener("hashchange", on); return () => removeEventListener("hashchange", on); }, []);
  const read = useCallback(() => upbeat.treasury(id).state().then((v) => { setView(v); setError(false); }, () => setError(true)), [id]);
  useEffect(() => { setView(null); read(); }, [read]);
  const props = { c, lang, id, demo: mine, view: view?.id === id ? view : null, read, onOpen };

  return (
    <main className="ub-dev">
      <aside>
        <button className="ub-dev-back" onClick={onBack}><Icon d="M12 4l-6 6 6 6" />{c.back}</button>
        <nav aria-label={c.title}>{PAGES.map((p) => <a key={p} href={`#developers/${p}`} aria-current={page === p ? "page" : undefined}><Icon d={ICONS[p]} />{c.nav[p]}</a>)}</nav>
        <div className="ub-dev-pick">
          <b>{c.treasury}</b>
          {demo ? (
            <div className="ub-seg">{[true, false].map((x) => <button key={String(x)} aria-pressed={own === x} onClick={() => setOwn(x)}>{x ? c.mine : c.shortExample}</button>)}</div>
          ) : <span>{c.example}</span>}
          <code title={id}>{id.slice(0, 6)}…{id.slice(-6)}</code>
          <small className={mine ? "on" : ""}>{mine ? c.canMove : c.readOnly}</small>
          {!demo && <><button className="ub-btn gold small" onClick={onOpen}>{c.open}</button><p>{c.openWhy}</p></>}
        </div>
      </aside>
      <div className="ub-dev-page" key={page}>
        {error && <p className="ub-err" role="alert">{c.offline}</p>}
        {page === "home" ? <Home {...props} /> : page === "try" ? <Try key={id} {...props} /> : page === "sdk" ? <Sdk {...props} /> : page === "api" ? <Api {...props} /> : <OnChain {...props} />}
      </div>
    </main>
  );
}
type Props = { c: (typeof DEV)["en"]; lang: Lang; id: string; demo: Demo | null; view: View | null; read: () => void; onOpen: () => void };

const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d={d} /></svg>;
const Head = ({ h, lead }: { h: string; lead: string }) => <header><h1>{h}</h1><p>{lead}</p></header>;
const Part = ({ h, lead, children }: { h: string; lead?: string; children: ReactNode }) => <section className="ub-card"><h2>{h}</h2>{lead && <p className="ub-muted">{lead}</p>}{children}</section>;

/** Strings and numbers in colour: enough to read a snippet, without a library. */
const paint = (text: string) => text.split(/("(?:[^"\\]|\\.)*"(?:\s*:)?|\b\d+(?:\.\d+)?\b|\b(?:true|false|null|import|from|const|await|if|let|use|mod)\b|(?:^|\s)(?:\/\/|#).*$)/m).map((s, i) =>
  i % 2 ? <span key={i} className={/^\s*(\/\/|#)/.test(s) ? "rem" : /:$/.test(s) ? "key" : s[0] === '"' ? "str" : /^\d/.test(s) ? "num" : "word"}>{s}</span> : s);
function Code({ c, text, tabs }: { c: Props["c"]; text?: string; tabs?: [string, string][] }) {
  const [at, setAt] = useState(0), [done, setDone] = useState(false);
  const now = tabs ? tabs[at][1] : text!;
  const lines = useMemo(() => now.split("\n").map((l, i) => <span key={i}>{paint(l)}{"\n"}</span>), [now]);
  return (
    <div className="ub-code">
      <div>{tabs?.map(([name], i) => <button key={name} aria-pressed={i === at} onClick={() => setAt(i)}>{name}</button>)}
        <button className="copy" onClick={() => navigator.clipboard.writeText(now).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {})}>{done ? c.copied : c.copy}</button></div>
      <pre tabIndex={0}><code>{lines}</code></pre>
    </div>
  );
}

const INSTALL = `npm install ${SITE}/sdk/upbeat-sdk.tgz`;
const first = (id: string) => `import { createUpbeat } from "upbeat-sdk";

const treasury = createUpbeat().treasury("${id}");
const { balance, limits } = await treasury.state();
console.log(balance.total, limits.left);`;

function Home({ c, lang, id, view }: Props) {
  const usd = money(lang), tile = (k: string, n?: number, cls = "") => <div className={cls}><dt>{k}</dt><dd>{n === undefined ? <i className="ub-skel" /> : usd(n)}</dd></div>;
  return (
    <>
      <Head h={c.home.h} lead={c.home.lead} />
      <dl className="ub-tiles three">{tile(c.home.total, view?.balance.total, "gold")}{tile(c.home.left, view?.limits.left)}{tile(c.home.stranger, view?.ifAgentKeyIsStolen.toStrangers, "lilac")}</dl>
      <div className="ub-ways">{c.home.ways.map(([p, h, t]) => <a key={p} href={`#developers/${p}`}><Icon d={ICONS[p]} /><b>{h}</b><span>{t}</span></a>)}</div>
      <Part h={c.home.start} lead={c.home.startLead}><Code c={c} tabs={[["SDK", `// ${INSTALL}\n${first(id)}`], ["cURL", curl("GET", `/v1/treasuries/${id}`)]]} /></Part>
      <Part h={c.home.build}><ul className="ub-uses">{c.home.uses.map(([h, t]) => <li key={h}><b>{h}</b><span>{t}</span></li>)}</ul></Part>
    </>
  );
}

const curl = (method: string, path: string, body?: object) =>
  `curl ${method === "GET" ? "" : `-X ${method} `}${API}${path} \\\n  -H "Authorization: Bearer $UPBEAT_API_KEY"${body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body).replaceAll("'", "'\\''")}'` : ""}`;
type CallId = keyof Props["c"]["play"]["calls"];
type Entry = { n: number; at: Date; call: CallId; result: string; ok: boolean; ms: number };
const MOVES: CallId[] = ["pay", "review"];

function Try({ c, lang, id, demo, view, read, onOpen }: Props) {
  const p = c.play;
  const [call, setCall] = useState<CallId>("check");
  const [who, setWho] = useState("0");
  const [other, setOther] = useState<{ network: NetworkId; to: string }>({ network: "stellar", to: "" });
  const [stranger] = useState(() => ({ network: "base" as NetworkId, to: throwaway(networkOf("base")) }));
  const [amount, setAmount] = useState("5"), [hold, setHold] = useState("0");
  const [reference, setReference] = useState(() => `API-${Math.floor(1000 + Math.random() * 9000)}`);
  const sent = showcase?.transfers?.find((x) => x.net !== "stellar" && x.agent);
  const [follow, setFollow] = useState<{ tx: string; network: NetworkId }>({ tx: sent?.tx ?? "", network: sent?.net ?? "base" });
  const [answer, setAnswer] = useState<{ ok: boolean; status: string; body: unknown } | null>(null);
  const [busy, setBusy] = useState(false), [log, setLog] = useState<Entry[]>([]);
  const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const people = view?.recipients ?? [];
  const target = who === "stranger" ? stranger : who === "other" ? other : people[Number(who)] ? { network: people[Number(who)].network as NetworkId, to: people[Number(who)].to } : { network: "base" as NetworkId, to: "0x…" };
  const payment = { network: target.network, to: target.to, amount: Number(amount.replace(",", ".")), reference };
  const holding = Number(hold.replace(",", ".")) || 0;
  const key = MOVES.includes(call);
  const line: Record<CallId, string> = {
    state: "treasury.state()", activity: "treasury.activity()", review: `treasury.review(${holding || ""})`, arrival: `upbeat.arrival("${follow.tx}", "${follow.network}")`,
    check: `treasury.check(${JSON.stringify(payment, null, 2)})`, pay: `treasury.pay(${JSON.stringify(payment, null, 2)})`,
  };
  const js = `import { createUpbeat } from "upbeat-sdk";

const upbeat = createUpbeat();${call === "arrival" ? "" : `\nconst treasury = upbeat.treasury("${id}"${key ? ", { agent: process.env.TREASURY_AGENT_SECRET }" : ""});`}
const answer = await ${line[call]};`;
  const here = `/v1/treasuries/${id}`;
  const http: Record<CallId, string> = {
    state: curl("GET", here), activity: curl("GET", `${here}/activity`), check: curl("POST", `${here}/payments/check`, payment), pay: curl("POST", `${here}/payments`, payment),
    review: curl("POST", `${here}/review`, holding ? { hold: holding } : {}), arrival: curl("GET", `/v1/arrivals/${follow.tx}?network=${follow.network}`),
  };

  async function send() {
    setBusy(true); setAnswer(null);
    const t = upbeat.treasury(id, { agent: demo?.agent }), began = performance.now();
    let out: { ok: boolean; status: string; body: any };
    try {
      const job = () => call === "state" ? t.state() : call === "activity" ? t.activity() : call === "check" ? t.check(payment) : call === "pay" ? t.pay(payment) : call === "review" ? t.review(holding) : upbeat.arrival(follow.tx, follow.network);
      // The app may be moving this same money in another tab: they share the lock.
      const body: any = key && navigator.locks ? await navigator.locks.request(`upbeat-${id}`, { ifAvailable: true }, (free) => { if (!free) throw new Error(p.busy); return job(); }) : await job();
      const no = body.allowed === false || body.status === "not_paid";
      out = { ok: !no, status: body.status ?? body.state ?? body.do ?? (body.allowed === undefined ? "ok" : body.allowed ? "allowed" : body.code), body };
      if (body.status === "not_paid") out.status = body.code;
      if (body.status === "paid" && target.network !== "stellar") setFollow({ tx: body.tx, network: target.network });
    } catch (e: any) {
      out = { ok: false, status: "error", body: { error: { message: e?.message || c.offline, ...(e?.hash && { tx: e.hash }) } } };
    }
    if (!alive.current) return;
    setAnswer(out); setBusy(false);
    setLog((l) => [{ n: l.length, at: new Date(), call, result: out.status, ok: out.ok, ms: performance.now() - began }, ...l].slice(0, 30));
    if (key) read();
  }

  const text = (label: string, value: string, set: (v: string) => void, more = {}) => <label className="ub-field"><span>{label}</span><div><input value={value} onChange={(e) => set(e.target.value)} {...more} /></div></label>;
  const nets = (value: NetworkId, set: (n: NetworkId) => void, all = true) => <label className="ub-field"><span>{p.network}</span><div><select value={value} onChange={(e) => set(e.target.value as NetworkId)}>{(["stellar", "base", "solana", "arc", "arbitrum", "avalanche"] as NetworkId[]).filter((n) => all || n !== "stellar").map((n) => <option key={n} value={n}>{networkOf(n).name}</option>)}</select></div></label>;
  const link = (answer?.body as any)?.link;
  return (
    <>
      <Head h={p.h} lead={p.lead} />
      <div className="ub-try">
        <form className="ub-card" onSubmit={(e) => { e.preventDefault(); if (!busy && (!key || demo)) send(); }}>
          <div className="ub-calls" role="radiogroup" aria-label={p.call}>{(Object.keys(p.calls) as CallId[]).map((k) => <button type="button" role="radio" key={k} aria-checked={call === k} disabled={busy} onClick={() => { setCall(k); setAnswer(null); }}>{p.calls[k]}</button>)}</div>
          {(call === "check" || call === "pay") && (
            <>
              <label className="ub-field"><span>{p.who}</span><div><select value={who} onChange={(e) => setWho(e.target.value)}>{people.map((x, i) => <option key={i} value={i}>{x.name} · {networkOf(x.network)?.name}</option>)}<option value="stranger">{p.stranger}</option><option value="other">{p.other}</option></select></div></label>
              {who === "other" && <>{nets(other.network, (network) => setOther({ ...other, network }))}{text(p.to, other.to, (to) => setOther({ ...other, to: to.trim() }), { spellCheck: false })}</>}
              <div className="ub-fields">{text(p.amount, amount, setAmount, { inputMode: "decimal" })}{text(p.reference, reference, setReference, { maxLength: 64 })}</div>
            </>
          )}
          {call === "review" && text(p.hold, hold, setHold, { inputMode: "decimal" })}
          {call === "arrival" && <>{text(p.tx, follow.tx, (tx) => setFollow({ ...follow, tx: tx.trim() }), { spellCheck: false })}{nets(follow.network, (network) => setFollow({ ...follow, network }), false)}</>}
          {key && !demo ? <><p className="ub-muted">{p.needs}</p><button type="button" className="ub-btn gold full" onClick={onOpen}>{c.open}</button></>
            : <button className="ub-btn gold full" disabled={busy}>{busy && <i className="ub-spin" />}{busy ? p.running : p.run}</button>}
        </form>
        <div className="ub-side">
          <Code c={c} tabs={[["SDK", js], ["cURL", http[call]]]} />
          <div className="ub-code answer" aria-live="polite">
            <div><b>{p.response}</b>{answer && <em className={answer.ok ? "ok" : "no"}>{answer.status}</em>}{link && <a href={link} target="_blank" rel="noreferrer">{p.proof}</a>}</div>
            {answer ? <pre tabIndex={0}><code>{paintAll(JSON.stringify(answer.body, null, 2))}</code></pre> : <p>{busy ? p.running : p.empty}</p>}
          </div>
        </div>
      </div>
      <Part h={p.log}>
        {log.length ? (
          <div className="ub-scroll"><table><thead><tr><th>{p.when}</th><th>{p.call}</th><th>{p.result}</th><th>{p.took}</th></tr></thead>
            <tbody>{log.map((x) => <tr key={x.n}><td>{x.at.toLocaleTimeString(lang === "es" ? "es-CO" : "en-US")}</td><td>{p.calls[x.call]}</td><td><em className={x.ok ? "ok" : "no"}>{x.result}</em></td><td>{(x.ms / 1000).toFixed(1)} s</td></tr>)}</tbody></table></div>
        ) : <p className="ub-muted">{p.logEmpty}</p>}
      </Part>
    </>
  );
}
const paintAll = (text: string) => text.split("\n").map((l, i) => <span key={i}>{paint(l)}{"\n"}</span>);

function Sdk({ c, id, view }: Props) {
  const s = c.sdk, r = view?.recipients.find((x) => x.allowed), bill = `{ network: "${r?.network ?? "base"}", to: "${r?.to ?? "0x…"}", amount: 20, reference: "INV-001" }`;
  return (
    <>
      <Head h={s.h} lead={s.lead} />
      <Part h={s.install} lead={s.installLead}><Code c={c} text={INSTALL} /><p className="ub-muted">{s.browser}</p><Code c={c} text={`import { createUpbeat } from "${SITE}/sdk/upbeat.js";`} /></Part>
      <Part h={s.read} lead={s.readLead}><Code c={c} text={`${first(id)}\n\nconst answer = await treasury.check(${bill});\nif (!answer.allowed) console.log(answer.reason);`} /></Part>
      <Part h={s.pay} lead={s.payLead}><Code c={c} text={`const treasury = upbeat.treasury(id, { agent: process.env.TREASURY_AGENT_SECRET });\n\nconst result = await treasury.pay(${bill});\n// "paid", "already_paid" or "not_paid" with a code and a reason\nif (result.status === "paid") console.log(result.link);`} /></Part>
      <Part h={s.owner} lead={s.ownerLead}><Code c={c} text={`import { signTransaction } from "@stellar/freighter-api";\n\nconst { xdr, networkPassphrase } = await treasury.prepare({\n  do: "approve", network: "base", to: "0x…", name: "Design studio",\n});\nconst { signedTxXdr } = await signTransaction(xdr, { networkPassphrase });\nawait upbeat.submit(signedTxXdr);`} /></Part>
      <Part h={s.create} lead={s.createLead}><Code c={c} text={`const { id } = await upbeat.create({\n  owner: "G…", // your user's account\n  agent: process.env.TREASURY_AGENT_SECRET,\n  limits: { cap: 500, maxPayment: 100, minIdle: 50 },\n});`} /></Part>
      <Part h={s.safe}><ul className="ub-notes">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul></Part>
    </>
  );
}

type Schema = { $ref?: string; type?: string | string[]; enum?: string[]; const?: string; description?: string; properties?: Record<string, Schema>; required?: string[]; items?: Schema };
const schemas = spec.components.schemas as unknown as Record<string, Schema>;
const solve = (s?: Schema): Schema => (s?.$ref ? schemas[s.$ref.split("/").pop()!] : s ?? {});
const typeOf = (s: Schema): string => s.enum ? s.enum.join(" | ") : s.items ? `${typeOf(solve(s.items))}[]` : [s.type ?? "object"].flat().join(" | ");
function Api({ c, id }: Props) {
  const a = c.api;
  const all = Object.entries(spec.paths).flatMap(([path, ops]) => Object.entries(ops as Record<string, any>).map(([m, o]) => ({ method: m.toUpperCase(), path, ...o })));
  return (
    <>
      <Head h={a.h} lead={a.lead} />
      <Part h={a.start} lead={a.startLead}><Code c={c} text={`git clone https://github.com/truway-xyz/upbeat.git\ncd upbeat/agent && npm install\nnpm run treasury -- create   # a treasury with test dollars\nnpm run api                  # ${API}`} /></Part>
      <Part h={a.call}><Code c={c} text={`source .env.treasury\n${curl("GET", `/v1/treasuries/$TREASURY_ID`)}`} /></Part>
      <section className="ub-card">
        <div className="ub-between"><h2>{a.endpoints}</h2><a href={`${import.meta.env.BASE_URL}openapi.json`} download>{a.spec}</a></div>
        {all.map((o) => {
          const body = solve(o.requestBody?.content["application/json"].schema), example = o.requestBody?.content["application/json"].example;
          const rows: [string, Schema, boolean][] = [...o.parameters.map((x: any) => [x.name, { ...x.schema, description: x.description }, !!x.required]), ...Object.entries(body.properties ?? {}).map(([k, v]) => [k, v, !!body.required?.includes(k)] as [string, Schema, boolean])];
          return (
            <details key={o.operationId} className="ub-route">
              <summary><b className={o.method}>{o.method}</b><code>{o.path}</code><span>{o.summary}</span></summary>
              <p>{o.description}</p>
              {rows.length > 0 && <ul className="ub-args">{rows.map(([k, v, must]) => <li key={k}><code>{k}</code><i>{typeOf(solve(v))}{must && ` · ${a.required}`}</i>{v.description && <span>{v.description}</span>}</li>)}</ul>}
              <Code c={c} text={curl(o.method, o.path.replace("{id}", o.path.includes("arrivals") ? "TX" : id), example)} />
              <p className="ub-muted">{a.answers}</p>
              <ul className="ub-args">{Object.entries(o.responses as Record<string, any>).map(([k, v]) => <li key={k}><code>{k}</code><span>{v.description}</span></li>)}</ul>
              {o.responses["200"].content["application/json"].example && <Code c={c} text={JSON.stringify(o.responses["200"].content["application/json"].example, null, 2)} />}
            </details>
          );
        })}
      </section>
    </>
  );
}

function OnChain({ c, id }: Props) {
  const k = c.contract;
  return (
    <>
      <Head h={k.h} lead={k.lead} />
      <section className="ub-card">
        <dl className="ub-facts"><div><dt>{k.treasury}</dt><dd>{id}</dd></div><div><dt>{k.code}</dt><dd>{cfg.wasmHash}</dd></div></dl>
        <a href={`${cfg.explorer}/contract/${id}`} target="_blank" rel="noreferrer">{k.explorer}</a>
      </section>
      <Part h={k.terminal} lead={k.terminalLead}><Code c={c} text={`stellar contract invoke --network testnet --source YOUR_ACCOUNT --send=no \\\n  --id ${id} \\\n  -- state`} /></Part>
      <Part h={k.rust} lead={k.rustLead}><Code c={c} text={`stellar contract fetch --network testnet --out-file policy_treasury.wasm \\\n  --wasm-hash ${cfg.wasmHash}`} /><Code c={c} text={`mod treasury {\n    soroban_sdk::contractimport!(file = "policy_treasury.wasm");\n}\n\nlet client = treasury::Client::new(&env, &treasury_id);\nlet ready: i128 = client.state().idle;\nlet paid: bool = client.is_paid(&domain, &wallet, &reference);`} /></Part>
      <Part h={k.errors} lead={k.errorsLead}><ul className="ub-args two">{Object.entries(REFUSALS).filter(([n]) => Number(n) < 200).map(([n, name]) => <li key={n}><code>#{n}</code><span>{name}</span></li>)}</ul></Part>
    </>
  );
}
