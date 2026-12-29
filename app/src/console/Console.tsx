/**
 * The console: a company's projects, and inside each one its keys, usage, risk, networks and
 * protocols, next to what a developer needs to build with it.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EXAMPLE, type OwnerAction, type Unsigned } from "../../../agent/src/treasury/sdk";
import { hasEmail } from "../treasury/account";
import { money, type Lang } from "../treasury/copy";
import { projects as opened, type Demo } from "../treasury/store";
import { Ai, Api, OnChain, Sdk, Try } from "./Build";
import { DEV } from "./copy";
import { Keys, Usage } from "./Keys";
import { Networks, Overview, Protocols, Risk } from "./Manage";
import { agentOf, ask, home, listProjects, onServer, seen, session, signHere, type Listed } from "./service";
import { Code, Copier, Field, Head, ICONS, Icon, Spin, useJob, useRead, type Copy, type Ctx } from "./ui";
import { Texture } from "./Texture";
import type { View } from "../../../agent/src/treasury/sdk";
import "./console.css";

/** The menu, in groups: what is for the keys, what is for the money, and what is for building. */
const MENU = {
  keys: ["keys", "usage"],
  money: ["risk", "networks", "protocols"],
  build: ["try", "ai", "sdk", "api", "contract"],
} as const;
type Page = "home" | (typeof MENU)[keyof typeof MENU][number];
const PAGES: Record<Page, (x: Ctx) => React.ReactNode> = {
  home: Overview,
  keys: Keys,
  usage: Usage,
  risk: Risk,
  networks: Networks,
  protocols: Protocols,
  try: Try,
  ai: Ai,
  sdk: Sdk,
  api: Api,
  contract: OnChain,
};
/** #console is the list of projects; #developers is the old address of the building part. */
const pageOf = (hash: string): Page | null => {
  const [root, page] = hash.slice(1).split("/");
  return Object.hasOwn(PAGES, page ?? "") ? (page as Page) : root === "developers" ? "sdk" : null;
};

export default function Console(p: {
  lang: Lang;
  onNew: (name: string) => void;
  onUse: (d: Demo) => void;
  onSite: () => void;
  onApp: () => void;
  onSignIn?: () => void;
  onLeave?: () => void;
}) {
  const [inside, setInside] = useState(!!session.get());
  return inside ? (
    <Inside
      {...p}
      onOut={() => {
        session.clear();
        setInside(false);
      }}
    />
  ) : (
    <Login c={DEV[p.lang]} onIn={() => setInside(true)} />
  );
}

function Login({ c, onIn }: { c: Copy; onIn: () => void }) {
  const [key, setKey] = useState(""),
    job = useJob();
  const go = async () => {
    session.set(key);
    try {
      await listProjects();
      onIn();
    } catch (e) {
      session.clear();
      throw new Error((e as { status?: number }).status === 401 ? c.login.wrong : c.offline);
    }
  };
  return (
    <main className="ub-dev flat ub-login">
      <form
        className="ub-card"
        onSubmit={(e) => {
          e.preventDefault();
          job.run("in", go);
        }}
      >
        <h1>{c.login.h}</h1>
        <p className="ub-muted">{c.login.lead}</p>
        <Field label={c.login.key} value={key} onChange={setKey} type="password" autoComplete="off" autoFocus />
        <button className="ub-btn gold full" disabled={!key.trim() || !!job.busy}>
          <Spin on={!!job.busy} />
          {c.login.go}
        </button>
        {job.fail("in")}
      </form>
    </main>
  );
}

