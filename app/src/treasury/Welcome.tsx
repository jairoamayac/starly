import { useEffect, useState } from "react";
import type { Rate } from "../../../agent/src/treasury/core";
import { COPY, money, pct, type Lang } from "./copy";
import { Story } from "./Story";
import { DEMO_CASH, t as net, type Rules } from "./session";

export function Welcome({ lang, onOpen, onWatch }: { lang: Lang; onOpen: (r?: Rules) => void; onWatch?: () => void }) {
  const c = COPY[lang];
  const open = <button className="ub-btn ink" onClick={() => onOpen()}>{c.open}</button>;
  return (
    <main className="ub-stack">
      <Story lang={lang} end={<div className="ub-row"><button className="ub-btn gold" onClick={() => onOpen()}>{c.open}</button></div>}
        first={<><div className="ub-row">{open}{onWatch && <button className="ub-btn line" onClick={onWatch}>{c.watch}</button>}</div><small>{c.openNote}</small></>} />

      <div className="ub-cols wide">
        <Planner lang={lang} onUse={onOpen} />
        <Rates lang={lang} />
      </div>
      <section className="ub-why">
        {c.why.map(([img, h, p]) => (
          <article key={img} className={img}><img src={`/art/${img}.webp`} alt="" width="720" height="720" loading="lazy" /><h2>{h}</h2><p>{p}</p></article>
        ))}
      </section>
      <section className="ub-last">
        <div><h2>{c.last}</h2><p>{c.lastLead}</p>{open}</div>
        <img src="/art/beat.webp" alt="" width="720" height="720" loading="lazy" />
      </section>
    </main>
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
  const scaled = { minIdle: Math.round((keep / have) * DEMO_CASH), cap: Math.max(1, Math.round((cap / have) * DEMO_CASH)) };
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="ub-field"><span>{label}</span>
      <div><i>$</i><input inputMode="numeric" value={num(value) ? num(value).toLocaleString(lang === "es" ? "es-CO" : "en-US") : ""} placeholder="0" onChange={(e) => set(e.target.value)} /></div>
    </label>
  );
  return (
    <section className="ub-card">
      <h2>{c.plan}</h2><p className="ub-muted">{c.planLead}</p>
      <div className="ub-fields">
        {field(c.cash, cash, setCash)}
        {field(c.spend, spend, setSpend)}
        <label className="ub-range"><span>{c.months}<b>{c.monthsN(months)}</b></span><input type="range" min="1" max="18" value={months} onChange={(e) => setMonths(+e.target.value)} /></label>
        <label className="ub-range"><span>{c.yearly}<b>{pct(lang, rate)}</b></span><input type="range" min="1" max="12" step="0.5" value={rate} onChange={(e) => setRate(+e.target.value)} /></label>
      </div>
      {have > 0 && (
        <>
          <div className="ub-share" aria-hidden><i style={{ width: `${(work / have) * 100}%` }} /></div>
          {work > 0 ? (
            <>
              <dl className="ub-tiles">
                <div className="gold"><dt>{c.planWork}</dt><dd>{usd(work, 0)}</dd></div>
                <div><dt>{c.planKeep}</dt><dd>{usd(keep, 0)}</dd></div>
                <div><dt>{c.planCap}</dt><dd>{usd(cap, 0)}</dd></div>
                <div className="lilac"><dt>{c.planEarn}</dt><dd>{usd(earn, 0)}</dd></div>
              </dl>
              {days > 0 && <p className="ub-strong">{c.planRunway(days)}</p>}
              <button className="ub-btn gold full" onClick={() => onUse(scaled)}>{c.planUse}</button>
              <p className="ub-muted">{c.planScaled(usd(DEMO_CASH, 0))} {c.planNote}</p>
            </>
          ) : <p className="ub-strong">{c.planShort}</p>}
        </>
      )}
    </section>
  );
}

function Rates({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const [rates, setRates] = useState<Record<string, Rate | null>>({});
  useEffect(() => {
    let live = true;
    net.cfg.venues.forEach((v) => net.rate(v).then((r) => live && setRates((x) => ({ ...x, [v.id]: r }))));
    return () => { live = false; };
  }, []);
  return (
    <section className="ub-card dark">
      <h2>{c.today}</h2>
      <ul className="ub-rates">
        {net.cfg.venues.map((v) => {
          const r = rates[v.id];
          return (
            <li key={v.id} className={v.allowed ? "" : "off"}>
              <div><b>{v.name}</b><p>{c.risk[v.id]}</p></div>
              <strong>{r === undefined ? <i className="ub-skel" /> : !r ? <small>{c.noRate}</small> : r.aprPct < 0.05 ? <small>{c.uninvested}</small> : pct(lang, r.aprPct)}</strong>
              <em>{v.allowed ? c.allowed : c.blocked}</em>
            </li>
          );
        })}
      </ul>
      <p className="ub-muted">{c.ratesNote}</p>
    </section>
  );
}
