/**
 * Where the second person approves an order. It shows what the order does, read from the order
 * itself, next to how the treasury is now. If it hides anything, there is no button to sign it.
 */
import { useEffect, useMemo, useState } from "react";
import {
  orderIn,
  readOrder,
  type People,
  type Reading,
  type Signer,
  type TreasuryState,
} from "../../../agent/src/treasury/core";
import { addressOf, networkByDomain } from "../../../agent/src/treasury/crosschain";
import { short } from "../bills/Paper";
import { signIn } from "../treasury/account";
import { money, type Lang } from "../treasury/copy";
import { reasonIn } from "../treasury/reasons";
import { cfg, signedIn, t as net } from "../treasury/session";
import { PEOPLE, type Words } from "./copy";
import { second } from "./second";
import "../bills/bills.css";

export type Row = { k: string; was?: string; now: string };
/** The order in rows, with what there was before when it changes something. */
export function rowsOf(
  r: Reading,
  s: TreasuryState | null,
  c: Words["page"],
  usd: (n: number, d?: number) => string,
): Row[] {
  const f = c.f,
    who = (domain: number, wallet: string) => {
      const n = networkByDomain(domain);
      return [
        { k: f.network, now: n?.name ?? String(domain) },
        { k: f.to, now: n ? short(addressOf({ domain, wallet })) : short(wallet) },
      ];
    },
    on = (x: boolean) => (x ? c.states.on : c.states.off);
  switch (r.does) {
    case "withdraw":
      return [
        { k: f.amount, now: usd(r.amount) },
        { k: f.to, now: r.to === r.owner ? c.owner : `${c.outside}, ${short(r.to)}` },
      ];
    case "set_policy": {
      const all: [string, number | undefined, number, number][] = [
        [f.cap, s?.cap, r.cap, 0],
        [f.minIdle, s?.minIdle, r.minIdle, 0],
        [f.maxPayment, s?.maxPayment, r.maxPayment, 0],
        [f.maxFee, s?.maxFee, r.maxFee, 2],
        [f.minPrice, s?.minPrice, r.minPrice, 2],
      ];
      const rows: Row[] = all
        .filter(([, was, now]) => was !== now)
        .map(([k, was, now, d]) => ({ k, was: was === undefined ? undefined : usd(was, d), now: usd(now, d) }));
      if (s?.periodSeconds !== r.period)
        rows.push({ k: f.period, was: s ? c.hours(s.periodSeconds / 3600) : undefined, now: c.hours(r.period / 3600) });
      return rows.length ? rows : [{ k: f.state, now: f.nothing }];
    }
    case "approve_payee":
      return [{ k: f.name, now: r.name }, ...who(r.domain, r.wallet)];
    case "set_payee": {
      const p = s?.payees.find((x) => x.domain === r.domain && x.wallet === r.wallet);
      return [
        ...(p ? [{ k: f.name, now: p.name }] : []),
        ...who(r.domain, r.wallet),
        { k: f.state, was: p && on(p.allowed), now: on(r.allowed) },
      ];
    }
    case "set_venue": {
      const v = s?.venues.find((x) => x.id === r.venue);
      return [
        { k: f.place, now: v?.address === r.address ? v.name : short(r.address) },
        { k: f.state, was: v && on(v.allowed), now: on(r.allowed) },
      ];
    }
    case "set_paused":
      return [
        {
          k: f.state,
          was: s ? (s.paused ? c.states.paused : c.states.working) : undefined,
          now: r.paused ? c.states.paused : c.states.working,
        },
      ];
    case "set_agent":
      return [{ k: f.agent, now: `${r.agent.startsWith("C") ? c.gate : c.key}, ${short(r.agent)}` }];
    case "owner_recall":
      return [
        { k: f.amount, now: usd(r.amount) },
        { k: f.from, now: s?.venues.find((v) => v.id === r.venue)?.name ?? r.venue },
      ];
    case "deposit":
      return [{ k: f.amount, now: usd(r.amount) }];
    case "one_person":
      return [{ k: f.people, now: c.alone }];
  }
}