function Inside({
  lang,
  onNew,
  onUse,
  onSite,
  onApp,
  onSignIn,
  onLeave,
  onOut,
}: Parameters<typeof Console>[0] & { onOut: () => void }) {
  const c = DEV[lang],
    usd = useMemo(() => money(lang), [lang]);
  const [page, setPage] = useState(() => pageOf(location.hash));
  const [list, setList] = useState<Listed[] | null>(null),
    [down, setDown] = useState(false);
  const [id, setId] = useState(() => {
    const all = opened.all(),
      last = seen.get();
    return onServer
      ? last
      : last && (last === EXAMPLE || all.some((d) => d.id === last))
        ? last
        : (all[0]?.id ?? EXAMPLE);
  });
  const [paper, setPaper] = useState<{ u: Unsigned; done: (xdr: string) => void; no: () => void } | null>(null);

  useEffect(() => {
    const on = () => {
      setPage(pageOf(location.hash));
      scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const refresh = useCallback(
    () =>
      listProjects().then(
        (l) => {
          setList(l);
          setDown(false);
          if (onServer) setId((now) => (l.some((p) => p.id === now) ? now : (l[0]?.id ?? "")));
        },
        (e) => (e.status === 401 ? onOut() : setDown(true)),
      ),
    [onOut],
  );
  useEffect(() => {
    refresh();
  }, [refresh, page]);

  // On a phone the menu is a strip: the page that is open must be in sight.
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const n = menu.current,
      a = n?.querySelector<HTMLElement>("[aria-current]");
    if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
  }, [page, lang]);
  const mine = list?.find((p) => p.id === id),
    demo = onServer ? null : (opened.all().find((d) => d.id === id) ?? null);
  const [view, reload, error] = useRead<View>(id ? home(id) : null, 30_000);
  const act = async (...actions: OwnerAction[]) => {
    for (const a of actions) {
      const u = await ask<Unsigned>("POST", `${home(id)}/owner-actions`, a);
      const xdr = demo
        ? await signHere(u, demo)
        : await new Promise<string>((done, no) => setPaper({ u, done, no: () => no(new Error("")) })).finally(() =>
            setPaper(null),
          );
      await ask("POST", `${home(id)}/transactions`, { xdr });
    }
    await reload();
  };
  const pick = (to: string, next: Page = "home") => {
    const d = opened.all().find((x) => x.id === to);
    if (d) onUse(d); // the app shows the same one
    seen.set(to);
    setId(to);
    location.hash = `console/${next}`;
  };
  const start = () => {
    location.hash = "console";
  };
  const away = useMemo(() => !!demo && view?.id === id && agentOf(demo) !== view.agent, [demo?.agent, view, id]);
  const nameOf = (p?: Listed) =>
    p?.id === EXAMPLE && !p.canMove ? c.example : !p?.name || p.name === "My project" ? c.unnamed : p.name;
  const ctx: Ctx = {
    c,
    lang,
    usd,
    id,
    demo,
    refresh,
    name: nameOf(mine),
    view: view?.id === id ? view : null,
    canMove: !!demo || (onServer && !!mine?.canMove),
    away,
    reload,
    act,
    onNew: start,
  };
  const Show = page && PAGES[page];
  const link = (p: Page) => (
    <a key={p} href={`#console/${p}`} aria-current={page === p ? "page" : undefined}>
      <Icon d={ICONS[p]} />
      {c.nav[p]}
    </a>
  );

  return (
    <main className={`ub-dev ${page ? "" : "flat"}`}>
      {page && (
        <aside>
          <div className="ub-dev-pick">
            <a href="#console">
              <Icon d="M12 4l-6 6 6 6" />
              {c.projects}
            </a>
            <select aria-label={c.project} value={id} onChange={(e) => pick(e.target.value, page)}>
              {(list ?? [{ id, name: "" } as Listed]).map((p) => (
                <option key={p.id} value={p.id}>
                  {nameOf(p)}
                </option>
              ))}
            </select>
            <div>
              <code title={id}>
                {id.slice(0, 5)}…{id.slice(-5)}
              </code>
              <Copier c={c} text={id} className="tiny" />
            </div>
          </div>
          <nav ref={menu} aria-label={c.title}>
            {link("home")}
            {(Object.keys(MENU) as (keyof typeof MENU)[]).map((g) => (
              <Fragment key={g}>
                <b>{c.groups[g]}</b>
                {MENU[g].map(link)}
              </Fragment>
            ))}
          </nav>
          <div className="ub-dev-out">
            {demo && <button onClick={onApp}>{c.app}</button>}
            <button onClick={onSite}>{c.site}</button>
            {onLeave && <button onClick={onLeave}>{c.enter.out}</button>}
            {onServer && <button onClick={onOut}>{c.login.out}</button>}
          </div>
        </aside>
      )}
      <div className="ub-dev-page" key={`${page}${id}`}>
        {(error || down) && (
          <p className="ub-err" role="alert">
            {c.offline}
          </p>
        )}
        {Show ? (
          <>
            {!ctx.canMove && list && !MENU.build.includes(page as never) && (
              <p className="ub-look">
                <span>{c.exampleNote}</span>
                <button className="ub-btn small" onClick={start}>
                  {c.open}
                </button>
              </p>
            )}
            {away && page !== "ai" && (
              <p className="ub-look">
                <span>{c.away}</span>
                <button className="ub-btn small" onClick={onApp}>
                  {c.bring}
                </button>
              </p>
            )}
            <Show {...ctx} />
          </>
        ) : (
          <Projects
            c={c}
            list={list}
            usd={usd}
            nameOf={nameOf}
            onPick={pick}
            onNew={onNew}
            onSite={onSite}
            onSignIn={onSignIn}
          />
        )}
      </div>
      {paper && <Paper c={c} {...paper} />}
    </main>
  );
}

function Projects({
  c,
  list,
  usd,
  nameOf,
  onPick,
  onNew,
  onSite,
  onSignIn,
}: {
  onSignIn?: () => void;
  c: Copy;
  list: Listed[] | null;
  usd: Ctx["usd"];
  nameOf: (p: Listed) => string;
  onPick: (id: string) => void;
  onNew: (name: string) => void;
  onSite: () => void;
}) {
  const l = c.list,
    [name, setName] = useState("");
  return (
    <>
      <button className="ub-dev-back" onClick={onSite}>
        <Icon d="M12 4l-6 6 6 6" />
        {c.site}
      </button>
      <Head h={l.h} lead={l.lead} />
      {onSignIn && (
        <section className="ub-card ub-come">
          <div>
            <h2>{c.enter.h}</h2>
            <p>
              {hasEmail ? c.enter.lead : c.enter.leadWallet} {c.enter.note}
            </p>
          </div>
          <button className="ub-btn ink" onClick={onSignIn}>
            {hasEmail ? c.enter.go : c.enter.goWallet}
          </button>
        </section>
      )}
      <div className="ub-projects">
        {list?.map((p) => (
          <Project key={p.id} c={c} p={p} usd={usd} name={nameOf(p)} onPick={() => onPick(p.id)} />
        )) ?? <i className="ub-skel" />}
        {!onServer && (
          <form
            className="ub-card"
            onSubmit={(e) => {
              e.preventDefault();
              onNew(name.trim() || l.placeholder);
            }}
          >
            <h2>{l.new}</h2>
            <Field label={l.name} value={name} onChange={setName} placeholder={l.placeholder} maxLength={40} />
            <button className="ub-btn gold full">{l.create}</button>
            <p className="ub-muted">{l.note}</p>
          </form>
        )}
      </div>
    </>
  );
}
function Project({
  c,
  p,
  usd,
  name,
  onPick,
}: {
  c: Copy;
  p: Listed;
  usd: Ctx["usd"];
  name: string;
  onPick: () => void;
}) {
  const [v] = useRead<View>(home(p.id));
  return (
    <button className="ub-card ub-project" onClick={onPick}>
      <Texture seed={p.id} />
      <h2>{name}</h2>
      <strong>{v ? usd(v.balance.total) : <i className="ub-skel" />}</strong>
      <span className={!p.canMove ? "" : v?.paused ? "off" : "on"}>
        {!p.canMove ? c.readOnly : v?.paused ? c.keys.state.paused : c.list.keys(p.keys)}
      </span>
      <code>
        {p.id.slice(0, 6)}…{p.id.slice(-6)}
      </code>
    </button>
  );
}

/** For a server without the owner's key: any wallet can sign, so this asks for no particular one. */
function Paper({ c, u, done, no }: { c: Copy; u: Unsigned; done: (xdr: string) => void; no: () => void }) {
  const [signed, setSigned] = useState(""),
    box = useRef<HTMLDialogElement>(null),
    s = c.sign;
  useEffect(() => {
    box.current?.showModal();
  }, []);
  return (
    <dialog
      ref={box}
      className="ub-paper"
      onCancel={(e) => {
        e.preventDefault();
        no();
      }}
    >
      <form
        className="ub-stack"
        onSubmit={(e) => {
          e.preventDefault();
          done(signed.trim());
        }}
      >
        <h2>{s.h}</h2>
        <p>{s.lead}</p>
        <Copier c={{ ...c, copy: s.copy }} text={u.xdr} className="ub-btn ink full" />
        <p className="ub-muted">{s.terminal}</p>
        <Code c={c} text={`npm run --silent treasury -- sign ${u.xdr}`} />
        <Field label={s.signed} value={signed} onChange={setSigned} placeholder="AAAA…" spellCheck={false} />
        <div className="ub-row">
          <button className="ub-btn gold" disabled={!signed.trim()}>
            {s.send}
          </button>
          <button type="button" className="ub-btn" onClick={no}>
            {c.cancel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
