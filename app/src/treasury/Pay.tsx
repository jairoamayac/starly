/** The agent pays: who the owner approved, the bill, and what the agent did with it. */
import { useEffect, useState, type ReactNode } from "react";
import {
  PAY_NETWORKS,
  addressOf,
  networkByDomain,
  networkOf,
  payeeKey,
  throwaway,
  validAddress,
  type NetworkId,
} from "../../../agent/src/treasury/crosschain";
import { amountOf } from "./amount";
import type { Payee, TreasuryState } from "../../../agent/src/treasury/core";
import { billNumber, dayOf, daysLeft, earnsWaiting, sameBill, type Bill } from "../../../agent/src/treasury/rules";
import { reasonIn, short, type Copy, type Lang } from "./copy";
import { Trip } from "./Send";
import { cross, testAccount, type Transfer, type Waiting } from "./session";
import { NetworkLogo } from "./networks";

type Usd = (n: number, d?: number) => string;
export type NewPayee = { net: NetworkId; to: string; name: string };

export function Pay({
  c,
  lang,
  usd,
  s,
  busy,
  working,
  now,
  bills,
  last,
  paid,
  error,
  refusal,
  wasPaid,
  onApprove,
  onSet,
  onPay,
  onMine,
  canMine,
  onDrop,
  onTry,
  onRules,
  signed,
}: {
  c: Copy;
  lang: Lang;
  usd: Usd;
  s: TreasuryState;
  busy: boolean;
  working: "pay" | "approve" | "payee_set" | "payee" | null;
  /** What the agent is doing this second. */
  now: string;
  bills: Waiting[];
  last?: Transfer;
  paid: number;
  error: ReactNode;
  refusal: ReactNode;
  /** Stellar forgets which bills it paid after a day. This browser does not. */
  wasPaid: (b: Bill) => boolean;
  onApprove: (p: NewPayee) => Promise<boolean>;
  onSet: (p: Payee, on: boolean) => void;
  onPay: (b: Bill) => void;
  onMine: (b: Waiting) => void;
  /** Whether the owner can pay this one by hand. With two people, only what takes one order. */
  canMine: (b: Waiting) => boolean;
  onDrop: (b: Waiting) => void;
  onTry: () => void;
  onRules: () => void;
  /** Bills that come signed by the supplier. */
  signed: ReactNode;
}) {
  const l = c.pay;
  const [who, setWho] = useState("");
  const [text, setText] = useState("60");
  const [ref, setRef] = useState<string | null>(null);
  const [payOn, setPayOn] = useState("");
  const [adding, setAdding] = useState(false);
  const [fee, setFee] = useState<number | null>();
  const [bad, setBad] = useState("");
  const on = s.payees.filter((p) => p.allowed && networkByDomain(p.domain));
  const chosen = on.find((p) => payeeKey(p) === who) ?? on[0];
  const net = chosen && networkByDomain(chosen.domain);
  const amount = Math.floor(amountOf(text) * 100) / 100;
  const days = daysLeft({ payOn }),
    wait = days > 0 && amount > 0 ? earnsWaiting(s, amount, days) : null;
  const reference = ref ?? `INV-${String(paid + bills.length + 1).padStart(3, "0")}`;

  useEffect(() => {
    if (!net) return;
    let live = true;
    setFee(undefined);
    cross.fee(net).then(
      (f) => live && setFee(f),
      () => live && setFee(null),
    );
    return () => {
      live = false;
    };
  }, [net?.id, paid]);

  const submit = () => {
    if (!chosen) return;
    if (!(amount > 0 && amount <= 1_000_000)) return setBad(l.badAmount);
    const label = billNumber(reference),
      bill = { domain: chosen.domain, wallet: chosen.wallet, amount, reference: label, ...(days && { payOn }) };
    if (!label || new TextEncoder().encode(label).length > 64) return setBad(l.badRef);
    if (bills.some((b) => sameBill(b, bill))) return setBad(l.twice);
    if (wasPaid(bill)) return setBad(l.paidBefore);
    if (payOn && (payOn < dayOf() || days > 366)) return setBad(l.badDay);
    setBad("");
    setRef(null);
    setPayOn("");
    onPay(bill);
  };

  return (
    <div className="ub-cols wide ub-send">
      <div className="ub-stack">
        <section className="ub-card">
          <div className="ub-between">
            <h2>{l.who}</h2>
            <button className="ub-btn small" disabled={busy} onClick={() => setAdding(!adding)}>
              {adding ? c.cancel : l.add}
            </button>
          </div>
          {adding && (
            <Approve
              c={c}
              onLock={s.gate ? undefined : onRules}
              saving={working === "approve"}
              busy={busy}
              onSave={async (p) => {
                if (await onApprove(p)) setAdding(false);
              }}
            />
          )}
          {!s.payees.length ? (
            <p className="ub-muted">{l.nobody}</p>
          ) : (
            <ul className="ub-payees" role="radiogroup" aria-label={l.who}>
              {s.payees.map((p) => {
                const n = networkByDomain(p.domain);
                return (
                  n && (
                    <li key={payeeKey(p)} className={p.allowed ? "" : "off"}>
                      <button
                        role="radio"
                        aria-checked={p === chosen}
                        disabled={!p.allowed || working === "pay"}
                        onClick={() => setWho(payeeKey(p))}
                      >
                        <NetworkLogo id={n.id} size={40} />
                        <span>
                          <b>{p.name}</b>
                          <small>
                            {n.name} · <code>{short(addressOf(p))}</code>
                          </small>
                        </span>
                      </button>
                      <button className="ub-btn small" disabled={busy} onClick={() => onSet(p, !p.allowed)}>
                        {p.allowed ? l.off : l.on}
                      </button>
                    </li>
                  )
                );
              })}
            </ul>
          )}
          {s.gate && <p className="ub-muted">{c.lock.form}</p>}
          {chosen && net && !adding && !s.gate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="ub-fields">
                <label className="ub-field">
                  <span>{c.amount}</span>
                  <div>
                    <i>$</i>
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      value={text}
                      disabled={working === "pay"}
                      onChange={(e) => setText(e.target.value)}
                    />
                  </div>
                </label>
                <label className="ub-field">
                  <span>{l.reference}</span>
                  <div>
                    <input
                      value={reference}
                      maxLength={64}
                      disabled={working === "pay"}
                      onChange={(e) => setRef(e.target.value)}
                    />
                  </div>
                </label>
                <label className="ub-field ub-when">
                  <span>{l.payOn}</span>
                  <div>
                    <input
                      type="date"
                      value={payOn}
                      min={dayOf()}
                      disabled={working === "pay"}
                      onChange={(e) => setPayOn(e.target.value)}
                    />
                  </div>
                </label>
              </div>
              {wait && (
                <p className="ub-muted">
                  {wait.working
                    ? l.earns(usd(wait.working), usd(wait.earns, wait.earns < 0.01 ? 4 : 2), days)
                    : l.ready}{" "}
                  {l.awake}
                </p>
              )}
              <dl className="ub-sum">
                <div>
                  <dt>{l.each}</dt>
                  <dd>{usd(s.maxPayment)}</dd>
                </div>
                <div>
                  <dt>{l.left}</dt>
                  <dd>{usd(s.left)}</dd>
                </div>
                <div>
                  <dt>{l.feeNow}</dt>
                  <dd>
                    {fee === undefined
                      ? c.send.quoting
                      : fee === null
                        ? c.send.noFee
                        : `${usd(fee)} / ${usd(s.maxFee)}`}
                  </dd>
                </div>
              </dl>
              <button className="ub-btn gold full" disabled={busy}>
                {working === "pay" ? (
                  <>
                    <i className="ub-spin" />
                    {now || l.going}
                  </>
                ) : (
                  l.go
                )}
              </button>
            </form>
          )}
          {bad && (
            <p className="ub-err" role="alert">
              {bad}
            </p>
          )}
          {error}
          {bills.map((b) => {
            const p = s.payees.find((x) => payeeKey(x) === payeeKey(b));
            return (
              <div key={`${payeeKey(b)}${b.reference}`} className="ub-ask" role="status">
                <p>
                  <b>{l.waits(usd(b.amount), p?.name ?? short(addressOf(b)), b.reference)}</b>
                  {b.why && (
                    <>
                      <br />
                      {reasonIn(lang, b.why)}. {!daysLeft(b) && canMine(b) && l.mineNote}
                    </>
                  )}
                </p>
                {b.why && !daysLeft(b) && canMine(b) && (
                  <button className="ub-btn small ink" disabled={busy} onClick={() => onMine(b)}>
                    {l.mine}
                  </button>
                )}
                <button className="ub-btn small" disabled={busy} onClick={() => onPay({ ...b, payOn: undefined })}>
                  {daysLeft(b) ? l.now : c.retry}
                </button>
                <button className="ub-btn small" disabled={busy} onClick={() => onDrop(b)}>
                  {l.drop}
                </button>
              </div>
            );
          })}
        </section>
        {signed}
      </div>
      <div className="ub-stack">
        <Trip c={c} usd={usd} x={last} busy={busy} working={working === "pay"} onRetry={() => {}} idle={l.idle} />
        <section className="ub-card">
          <h2>{l.tryTitle}</h2>
          <p className="ub-muted">{l.tryLead}</p>
          <div className="ub-tries">
            <button disabled={busy} onClick={onTry}>
              {working === "payee" ? (
                <>
                  <i className="ub-spin" />
                  {c.sending}
                </>
              ) : (
                c.tries.payee
              )}
            </button>
          </div>
        </section>
        {refusal}
      </div>
    </div>
  );
}

