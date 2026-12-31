import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Tab } from "./useBoard";
import { SignIn } from "./SignIn";
import { Welcome } from "./Welcome";
import { backFromGoogle, finishGoogle, signIn, signOut, signsIn } from "./account";
import { Hop, Mark, StellarLogo } from "./brand";
import { COPY, type Lang } from "./copy";
import {
  demoStore,
  onServer,
  projects,
  sharedFrom,
  shareLink,
  showcase,
  type Demo,
  type Rules,
  type SetupStep,
} from "./store";
import "./treasury.css";

// The treasury screens and the Stellar SDK wait until someone opens a treasury.
const Board = lazy(() => import("./Board").then((m) => ({ default: m.Board })));

const Console = lazy(() => import("../console/Console"));
const Bills = lazy(() => import("../bills/Bills"));
const Sign = lazy(() => import("../bills/Sign"));
const Approve = lazy(() => import("../people/Approve"));
const Join = lazy(() => import("../people/Join"));
/** A signed bill, back from the supplier: the treasury it was signed for. */
const signedFor = (hash: string) => (hash.startsWith("#signed?") ? new URLSearchParams(hash.slice(8)).get("t") : null);
/** What to open: with some rules, with a name (from the console), or whatever that account has. */
type Wanted = { rules?: Rules; name?: string; who?: string; console?: boolean; again?: boolean };
/** Google takes the page away: where whoever signs in was going. */
const GOING = "starly_going";
let returning = backFromGoogle();
const isConsole = (hash: string) => /^#(console|developers)(\/|$)/.test(hash);

const REPO = "https://github.com/jairoamayac/starly";
const STEPS: SetupStep[] = ["accounts", "rules", "dollars", "deposit", "payee"];
const TABS: Tab[] = ["home", "rules", "send", "activity"];
const ICONS: Record<Tab, string> = {
  home: "M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z",
  rules: "M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4",
  send: "M17 3L9 11M17 3l-5 14-3-6-6-3z",
  activity: "M2 11h4l2.5-7 4 12L15 11h3",
};

