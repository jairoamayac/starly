import { useEffect, useRef, useState } from "react";
import type { Rate } from "../../../agent/src/treasury/core";
import { COPY, pct, type Lang } from "./copy";
import { Control } from "./Control";
import { Plan } from "./Plan";
import { Shift } from "./Shift";
import { Story } from "./Story";
import { cfg, file, type Rules } from "./store";

const CODE = "https://github.com/jairoamayac/starly/blob/main/";
/** Where each promise can be checked. */
const PROOF = {
  stop: `${CODE}docs/thefts.md`,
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
              {c.openNote}{" "}
              <a className="ub-inline" href="#bills">
                {c.steal}
              </a>
              .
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
      <Plan lang={lang} onUse={onOpen} />
      <Rates lang={lang} />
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
    <section ref={card} className="ub-card dark ub-today">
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
