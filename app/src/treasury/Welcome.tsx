import { useEffect, useRef, useState } from "react";
import type { Rate } from "../../../agent/src/treasury/core";
import { COPY, money, pct, type Lang } from "./copy";
import { Control } from "./Control";
import { Story } from "./Story";
import { DEMO_CASH, cfg, file, type Rules } from "./store";

export function Welcome({
  lang,
  has,
  onOpen,
  onWatch,
  onSignIn,
  onConsole,
  mine,
}: {
  lang: Lang;
  has: boolean;
  mine: boolean;
  onConsole: () => void;
  onOpen: (r?: Rules) => void;
  onWatch?: () => void;
  onSignIn?: () => void;
}) {
  const c = COPY[lang],
    label = has ? c.goMine : c.open;
  const open = (
    <button className="ub-btn ink" onPointerEnter={() => import("./session")} onClick={() => onOpen()}>
      {label}
    </button>
  );
  return (
    <main className="ub-stack">
      <Story
        lang={lang}
        end={
          <div className="ub-row">
            <button className="ub-btn gold" onClick={() => onOpen()}>
              {label}
            </button>
          </div>
        }
        first={
          <>
            <div className="ub-row">
              {open}
              {onWatch && (
                <button className="ub-btn line" onClick={onWatch}>
                  {c.watch}
                </button>
              )}
            </div>
            <small>
              {c.openNote}
              {onSignIn && (
                <span className="ub-again">
                  {" "}
                  {c.or}{" "}
                  <button className="ub-inline" onClick={onSignIn}>
                    {c.signin.go}
                  </button>
                </span>
              )}
            </small>
          </>
        }
      />

      <Versus lang={lang} />
      <Signed lang={lang} />
      <Control lang={lang} mine={mine} onEnter={onConsole} />
      <div className="ub-cols wide">
        <Planner lang={lang} onUse={onOpen} />
        <Rates lang={lang} />
      </div>
      <Price lang={lang} />
      <section className="ub-why">
        {c.why.map(([img, h, p]) => (
          <article key={img} className={img}>
            <img src={file(`art/${img}.webp`)} alt="" width="720" height="720" loading="lazy" decoding="async" />
            <h2>{h}</h2>
            <p>{p}</p>
          </article>
        ))}
      </section>
      <section className="ub-last">
        <div>
          <h2>{c.last}</h2>
          <p>{c.lastLead}</p>
          {open}
        </div>
        <img src={file("art/beat.webp")} alt="" width="720" height="720" loading="lazy" decoding="async" />
      </section>
    </main>
  );
}