export default function Treasury() {
  const [lang, setLang] = useState<Lang>(
    () => (localStorage.getItem("lang") as Lang) || (navigator.language.startsWith("es") ? "es" : "en"),
  );
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [demo, setDemo] = useState<Demo | null>(() => demoStore.get());
  // The address alone says which page is open. The plain one is always the home page.
  const [address, setAddress] = useState(() => location.hash);
  const [making, setMaking] = useState(false); // a treasury is being opened, or could not be
  const busy = useRef(false);
  const wanted = useRef<Wanted>({}); // to try again with the same
  const [tab, setTab] = useState<Tab>("home");
  const [done, setDone] = useState<SetupStep[]>([]);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = COPY[lang];

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("lang", lang);
  }, [lang]);
  useEffect(() => {
    const on = () => {
      setAddress(location.hash);
      setTab("home");
      scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  // A signed bill opens the treasury it is for, if this browser has it.
  const billFor = signedFor(address);
  useEffect(() => {
    const d = billFor && projects.all().find((x) => x.id === billFor);
    if (!d) return;
    projects.use(d);
    setDemo(d);
    setTab("send");
  }, [address]);
  // The same treasury open in two tabs: what one saves, the other shows.
  useEffect(() => {
    const on = () => setDemo(demoStore.get());
    addEventListener("storage", on);
    return () => removeEventListener("storage", on);
  }, []);
  const save = useCallback((d: Demo | null) => {
    demoStore.set(d);
    setDemo(d);
  }, []);
  const go = (where: "home" | "treasury" | "console") => {
    location.hash = where;
  };

  /** With nothing special it goes to the treasury there is. If not, it opens another one: the rest wait in the console. */
  async function open(w: Wanted = {}) {
    go("treasury");
    if (busy.current) return; // one at a time: show how it is going
    const now = demoStore.get(),
      { rules, name } = w;
    if (now && !rules && !name && !w.who) return setMaking(false);
    busy.current = true;
    wanted.current = w;
    setMaking(true);
    setDone([]);
    setError(null);
    try {
      const { comeBack, openDemo } = await import("./session");
      let made: Demo | undefined;
      if (w.who) {
        setFinding(true);
        const found = await comeBack(w.who);
        found.reverse().forEach(projects.use);
        made = found.at(-1);
        setFinding(false);
      }
      // Whoever is signed in owns what they open from here too.
      made ??= await openDemo(
        (s) => setDone((x) => [...x, s]),
        rules,
        w.who ?? (now && signsIn(now.owner) ? now.owner : undefined),
      );
      projects.use(made);
      setDemo(made);
      if (name || w.console)
        await import("../console/service").then((m) => {
          m.seen.set(made.id);
          return name ? m.rename(made.id, name) : undefined;
        });
      setMaking(false);
      // Whoever left while it was opening stays where they are.
      if ((name || w.console) && location.hash === "#treasury") location.hash = "console/home";
    } catch (e) {
      setError((e as Error).message || c.signin.stopped);
    } finally {
      busy.current = false;
      setFinding(false);
    }
  }
  const enter = (console = false) => {
    sessionStorage.setItem(GOING, console ? "console" : "");
    return signIn().then(
      (who) => open({ who, console }),
      () => {},
    );
  };
  useEffect(() => {
    if (!returning) return;
    returning = false;
    const console = sessionStorage.getItem(GOING) === "console";
    setMaking(true);
    setFinding(true);
    go("treasury");
    finishGoogle().then(
      (who) => open({ who, console }),
      () => {
        wanted.current = { console, again: true };
        setFinding(false);
        setError(c.signin.badGoogle);
      },
    );
  }, []);
  const mine = !!demo && signsIn(demo.owner);
  async function leave() {
    if (mine) {
      projects.forget(demo.owner);
      await signOut(demo.owner).catch(() => {});
    }
    save(null);
    go("home");
  }

  const shared = useMemo(() => sharedFrom(address), [address]);
  const credits = address === "#credits",
    bills = address === "#bills",
    inConsole = isConsole(address),
    delivered = !!billFor && projects.all().some((x) => x.id === billFor),
    signing = !delivered && (billFor !== null || address.startsWith("#sign?")),
    approving = address.startsWith("#approve?"),
    joining = address === "#join",
    app = address === "#treasury" || delivered;
  const board = !!shared || (app && !making && !!demo);
  const welcome =
    !shared && !credits && !bills && !signing && !approving && !joining && !inConsole && !(app && (making || demo));
  // Sending needs the owner's key, so a view-only link does not offer it.
  const tabs = shared ? TABS.filter((t) => t !== "send") : TABS;
  const nav = (where: string) => (
    <nav className={`ub-tabs ${where}`}>
      {tabs.map((t) => (
        <button
          key={t}
          aria-current={tab === t ? "page" : undefined}
          onClick={() => {
            setTab(t);
            scrollTo(0, 0);
          }}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            <path d={ICONS[t]} />
          </svg>
          {c.tabs[t]}
        </button>
      ))}
    </nav>
  );

  return (
    <div className={`ub ${board ? "has-tabs" : ""} ${welcome ? "on-story" : ""}`}>
      <header className="ub-top">
        <button className="ub-brand" aria-label={c.home} title={c.home} onClick={() => go("home")}>
          <Mark />
          <b>starly</b>
        </button>
        <a className="ub-stellar" href="https://stellar.org" target="_blank" rel="noreferrer">
          <span>{c.built}</span>
          <StellarLogo />
        </a>
        {board && nav("up")}
        <div className="ub-tools">
          {welcome &&
            (["work", "plan", "price"] as const).map((id) => (
              <button
                key={id}
                className="ub-jump"
                onClick={() => document.getElementById(id)?.scrollIntoView({ block: "start" })}
              >
                {c.jump[id]}
              </button>
            ))}
          {!welcome && (
            <a className="ub-out" href="#home" title={c.home} aria-label={c.home}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
                <path d="M3 9.2 10 3.5l7 5.7V17h-4.6v-4.6H7.6V17H3Z" />
              </svg>
              <span>{c.out}</span>
            </a>
          )}
          {(welcome || (inConsole && !onServer)) && !mine && (
            <button className="ub-enter" onClick={() => enter(inConsole)}>
              {c.signin.enter}
            </button>
          )}
          {!inConsole && (
            <a href="#console" aria-label={c.console}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
                <path d="M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14" />
              </svg>
              <span>{c.console}</span>
            </a>
          )}
          <button
            onClick={() => setLang(lang === "es" ? "en" : "es")}
            aria-label={lang === "es" ? "Switch to English" : "Cambiar a español"}
          >
            {lang === "es" ? "EN" : "ES"}
          </button>
          <button onClick={() => setDark(!dark)} aria-label={lang === "es" ? "Cambiar tema" : "Change theme"}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
              <circle cx="10" cy="10" r="7" />
              <path d="M10 3a7 7 0 0 1 0 14Z" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      </header>

      <Suspense
        fallback={
          <main className="ub-loading" aria-live="polite">
            <Hop />
            {c.loading}
          </main>
        }
      >
        {credits ? (
          <main className="ub-stack ub-credits">
            <div className="ub-head">
              <h1>{c.creditsPage.title}</h1>
              <button className="ub-btn gold" onClick={() => go(demo ? "treasury" : "home")}>
                {c.creditsPage.back}
              </button>
            </div>
            <dl className="ub-card">
              {c.creditsPage.items.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </main>
        ) : bills ? (
          <Bills lang={lang} />
        ) : signing ? (
          <Sign key={address} lang={lang} link={address} />
        ) : approving ? (
          <Approve key={address} lang={lang} link={address} />
        ) : joining ? (
          <Join lang={lang} />
        ) : inConsole ? (
          <Console
            lang={lang}
            onNew={(name) => open({ name })}
            onUse={(d) => {
              projects.use(d);
              setDemo(d);
            }}
            onSite={() => go("home")}
            onApp={() => go("treasury")}
            onSignIn={mine || onServer ? undefined : () => enter(true)}
            onLeave={mine ? leave : undefined}
          />
        ) : shared ? (
          <Board
            key={shared.id}
            lang={lang}
            tab={tab}
            id={shared.id}
            fromLedger={shared.fromLedger}
            refusals={shared.refusals}
            transfers={shared.transfers}
            onOpen={() => open()}
          />
        ) : welcome ? (
          <Welcome
            lang={lang}
            has={!!demo}
            onOpen={(rules) => open({ rules })}
            onSignIn={mine ? undefined : () => enter()}
            onConsole={() => (mine || onServer ? go("console") : enter(true))}
            mine={mine}
            onWatch={
              showcase
                ? () => {
                    location.href = shareLink(showcase!.id, showcase!.fromLedger);
                  }
                : undefined
            }
          />
        ) : making ? (
          <main className="ub-setup">
            <Hop size={120} />
            <h1>{finding ? c.signin.finding : c.setup}</h1>
            {!finding && (
              <ol aria-live="polite">
                {STEPS.map((s) => {
                  const ok = done.includes(s);
                  const first = STEPS.find((x) => !done.includes(x));
                  const active = !ok && !error && (s === first || (done.includes("accounts") && s === "dollars"));
                  return (
                    <li key={s} className={ok ? "ok" : active ? "on" : ""}>
                      <i aria-hidden />
                      {c.steps[s]}
                    </li>
                  );
                })}
              </ol>
            )}
            {error && (
              <div className="ub-error" role="alert">
                <p>
                  {c.notDone}. {error}
                </p>
                <button
                  className="ub-btn gold"
                  onClick={() => (wanted.current.again ? enter(wanted.current.console) : open(wanted.current))}
                >
                  {c.retry}
                </button>
              </div>
            )}
          </main>
        ) : (
          demo && (
            <Board
              key={demo.id}
              lang={lang}
              tab={tab}
              id={demo.id}
              fromLedger={demo.fromLedger}
              refusals={demo.refusals}
              transfers={demo.transfers}
              demo={demo}
              save={save}
              onTab={(t) => {
                setTab(t);
                scrollTo(0, 0);
              }}
              onLeave={leave}
              incoming={delivered ? address : undefined}
              onTaken={() => {
                if (!delivered) return;
                history.replaceState(null, "", "#treasury"); // so that a reload does not bring it again
                setAddress("#treasury");
              }}
            />
          )
        )}
      </Suspense>

      <footer className="ub-foot">
        <span>
          <a href="#home">{c.home}</a>
          <a href="#console">{c.console}</a>
          <a href="#bills">{c.signed.short}</a>
          <a href="#credits">{c.credits}</a>
          <a href={REPO} target="_blank" rel="noreferrer">
            {c.code}
          </a>
        </span>
      </footer>
      {board && nav("down")}
      <SignIn lang={lang} />
    </div>
  );
}
