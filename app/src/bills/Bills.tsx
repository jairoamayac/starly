/**
 * The page where anyone steals from a company with a false bill, puts a lock on, and tries again.
 * After that they can play the three parts: the supplier who signs, the agent and the thief.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { amountOf } from "../treasury/amount";
import { Refused } from "../../../agent/src/treasury/core";
import { Hop } from "../treasury/brand";
import { COPY, money, reasonIn, type Lang } from "../treasury/copy";
import { NetworkLogo } from "../treasury/networks";
import { BILLS, type Copy } from "./copy";
import * as lab from "./lab";
import type { Lab, Step, Trick } from "./lab";
import { Paper } from "./Paper";
import "./bills.css";

const REPO = "https://github.com/jairoamayac/starly/blob/main/";
const STEPS: Step[] = ["accounts", "rules", "dollars", "deposit", "payee"];
const TRICKS: Trick[] = ["raise", "invent", "around", "twice"];
/** What each trick should run into. With another answer, the page says that one and not our explanation. */
const MEETS: Record<Trick, string> = {
  raise: "PayeeNotApproved",
  invent: "PayeeNotApproved",
  around: "NotOwner",
  twice: "AlreadyPaid",
};
type Busy = null | "open" | "greedy" | "scam" | "lock" | "again" | "sign" | "pay" | "own" | Trick;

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
      const { message, code, hash } = e as Error & { code?: unknown; hash?: string };
      // 4001 is how a wallet says that its owner said no.
      const text =
        e instanceof Refused ? (words.refused[e.code] ?? message) : code === 4001 ? "" : reasonIn(lang, message);
      setError({ at: kind, text: hash ? c.unsure : [c.failed, text].filter(Boolean).join(". ") });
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
      ({ total, gate }) => {
        if (!on) return;
        setHas(total);
        // The page was closed while the lock went on.
        if (gate && !now.current?.gate) patch({ gate });
      },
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
        {error.text}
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
    run("open", async () => {
      save(await lab.open((s) => setDone((x) => [...x, s])));
      // On a phone the bill fills the screen, and the first button would be out of sight.
      setTimeout(() => document.querySelector(".ub-theft")?.scrollIntoView(), 50);
    });
  }

  const again = () => run("again", async () => patch({ again: await lab.scamAgain(now.current!) }));

  const n = amountOf(amount),
    fine = n >= 1 && n <= lab.MOST,
    bill = l?.bill,
    paid = bill && l.paid.find((p) => p.number === bill.number),
    sum = l?.paid.reduce((a, p) => a + p.amount, 0) ?? 0,
    // The rounding of the interest and of the network never reaches a cent here.
    gone = l && has !== null ? Math.max(0, Math.round((l.began - has - sum) * 100) / 100) : 0,
    tried = last && l?.refused[last];
  // Until the lock is on, the bill on the table is the false one.
  const paper = !l?.gate ? (
    <Paper
      c={c}
      lang={lang}
      number="INV-300"
      amount={usd(40)}
      from={c.bill.studio}
      to={c.bill.company}
      due={lab.week()}
      paid={!!l?.scam}
    />
  ) : (
    <Paper
      c={c}
      lang={lang}
      number={bill?.number ?? `INV-${301 + l.paid.length}`}
      amount={usd(bill?.amount ?? (fine ? n : 40))}
      from={l.supplier.key ? c.bill.studio : c.bill.own}
      to={c.bill.company}
      due={bill?.due ?? lab.week()}
      signer={bill && l.supplier.address}
      paid={!!paid}
    />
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
              <small>
                {c.fbi}{" "}
                <a href="https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf" target="_blank" rel="noreferrer">
                  {c.source}
                </a>
              </small>
            </>
          )}
        </div>
        {paper}
      </section>

      {l && (l.greedy || l.scam || !l.gate) && (
        <Theft
          c={c}
          l={l}
          usd={usd}
          busy={busy}
          words={words.refused}
          error={err("greedy", "scam", "lock", "again")}
          onGreedy={() => run("greedy", async () => patch({ greedy: await lab.payMyself(l) }))}
          onScam={() => run("scam", async () => patch({ scam: await lab.scam(l) }))}
          onLock={async () => {
            await run("lock", async () => patch({ gate: await lab.putLock(l) }));
            if (now.current?.gate) await again();
          }}
          onAgain={again}
        />
      )}

      {l?.gate && (
        <>
          <div className="ub-head">
            <h2>{c.parts}</h2>
          </div>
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
                      setHas((await lab.holds(l)).total);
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
              <a href={lab.contractLink(l.gate ?? l.id)} target="_blank" rel="noreferrer">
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

/** The theft in three moves: what the limits stop, what they do not, and what the lock stops. */
export function Theft({
  c,
  l,
  usd,
  busy,
  words,
  error,
  onGreedy,
  onScam,
  onLock,
  onAgain,
}: {
  c: Copy;
  l: Pick<Lab, "gate" | "greedy" | "scam" | "again">;
  usd: (n: number) => string;
  busy: Busy;
  words: Record<string, string>;
  error?: ReactNode;
  onGreedy: () => void;
  onScam: () => void;
  onLock: () => void;
  onAgain: () => void;
}) {
  const s = c.theft,
    much = usd(40),
    why = (code: string, ours: string) => (code === "PayeeNotApproved" ? ours : (words[code] ?? code));
  const moves: { h: string; p: string; go: ReactNode; end?: ReactNode }[] = [
    {
      ...s.moves[0],
      go: <Go on={busy === "greedy"} off={!!busy} label={s.greedy(much)} going={s.trying} press={onGreedy} />,
      end: l.greedy && <Said c={c} no title={c.thief.no} why={why(l.greedy.code, s.greedyWhy)} tx={l.greedy.tx} />,
    },
    {
      ...s.moves[1],
      go: <Go on={busy === "scam"} off={!!busy} label={s.scam(much)} going={s.trying} press={onScam} />,
      end: l.scam && <Said c={c} title={s.through} why={s.scamWhy(much)} tx={l.scam.tx} />,
    },
    {
      ...s.moves[2],
      go: l.gate ? (
        <Go on={busy === "again"} off={!!busy} label={s.repeat} going={s.trying} press={onAgain} />
      ) : (
        <Go on={busy === "lock"} off={!!busy} label={s.lock} going={s.locking} press={onLock} />
      ),
      end: l.again && <Said c={c} no title={c.thief.no} why={why(l.again.code, s.againWhy)} tx={l.again.tx} />,
    },
  ];
  const at = moves.findIndex((m) => !m.end);
  return (
    <section className="ub-card dark ub-theft">
      <h2>{s.h}</h2>
      <ol>
        {moves.map(({ h, p, go, end }, i) => (
          <li key={h} className={end ? "ok" : i === at ? "on" : ""}>
            <h3>{h}</h3>
            <p>{p}</p>
            {end || (i === at && go)}
          </li>
        ))}
      </ol>
      {error}
      {at < 0 && <p className="ub-strong">{s.end}</p>}
    </section>
  );
}
const Go = ({
  on,
  off,
  label,
  going,
  press,
}: {
  on: boolean;
  off: boolean;
  label: string;
  going: string;
  press: () => void;
}) => (
  <button className="ub-btn gold full" disabled={off} onClick={press}>
    {on ? (
      <>
        <i className="ub-spin" />
        {going}
      </>
    ) : (
      label
    )}
  </button>
);
/** What the network answered, with its proof. `no` when it was refused. */
const Said = ({ c, no, title, why, tx }: { c: Copy; no?: boolean; title: string; why: string; tx: string }) => (
  <div className={`ub-bills-said ${no ? "no" : "paid"}`} role="status">
    <b>{title}</b>
    <p>{why}</p>
    <span>
      <a href={lab.proofOf(tx)} target="_blank" rel="noreferrer">
        {c.proof}
      </a>
    </span>
  </div>
);
