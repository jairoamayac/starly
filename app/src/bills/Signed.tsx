/** The company's side: ask a supplier for a signed bill, and hand the one that comes back to the agent. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askLink, readBill, signedBy } from "../../../agent/src/treasury/bill";
import { addressOf, payeeKey } from "../../../agent/src/treasury/crosschain";
import type { TreasuryState } from "../../../agent/src/treasury/core";
import type { Bill } from "../../../agent/src/treasury/rules";
import { Share } from "../treasury/Cards";
import { hasEmail } from "../treasury/account";
import { COPY, money, type Lang } from "../treasury/copy";
import type { NewPayee } from "../treasury/Pay";
import { BILLS } from "./copy";
import { namesake } from "./namesake";
import { Paper, short } from "./Paper";
import { pageLink } from "./Sign";
import { whoSigned } from "./signer";
import "./bills.css";

export function Signed({
  lang,
  s,
  company = "",
  incoming,
  busy,
  approving,
  wasPaid,
  onCompany,
  onApprove,
  onPay,
  onDone,
  onLock,
  locking,
  error,
  onRules,
}: {
  lang: Lang;
  s: TreasuryState;
  /** What the supplier will read as the name of whoever pays. */
  company?: string;
  /** The link that opened this page, if it brought a signed bill. */
  incoming?: string;
  busy: boolean;
  approving: boolean;
  wasPaid: (b: Bill) => boolean;
  onCompany: (name: string) => void;
  onApprove: (p: NewPayee) => Promise<boolean>;
  onPay: (b: Bill) => void;
  onDone: () => void;
  /** Turns the lock on from here: without it, a supplier has no place on Stellar where they get paid. */
  onLock: () => void;
  locking: boolean;
  error?: ReactNode;
  onRules: () => void;
}) {
  const c = BILLS[lang],
    l = c.ask,
    usd = money(lang);
  const [name, setName] = useState(company),
    [pasted, setPasted] = useState(""),
    [called, setCalled] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (incoming) box.current?.scrollIntoView({ block: "start" });
  }, [incoming]);
  const link = pasted || incoming || "",
    got = useMemo(() => readBill(link), [link]),
    signer = useMemo(() => got && whoSigned(got.treasury, got.bill), [got]);
  const ours = got?.treasury === s.id && (!got.bill.desk || got.bill.desk === s.desk?.address),
    bill = got && signer && ours ? signedBy(signer, got.bill) : null,
    payee = bill && s.payees.find((p) => payeeKey(p) === payeeKey(bill)),
    paid = !!bill && wasPaid(bill),
    late = !!bill && bill.due! * 1000 <= Date.now();
  const label = (called ?? got?.from ?? "").trim();
  // The bill's own words count too: changing the name here does not make the warning go away.
  const double =
    !!bill && !payee ? (namesake(got!.from, bill, s.payees) ?? namesake(label, bill, s.payees)) : undefined;
  const close = () => {
    setPasted("");
    setCalled(null);
    onDone();
  };
  const pay = async () => {
    if (!got || !bill || !signer) return;
    if (!payee && !(await onApprove({ net: got.bill.network.id, to: signer, name: label }))) return;
    onPay(bill);
    close();
  };
  const bad = !link ? "" : !got || !signer ? l.bad : !ours ? l.other : late ? l.late : paid ? l.paid : "";
  const open = askLink({
    treasury: s.id,
    company: name.trim(),
    ...(s.gate && s.desk?.on && { desk: s.desk.address }),
  });

  return (
    <section className={`ub-card ub-asked ${s.gate || got ? "first" : ""}`} ref={box}>
      {bill && got && !bad ? (
        <>
          <h2>{l.came(got.from || short(signer!))}</h2>
          <Paper
            c={c}
            lang={lang}
            number={got.bill.number}
            amount={usd(got.bill.amount)}
            from={payee?.name ?? (got.from || short(signer!))}
            to={company || c.bill.company}
            due={got.bill.due}
            signer={signer!}
          />
          {payee?.allowed ? (
            <p>{l.known(payee.name)}</p>
          ) : payee ? (
            <p className="ub-err">{l.off(payee.name)}</p>
          ) : (
            <>
              {double ? (
                <p className="ub-warn ub-whole" role="alert">
                  {l.double(double.name, addressOf(double), signer!)}
                </p>
              ) : (
                <p className="ub-whole">{l.fresh(signer!)}</p>
              )}
              <label className="ub-field">
                <span>{COPY[lang].pay.name}</span>
                <div>
                  <input value={called ?? got.from} maxLength={60} onChange={(e) => setCalled(e.target.value)} />
                </div>
              </label>
            </>
          )}
          {got.bill.desk && hasEmail && <p className="ub-muted">{l.mail}</p>}
          <button
            className={`ub-btn full ${double ? "" : "gold"}`}
            disabled={busy || (payee ? !payee.allowed : !label)}
            onClick={pay}
          >
            {approving ? COPY[lang].saving : payee ? l.pay : double ? l.sure : l.approvePay}
          </button>
          <button className="ub-inline" disabled={busy} onClick={close}>
            {l.drop}
          </button>
          {!s.gate && (
            <p className="ub-muted">
              {l.unlocked}{" "}
              <button className="ub-inline" onClick={onRules}>
                {l.lock}
              </button>
            </p>
          )}
        </>
      ) : (
        <>
          <h2>{l.h}</h2>
          <p className="ub-muted">{s.gate && s.desk?.on ? l.lead : l.leadOff}</p>
          <label className="ub-field">
            <span>{l.company}</span>
            <div>
              <input
                value={name}
                maxLength={60}
                autoComplete="organization"
                onChange={(e) => setName(e.target.value)}
                onBlur={() => name.trim() !== company && onCompany(name.trim())}
              />
            </div>
          </label>
          <div className="ub-row">
            <Share c={{ ...COPY[lang], share: l.copy }} url={pageLink(open)} gold />
            <a className="ub-btn" href={open} target="_blank" rel="noreferrer">
              {l.try}
            </a>
          </div>
          {!s.gate && (
            <p className="ub-muted">
              {l.offNote}{" "}
              <button className="ub-inline" disabled={busy} onClick={onLock}>
                {locking ? COPY[lang].saving : l.offGo}
              </button>
            </p>
          )}
          {error}
          <label className="ub-field">
            <span>{l.paste}</span>
            <div>
              <input
                spellCheck={false}
                autoComplete="off"
                placeholder="https://…#signed?…"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
              />
            </div>
          </label>
          {bad && (
            <p className="ub-err" role="alert">
              {bad}
            </p>
          )}
        </>
      )}
    </section>
  );
}
