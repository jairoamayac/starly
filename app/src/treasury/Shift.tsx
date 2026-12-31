/**
 * The agent at work, on the home page: a treasury with made-up numbers that follows the same
 * rules as the contract. It plays the start of a day by itself, and then takes orders.
 */
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { COPY, money, type Lang } from "./copy";
import { NetworkLogo } from "./networks";

const DAY = 10_000; // what may go out per day, for yield and payments together
const START = { total: 50_000, working: 30_000, used: 0, log: [] as Entry[] };
const ORDERS = { work: 5_000, pay: 1_200, over: 12_000, stranger: 1_200, take: START.total };
type Order = keyof typeof ORDERS;
type Entry = { n: number; order: Order; rule?: "cap" | "payee" | "owner" };
const MORNING: Order[] = ["work", "pay", "stranger"];

function refusal(order: Order, used: number): Entry["rule"] {
  if (order === "take") return "owner";
  if (order === "stranger") return "payee";
  return ORDERS[order] > DAY - used ? "cap" : undefined;
}

function next(s: typeof START, order: Order | "again"): typeof START {
  if (order === "again") return START;
  const rule = refusal(order, s.used),
    amount = rule ? 0 : ORDERS[order];
  return {
    total: s.total - (order === "work" ? 0 : amount),
    working: s.working + (order === "work" ? amount : 0),
    used: s.used + amount,
    log: [{ n: (s.log[0]?.n ?? 0) + 1, order, rule }, ...s.log].slice(0, 3),
  };
}

export function Shift({ lang, children }: { lang: Lang; children: ReactNode }) {
  const c = COPY[lang].shift,
    usd = money(lang),
    [s, give] = useReducer(next, START),
    [playing, setPlaying] = useState(true),
    card = useRef<HTMLElement>(null);

  // The day starts once, when the reader gets here, and stops at the reader's first order.
  useEffect(() => {
    if (!playing) return;
    let timer = 0;
    const pause = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1300;
    const play = (i: number) => {
      timer = window.setTimeout(
        () => {
          give(MORNING[i]);
          if (i + 1 < MORNING.length) play(i + 1);
          else setPlaying(false);
        },
        pause && (i ? pause : 500),
      );
    };
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        play(0);
      },
      { threshold: 0.45 },
    );
    near.observe(card.current!.querySelector(".ub-shift-screen")!);
    return () => {
      near.disconnect();
      clearTimeout(timer);
    };
  }, [playing]);

  const button = (order: Order) => (
    <button
      key={order}
      type="button"
      className={playing && s.log[0]?.order === order ? "now" : ""}
      onClick={() => {
        setPlaying(false);
        give(order);
      }}
    >
      {c.orders[order](usd(ORDERS[order], 0))}
    </button>
  );
  return (
    <section ref={card} className="ub-card ub-shift" id="work">
      <div className="ub-shift-head">
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
      </div>
      <div className="ub-shift-orders">
        <h3>{c.job}</h3>
        <div>{(["work", "pay"] as const).map(button)}</div>
        <h3>{c.thief}</h3>
        <div>{(["stranger", "over", "take"] as const).map(button)}</div>
      </div>
      <div className="ub-shift-screen">
        <header>
          <b>{c.screen}</b>
          <em>{c.example}</em>
        </header>
        <strong>{usd(s.total, 0)}</strong>
        <div className="ub-share" aria-hidden>
          <i style={{ width: `${(s.working / s.total) * 100}%` }} />
        </div>
        <dl>
          <div>
            <dt>{c.working}</dt>
            <dd>{usd(s.working, 0)}</dd>
          </div>
          <div>
            <dt>{c.ready}</dt>
            <dd>{usd(s.total - s.working, 0)}</dd>
          </div>
          <div>
            <dt>{c.left}</dt>
            <dd>{usd(DAY - s.used, 0)}</dd>
          </div>
        </dl>
        <ol aria-live={playing ? "off" : "polite"}>
          {s.log.map(({ n, order, rule }) => (
            <li key={n} className={rule ? "no" : "ok"}>
              <span>
                {order === "pay" && <NetworkLogo id="base" size={16} />}
                {c.orders[order](usd(ORDERS[order], 0))}
              </span>
              <em>{rule ? c.refused : c.done}</em>
              <small>{rule ? c.why[rule] : order === "pay" ? c.paid : c.moved}</small>
            </li>
          ))}
          {!s.log.length && <li className="wait">{c.wait}</li>}
        </ol>
        <button type="button" className="ub-shift-again" onClick={() => give("again")} disabled={!s.log.length}>
          {c.again}
        </button>
      </div>
      <footer>
        <p>
          {c.real} <a href="#bills">{c.steal}</a>
        </p>
        {children}
      </footer>
    </section>
  );
}
