/**
 * The account of a supplier who signs with an email: what is in it, and the way out. This page is
 * the only one that reaches it.
 */
import { useEffect, useState, type FormEvent } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { amountOf } from "../treasury/amount";
import { COPY, money, reasonIn, type Lang } from "../treasury/copy";
import { BILLS } from "./copy";
import { canReceive, mine, moveOut, paidSoFar, type Mine } from "./stellar";

export function Purse({ lang, who, onForget }: { lang: Lang; who: Mine; onForget: () => void }) {
  const l = BILLS[lang].purse,
    usd = money(lang);
  const [has, setHas] = useState<number | null>(null),
    [to, setTo] = useState(""),
    [amount, setAmount] = useState(""),
    [busy, setBusy] = useState(false),
    [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let on = true;
    const look = () =>
      paidSoFar(who.address).then(
        (x) => on && setHas(x),
        () => {}, // the next look asks again
      );
    look();
    const id = setInterval(() => document.visibilityState === "visible" && look(), 10_000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, [who.address]);

  const n = amount.trim() ? Math.round(amountOf(amount) * 100) / 100 : (has ?? 0);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const there = to.trim();
    const no = (text: string) => setSaid({ ok: false, text });
    if (!StrKey.isValidEd25519PublicKey(there) || there === who.address) return no(l.badTo);
    if (!(n > 0 && n <= (has ?? 0))) return no(COPY[lang].badAmount(usd(has ?? 0)));
    setBusy(true);
    setSaid(null);
    try {
      if (!(await canReceive(there))) return no(l.cannot);
      await moveOut(who.address, there, n);
      setHas(await paidSoFar(who.address));
      setAmount("");
      setSaid({ ok: true, text: l.sent(usd(n), `${there.slice(0, 6)}…${there.slice(-4)}`) });
    } catch (e) {
      const { message } = e as Error;
      if (message) no(reasonIn(lang, message)); // empty: they closed the window
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ub-card ub-purse">
      <h2>{l.h}</h2>
      <strong>{has === null ? "…" : usd(has)}</strong>
      <p className="ub-muted ub-whole">
        {l.account(who.email)} <code>{who.address}</code>
      </p>
      {has === 0 && !said && <p>{l.none}</p>}
      {!!has && (
        <form className="ub-sign" onSubmit={send}>
          <label className="ub-field">
            <span>{l.to}</span>
            <div>
              <input
                spellCheck={false}
                autoComplete="off"
                placeholder="G…"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </label>
          <label className="ub-field">
            <span>{l.amount}</span>
            <div>
              <i>$</i>
              <input
                inputMode="decimal"
                placeholder={has.toFixed(2)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </label>
          <button className="ub-btn full" disabled={busy}>
            {busy && <i className="ub-spin" />}
            {busy ? l.sending : l.send(n > 0 ? usd(n) : "")}
          </button>
          <small>{l.memo}</small>
        </form>
      )}
      {said && (
        <p className={said.ok ? "" : "ub-err"} role={said.ok ? "status" : "alert"}>
          {said.text}
        </p>
      )}
      <button className="ub-inline" disabled={busy} onClick={() => mine.forget().then(onForget, onForget)}>
        {l.other}
      </button>
    </section>
  );
}
