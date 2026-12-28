/**
 * The console: a company's projects, and inside each one its keys, usage, risk, networks and
 * protocols, next to what a developer needs to build with it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EXAMPLE, type OwnerAction, type Unsigned } from "../../../agent/src/treasury/sdk";
import { money, type Lang } from "../treasury/copy";
import { projects as opened, type Demo } from "../treasury/store";
import { Ai, Api, OnChain, Sdk, Try } from "./Build";
import { DEV } from "./copy";
import { Keys, Usage } from "./Keys";
import { Networks, Overview, Protocols, Risk } from "./Manage";
import { ask, home, listProjects, onServer, seen, session, signHere, type Listed } from "./service";
import { Code, Copier, Field, Head, Icon, Spin, useJob, useRead, type Copy, type Ctx } from "./ui";
import type { View } from "../../../agent/src/treasury/sdk";
import "./console.css";

const MANAGE = ["home", "keys", "usage", "risk", "networks", "protocols"] as const, BUILD = ["try", "ai", "sdk", "api", "contract"] as const;
type Page = (typeof MANAGE)[number] | (typeof BUILD)[number];
const PAGES: Record<Page, (x: Ctx) => React.ReactNode> = { home: Overview, keys: Keys, usage: Usage, risk: Risk, networks: Networks, protocols: Protocols, try: Try, ai: Ai, sdk: Sdk, api: Api, contract: OnChain };
const ICONS: Record<Page, string> = {
  home: "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z", keys: "M12.5 3a4.5 4.5 0 1 1-3.6 7.2L3 16v1.5h3V15h2v-2h2l.9-1.2M13.5 6.6v.1", usage: "M3 17V9M8 17V4M13 17v-6M18 17V7",
  risk: "M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5zM7 10l2 2 4-4", networks: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M3 10h14M10 3c-5 5-5 9 0 14M10 3c5 5 5 9 0 14", protocols: "M10 2l8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4",
  try: "M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14", ai: "M10 2.5l1.8 5.7 5.7 1.8-5.7 1.8L10 17.5l-1.8-5.7L2.5 10l5.7-1.8z", sdk: "M7 5l-5 5 5 5M13 5l5 5-5 5", api: "M3 6h14M3 10h9M3 14h6M15 11v6M12 14h6", contract: "M5 2h7l4 4v12H5zM12 2v4h4M8 11h5M8 14h3",
};
/** #console is the list of projects; #developers is the old address of the building part. */
const pageOf = (hash: string): Page | null => {
  const [root, page] = hash.slice(1).split("/");
  return Object.hasOwn(PAGES, page ?? "") ? (page as Page) : root === "developers" ? "sdk" : null;
};

export default function Console(p: { lang: Lang; onNew: (name: string) => void; onUse: (d: Demo) => void; onSite: () => void; onApp: () => void }) {
  const [inside, setInside] = useState(!!session.get());
  return inside ? <Inside {...p} onOut={() => { session.clear(); setInside(false); }} /> : <Login c={DEV[p.lang]} onIn={() => setInside(true)} />;
}

function Login({ c, onIn }: { c: Copy; onIn: () => void }) {
  const [key, setKey] = useState(""), job = useJob();
  const go = async () => { session.set(key); try { await listProjects(); onIn(); } catch (e) { session.clear(); throw new Error((e as { status?: number }).status === 401 ? c.login.wrong : c.offline); } };
  return (
    <main className="ub-login"><form className="ub-card" onSubmit={(e) => { e.preventDefault(); job.run("in", go); }}>
      <h1>{c.login.h}</h1><p className="ub-muted">{c.login.lead}</p>
      <Field label={c.login.key} value={key} onChange={setKey} type="password" autoComplete="off" autoFocus />
      <button className="ub-btn gold full" disabled={!key.trim() || !!job.busy}><Spin on={!!job.busy} />{c.login.go}</button>{job.fail("in")}
    </form></main>
  );
}