/** Done once per person: after this the network and the address can never change. */
function Approve({
  c,
  busy,
  saving,
  onLock,
  onSave,
}: {
  c: Copy;
  busy: boolean;
  saving: boolean;
  /** Where the lock of signed bills is, while it is off. */
  onLock?: () => void;
  onSave: (p: NewPayee) => void;
}) {
  const l = c.pay;
  const [id, setId] = useState<NetworkId>("base");
  const [name, setName] = useState("");
  const [to, setTo] = useState("");
  const [bad, setBad] = useState("");
  const [opening, setOpening] = useState(false);
  const net = networkOf(id);
  // A Stellar account has to exist before it can receive, so a test one takes a few seconds.
  const test = async () => {
    if (net.kind !== "stellar") return setTo(throwaway(net));
    setOpening(true);
    setBad("");
    await testAccount().then(setTo, (e: Error) => setBad(e.message));
    setOpening(false);
  };
  const save = () => {
    const label = name.trim();
    if (!label || new TextEncoder().encode(label).length > 64) return setBad(l.badName);
    if (!validAddress(net, to.trim())) return setBad(c.send.badTo(net.name));
    setBad("");
    onSave({ net: id, to: to.trim(), name: label });
  };
  return (
    <form
      className="ub-approve"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="ub-nets six" role="radiogroup" aria-label={c.send.where}>
        {PAY_NETWORKS.map((n) => (
          <button
            type="button"
            key={n.id}
            role="radio"
            aria-checked={id === n.id}
            disabled={busy || opening}
            onClick={() => {
              setId(n.id);
              setTo("");
            }}
          >
            <NetworkLogo id={n.id} size={40} />
            <b>{n.name}</b>
          </button>
        ))}
      </div>
      <label className="ub-field">
        <span>{l.name}</span>
        <div>
          <input
            value={name}
            maxLength={64}
            placeholder={l.namePh}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      </label>
      <label className="ub-field to">
        <span>{c.send.to}</span>
        <div>
          <input
            spellCheck={false}
            autoComplete="off"
            placeholder={net.kind === "evm" ? "0x…" : net.kind === "stellar" ? "G…" : "Ab3…"}
            value={to}
            disabled={busy}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </label>
      <button type="button" className="ub-link left" disabled={busy || opening} onClick={test}>
        {opening ? l.opening : c.send.testTo}
      </button>
      <p className="ub-muted">{l.once}</p>
      {onLock && net.kind === "evm" && (
        <p className="ub-muted">
          {l.canSign(net.name)}{" "}
          <button type="button" className="ub-inline" onClick={onLock}>
            {l.seeLock}
          </button>
        </p>
      )}
      {bad && (
        <p className="ub-err" role="alert">
          {bad}
        </p>
      )}
      <button className="ub-btn ink full" disabled={busy || opening}>
        {saving ? (
          <>
            <i className="ub-spin" />
            {c.saving}
          </>
        ) : (
          l.approve
        )}
      </button>
    </form>
  );
}
