import { useState } from "react";
import { hasEmail } from "./account";
import { COPY, type Lang } from "./copy";
import { NetworkLogo } from "./networks";
import { onServer } from "./store";

/** Shows on the home page what the console is for, with three keys that can be switched off right there. */
export function Control({ lang, mine, onEnter }: { lang: Lang; mine: boolean; onEnter: () => void }) {
  const c = COPY[lang].control,
    [on, setOn] = useState([true, true, true]);
  return (
    <section className="ub-card lilac ub-control" id="control">
      <div>
        <em className="ub-for">{c.tag}</em>
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
        <ul>
          {c.points.map(([h, p]) => (
            <li key={h}>
              <b>{h}</b>
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <div className="ub-row">
          <button className="ub-btn ink" onClick={onEnter}>
            {mine || onServer ? c.open : hasEmail ? c.email : c.wallet}
          </button>
          {!mine && !onServer && (
            <button
              className="ub-btn line"
              onClick={() => {
                location.hash = "console";
              }}
            >
              {c.look}
            </button>
          )}
        </div>
        {!mine && !onServer && hasEmail && <small>{c.note}</small>}
      </div>
      <div className="ub-panel">
        <header>
          <b>{c.keys}</b>
          <em>{c.example}</em>
        </header>
        <ul>
          {c.rows.map(([name, may, call, network], i) => (
            <li key={name}>
              <div>
                <b>{name}</b>
                <small>{may}</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on[i]}
                aria-label={`${c.key}: ${name}`}
                className="ub-switch"
                onClick={() => setOn(on.map((x, j) => (j === i ? !x : x)))}
              >
                <i />
              </button>
              <p aria-live="polite">
                <span>
                  {network && <NetworkLogo id={network} size={16} />}
                  {call}
                </span>
                <em className={on[i] ? "ok" : "no"}>{on[i] ? c.yes : c.no}</em>
              </p>
            </li>
          ))}
        </ul>
        <p>{c.hint}</p>
      </div>
    </section>
  );
}