function Inside({ lang, onNew, onUse, onSite, onApp, onOut }: Parameters<typeof Console>[0] & { onOut: () => void }) {
  const c = DEV[lang], usd = useMemo(() => money(lang), [lang]);
  const [page, setPage] = useState(() => pageOf(location.hash));
  const [list, setList] = useState<Listed[] | null>(null), [down, setDown] = useState(false);
  const [id, setId] = useState(() => { const all = opened.all(), last = seen.get(); return onServer ? last : last && (last === EXAMPLE || all.some((d) => d.id === last)) ? last : all[0]?.id ?? EXAMPLE; });
  const [paper, setPaper] = useState<{ u: Unsigned; done: (xdr: string) => void; no: () => void } | null>(null);

  useEffect(() => { const on = () => { setPage(pageOf(location.hash)); scrollTo(0, 0); }; addEventListener("hashchange", on); return () => removeEventListener("hashchange", on); }, []);
  const refresh = useCallback(() => listProjects().then((l) => { setList(l); setDown(false); if (onServer) setId((now) => (l.some((p) => p.id === now) ? now : l[0]?.id ?? "")); }, (e) => (e.status === 401 ? onOut() : setDown(true))), [onOut]);
  useEffect(() => { refresh(); }, [refresh, page]);

  // On a phone the menu is a strip: the page that is open must be in sight.
  const menu = useRef<HTMLElement>(null);
  useEffect(() => { const n = menu.current, a = n?.querySelector<HTMLElement>("[aria-current]"); if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; }, [page, lang]);
  const mine = list?.find((p) => p.id === id), demo = onServer ? null : opened.all().find((d) => d.id === id) ?? null;
  const [view, reload, error] = useRead<View>(id ? home(id) : null, 30_000);
  const act = async (...actions: OwnerAction[]) => {
    for (const a of actions) {
      const u = await ask<Unsigned>("POST", `${home(id)}/owner-actions`, a);
      const xdr = demo ? await signHere(u, demo) : await new Promise<string>((done, no) => setPaper({ u, done, no: () => no(new Error("")) })).finally(() => setPaper(null));
      await ask("POST", `${home(id)}/transactions`, { xdr });
    }
    await reload();
  };
  const pick = (to: string, next: Page = "home") => {
    const d = opened.all().find((x) => x.id === to);
    if (d) onUse(d); // the app shows the same one
    seen.set(to); setId(to); location.hash = `console/${next}`;
  };
  const start = () => { location.hash = "console"; };
  const nameOf = (p?: Listed) => (p?.id === EXAMPLE && !p.canMove ? c.example : !p?.name || p.name === "My project" ? c.unnamed : p.name);
  const ctx: Ctx = { c, lang, usd, id, demo, refresh, name: nameOf(mine), view: view?.id === id ? view : null, canMove: !!demo || (onServer && !!mine?.canMove), reload, act, onNew: start };
  const Show = page && PAGES[page];
  const link = (p: Page) => <a key={p} href={`#console/${p}`} aria-current={page === p ? "page" : undefined}><Icon d={ICONS[p]} />{c.nav[p]}</a>;

  return (
    <main className={`ub-dev ${page ? "" : "flat"}`}>
      {page && (
        <aside>
          <div className="ub-dev-pick">
            <a href="#console"><Icon d="M12 4l-6 6 6 6" />{c.projects}</a>
            <select aria-label={c.project} value={id} onChange={(e) => pick(e.target.value, page)}>{(list ?? [{ id, name: "" } as Listed]).map((p) => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}</select>
            <div><code title={id}>{id.slice(0, 5)}…{id.slice(-5)}</code><Copier c={c} text={id} className="tiny" /></div>
          </div>
          <nav ref={menu} aria-label={c.title}>{MANAGE.map(link)}<b>{c.build}</b>{BUILD.map(link)}</nav>
          <div className="ub-dev-out">{demo && <button onClick={onApp}>{c.app}</button>}<button onClick={onSite}>{c.site}</button>{onServer && <button onClick={onOut}>{c.login.out}</button>}</div>
        </aside>
      )}
      <div className="ub-dev-page" key={`${page}${id}`}>
        {(error || down) && <p className="ub-err" role="alert">{c.offline}</p>}
        {Show ? <>{!ctx.canMove && list && MANAGE.includes(page as never) && <p className="ub-look"><span>{c.exampleNote}</span><button className="ub-btn small" onClick={start}>{c.open}</button></p>}<Show {...ctx} /></>
          : <Projects c={c} list={list} usd={usd} nameOf={nameOf} onPick={pick} onNew={onNew} onSite={onSite} />}
      </div>
      {paper && <Paper c={c} {...paper} />}
    </main>
  );
}

function Projects({ c, list, usd, nameOf, onPick, onNew, onSite }: { c: Copy; list: Listed[] | null; usd: Ctx["usd"]; nameOf: (p: Listed) => string; onPick: (id: string) => void; onNew: (name: string) => void; onSite: () => void }) {
  const l = c.list, [name, setName] = useState("");
  return (
    <>
      <button className="ub-dev-back" onClick={onSite}><Icon d="M12 4l-6 6 6 6" />{c.site}</button>
      <Head h={l.h} lead={l.lead} />
      <div className="ub-projects">
        {list?.map((p) => <Project key={p.id} c={c} p={p} usd={usd} name={nameOf(p)} onPick={() => onPick(p.id)} />) ?? <i className="ub-skel" />}
        {!onServer && (
          <form className="ub-card" onSubmit={(e) => { e.preventDefault(); onNew(name.trim() || l.placeholder); }}>
            <h2>{l.new}</h2>
            <Field label={l.name} value={name} onChange={setName} placeholder={l.placeholder} maxLength={40} />
            <button className="ub-btn gold full">{l.create}</button><p className="ub-muted">{l.note}</p>
          </form>
        )}
      </div>
    </>
  );
}
function Project({ c, p, usd, name, onPick }: { c: Copy; p: Listed; usd: Ctx["usd"]; name: string; onPick: () => void }) {
  const [v] = useRead<View>(home(p.id));
  return (
    <button className="ub-card ub-project" onClick={onPick}>
      <h2>{name}</h2><strong>{v ? usd(v.balance.total) : <i className="ub-skel" />}</strong>
      <span className={!p.canMove ? "" : v?.paused ? "off" : "on"}>{!p.canMove ? c.readOnly : v?.paused ? c.keys.state.paused : c.list.keys(p.keys)}</span>
      <code>{p.id.slice(0, 6)}…{p.id.slice(-6)}</code>
    </button>
  );
}

/** For a server without the owner's key: any wallet can sign, so this asks for no particular one. */
function Paper({ c, u, done, no }: { c: Copy; u: Unsigned; done: (xdr: string) => void; no: () => void }) {
  const [signed, setSigned] = useState(""), box = useRef<HTMLDialogElement>(null), s = c.sign;
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} className="ub-paper" onCancel={(e) => { e.preventDefault(); no(); }}>
      <form className="ub-stack" onSubmit={(e) => { e.preventDefault(); done(signed.trim()); }}>
        <h2>{s.h}</h2><p>{s.lead}</p>
        <Copier c={{ ...c, copy: s.copy }} text={u.xdr} className="ub-btn ink full" />
        <p className="ub-muted">{s.terminal}</p><Code c={c} text={`npm run --silent treasury -- sign ${u.xdr}`} />
        <Field label={s.signed} value={signed} onChange={setSigned} placeholder="AAAA…" spellCheck={false} />
        <div className="ub-row"><button className="ub-btn gold" disabled={!signed.trim()}>{s.send}</button><button type="button" className="ub-btn" onClick={no}>{c.cancel}</button></div>
      </form>
    </dialog>
  );
}
