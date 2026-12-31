/** The guide of the home page: three questions, and the plan that comes out of them. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { wholeOf } from "./amount";
import { COPY, money, pct, type Lang } from "./copy";
import { CALM, FIRST, RATES, keepOf, planOf, type Answers, type Use } from "./forecast";
import { DEMO_CASH, cfg, file, type Rules } from "./store";

const COMPARE =
  "https://github.com/jairoamayac/starly/blob/main/docs/market.md#a-company-that-only-wants-its-idle-money-to-earn";
const USES: Use[] = ["monthly", "once", "later"];
const AMOUNTS = [10_000, 60_000, 250_000];

export function Plan({ lang, onUse }: { lang: Lang; onUse: (r: Rules) => void }) {
  const c = COPY[lang].plan,
    usd = money(lang);
  const [a, setA] = useState(FIRST);
  const [at, setAt] = useState(0); // the open question; after the last one, the plan
  const [made, setMade] = useState(false); // whoever changes one answer goes straight back to the plan
  const box = useRef<HTMLElement>(null),
    moved = useRef(false);
  const put = (x: Partial<Answers>) => setA((was) => ({ ...was, ...x }));
  const go = (n: number) => {
    moved.current = true;
    if (n === 3) setMade(true);
    setAt(n);
  };
  // Who reads with a keyboard or a screen reader goes on from the question that opened, or from the plan.
  useEffect(() => {
    if (moved.current) box.current?.querySelector<HTMLElement>("[data-now]")?.focus();
  }, [at]);

  const said = [
    usd(a.have, 0),
    { monthly: c.perMonth(usd(a.monthly, 0)), once: c.onceIn(c.weeksN(a.weeks)), later: c.uses.later }[a.use],
    usd(keepOf(a, a.calm), 0),
  ];
  const ready = a.have > 0 && (at === 0 || a.use !== "monthly" || a.monthly > 0);
  const ask: ReactNode[] = [
    <>
      <Dollars lang={lang} label={c.have} value={a.have} set={(have) => put({ have })} />
      <div className="ub-plan-quick">
        {AMOUNTS.map((n) => (
          <button key={n} type="button" aria-pressed={a.have === n} onClick={() => put({ have: n })}>
            {usd(n, 0)}
          </button>
        ))}
      </div>
    </>,
    <>
      <Choices
        name="use"
        label={c.q[1]}
        items={USES.map((u) => [c.uses[u]])}
        at={USES.indexOf(a.use)}
        set={(i) => put({ use: USES[i] })}
      />
      {a.use === "monthly" && (
        <>
          <Dollars lang={lang} label={c.monthly} value={a.monthly} set={(monthly) => put({ monthly })} />
          <label className="ub-plan-refill">
            <input type="checkbox" checked={a.refill} onChange={(e) => put({ refill: e.target.checked })} />
            {c.refill}
          </label>
        </>
      )}
      {a.use === "once" && (
        <label className="ub-range">
          <span>
            {c.when}
            <b>{c.weeksN(a.weeks)}</b>
          </span>
          <input type="range" min="1" max="26" value={a.weeks} onChange={(e) => put({ weeks: +e.target.value })} />
        </label>
      )}
    </>,
    <Choices
      name="calm"
      label={c.q[2]}
      items={[0, 1, 2].map((i) => [
        a.use === "monthly" ? c.bills(c.weeksN(CALM.weeks[i])) : c.part(`${CALM.share[i] * 100}%`),
        usd(keepOf(a, i), 0),
      ])}
      at={a.calm}
      set={(calm) => put({ calm })}
    />,
  ];

  return (
    <section ref={box} className="ub-card lilac ub-plan" id="plan">
      <div className="ub-plan-ask">
        <h2>{c.h}</h2>
        <p>{c.lead}</p>
        <ol>
          {c.q.map((q, i) => (
            <li key={q} className={at === i ? "on" : i < at || made ? "ok" : ""}>
              <h3 tabIndex={-1} data-now={at === i || undefined}>
                {q}
              </h3>
              {at === i ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (ready) go(made ? 3 : i + 1);
                  }}
                >
                  {ask[i]}
                  <button className="ub-btn ink" disabled={!ready}>
                    {made || i === 2 ? c.see : c.next}
                  </button>
                </form>
              ) : (
                (i < at || made) && (
                  <p>
                    <b>{said[i]}</b>
                    <button type="button" className="ub-inline" onClick={() => go(i)} aria-label={`${c.change}: ${q}`}>
                      {c.change}
                    </button>
                  </p>
                )
              )}
            </li>
          ))}
        </ol>
        {made && ready && <Picture of="work" />}
      </div>
      {made && ready ? (
        <Result lang={lang} a={a} now={at === 3} onUse={onUse} onRefill={(refill) => put({ refill })} />
      ) : (
        <div className="ub-plan-out wait">
          <Picture of="sleep" />
          <p>{c.wait}</p>
        </div>
      )}
    </section>
  );
}

/** What to do with the money, step by step, what it could earn and what can go wrong. */
export function Result({
  lang,
  a,
  now = true,
  onUse,
  onRefill,
}: {
  lang: Lang;
  a: Answers;
  now?: boolean;
  onUse: (r: Rules) => void;
  onRefill?: (on: boolean) => void;
}) {
  const c = COPY[lang].plan,
    usd = (n: number) => money(lang)(n, 0),
    p = planOf(a);
  if (p.work <= 0)
    return (
      <div className="ub-plan-out">
        <h3 tabIndex={-1} data-now={now || undefined}>
          {c.yours}
        </h3>
        <p className="ub-strong">{c.short}</p>
      </div>
    );
  const places = cfg.venues.filter((v) => v.allowed).map((v) => v.name);
  const steps: [string, string][] = [
    [c.keep(usd(p.keep)), a.use === "monthly" ? c.keepBills(c.weeksN(CALM.weeks[a.calm])) : c.keepPart],
    [c.work(usd(p.work)), c.workIn(places.join(c.or), p.days)],
    [c.cap(usd(p.cap)), c.capWhy],
    c.last[a.use],
  ];
  return (
    <div className="ub-plan-out">
      <h3 tabIndex={-1} data-now={now || undefined}>
        {c.yours}
      </h3>
      <div className="ub-share" aria-hidden>
        <i style={{ width: `${(p.work / a.have) * 100}%` }} />
      </div>
      <ol>
        {steps.map(([what, why]) => (
          <li key={what}>
            <b>{what}</b>
            <p>{why}</p>
          </li>
        ))}
      </ol>
      <div className="ub-plan-earn">
        <span>
          {a.use === "once"
            ? c.earnOnce
            : p.runs
              ? c.earnRun(c.weeksN(p.runs))
              : a.use === "monthly" && a.refill
                ? c.earnRefill
                : c.earnYear}
        </span>
        <strong>{c.between(usd(p.low), usd(p.high))}</strong>
        <p>{c.how(pct(lang, RATES.low), pct(lang, RATES.high), p.bank < 1 ? c.cents : c.about(usd(p.bank)))}</p>
        <p className="ub-strong">{c.pays[p.pays](usd(p.price))}</p>
        {a.use === "monthly" && onRefill && (
          <label className="ub-plan-refill">
            <input type="checkbox" checked={a.refill} onChange={(e) => onRefill(e.target.checked)} />
            {c.refill}
          </label>
        )}
        {p.long && (
          <p>
            {c.long}{" "}
            <a href={COMPARE} target="_blank" rel="noreferrer">
              {c.compare}
            </a>
          </p>
        )}
      </div>
      <h4>{c.wrong}</h4>
      <ul>
        {c.risks.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <button className="ub-btn gold full" onPointerEnter={() => import("./session")} onClick={() => onUse(p.rules)}>
        {c.open}
      </button>
      <small>{c.note(usd(DEMO_CASH))}</small>
    </div>
  );
}

/** Only on a wide screen, next to the questions. A phone does not even download it. */
const Picture = ({ of }: { of: "sleep" | "work" }) => (
  <img src={file(`art/${of}.webp`)} alt="" width="720" height="720" loading="lazy" decoding="async" />
);

function Dollars({ lang, label, value, set }: { lang: Lang; label: string; value: number; set: (n: number) => void }) {
  const [cents, setCents] = useState<string | null>(null), // what they typed, while it has cents
    grouped = value ? value.toLocaleString(lang === "es" ? "es-CO" : "en-US") : "";
  return (
    <label className="ub-field">
      <span>{label}</span>
      <div>
        <i>$</i>
        <input
          inputMode="numeric"
          value={cents ?? grouped}
          placeholder="0"
          onChange={(e) => {
            const { inputType = "" } = e.nativeEvent as InputEvent,
              { n, keep } = wholeOf(e.target.value, cents === null && inputType.startsWith("delete"));
            setCents(keep ? e.target.value : null);
            set(Math.min(1e9, n));
          }}
          onBlur={() => setCents(null)}
        />
      </div>
    </label>
  );
}

function Choices({
  name,
  label,
  items,
  at,
  set,
}: {
  name: string;
  label: string;
  items: string[][];
  at: number;
  set: (i: number) => void;
}) {
  return (
    <div className="ub-plan-choices" role="radiogroup" aria-label={label}>
      {items.map(([what, much], i) => (
        <label key={what}>
          <input type="radio" name={name} checked={at === i} onChange={() => set(i)} />
          <span>{what}</span>
          {much && <b>{much}</b>}
        </label>
      ))}
    </div>
  );
}
