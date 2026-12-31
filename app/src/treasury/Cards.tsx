/** The pieces of a treasury's screen. Each one only shows what it is given. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { amountOf, typed } from "./amount";
import { worstCase, type Holding, type TreasuryState } from "../../../agent/src/treasury/core";
import { pct, type Copy, type Lang } from "./copy";
import { networkOf } from "../../../agent/src/treasury/crosschain";
import { file, t as net, type Demo } from "./session";
import { noteOf } from "./store";
import type { Busy } from "./useBoard";

export const resets = (end: number) => {
  const h = Math.max(0, end - Date.now()) / 3_600_000;
  return h >= 1 ? `${Math.ceil(h)} h` : `${Math.max(1, Math.ceil(h * 60))} min`;
};

export function Guide({
  c,
  demo,
  started,
  busy,
  attempts,
  slow,
  onOthers,
  canStart,
  canPay,
  canReturn,
  doing,
  waits,
  usd,
  onStart,
  onPay,
  locked,
  onLock,
  onFake,
  onBack,
  next,
  error,
}: {
  c: Copy;
  usd: (n: number) => string;
  /** What the agent is doing this second. */
  doing: string;
  /** Why the bill has not been paid yet. */
  waits?: string;
  canPay: boolean;
  onPay: () => void;
  /** What is working and in how many days the rest will be, while the daily limit holds some of it back. */
  slow?: { now: number; kept: number; days: number };
  /** Where the other forbidden orders are. */
  onOthers?: () => void;
  /** Whether the agent already needs the supplier's signature. */
  locked: boolean;
  onLock: () => void;
  onFake: () => void;
  demo: Demo;
  started: boolean;
  busy: Busy;
  attempts: ReactNode;
  canStart: boolean;
  canReturn: boolean;
  onStart: () => void;
  onBack: () => void;
  next: ReactNode;
  error: ReactNode;
}) {
  const [skip, setSkip] = useState<number[]>([]);
  const first = demo.transfers?.find((x) => x.agent),
    broke = demo.refusals.at(-1),
    ok = [
      started,
      !!first || skip.includes(1) || demo.refusals.length > 0 || !!demo.returned,
      demo.refusals.length > 0,
      !!demo.faked || skip.includes(3) || !!demo.returned,
      !!demo.returned,
    ];
  const now = ok.indexOf(false),
    on = useRef<HTMLLIElement>(null),
    seen = useRef(now);
  // The next step comes into view with its button. Not on arrival: nobody asked the page to move.
  useEffect(() => {
    if (seen.current !== now) on.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    seen.current = now;
  }, [now]);
  if (now === -1)
    return (
      <section className="ub-card lilac ub-finish">
        <img src={file("art/starly.webp")} alt="" width="720" height="720" />
        <h2>{c.guideDone}</h2>
        <p>{demo.faked ? c.guideDoneAll : c.guideDoneLead}</p>
        {error}
        {next}
      </section>
    );
  const can = [canStart, canPay, true, true, canReturn],
    act = [onStart, onPay, undefined, locked ? onFake : onLock, onBack];
  const steps = [
    ["work", c.g1, c.g1b],
    ["send", c.gPay, c.gPayB],
    ["stop", c.g2, c.g2b],
    ["record", c.gLock, locked ? c.gFakeB : c.gLockB],
    ["back", c.g3, c.g3b],
  ];
  const going: Partial<Record<NonNullable<Busy>, string>> = {
      agent: c.startBusy,
      pay: doing || c.pay.going,
      lock: c.saving,
      payee: c.sending,
      back: c.bringBusy,
    },
    doingNow = busy && going[busy];
  return (
    <section className="ub-card ub-guide">
      <h2>{c.guide}</h2>
      <p className="ub-muted">{c.guideLead}</p>
      <div className="ub-dots" aria-hidden>
        {ok.map((x, i) => (
          <i key={i} className={x ? "ok" : i === now ? "on" : ""} />
        ))}
      </div>
      <ol>
        {steps.map(([img, h, p], i) => (
          <li
            key={img}
            ref={i === now ? on : undefined}
            className={ok[i] ? "ok" : i === now ? "on" : ""}
            aria-current={i === now ? "step" : undefined}
          >
            <img src={file(`art/${img}.webp`)} alt="" width="720" height="720" />
            <div>
              <small>{c.stepN(i + 1)}</small>
              <b>{h}</b>
              {i === now && <p>{p}</p>}
              {i === 0 && ok[0] && slow && <p>{c.gSlow(usd(slow.now), slow.kept ? usd(slow.kept) : "", slow.days)}</p>}
              {i === 1 && first && (
                <p>
                  {c.gPaid(usd(first.amount), networkOf(first.net).name, first.stage === "arrived", first.seconds)}{" "}
                  <a
                    href={first.landed ? networkOf(first.net).tx(first.landed) : net.link(first.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {c.proof}
                  </a>
                </p>
              )}
              {i === 2 && broke && (
                <p>
                  {c.refused[broke.rule] ?? broke.rule}.{" "}
                  <a href={net.link(broke.tx)} target="_blank" rel="noreferrer">
                    {c.proof}
                  </a>{" "}
                  <button className="ub-inline" onClick={onOthers}>
                    {c.gOthers}
                  </button>
                </p>
              )}
              {i === 3 && demo.faked && (
                <p>
                  {c.gFaked}{" "}
                  <a href={net.link(demo.faked)} target="_blank" rel="noreferrer">
                    {c.proof}
                  </a>
                </p>
              )}
            </div>
            {ok[i] && <span aria-hidden>✓</span>}
            {i === now && (
              <div className="ub-do">
                {now === 2 ? (
                  attempts
                ) : (
                  <button className="ub-btn gold full" disabled={!!busy || !can[now]} onClick={act[now]}>
                    {doingNow ? (
                      <>
                        <i className="ub-spin" />
                        {doingNow}
                      </>
                    ) : (
                      [c.start, c.gPayGo, "", locked ? c.gFakeGo : c.lock.turnOn, c.bring][now]
                    )}
                  </button>
                )}
                {error}
                {now === 1 && waits && <p className="ub-err">{waits}</p>}
                {(now === 1 || now === 3) && (
                  <button className="ub-inline" disabled={!!busy} onClick={() => setSkip([...skip, now])}>
                    {c.gSkip}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The contract's checks, in its own order, up to the one that stopped the order. */
export function Checks({ c, code, pay, proof }: { c: Copy; code: string; pay?: boolean; proof?: string }) {
  const order = [
    ["Paused", c.checks.paused],
    ...(pay
      ? [
          code === "NotSigned" ? ["NotSigned", c.checks.signed] : ["PayeeNotApproved", c.checks.payee],
          ["OverMaxPayment", c.checks.each],
          ["FeeTooHigh", c.checks.fee],
          ["AlreadyPaid", c.checks.once],
        ]
      : [["VenueNotAllowed", c.checks.place]]),
    ["OverCap", c.checks.cap],
    ["BelowMinIdle", c.checks.idle],
    ["PriceTooLow", c.checks.price],
  ];
  const stop = order.findIndex(([k]) => k === code);
  const list = code === "NotOwner" ? [["NotOwner", c.checks.signer]] : stop < 0 ? order : order.slice(0, stop + 1);
  return (
    <section className="ub-card dark ub-checks" role="status">
      <div className="ub-between">
        <h2>{c.inside}</h2>
        <em className={code === "ok" ? "" : "no"}>{code === "ok" ? c.insideOk : c.insideNo}</em>
      </div>
      <ul>
        {list.map(([k, text], i) => (
          <li key={k} className={k === code ? "no" : ""} style={{ animationDelay: `${i * 0.12}s` }}>
            {text}
            <span>{k === code ? "✕" : "✓"}</span>
          </li>
        ))}
      </ul>
      {proof && (
        <p>
          <b>{c.refused[code]}.</b>{" "}
          <a href={proof} target="_blank" rel="noreferrer">
            {c.proof}
          </a>
        </p>
      )}
    </section>
  );
}

/** What the rules are worth: the most that could leave if the agent's key were stolen this second. */
export function Worst({ c, usd, s }: { c: Copy; usd: (n: number) => string; s: TreasuryState }) {
  const w = worstCase(s),
    l = c.worst;
  return (
    <section className="ub-card dark ub-worst">
      <h2>{l.title}</h2>
      <dl>
        <div className="big">
          <dt>{l.stranger}</dt>
          <dd>{usd(0)}</dd>
        </div>
        <div>
          <dt>{l.people(w.people)}</dt>
          <dd>{w.out > 0 ? l.upTo(usd(w.out)) : usd(0)}</dd>
        </div>
        <div>
          <dt>{l.stays}</dt>
          <dd>{usd(w.stays)}</dd>
        </div>
        {w.next > 0 && (
          <div>
            <dt>{l.next(resets(s.periodEndsAt))}</dt>
            <dd>{l.upTo(usd(w.next))}</dd>
          </div>
        )}
      </dl>
      <div className="ub-share" aria-hidden>
        <i style={{ width: `${s.total > 0 ? (w.stays / s.total) * 100 : 100}%` }} />
      </div>
      <p className="ub-muted">{s.paused ? l.paused : s.gate ? l.signed : l.note}</p>
    </section>
  );
}

/** The lock of signed bills: the owner turns it on and off, and the number above says what it is worth. */
export function Lock({ c, on, busy, onSet }: { c: Copy; on: boolean; busy: Busy; onSet?: (on: boolean) => void }) {
  const l = c.lock;
  return (
    <section className={`ub-card ub-lock ${on ? "lilac" : ""}`}>
      <div className="ub-between">
        <h2>{l.h}</h2>
        <em>{on ? l.isOn : l.tag}</em>
      </div>
      <p>{on ? l.on : l.off}</p>
      <p className="ub-muted">{l.needs}</p>
      {onSet && (
        <button className={`ub-btn ${on ? "" : "gold"}`} disabled={!!busy} onClick={() => onSet(!on)}>
          {busy === "lock" ? (
            <>
              <i className="ub-spin" />
              {c.saving}
            </>
          ) : on ? (
            l.turnOff
          ) : (
            l.turnOn
          )}
        </button>
      )}
    </section>
  );
}

export function Limit({
  c,
  label,
  value,
  d = 0,
  usd,
  saving,
  disabled,
  onSave,
}: {
  c: Copy;
  label: string;
  value: number;
  d?: number;
  usd: (n: number, d?: number) => string;
  saving: boolean;
  disabled: boolean;
  onSave?: (n: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const submit = () => {
    const n = amountOf(text!);
    if (!(n >= 0 && n <= 1_000_000)) return setBad(true);
    setBad(false);
    onSave!(n);
  };
  return (
    <div className="ub-limit">
      <span>{label}</span>
      {text === null ? (
        <div className="ub-between">
          <strong>{usd(value, d)}</strong>
          {onSave && (
            <button className="ub-btn small" disabled={disabled} onClick={() => setText(typed(value))}>
              {c.change}
            </button>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            inputMode="decimal"
            aria-label={label}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="ub-btn small ink" disabled={disabled}>
            {saving ? c.saving : c.save}
          </button>
          <button
            type="button"
            className="ub-btn small"
            disabled={saving}
            onClick={() => {
              setText(null);
              setBad(false);
            }}
          >
            {c.cancel}
          </button>
        </form>
      )}
      {bad && (
        <p className="ub-err" role="alert">
          {c.badLimit}
        </p>
      )}
    </div>
  );
}

export function Place({
  c,
  lang,
  v,
  usd,
  busy,
  onSet,
}: {
  c: Copy;
  lang: Lang;
  v: Holding;
  usd: (n: number) => string;
  busy: Busy;
  onSet?: (on: boolean) => Promise<boolean>;
}) {
  const [ask, setAsk] = useState(false);
  const [mine, setMine] = useState(false);
  const set = async (on: boolean) => {
    setAsk(false);
    setMine(true);
    await onSet!(on);
    setMine(false);
  };
  return (
    <li className={v.allowed ? "" : "off"}>
      <div>
        <b>{v.name}</b> <em>{v.allowed ? c.allowed : c.blocked}</em>
        <p>{c.risk[noteOf(v)] ?? ""}</p>
      </div>
      <div className="ub-rate">
        {v.rate && v.rate.aprPct >= 0.05 ? (
          <strong>{pct(lang, v.rate.aprPct)}</strong>
        ) : (
          <b>{v.rate ? c.uninvested : c.noRate}</b>
        )}
        <span>{v.value >= 0.005 ? `${usd(v.value)} ${c.here}` : c.rate}</span>
      </div>
      {onSet && (
        <button
          className="ub-btn small"
          disabled={!!busy}
          onClick={() => (!v.allowed && v.id === "blend_v2" ? setAsk(true) : set(!v.allowed))}
        >
          {mine ? c.saving : v.allowed ? c.block : c.allow}
        </button>
      )}
      {ask && (
        <div className="ub-ask">
          <p>{c.allowAsk}</p>
          <button className="ub-btn small ink" disabled={!!busy} onClick={() => set(true)}>
            {c.allowYes}
          </button>
          <button className="ub-btn small" onClick={() => setAsk(false)}>
            {c.cancel}
          </button>
        </div>
      )}
    </li>
  );
}

export function Cash({
  c,
  usd,
  ready,
  mine,
  busy,
  onMove,
  error,
}: {
  c: Copy;
  usd: (n: number) => string;
  ready: number;
  mine: number | null;
  busy: Busy;
  onMove: (way: "in" | "out", n: number) => Promise<boolean>;
  error: ReactNode;
}) {
  const [way, setWay] = useState<"in" | "out">("out");
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  // Rounded down to cents, so "all" never asks for more than there is.
  const top = Math.floor((way === "out" ? ready : (mine ?? 0)) * 100) / 100;
  const submit = async () => {
    const n = amountOf(text);
    if (!(n > 0 && n <= top)) return setBad(true);
    setBad(false);
    if (await onMove(way, n)) setText("");
  };
  return (
    <section className="ub-card">
      <h2>{c.cashTitle}</h2>
      <p className="ub-muted">{c.cashLead}</p>
      <div className="ub-seg">
        {(["out", "in"] as const).map((w) => (
          <button
            key={w}
            aria-pressed={way === w}
            onClick={() => {
              setWay(w);
              setBad(false);
            }}
          >
            {w === "out" ? c.withdraw : c.add}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="ub-field">
          <span>{c.amount}</span>
          <div>
            <i>$</i>
            <input inputMode="decimal" placeholder="0" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="button" onClick={() => setText(String(top))}>
              {c.max}
            </button>
          </div>
        </label>
        <p className="ub-between ub-muted">
          <span>{way === "out" ? c.ready : c.inAccount}</span>
          <b>{usd(top)}</b>
        </p>
        <button className="ub-btn full" disabled={!!busy || top <= 0}>
          {busy === "cash" ? (
            <>
              <i className="ub-spin" />
              {c.saving}
            </>
          ) : way === "out" ? (
            c.withdraw
          ) : (
            c.add
          )}
        </button>
      </form>
      {bad && (
        <p className="ub-err" role="alert">
          {c.badAmount(usd(top))}
        </p>
      )}
      {error}
    </section>
  );
}

export function Share({ c, url, gold }: { c: Copy; url: string; gold?: boolean }) {
  const [state, setState] = useState<"" | "ok" | "manual">("");
  const copy = () =>
    navigator.clipboard?.writeText(url).then(
      () => {
        setState("ok");
        setTimeout(() => setState(""), 2500);
      },
      () => setState("manual"),
    ) ?? setState("manual");
  if (state === "manual")
    return (
      <label className="ub-manual">
        {c.copyFail}
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
      </label>
    );
  return (
    <button type="button" className={`ub-btn ${gold ? "gold" : ""}`} onClick={copy}>
      {state === "ok" ? `✓ ${c.copied}` : c.share}
    </button>
  );
}
