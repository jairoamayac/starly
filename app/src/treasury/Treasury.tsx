import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { Tab } from "./Board";
import { Welcome } from "./Welcome";
import { Hop, Mark, StellarLogo } from "./brand";
import { COPY, type Lang } from "./copy";
import { demoStore, projects, sharedFrom, shareLink, showcase, type Demo, type Rules, type SetupStep } from "./store";
import "./treasury.css";

// The treasury screens and the Stellar SDK wait until someone opens a treasury.
const Board = lazy(() => import("./Board").then((m) => ({ default: m.Board })));

const Console = lazy(() => import("../console/Console"));
const isConsole = () => /^#(console|developers)(\/|$)/.test(location.hash);

const REPO = "https://github.com/truway-xyz/upbeat";
const STEPS: SetupStep[] = ["accounts", "rules", "dollars", "deposit", "payee"];
const TABS: Tab[] = ["home", "rules", "send", "activity"];
const ICONS: Record<Tab, string> = {
  home: "M3 9l7-6 7 6v8H3zM8 17v-5h4v5",
  rules: "M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4",
  send: "M17 3L9 11M17 3l-5 14-3-6-6-3z",
  activity: "M2 11h4l2.5-7 4 12L15 11h3",
};

export default function Treasury() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("lang") as Lang) || (navigator.language.startsWith("es") ? "es" : "en"));
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [demo, setDemo] = useState<Demo | null>(() => demoStore.get());
  const [shared, setShared] = useState(() => sharedFrom(location.hash));
  const [mode, setMode] = useState<"welcome" | "setup" | "demo">(() => (demoStore.get() && location.hash !== "#home" ? "demo" : "welcome"));
  const [credits, setCredits] = useState(() => location.hash === "#credits");
  const [inConsole, setInConsole] = useState(isConsole);
  const project = useRef<string | undefined>(undefined); // its name, when it is asked for from the console
  const [tab, setTab] = useState<Tab>("home");
  const [done, setDone] = useState<SetupStep[]>([]);
  const [rules, setRules] = useState<Rules>();
  const [error, setError] = useState<string | null>(null);
  const c = COPY[lang];

  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; localStorage.setItem("theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem("lang", lang); }, [lang]);
  useEffect(() => {
    const on = () => { setShared(sharedFrom(location.hash)); setCredits(location.hash === "#credits"); setInConsole(isConsole()); setTab("home"); scrollTo(0, 0);
      // The home page and the treasury have an address, so the browser's Back works between them.
      if (/^#(home|treasury)$/.test(location.hash)) setMode((m) => (m === "setup" ? m : location.hash === "#treasury" && demoStore.get() ? "demo" : "welcome"));
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  // The same treasury open in two tabs: what one saves, the other shows.
  useEffect(() => {
    const on = () => { const x = demoStore.get(); setDemo(x); if (!x) setMode((m) => (m === "demo" ? "welcome" : m)); };
    addEventListener("storage", on);
    return () => removeEventListener("storage", on);
  }, []);
  const save = useCallback((d: Demo | null) => { demoStore.set(d); setDemo(d); }, []);
  const closeShared = () => { history.replaceState(null, "", location.pathname + location.search); setShared(null); setCredits(false); setInConsole(false); setTab("home"); };
  const go = (where: "home" | "treasury" | "console") => { location.hash = where; };

  /** Without rules or a name it goes to the treasury there is. With them it opens another one: the rest wait in the console. */
  async function open(r?: Rules, name?: string) {
    if (demoStore.get() && !r && !name) return go("treasury");
    project.current = name;
    closeShared();
    setRules(r);
    setMode("setup");
    setDone([]);
    setError(null);
    scrollTo(0, 0);
    try {
      const { openDemo } = await import("./session");
      const made = await openDemo((s) => setDone((x) => [...x, s]), r);
      projects.use(made);
      setDemo(made);
      setMode("demo");
      if (name) { await import("../console/service").then((m) => { m.seen.set(made.id); return m.rename(made.id, name); }); location.hash = "console/home"; }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const page = credits || inConsole;
  const board = !page && (!!shared || (mode === "demo" && !!demo));
  const welcome = !page && !shared && mode === "welcome";
  // Sending needs the owner's key, so a view-only link does not offer it.
  const tabs = shared ? TABS.filter((t) => t !== "send") : TABS;
  const nav = (where: string) => (
    <nav className={`ub-tabs ${where}`}>
      {tabs.map((t) => (
        <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => { setTab(t); scrollTo(0, 0); }}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d={ICONS[t]} /></svg>{c.tabs[t]}
        </button>
      ))}
    </nav>
  );

  return (
    <div className={`ub ${board ? "has-tabs" : ""} ${welcome ? "on-story" : ""}`}>
      <header className="ub-top">
        <button className="ub-brand" aria-label={c.home} onClick={() => { if (mode === "setup") { if (!error) return; setMode("welcome"); } go("home"); }}>
          <Mark /><b>upbeat</b>
        </button>
        <a className="ub-stellar" href="https://stellar.org" target="_blank" rel="noreferrer"><span>{c.built}</span><StellarLogo /></a>
        {board && nav("up")}
        <div className="ub-tools">
          {!inConsole && <a href="#console" aria-label={c.console}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14" /></svg><span>{c.console}</span></a>}
          <button onClick={() => setLang(lang === "es" ? "en" : "es")} aria-label={lang === "es" ? "Switch to English" : "Cambiar a español"}>{lang === "es" ? "EN" : "ES"}</button>
          <button onClick={() => setDark(!dark)} aria-label={lang === "es" ? "Cambiar tema" : "Change theme"}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="7" /><path d="M10 3a7 7 0 0 1 0 14Z" fill="currentColor" stroke="none" /></svg>
          </button>
        </div>
      </header>

      <Suspense fallback={<main className="ub-loading" aria-live="polite"><Hop />{c.loading}</main>}>{credits ? (
        <main className="ub-stack ub-credits">
          <div className="ub-head"><h1>{c.creditsPage.title}</h1><button className="ub-btn gold" onClick={closeShared}>{c.creditsPage.back}</button></div>
          <dl className="ub-card">{c.creditsPage.items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </main>
      ) : inConsole ? (
        <Console lang={lang} onNew={(name) => open(undefined, name)} onUse={(d) => { projects.use(d); setDemo(d); }} onSite={() => go("home")} onApp={() => go("treasury")} />
      ) : shared ? (
        <Board key={shared.id} lang={lang} tab={tab} id={shared.id} fromLedger={shared.fromLedger} refusals={shared.refusals} transfers={shared.transfers} onOpen={() => open()} />
      ) : mode === "welcome" ? (
        <Welcome lang={lang} has={!!demo} onOpen={open} onWatch={showcase ? () => { location.href = shareLink(showcase!.id, showcase!.fromLedger); } : undefined} />
      ) : mode === "setup" ? (
        <main className="ub-setup">
          <Hop size={120} />
          <h1>{c.setup}</h1>
          <ol aria-live="polite">
            {STEPS.map((s) => {
              const ok = done.includes(s);
              const first = STEPS.find((x) => !done.includes(x));
              const active = !ok && !error && (s === first || (done.includes("accounts") && s === "dollars"));
              return <li key={s} className={ok ? "ok" : active ? "on" : ""}><i aria-hidden />{c.steps[s]}</li>;
            })}
          </ol>
          {error && <div className="ub-error" role="alert"><p>{c.notDone}. {error}</p><button className="ub-btn gold" onClick={() => open(rules, project.current)}>{c.retry}</button></div>}
        </main>
      ) : demo && (
        <Board key={demo.id} lang={lang} tab={tab} id={demo.id} fromLedger={demo.fromLedger} refusals={demo.refusals} transfers={demo.transfers} demo={demo} save={save} onTab={(t) => { setTab(t); scrollTo(0, 0); }}
          onLeave={() => { save(null); go("home"); }} />
      )}</Suspense>

      <footer className="ub-foot"><span><a href="#home">{c.home}</a><a href="#console">{c.console}</a><a href="#credits">{c.credits}</a><a href={REPO} target="_blank" rel="noreferrer">{c.code}</a></span>
      </footer>
      {board && nav("down")}
    </div>
  );
}
