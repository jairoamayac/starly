import { useCallback, useEffect, useRef, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import { Refused, decide, type Move, type Rate, type TreasuryState } from "../../../agent/src/treasury/core";
import { COPY, planText, reasonIn, type Lang } from "./copy";
import { demoStore, openDemo, showcase, t as net, type Demo, type Refusal, type SetupStep } from "./session";
import "./treasury.css";

const REPO = "https://github.com/truway-xyz/confluence";
const STEPS: SetupStep[] = ["accounts", "rules", "dollars", "deposit"];
type View = { mode: "welcome" } | { mode: "setup" } | { mode: "demo" } | { mode: "example" };
type Busy = null | "agent" | "back" | "pause" | "limit" | "cap" | "place" | "take";

const locale = (l: Lang) => (l === "es" ? "es-CO" : "en-US");
const money = (l: Lang) => (n: number, d = 2) =>
  `$${n.toLocaleString(locale(l), { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const pct = (l: Lang, n: number) => `${n.toLocaleString(locale(l), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export default function Treasury() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("lang") as Lang) || (navigator.language.startsWith("es") ? "es" : "en"));
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [demo, setDemo] = useState<Demo | null>(() => demoStore.get());
  const [view, setView] = useState<View>(() => ({ mode: demoStore.get() ? "demo" : "welcome" }));
  const [done, setDone] = useState<SetupStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const c = COPY[lang];

  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; localStorage.setItem("theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem("lang", lang); }, [lang]);
  const save = useCallback((d: Demo | null) => { demoStore.set(d); setDemo(d); }, []);

  async function open() {
    setView({ mode: "setup" });
    setDone([]);
    setError(null);
    try {
      save(await openDemo((s) => setDone((x) => [...x, s])));
      setView({ mode: "demo" });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="tz">
      <header className="tz-top">
        <button className="tz-brand" onClick={() => setView({ mode: demo ? "demo" : "welcome" })}>
          <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden>
            <path d="M6 22A14 14 0 0 1 20 8h10v28.1A20 20 0 0 0 12 56H6Z" fill="var(--logo-a)" />
            <path d="M34 8h10a14 14 0 0 1 14 14v34h-6A20 20 0 0 0 34 36.1Z" fill="var(--logo-b)" />
          </svg>
          confluence
        </button>
        <span className="tz-net">{c.net}</span>
        <nav>
          <a href="#bridge">{c.bridge}</a>
          <button onClick={() => setLang(lang === "es" ? "en" : "es")} aria-label={lang === "es" ? "Switch to English" : "Cambiar a español"}>{lang === "es" ? "EN" : "ES"}</button>
          <button onClick={() => setDark(!dark)} aria-label={lang === "es" ? "Cambiar tema" : "Change theme"}>{dark ? "☀" : "☾"}</button>
        </nav>
      </header>

      {view.mode === "welcome" && <Welcome lang={lang} onOpen={open} onWatch={showcase ? () => setView({ mode: "example" }) : undefined} />}
      {view.mode === "setup" && (
        <main className="tz-setup">
          <h1>{c.setup}</h1>
          <ol aria-live="polite">
            {STEPS.map((s) => {
              const ok = done.includes(s);
              const first = STEPS.find((x) => !done.includes(x));
              const active = !ok && !error && (s === first || (done.includes("accounts") && s === "dollars"));
              return <li key={s} className={ok ? "ok" : active ? "on" : ""}><i aria-hidden />{c.steps[s]}</li>;
            })}
          </ol>
          {error && <div className="tz-error" role="alert"><p>{c.notDone}. {error}</p><button className="tz-btn" onClick={open}>{c.retry}</button></div>}
        </main>
      )}
      {view.mode === "demo" && demo && (
        <Board key={demo.id} lang={lang} id={demo.id} fromLedger={demo.fromLedger} refusals={demo.refusals} demo={demo} save={save}
          onLeave={() => { save(null); setView({ mode: "welcome" }); }} />
      )}
      {view.mode === "example" && showcase && (
        <Board key={showcase.id} lang={lang} id={showcase.id} fromLedger={showcase.fromLedger} refusals={showcase.refusals} onOpen={open} />
      )}

      <footer className="tz-foot">
        <span>{c.foot}</span>
        <a href="#bridge">{c.bridge}</a>
        <a href={REPO} target="_blank" rel="noreferrer">{c.code}</a>
      </footer>
    </div>
  );
}

function Welcome({ lang, onOpen, onWatch }: { lang: Lang; onOpen: () => void; onWatch?: () => void }) {
  const c = COPY[lang];
  const [rates, setRates] = useState<Record<string, Rate | null>>({});
  useEffect(() => {
    let live = true;
    net.cfg.venues.forEach((v) => net.rate(v).then((r) => live && setRates((x) => ({ ...x, [v.id]: r }))));
    return () => { live = false; };
  }, []);
  return (
    <main className="tz-hero">
      <div>
        <h1>{c.heroTitle.map((x) => <span key={x}>{x} </span>)}</h1>
        <p>{c.heroLead}</p>
        <div className="tz-cta">
          <button className="tz-btn light" onClick={onOpen}>{c.open}</button>
          {onWatch && <button className="tz-btn line" onClick={onWatch}>{c.watch}</button>}
        </div>
        <small>{c.openNote}</small>
      </div>
      <div className="tz-rates">
        <h2>{c.today}</h2>
        {net.cfg.venues.map((v) => {
          const r = rates[v.id];
          return (
            <div key={v.id} className={v.allowed ? "" : "off"}>
              <span>{v.name}<em>{v.allowed ? c.allowed : c.blocked}</em></span>
              <b>{r === undefined ? <i className="tz-skel" /> : !r ? c.noRate : r.aprPct < 0.05 ? <small>{c.uninvested}</small> : pct(lang, r.aprPct)}</b>
            </div>
          );
        })}
        <small>{c.ratesNote}</small>
      </div>
    </main>
  );
}

type BoardProps = {
  lang: Lang; id: string; fromLedger: number; refusals: Refusal[];
  demo?: Demo; save?: (d: Demo) => void; onLeave?: () => void; onOpen?: () => void;
};

function Board({ lang, id, fromLedger, refusals, demo, save, onLeave, onOpen }: BoardProps) {
  const c = COPY[lang];
  const usd = money(lang);
  const [s, setS] = useState<TreasuryState | null>(null);
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [down, setDown] = useState(false);
  const [error, setError] = useState<{ at: Busy; text: string } | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const loadState = useCallback(async () => {
    try {
      const x = await net.state(id);
      if (alive.current) { setS(x); setDown(false); }
      return x;
    } catch {
      if (alive.current) setDown(true);
      return null;
    }
  }, [id]);
  const loadMoves = useCallback(() => net.history(id, fromLedger).then((m) => alive.current && setMoves(m), () => {}), [id, fromLedger]);

  useEffect(() => {
    loadState();
    loadMoves();
    const timer = setInterval(() => { if (!document.hidden && !lock.current) loadState(); }, 8000);
    return () => clearInterval(timer);
  }, [loadState, loadMoves]);

  /** One operation at a time: both keys sign in order. */
  async function run(kind: Busy, job: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(kind);
    setError(null);
    try {
      await job();
    } catch (e) {
      const text = e instanceof Refused ? c.refused[e.code] ?? e.message : (e as Error).message;
      if (alive.current) setError({ at: kind, text });
    } finally {
      await Promise.all([loadState(), loadMoves()]);
      lock.current = false;
      if (alive.current) setBusy(null);
    }
  }

  const owner = () => Keypair.fromSecret(demo!.owner);
  const agent = () => Keypair.fromSecret(demo!.agent);
  const start = () => run("agent", async () => {
    // Up to a few moves in a row: bringing back and sending out are separate, checked steps.
    for (let i = 0; i < 3; i++) if ((await net.step(agent(), id)).plan.do === "wait") break;
    save!({ ...demo!, started: true });
  });
  const back = () => run("back", async () => {
    // Pause first, or the agent would send it out again on its next review.
    if (!s!.paused) await net.setPaused(owner(), id, true);
    const now = await net.state(id);
    for (const v of now.venues) {
      const out = Math.min(v.value, v.rate?.available ?? v.value);
      if (out >= 0.0001) await net.ownerRecall(owner(), id, v.id, out, "Owner brings it back");
    }
  });
  const pause = () => run("pause", () => net.setPaused(owner(), id, !s!.paused));
  const saveLimit = () => {
    const n = Number(limit);
    if (limit!.trim() === "" || !(n >= 0 && n <= 1_000_000)) return setError({ at: "limit", text: c.badLimit });
    run("limit", async () => { await net.setPolicy(owner(), id, { cap: n, periodSeconds: s!.periodSeconds, minIdle: s!.minIdle }); setLimit(null); });
  };
  const attempt = (rule: "cap" | "place" | "take") => run(rule, async () => {
    const target = s!.venues.find((v) => v.allowed)!;
    const a = rule === "cap" ? await net.attemptAllocate(agent(), id, target.id, s!.left + 1)
      : rule === "place" ? await net.attemptAllocate(agent(), id, s!.venues.find((v) => !v.allowed)!.id, 1)
      : await net.attemptTake(agent(), id, 10);
    if (!a.refused) throw new Error(c.notDone);
    save!({ ...demo!, refusals: [{ rule: a.code, at: new Date().toISOString(), tx: a.hash }, ...demo!.refusals].slice(0, 20) });
  });

  // While the page is open the agent reviews once a minute, like the one in the terminal.
  const review = useRef(() => {});
  review.current = () => { if (demo?.started && s && !document.hidden && decide(s).do !== "wait") start(); };
  useEffect(() => {
    if (!demo) return;
    const timer = setInterval(() => review.current(), 60_000);
    return () => clearInterval(timer);
  }, [!!demo]);

  if (!s) return <main className="tz-loading" aria-live="polite"><i className="tz-spin" />{down ? c.offline : c.loading}</main>;

  const plan = decide(s);
  const working = s.total - s.idle;
  const share = (n: number) => `${s.total > 0 ? (n / s.total) * 100 : 0}%`;
  const hours = Math.max(0, s.periodEndsAt - Date.now()) / 3_600_000;
  const resets = hours >= 1 ? `${Math.ceil(hours)} h` : `${Math.max(1, Math.ceil(hours * 60))} min`;
  const err = (...at: Busy[]) => error && at.includes(error.at) && <p className="tz-err" role="alert">{c.notDone}. {error.text}</p>;
  const log = [
    ...(moves ?? []).map((m) => ({ at: m.at, tx: m.tx, m })),
    ...refusals.map((r) => ({ at: r.at, tx: r.tx, r })),
  ].sort((a, b) => b.at.localeCompare(a.at)) as { at: string; tx: string; m?: Move; r?: Refusal }[];
  const nameOf = (vid?: string) => s.venues.find((v) => v.id === vid)?.name ?? vid ?? "";

  return (
    <main className="tz-board">
      {onOpen && <div className="tz-note"><span>{c.example}</span><button className="tz-btn" onClick={onOpen}>{c.own}</button></div>}
      {down && <div className="tz-note" role="status">{c.offline}</div>}

      <section className="tz-balance">
        <div className="tz-total">
          <span>{c.balance}</span>
          <strong>{usd(s.total)}</strong>
          <p><b>{usd(Math.max(0, s.earned), 6)}</b> {c.earned.toLowerCase()}</p>
        </div>
        {demo && (plan.do !== "wait" || working >= 0.01 || !!busy || !!error) && (
          <div className="tz-act">
            {plan.do !== "wait" || busy === "agent"
              ? <button className="tz-btn light" disabled={!!busy} onClick={start}>{busy === "agent" ? <><i className="tz-spin" />{c.startBusy}</> : c.start}</button>
              : working >= 0.01 && <button className="tz-btn line" disabled={!!busy} onClick={back}>{busy === "back" ? <><i className="tz-spin" />{c.bringBusy}</> : c.bring}</button>}
            {err("agent", "back")}
          </div>
        )}
        <div className="tz-split">
          <div className="tz-bar" aria-hidden>
            {s.venues.filter((v) => v.value > 0.005).map((v) => <i key={v.id} className={v.id} style={{ width: share(v.value) }} />)}
          </div>
          <dl>
            <div><dt>{c.working}</dt><dd>{usd(working)}</dd></div>
            <div><dt>{c.ready}</dt><dd>{usd(s.idle)}</dd></div>
          </dl>
        </div>
      </section>

      <div className="tz-cols">
        <section className="tz-card">
          <h2>{c.agent}</h2>
          <h3>{c.next}</h3>
          <p className="tz-plan">{s.paused ? c.paused : planText(lang, plan, usd)}</p>
          {demo && !s.paused && <p className="tz-muted">{demo.started ? c.auto : c.notStarted}</p>}
          {demo && <button className="tz-btn" disabled={!!busy} onClick={pause}>{busy === "pause" ? c.pausing : s.paused ? c.resume : c.pause}</button>}
          {err("pause")}
        </section>

        <section className="tz-card">
          <h2>{c.rules}</h2>
          <div className="tz-rule">
            <span>{c.limit}</span>
            {limit === null
              ? <b>{usd(s.cap)}{demo && <button className="tz-link" disabled={!!busy} onClick={() => setLimit(String(s.cap))}>{c.change}</button>}</b>
              : <form onSubmit={(e) => { e.preventDefault(); saveLimit(); }}>
                  <input autoFocus inputMode="decimal" aria-label={c.limit} value={limit} onChange={(e) => setLimit(e.target.value)} />
                  <button className="tz-link" disabled={!!busy}>{busy === "limit" ? c.pausing : c.save}</button>
                  <button type="button" className="tz-link" onClick={() => { setLimit(null); setError(null); }}>{c.cancel}</button>
                </form>}
          </div>
          <div className="tz-meter" role="meter" aria-valuemin={0} aria-valuemax={s.cap} aria-valuenow={s.used} aria-label={c.limit}>
            <i style={{ width: `${s.cap ? Math.min(100, (s.used / s.cap) * 100) : 100}%` }} />
          </div>
          <p className="tz-muted">{c.used(usd(s.used), usd(s.cap))}{s.used > 0 && `. ${c.resets(resets)}.`}</p>
          {err("limit")}
          <div className="tz-rule"><span>{c.keep}</span><b>{usd(s.minIdle)}</b></div>
        </section>
      </div>

      <section className="tz-card">
        <h2>{c.places}</h2>
        <ul className="tz-places">
          {s.venues.map((v) => (
            <li key={v.id} className={v.allowed ? "" : "off"}>
              <div><b>{v.name}</b><p>{c.risk[v.id] ?? ""}</p></div>
              <div><span>{c.rate}</span><b className="tz-rate">{!v.rate ? c.noRate : v.rate.aprPct < 0.05 ? c.uninvested : pct(lang, v.rate.aprPct)}</b></div>
              <div><span>{c.here}</span><b>{usd(v.value)}</b></div>
              <em>{v.allowed ? c.allowed : c.blocked}</em>
            </li>
          ))}
        </ul>
        <p className="tz-muted">{c.ratesNote}</p>
      </section>

      {demo && (
        <section className="tz-card tz-try">
          <div><h2>{c.test}</h2><p>{c.testLead}</p></div>
          <div className="tz-tries">
            {(["cap", "place", "take"] as const).map((k) => (
              <button key={k} disabled={!!busy} onClick={() => attempt(k)}>{c.tries[k]}<span>{busy === k ? c.sending : "→"}</span></button>
            ))}
            {err("cap", "place", "take")}
            {refusals[0] && !error && busy === null && (
              <p className="tz-refused" role="status">{c.refused[refusals[0].rule]}. <a href={net.link(refusals[0].tx)} target="_blank" rel="noreferrer">{c.proof}</a></p>
            )}
          </div>
        </section>
      )}

      <section className="tz-card">
        <h2>{c.history}</h2>
        {moves === null && !refusals.length ? <p className="tz-muted">{c.loading}</p> : !log.length ? <p className="tz-muted">{c.empty}</p> : (
          <ul className="tz-log">
            {log.map((x) => (
              <li key={x.tx} className={x.r ? "no" : ""}>
                <time dateTime={x.at}>{new Date(x.at).toLocaleString(locale(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                <div>
                  <b>{x.r ? c.refused[x.r.rule] ?? x.r.rule : title(x.m!)}</b>
                  {x.m?.reason && <p>{reasonIn(lang, x.m.reason)}</p>}
                </div>
                <span>{x.m?.amount !== undefined && usd(x.m.amount)}</span>
                <a href={net.link(x.tx)} target="_blank" rel="noreferrer">{c.proof}</a>
              </li>
            ))}
          </ul>
        )}
        <p className="tz-muted">{c.older} <a href={`${net.cfg.explorer}/contract/${id}`} target="_blank" rel="noreferrer">{c.ledger}</a></p>
      </section>

      {onLeave && (leaving
        ? <div className="tz-leave"><p>{c.leaveAsk}</p><button className="tz-btn" onClick={onLeave}>{c.yes}</button><button className="tz-link" onClick={() => setLeaving(false)}>{c.no}</button></div>
        : <button className="tz-link tz-close" onClick={() => setLeaving(true)}>{c.leave}</button>)}
    </main>
  );

  function title(m: Move) {
    if (m.kind === "paused_set") return m.paused ? c.pausedOn : c.pausedOff;
    if (m.kind === "policy_set") return `${c.moves.policy_set} ${usd(m.cap ?? 0)}`;
    if (m.kind === "allocated" || m.kind === "recalled") return `${c.moves[m.kind]} ${nameOf(m.venue)}`;
    return c.moves[m.kind] ?? m.kind;
  }
}