/** The question that no limit answers, and the page where anyone can try our answer. */
function Signed({ lang }: { lang: Lang }) {
  const c = COPY[lang].signed;
  return (
    <section className="ub-card gold ub-control">
      <div>
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
        <div className="ub-row">
          <a className="ub-btn ink" href="#bills">
            {c.go}
          </a>
        </div>
        <small>{c.note}</small>
      </div>
      <div className="ub-panel">
        <header>
          <b>{c.bills}</b>
          <em>{c.example}</em>
        </header>
        <ul>
          {c.rows.map(([what, who, ok]) => (
            <li key={what}>
              <div>
                <b>{what}</b>
                <small>{who}</small>
              </div>
              <em className={ok ? "ok" : "no"}>{ok ? c.yes : c.no}</em>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Price({ lang }: { lang: Lang }) {
  const c = COPY[lang].price;
  return (
    <section className="ub-card ub-price">
      <div>
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
        <ul>
          {c.points.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <small>{c.note}</small>
      </div>
      <dl>
        {c.plans.map(([much, when]) => (
          <div key={much}>
            <dt>
              <b>{much}</b> {c.month}
            </dt>
            <dd>{when}</dd>
          </div>
        ))}
      </dl>
      <div className="ub-price-devs">
        <div>
          <h3>{c.devs.h}</h3>
          <p>{c.devs.text}</p>
        </div>
        <a className="ub-btn" href="#console/keys">
          {c.devs.go}
        </a>
      </div>
    </section>
  );
}

/** Who it is for, and what changes against the two ways a company does it today. */
function Versus({ lang }: { lang: Lang }) {
  const c = COPY[lang].versus;
  return (
    <section className="ub-card ub-versus">
      <h2>{c.h}</h2>
      <p>{c.lead}</p>
      <table>
        <thead>
          <tr>
            <td />
            {c.cols.map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.rows.map(([what, cells]) => (
            <tr key={what}>
              <th scope="row">{what}</th>
              {cells.map((x, i) => (
                <td key={i} data-of={c.cols[i]}>
                  {x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Turns cash and monthly spending into the two limits the contract enforces. */
function Planner({ lang, onUse }: { lang: Lang; onUse: (r: Rules) => void }) {
  const c = COPY[lang];
  const usd = money(lang);
  const [cash, setCash] = useState("250000");
  const [spend, setSpend] = useState("20000");
  const [months, setMonths] = useState(6);
  const [rate, setRate] = useState(5);
  const num = (s: string) => Math.min(1e9, Number(s.replace(/\D/g, "")) || 0);
  const have = num(cash);
  const monthly = num(spend);
  const keep = Math.min(have, monthly * months);
  const work = have - keep;
  const cap = Math.ceil(work / 5); // five days to move it all: one bad day never reaches everything
  const earn = (work * rate) / 100;
  const days = monthly ? Math.floor(earn / (monthly / 30)) : 0;
  // At least $1 a day in the demo, or the agent could not make a single move.
  const scaled = {
    minIdle: Math.round((keep / have) * DEMO_CASH),
    cap: Math.max(1, Math.round((cap / have) * DEMO_CASH)),
  };
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="ub-field">
      <span>{label}</span>
      <div>
        <i>$</i>
        <input
          inputMode="numeric"
          value={num(value) ? num(value).toLocaleString(lang === "es" ? "es-CO" : "en-US") : ""}
          placeholder="0"
          onChange={(e) => set(e.target.value)}
        />
      </div>
    </label>
  );
  return (
    <section className="ub-card">
      <h2>{c.plan}</h2>
      <p className="ub-muted">{c.planLead}</p>
      <div className="ub-fields">
        {field(c.cash, cash, setCash)}
        {field(c.spend, spend, setSpend)}
        <label className="ub-range">
          <span>
            {c.months}
            <b>{c.monthsN(months)}</b>
          </span>
          <input type="range" min="1" max="18" value={months} onChange={(e) => setMonths(+e.target.value)} />
        </label>
        <label className="ub-range">
          <span>
            {c.yearly}
            <b>{pct(lang, rate)}</b>
          </span>
          <input type="range" min="1" max="12" step="0.5" value={rate} onChange={(e) => setRate(+e.target.value)} />
        </label>
      </div>
      {have > 0 && (
        <>
          <div className="ub-share" aria-hidden>
            <i style={{ width: `${(work / have) * 100}%` }} />
          </div>
          {work > 0 ? (
            <>
              <dl className="ub-tiles">
                <div className="gold">
                  <dt>{c.planWork}</dt>
                  <dd>{usd(work, 0)}</dd>
                </div>
                <div>
                  <dt>{c.planKeep}</dt>
                  <dd>{usd(keep, 0)}</dd>
                </div>
                <div>
                  <dt>{c.planCap}</dt>
                  <dd>{usd(cap, 0)}</dd>
                </div>
                <div className="lilac">
                  <dt>{c.planEarn}</dt>
                  <dd>{usd(earn, 0)}</dd>
                </div>
              </dl>
              {days > 0 && <p className="ub-strong">{c.planRunway(days)}</p>}
              <button className="ub-btn gold full" onClick={() => onUse(scaled)}>
                {c.planUse}
              </button>
              <p className="ub-muted">
                {c.planScaled(usd(DEMO_CASH, 0))} {c.planNote}
              </p>
            </>
          ) : (
            <p className="ub-strong">{c.planShort}</p>
          )}
        </>
      )}
    </section>
  );
}

function Rates({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const [rates, setRates] = useState<Record<string, Rate | null>>({});
  const card = useRef<HTMLElement>(null);
  // Reading the rates needs the Stellar SDK, so it waits until the reader is on the way here.
  // That also has it ready by the time someone opens a demo.
  useEffect(() => {
    let live = true;
    const near = new IntersectionObserver(
      (seen) => {
        if (!seen.some((e) => e.isIntersecting)) return;
        near.disconnect();
        const none = (id: string) => live && setRates((x) => ({ ...x, [id]: null }));
        import("./session").then(
          ({ t }) =>
            cfg.venues.forEach((v) =>
              t.rate(v).then(
                (r) => live && setRates((x) => ({ ...x, [v.id]: r })),
                () => none(v.id),
              ),
            ),
          () => cfg.venues.forEach((v) => none(v.id)),
        );
      },
      { rootMargin: "200% 0px" },
    );
    near.observe(card.current!);
    return () => {
      live = false;
      near.disconnect();
    };
  }, []);
  return (
    <section ref={card} className="ub-card dark">
      <h2>{c.today}</h2>
      <ul className="ub-rates">
        {cfg.venues.map((v) => {
          const r = rates[v.id];
          return (
            <li key={v.id} className={v.allowed ? "" : "off"}>
              <div>
                <b>{v.name}</b>
                <p>{c.risk[v.id]}</p>
              </div>
              <strong>
                {r === undefined ? (
                  <i className="ub-skel" />
                ) : !r ? (
                  <small>{c.noRate}</small>
                ) : r.aprPct < 0.05 ? (
                  <small>{c.uninvested}</small>
                ) : (
                  pct(lang, r.aprPct)
                )}
              </strong>
              <em>{v.allowed ? c.allowed : c.blocked}</em>
            </li>
          );
        })}
      </ul>
      <p className="ub-muted">{c.ratesNote}</p>
    </section>
  );
}
