/** The page where anyone signs a bill, sees it paid, and then tries to steal with the agent's key. */
import { useEffect, useRef, useState } from "react";
import { Refused } from "../../../agent/src/treasury/core";
import { Hop } from "../treasury/brand";
import { COPY, money, reasonIn, type Lang } from "../treasury/copy";
import { NetworkLogo } from "../treasury/networks";
import { BILLS } from "./copy";
import * as lab from "./lab";
import type { Lab, Step, Trick } from "./lab";
import "./bills.css";

const REPO = "https://github.com/truway-xyz/upbeat/blob/main/";
const STEPS: Step[] = ["accounts", "rules", "dollars", "deposit", "payee", "gate"];
const TRICKS: Trick[] = ["raise", "invent", "around", "twice"];
/** What each trick should run into. With another answer, the page says that one and not our explanation. */
const MEETS: Record<Trick, string> = {
  raise: "PayeeNotApproved",
  invent: "PayeeNotApproved",
  around: "NotOwner",
  twice: "AlreadyPaid",
};
type Busy = null | "open" | "sign" | "pay" | "own" | Trick;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export default function Bills({ lang }: { lang: Lang }) {
  const c = BILLS[lang],
    words = COPY[lang],
    usd = money(lang);
  const [l, setL] = useState<Lab | null>(lab.saved.get);
  const [has, setHas] = useState<number | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [done, setDone] = useState<Step[]>([]);
  const [error, setError] = useState<{ at: Busy; text: string } | null>(null);
  const [amount, setAmount] = useState("40");
  const [last, setLast] = useState<Trick | null>(null);
  const now = useRef(l); // several saves can happen in one operation, and each starts from the newest
  const save = (next: Lab | null) => {
    now.current = next;
    lab.saved.set(next);
    setL(next);
  };
  const patch = (p: Partial<Lab>) => now.current && save({ ...now.current, ...p });

  async function run(kind: Busy, job: () => Promise<unknown>) {
    if (busy) return;
    setBusy(kind);
    setError(null);
    try {
      await job();
    } catch (e) {
      const { message, code } = e as Error & { code?: unknown };
      // 4001 is how a wallet says that its owner said no.
      const text =
        e instanceof Refused ? (words.refused[e.code] ?? message) : code === 4001 ? "" : reasonIn(lang, message);
      setError({ at: kind, text });
    } finally {
      setBusy(null);
    }
  }
  // What the network says there is, not what the page expects.
  const id = l?.id;
  useEffect(() => {
    if (!l || busy) return;
    let on = true;
    lab.holds(l).then(
      (n) => on && setHas(n),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [id, busy]);
  const waiting = l?.paid.find((p) => !p.landed)?.tx;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      const a = await lab.arrival(waiting).catch(() => null);
      if (a?.state === "arrived" && a.tx && now.current)
        patch({ paid: now.current.paid.map((p) => (p.tx === waiting ? { ...p, landed: a.tx } : p)) });
    }, 3000);
    return () => clearInterval(timer);
  }, [waiting]);

  const err = (...at: Busy[]) =>
    error &&
    at.includes(error.at) && (
      <p className="ub-err" role="alert">
        {[c.failed, error.text].filter(Boolean).join(". ")}
      </p>
    );
  const label = (kind: Busy, on: string, off: string) =>
    busy === kind ? (
      <>
        <i className="ub-spin" />
        {on}
      </>
    ) : (
      off
    );

  if (!l && (busy === "open" || error?.at === "open"))
    return (
      <main className="ub-setup">
        <Hop size={120} />
        <h1>{c.setup}</h1>
        <ol aria-live="polite">
          {STEPS.map((s) => {
            const first = STEPS.find((x) => !done.includes(x)),
              on = busy && (s === first || (s === "dollars" && done.includes("accounts")));
            return (
              <li key={s} className={done.includes(s) ? "ok" : on ? "on" : ""}>
                <i aria-hidden />
                {c.steps[s]}
              </li>
            );
          })}
        </ol>
        {error && (
          <div className="ub-error">
            {err("open")}
            <button className="ub-btn gold" onClick={start}>
              {c.retry}
            </button>
          </div>
        )}
      </main>
    );
  function start() {
    save(null); // the one there was only held test money
    setDone([]);
    setHas(null);
    setLast(null);
    run("open", async () => save(await lab.open((s) => setDone((x) => [...x, s]))));
  }

  const n = Number(amount.replace(",", ".")),
    fine = n >= 1 && n <= lab.MOST,
    bill = l?.bill,
    paid = bill && l.paid.find((p) => p.number === bill.number),
    sum = l?.paid.reduce((a, p) => a + p.amount, 0) ?? 0,
    // The rounding of the interest and of the network never reaches a cent here.
    gone = l && has !== null ? Math.max(0, Math.round((l.began - has - sum) * 100) / 100) : 0,
    tried = last && l?.refused[last];
  const paper = (
    <figure className="ub-bill-at">
      <article className={`ub-bill ${bill || !l ? "signed" : ""}`}>
        <header>
          <b>{c.bill.title}</b>
          <span>{bill?.number ?? (l ? `INV-${301 + l.paid.length}` : "INV-301")}</span>
        </header>
        <strong>{usd(bill?.amount ?? (l && fine ? n : 40))}</strong>
        <dl>
          <div>
            <dt>{c.bill.from}</dt>
            <dd>{l && !l.supplier.key ? c.bill.own : c.bill.studio}</dd>
          </div>
          <div>
            <dt>{c.bill.to}</dt>
            <dd>{c.bill.company}</dd>
          </div>
          <div>
            <dt>{c.bill.until}</dt>
            <dd>{new Date((bill?.due ?? lab.week()) * 1000).toLocaleDateString(lang)}</dd>
          </div>
        </dl>
        <footer>
          {bill || !l ? (
            <>
              <svg viewBox="0 0 150 44" aria-hidden>
                <path d="M4 32C16 6 26 2 27 14S14 40 24 36 42 10 48 14s-8 22 0 20 12-16 18-16-4 16 4 15 10-14 16-13-2 12 6 11 12-9 20-9 12 6 34-3" />
              </svg>
              <small>
                {c.bill.signed} {short(l?.supplier.address ?? "0x3f1c0000000000000000000000000000000090ab")}
              </small>
            </>
          ) : (
            <small>{c.bill.not}</small>
          )}
        </footer>
        {paid && <em>{c.bill.stamp}</em>}
      </article>
    </figure>
  );

  return (
    <main className="ub-stack ub-bills">
      <section className={`ub-card ub-bills-top ${l ? "open" : ""}`}>
        <div>
          <em>{c.tag}</em>
          <h1>{c.h}</h1>
          {l ? (
            <dl className="ub-bills-sum" aria-live="polite">
              <div>
                <dt>{c.has}</dt>
                <dd>{has === null ? "…" : usd(has)}</dd>
              </div>
              <div>
                <dt>{c.paid}</dt>
                <dd>{usd(sum)}</dd>
              </div>
              <div className="thief">
                <dt>{c.stolen}</dt>
                <dd>{has === null ? "…" : usd(gone)}</dd>
              </div>
            </dl>
          ) : (
            <>
              <p>{c.lead}</p>
              <button className="ub-btn gold" onClick={start}>
                {c.open}
              </button>
              <small>
                {c.note} {c.apart}
              </small>
            </>
          )}
        </div>
        {paper}
      </section>

      {l && (
        <>
          <div className="ub-bills-who">
            <section className="ub-card gold">
              <h2>{c.you[0]}</h2>
              <p>{c.supplier.lead}</p>
              {bill ? (
                <button
                  className="ub-btn small"
                  disabled={!paid || !!busy}
                  onClick={() => {
                    setLast(null);
                    patch({ bill: undefined, refused: {} });
                  }}
                >
                  {c.supplier.another}
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (fine) run("sign", async () => patch({ bill: await lab.sign(l, Math.round(n * 100) / 100) }));
                  }}
                >
                  <label className="ub-field">
                    {c.supplier.amount}
                    <div>
                      $
                      <input
                        inputMode="decimal"
                        value={amount}
                        aria-invalid={!fine}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </div>
                  </label>
                  {!fine && <p className="ub-err">{c.supplier.bad(usd(lab.MOST))}</p>}
                  <button className="ub-btn ink full" disabled={!!busy || !fine}>
                    {label("sign", c.supplier.signing, c.supplier.sign)}
                  </button>
                  {l.supplier.key && lab.hasWallet() && (
                    <>
                      <button
                        type="button"
                        className="ub-inline"
                        disabled={!!busy}
                        onClick={() => run("own", async () => patch({ supplier: await lab.useWallet(l) }))}
                      >
                        {label("own", c.supplier.joining, c.supplier.own)}
                      </button>
                      <small>{c.supplier.ownNote}</small>
                    </>
                  )}
                  {!l.supplier.key && <small>{c.supplier.mine}</small>}
                </form>
              )}
              {err("sign", "own")}
            </section>

            <section className="ub-card lilac">
              <h2>{c.you[1]}</h2>
              <p>{c.agent.lead}</p>
              {!paid && (
                <button
                  className="ub-btn ink full"
                  disabled={!bill || !!busy}
                  onClick={() =>
                    run("pay", async () => {
                      const tx = await lab.pay(l, bill!);
                      patch({ paid: [{ number: bill!.number, amount: bill!.amount, tx }, ...l.paid] });
                      setHas(await lab.holds(l));
                    })
                  }
                >
                  {label("pay", c.agent.paying, c.agent.pay)}
                </button>
              )}
              {!bill && <small>{c.agent.wait}</small>}
              {paid && (
                <div className="ub-bills-said ok" role="status">
                  <b>
                    <NetworkLogo id="base" size={18} />
                    {paid.landed ? c.agent.there : c.agent.done(usd(paid.amount))}
                  </b>
                  <span>
                    <a href={lab.proofOf(paid.tx)} target="_blank" rel="noreferrer">
                      {c.proof}
                    </a>
                    {paid.landed && (
                      <a href={lab.base.tx(paid.landed)} target="_blank" rel="noreferrer">
                        {c.arrived}
                      </a>
                    )}
                  </span>
                </div>
              )}
              {err("pay")}
            </section>

            <section className="ub-card dark">
              <h2>{c.you[2]}</h2>
              <p>{c.thief.lead}</p>
              <ul>
                {TRICKS.map((k) => (
                  <li key={k} className={l.refused[k] ? "no" : ""}>
                    <button
                      disabled={!bill || !!busy || (k === "twice" && !paid)}
                      title={k === "twice" && bill && !paid ? c.thief.after : undefined}
                      onClick={() =>
                        run(k, async () => {
                          const r = await lab.cheat(l, bill!, k);
                          patch({ refused: { ...now.current!.refused, [k]: r } });
                          setLast(k);
                        })
                      }
                    >
                      {label(k, c.thief.trying, c.thief.tricks[k])}
                    </button>
                    {l.refused[k] && <em>{c.thief.no}</em>}
                  </li>
                ))}
              </ul>
              {!bill && <small>{c.thief.first}</small>}
              {last && tried && (
                <div className="ub-bills-said no" role="status">
                  <b>{c.thief.no}</b>
                  <p>{tried.code === MEETS[last] ? c.thief.why[last] : (words.refused[tried.code] ?? tried.code)}</p>
                  <span>
                    <a href={lab.proofOf(tried.tx)} target="_blank" rel="noreferrer">
                      {c.proof}
                    </a>
                  </span>
                </div>
              )}
              {err(...TRICKS)}
            </section>
          </div>
        </>
      )}

      <section className="ub-card ub-bills-limits">
        <h2>{c.limits}</h2>
        <ul>
          {c.limit.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p>
          <a href={`${REPO}contracts/bill-gate/src/lib.rs`} target="_blank" rel="noreferrer">
            {c.code}
          </a>
          {l && (
            <>
              <a href={lab.contractLink(l.gate)} target="_blank" rel="noreferrer">
                {c.contract}
              </a>
              <button className="ub-inline" disabled={!!busy} onClick={start}>
                {c.over}
              </button>
            </>
          )}
        </p>
      </section>
    </main>
  );
}