export default function Approve({ lang, link }: { lang: Lang; link: string }) {
  const c = PEOPLE[lang].page,
    usd = money(lang);
  const order = useMemo(() => orderIn(link), [link]),
    r = useMemo(() => {
      try {
        return readOrder(order, cfg);
      } catch {
        return null;
      }
    }, [order]);
  const [s, setS] = useState<TreasuryState | null>(null),
    [people, setPeople] = useState<People | null>(null),
    [state, setState] = useState<"reading" | "ready" | "signing" | "done" | "already" | "late" | "odd">("reading"),
    [error, setError] = useState(""),
    [now, setNow] = useState(Date.now());
  const tester = second.get();

  useEffect(() => {
    if (!r) return;
    let on = true;
    const look = async () => {
      const [all, there, sent] = await Promise.all([
        net.peopleOf(r.owner),
        r.treasury ? net.state(r.treasury) : null,
        net.server.getTransaction(r.hash).catch(() => null),
      ]);
      if (!on) return;
      setPeople(all);
      setS(there);
      setState(
        sent?.status === "SUCCESS"
          ? "already"
          : there && there.owner !== r.owner
            ? "odd"
            : Date.now() > r.until
              ? "late"
              : "ready",
      );
    };
    look().catch(() => on && setState("odd"));
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [r]);

  if (!r)
    return (
      <main className="ub-stack ub-bills">
        <section className="ub-card ub-bills-top">
          <div>
            <h1>{c.broken}</h1>
            <p>{c.brokenLead}</p>
          </div>
        </section>
      </main>
    );
  const minutes = Math.ceil((r.until - now) / 60_000),
    late = state === "ready" && minutes <= 0,
    ready = (state === "ready" && !late) || state === "signing",
    done = state === "done" || state === "already";
  const approve = async (pick: () => Promise<Signer>) => {
    setError("");
    setState("signing");
    try {
      const who = await pick();
      if (!people!.all.includes(who.publicKey())) throw new Error(c.notYours);
      await net.approve(who, order);
      setState("done");
    } catch (e) {
      setError(reasonIn(lang, (e as Error).message));
      setState("ready");
    }
  };
  const head =
    state === "done"
      ? c.done
      : state === "already"
        ? c.already
        : late || state === "late"
          ? c.late
          : state === "odd"
            ? c.odd
            : c.h;

  return (
    <main className="ub-stack ub-bills ub-second">
      <section className="ub-card ub-bills-top open">
        <div>
          <h1>{head}</h1>
          {(ready || state === "reading") && <p>{state === "reading" ? c.reading : c.lead}</p>}
          {state === "done" && <p>{c.doneLead}</p>}
          {ready && c.warn[r.does] && <p className="ub-warn">{c.warn[r.does]}</p>}
          {error && (
            <p className="ub-err" role="alert">
              {error}
            </p>
          )}
          {ready && (
            <div className="ub-sign">
              {tester && people?.all.includes(tester.publicKey()) && (
                <button
                  className="ub-btn gold full"
                  disabled={state === "signing"}
                  onClick={() => approve(async () => tester)}
                >
                  {state === "signing" ? c.signing : c.test}
                </button>
              )}
              <button
                className={`ub-btn full ${tester ? "" : "gold"}`}
                disabled={state === "signing"}
                onClick={() => approve(async () => signedIn(await signIn()))}
              >
                {c.sign}
              </button>
              <small>{c.no}</small>
            </div>
          )}
          {done && (
            <a className="ub-btn gold" href={net.link(r.hash)} target="_blank" rel="noreferrer">
              {c.proof}
            </a>
          )}
        </div>
        <figure className="ub-bill-at">
          <article className={`ub-bill ub-order ${done ? "signed" : ""}`}>
            <header>
              <b>{c.asks}</b>
              <span>{ready ? c.left(Math.max(1, minutes)) : ""}</span>
            </header>
            <h2>{c.title[r.does]}</h2>
            <dl>
              {rowsOf(r, s, c, usd).map((x) => (
                <div key={x.k}>
                  <dt>{x.k}</dt>
                  <dd>
                    {x.was !== undefined && x.was !== x.now && (
                      <>
                        <s>{x.was}</s>{" "}
                      </>
                    )}
                    {x.now}
                  </dd>
                </div>
              ))}
              {r.treasury && (
                <div>
                  <dt>{c.f.treasury}</dt>
                  <dd>
                    <a href={`${cfg.explorer}/contract/${r.treasury}`} target="_blank" rel="noreferrer">
                      {short(r.treasury)}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
            <footer>
              <small>{c.signatures(done ? 2 : 1)}</small>
            </footer>
          </article>
        </figure>
      </section>
    </main>
  );
}
