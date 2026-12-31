/** Dollars from the treasury to another network: the form, and the trip step by step. */
import { useEffect, useState, type ReactNode } from "react";
import { amountOf } from "./amount";
import { NETWORKS, networkOf, throwaway, validAddress, type NetworkId } from "../../../agent/src/treasury/crosschain";
import type { Copy } from "./copy";
import { short } from "./copy";
import { cross, file, t as net, type Transfer } from "./session";
import { NetworkLogo } from "./networks";

const STAGES: Transfer["stage"][] = ["out", "ready", "sent", "confirmed", "arrived"];
/** The agent's payment leaves in one move: the contract checks it and burns the dollars together. */
const AGENT_STAGES: Transfer["stage"][] = ["sent", "confirmed", "arrived"];
/** And on Stellar itself, that same move already delivers them. */
const HOME_STAGES: Transfer["stage"][] = ["arrived"];
export type Order = { net: NetworkId; to: string; amount: number };

export function Send({
  c,
  usd,
  ready,
  busy,
  working,
  trips,
  moving,
  error,
  onSend,
  onRetry,
}: {
  c: Copy;
  usd: (n: number, d?: number) => string;
  ready: number;
  busy: boolean;
  working: boolean;
  trips: Transfer[];
  moving: string;
  error: ReactNode;
  onSend: (o: Order) => Promise<boolean>;
  onRetry: (x: Transfer) => void;
}) {
  const [id, setId] = useState<NetworkId>("base");
  const [text, setText] = useState("25");
  const [to, setTo] = useState("");
  const [test, setTest] = useState(false);
  const [fee, setFee] = useState<number | null | undefined>();
  const [bad, setBad] = useState("");
  const to_ = networkOf(id),
    l = c.send;
  const top = Math.floor(ready * 100) / 100,
    amount = amountOf(text);

  useEffect(() => {
    let live = true;
    setFee(undefined);
    const ask = () =>
      cross.fee(to_).then(
        (f) => live && setFee(f),
        () => live && setFee(null),
      );
    ask();
    const timer = setInterval(ask, 30_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id]);

  const pick = (n: NetworkId) => {
    setId(n);
    setBad("");
    if (test) setTo(throwaway(networkOf(n)));
    else if (to && !validAddress(networkOf(n), to)) setTo("");
  };
  const submit = async () => {
    if (!(amount > 0 && amount <= top)) return setBad(c.badAmount(usd(top)));
    if (fee && amount <= fee) return setBad(l.small(usd(fee)));
    if (!validAddress(to_, to.trim())) return setBad(l.badTo(to_.name));
    setBad("");
    await onSend({ net: id, to: to.trim(), amount: Math.floor(amount * 100) / 100 });
  };

  return (
    <div className="ub-cols wide ub-send">
      <section className="ub-card">
        <span className="ub-label">{l.where}</span>
        <div className="ub-nets" role="radiogroup" aria-label={l.where}>
          {NETWORKS.map((n) => (
            <button key={n.id} role="radio" aria-checked={id === n.id} disabled={working} onClick={() => pick(n.id)}>
              <NetworkLogo id={n.id} size={50} />
              <b>{n.name}</b>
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
              <input
                inputMode="decimal"
                placeholder="0"
                value={text}
                disabled={working}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="button" onClick={() => setText(String(top))}>
                {c.max}
              </button>
            </div>
          </label>
          <p className="ub-between ub-muted">
            <span>{c.ready}</span>
            <b>{usd(top)}</b>
          </p>
          <label className="ub-field to">
            <span>{l.to}</span>
            <div>
              <input
                spellCheck={false}
                autoComplete="off"
                placeholder={to_.kind === "evm" ? "0x…" : "Ab3…"}
                value={to}
                disabled={working}
                onChange={(e) => {
                  setTo(e.target.value);
                  setTest(false);
                }}
              />
            </div>
          </label>
          <button
            type="button"
            className="ub-link left"
            disabled={working}
            onClick={() => {
              setTo(throwaway(to_));
              setTest(true);
              setBad("");
            }}
          >
            {l.testTo}
          </button>
          {test && <p className="ub-muted">{l.testNote}</p>}
          <dl className="ub-sum">
            <div>
              <dt>{l.leaves}</dt>
              <dd>{usd(amount > 0 ? amount : 0)}</dd>
            </div>
            <div>
              <dt>{l.fee}</dt>
              <dd>{fee === undefined ? l.quoting : fee === null ? l.noFee : usd(fee)}</dd>
            </div>
            <div className="total">
              <dt>{l.arrives}</dt>
              <dd>{fee && amount > fee ? usd(amount - fee) : "–"}</dd>
            </div>
          </dl>
          <button className="ub-btn gold full" disabled={busy || !fee || top <= 0}>
            {working ? (
              <>
                <i className="ub-spin" />
                {l.going}
              </>
            ) : (
              `${l.go} ${amount > 0 ? usd(amount) : ""} → ${to_.name}`
            )}
          </button>
        </form>
        {bad && (
          <p className="ub-err" role="alert">
            {bad}
          </p>
        )}
        {error}
        <p className="ub-muted">{l.bnb}</p>
      </section>
      <div className="ub-trips">
        {trips.length ? (
          trips.map((x) => (
            <Trip key={x.id} c={c} usd={usd} x={x} busy={busy} working={working && x.id === moving} onRetry={onRetry} />
          ))
        ) : (
          <Trip c={c} usd={usd} busy={busy} working={working} onRetry={onRetry} />
        )}
      </div>
    </div>
  );
}

/** It left the treasury, or may have, and only its button takes it further. */
export const isHalfway = (x: Transfer) => x.stage === "leaving" || x.stage === "out" || x.stage === "ready";

export function Trip({
  c,
  usd,
  x,
  busy,
  working,
  onRetry,
  idle,
}: {
  c: Copy;
  usd: (n: number) => string;
  x?: Transfer;
  busy: boolean;
  working: boolean;
  onRetry: (x: Transfer) => void;
  idle?: string;
}) {
  const l = c.send;
  if (!x)
    return (
      <section className="ub-card dark ub-trip empty">
        <h2>{l.route}</h2>
        <img src={file("art/send.webp")} alt="" width="720" height="720" />
        <p className="ub-muted">{idle ?? l.idle}</p>
      </section>
    );
  const to = networkOf(x.net),
    home = x.net === "stellar",
    bill = x.agent ?? x.bill,
    done =
      x.agent || home
        ? (home ? HOME_STAGES : AGENT_STAGES).indexOf(x.stage) + (x.stage === "failed" ? 0 : 1)
        : STAGES.indexOf(x.stage),
    halfway = isHalfway(x) && !working;
  return (
    <section className="ub-card dark ub-trip" aria-live="polite">
      <div className="ub-between">
        <h2>{usd(x.amount)}</h2>
        <span className="ub-to">
          <NetworkLogo id={x.net} size={50} />
          {to.name}
        </span>
      </div>
      <p className="ub-muted" title={x.to}>
        {bill ? `${bill.name} · ${bill.reference}` : short(x.to)}
      </p>
      <ol>
        {(home ? [x.agent ? c.pay.steps[0] : l.steps[0], c.pay.steps[3]] : x.agent ? c.pay.steps : l.steps).map(
          (s, i) => (
            <li key={s} className={i <= done ? "ok" : i === done + 1 && x.stage !== "failed" && !halfway ? "on" : ""}>
              <i aria-hidden />
              {s}
            </li>
          ),
        )}
      </ol>
      {x.stage === "arrived" && x.seconds !== undefined && <p className="ub-took">{l.took(x.seconds)}</p>}
      {x.stage === "failed" && <p className="ub-err">{l.failed}</p>}
      {halfway && (
        <>
          <p>{l.stuck}</p>
          <button className="ub-btn gold" disabled={busy} onClick={() => onRetry(x)}>
            {l.retry}
          </button>
        </>
      )}
      <p className="ub-proofs">
        <a href={net.link(x.tx ?? x.outTx)} target="_blank" rel="noreferrer">
          {l.seeOut}
        </a>
        {x.landed && (
          <a href={to.tx(x.landed)} target="_blank" rel="noreferrer">
            {l.seeIn(to.name)}
          </a>
        )}
      </p>
      {!x.agent && !home && <p className="ub-muted">{l.swap}</p>}
    </section>
  );
}
