import { useEffect, useRef, useState } from "react";
import type { Rate } from "../../../agent/src/treasury/core";
import { COPY, money, pct, type Lang } from "./copy";
import { Control } from "./Control";
import { Shift } from "./Shift";
import { Story } from "./Story";
import { DEMO_CASH, cfg, file, type Rules } from "./store";

const CODE = "https://github.com/truway-xyz/starly/blob/main/";
/** Where each promise can be checked. */
const PROOF = {
  stop: `${CODE}README.md#we-stole-the-agents-key`,
  back: "https://stellar.expert/explorer/testnet/tx/45fc2c626429e87b47e9d95c8469a99486fac080519cd08ea1425587b28068d9",
  record: `${CODE}docs/transactions.md`,
};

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

      <Shift lang={lang}>{open}</Shift>
      <Versus lang={lang} />
      <Ready lang={lang} />
      <div className="ub-cols wide">
        <Planner lang={lang} onUse={onOpen} />
        <Rates lang={lang} />
      </div>
      <section className="ub-why">
        {c.why.map(([img, h, p, proof]) => (
          <article key={img} className={img}>
            <img src={file(`art/${img}.webp`)} alt="" width="720" height="720" loading="lazy" decoding="async" />
            <h2>{h}</h2>
            <p>{p}</p>
            <a href={PROOF[img]} target="_blank" rel="noreferrer">
              {proof}
            </a>
          </article>
        ))}
      </section>
      <Signed lang={lang} />
      <Price lang={lang} />
      <Control lang={lang} mine={mine} onEnter={onConsole} />
      <section className="ub-last">
        <div>
          <h2>{c.last}</h2>
          <p>{c.lastLead}</p>
          {open}
        </div>
        <img src={file("art/starly.webp")} alt="" width="720" height="720" loading="lazy" decoding="async" />
      </section>
    </main>
  );
}

/** Who is waiting for it. No names, and nothing that has not happened. */
function Ready({ lang }: { lang: Lang }) {
  const c = COPY[lang].companies;
  return (
    <section className="ub-card dark ub-ready">
      <h2>{c.h}</h2>
      <dl>
        {c.moves.map(([much, who]) => (
          <div key={much}>
            <dt>{who}</dt>
            <dd>{much}</dd>
          </div>
        ))}
      </dl>
      <small>{c.note}</small>
    </section>
  );
}

/** The lock that is off until the owner turns it on, with a page to try to cheat it. */
function Signed({ lang }: { lang: Lang }) {
  const c = COPY[lang].signed;
  return (
    <section className="ub-card ub-signed">
      <div>
        <em>{c.tag}</em>
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
      </div>
      <a className="ub-btn" href="#bills">
        {c.go}
      </a>
    </section>
  );
}

function Price({ lang }: { lang: Lang }) {
  const c = COPY[lang].price;
  return (
    <section className="ub-card ub-price" id="price">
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

/** The average of the checking accounts that pay interest in the United States (FDIC, 21 December 2026). */
const BANK = 0.07;

/** What the money for the next bills would earn, and the two limits that the contract would enforce for that company. */
function Planner({ lang, onUse }: { lang: Lang; onUse: (r: Rules) => void }) {
  const c = COPY[lang];
  const usd = money(lang);
  const [cash, setCash] = useState("60000");
  const [spend, setSpend] = useState("20000");
  const [weeks, setWeeks] = useState(2);
  const [rate, setRate] = useState(3.5); // between the 1.2 and the 6.0 that we have measured
  const num = (s: string) => Math.min(1e9, Number(s.replace(/\D/g, "")) || 0);
  const have = num(cash);
  const monthly = num(spend);
  const keep = Math.min(have, Math.round((monthly * 12 * weeks) / 52));
  const work = have - keep;
  const cap = Math.ceil(work / 5); // five days to move it all: one bad day never reaches everything
  const earn = (work * rate) / 100;
  const price = 12 * (monthly > 25_000 ? 200 : 30); // the same prices as in the card below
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
            {c.weeks}
            <b>{c.weeksN(weeks)}</b>
          </span>
          <input type="range" min="1" max="12" value={weeks} onChange={(e) => setWeeks(+e.target.value)} />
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
              <p className="ub-strong">
                {(earn > price ? c.planCost : c.planLess)(usd(price, 0))} {c.planBank(usd((work * BANK) / 100, 0))}
              </p>
              {have > monthly * 6 && (
                <p className="ub-muted">
                  {c.planLong}{" "}
                  <a
                    href={CODE + "docs/market.md#a-company-that-only-wants-its-idle-money-to-earn"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {c.planCompare}
                  </a>
                  .
                </p>
              )}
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
