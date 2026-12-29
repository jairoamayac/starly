import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import {
  Refused,
  decide,
  rulesOf,
  toHex,
  worstCase,
  type Holding,
  type Move,
  type TreasuryState,
} from "../../../agent/src/treasury/core";
import {
  addressOf,
  networkByDomain,
  networkOf,
  payeeKey,
  throwaway,
  walletBytes,
} from "../../../agent/src/treasury/crosschain";
import { decidePay, held } from "../../../agent/src/treasury/pay";
import { sameBill, type Bill } from "../../../agent/src/treasury/rules";
import { Activity, record } from "./Activity";
import { Pay, type NewPayee } from "./Pay";
import { Send, isHalfway, type Order } from "./Send";
import { Hop } from "./brand";
import { COPY, money, pct, planText, type Copy, type Lang } from "./copy";
import { signsIn } from "./account";
import {
  cross,
  demoStore,
  file,
  ownerOf,
  payer,
  shareLink,
  t as net,
  takeOver,
  type Demo,
  type Refusal,
  type Transfer,
  type Waiting,
} from "./session";
import { travel } from "../../../agent/src/treasury/trip";

export type Tab = "home" | "rules" | "send" | "activity";
type Rule = "cap" | "place" | "take" | "payee";
type Busy =
  | null
  | "agent"
  | "bring"
  | "back"
  | "pause"
  | "limit"
  | "keep"
  | "cash"
  | "place_set"
  | "send"
  | "pay"
  | "approve"
  | "payee_set"
  | "maxPayment"
  | "maxFee"
  | "minPrice"
  | Rule;
type Props = {
  lang: Lang;
  tab: Tab;
  id: string;
  fromLedger: number;
  refusals: Refusal[];
  transfers?: Transfer[];
  demo?: Demo;
  save?: (d: Demo) => void;
  onLeave?: () => void;
  onTab?: (t: Tab) => void;
  onOpen?: () => void;
};

export function Board({
  lang,
  tab,
  id,
  fromLedger,
  refusals,
  transfers = [],
  demo,
  save,
  onLeave,
  onTab,
  onOpen,
}: Props) {
  const c = COPY[lang];
  const usd = money(lang);
  const [s, setS] = useState<TreasuryState | null>(null);
  const [mine, setMine] = useState<number | null>(null);
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [down, setDown] = useState(false);
  const [error, setError] = useState<{ at: Busy; text: string; unsure?: boolean } | null>(null);
  const [last, setLast] = useState<{ code: string; pay?: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [way, setWay] = useState<"you" | "agent">("agent");
  const [now, setNow] = useState("");
  const [moving, setMoving] = useState("");
  const opened = useRef(Date.now()); // what was sent before this page opened may have arrived long ago
  const lock = useRef(false);
  // Several saves can happen inside one operation, so each starts from the newest copy.
  const latestDemo = useRef(demo);
  latestDemo.current = demo;
  // Another tab may have saved since: what is stored wins over what this tab remembers.
  const newest = useCallback(() => {
    const d = demoStore.get();
    return d?.id === id ? d : latestDemo.current!;
  }, [id]);
  // If another tab closed this treasury or opened a new one, saving here would erase the only keys to the new one.
  const mineNow = useCallback(() => demoStore.get()?.id === id, [id]);
  const patch = useCallback(
    (f: (d: Demo) => Partial<Demo>) => {
      if (!mineNow()) return;
      const now = newest(),
        d = { ...now, ...f(now) };
      latestDemo.current = d;
      save!(d);
    },
    [save, newest, mineNow],
  );
  const track = useCallback(
    (x: Transfer) =>
      patch((d) => ({
        transfers: [x, ...(d.transfers ?? []).filter((y) => y.id !== x.id)].sort((a, b) => b.at.localeCompare(a.at)),
      })),
    [patch],
  );
  const forget = useCallback(
    (id: string) => patch((d) => ({ transfers: (d.transfers ?? []).filter((x) => x.id !== id) })),
    [patch],
  );
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => setError(null), [tab]);

  const loadState = useCallback(async () => {
    try {
      const x = await net.state(id);
      if (alive.current) {
        setS(x);
        setDown(false);
      }
    } catch {
      if (alive.current) setDown(true);
    }
  }, [id]);
  const loadMoves = useCallback(
    () =>
      net.history(id, fromLedger).then(
        (m) => alive.current && setMoves(m),
        () => {},
      ),
    [id, fromLedger],
  );
  const ownerKey = demo && ownerOf(demo).publicKey();
  /** Whoever signs in can have the agent working in another browser: there is only one at a time. */
  const away = !!demo && !!s && Keypair.fromSecret(demo.agent).publicKey() !== s.agent;
  const loadMine = useCallback(async () => {
    if (ownerKey)
      await net.dollarsOf(ownerKey).then(
        (n) => alive.current && setMine(n),
        () => {},
      );
  }, [ownerKey]);

  useEffect(() => {
    loadState();
    loadMoves();
    loadMine();
    const timer = setInterval(() => {
      if (!document.hidden && !lock.current) {
        loadState();
        if (tab === "activity") loadMoves();
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [loadState, loadMoves, loadMine, tab]);

  /** One operation at a time, in all the tabs together: both keys sign in order. */
  async function run(kind: Busy, job: () => Promise<unknown>): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(kind);
    setError(null);
    let ok = true;
    try {
      if (demo && !mineNow()) throw new Error(c.elsewhere);
      if (!navigator.locks)
        await job(); // only missing on pages without https
      else
        await navigator.locks.request(`upbeat-${id}`, { ifAvailable: true }, (free) => {
          if (!free) throw new Error(c.otherTab);
          return job();
        });
    } catch (e) {
      ok = false;
      const text = e instanceof Refused ? (c.refused[e.code] ?? e.message) : (e as Error).message;
      // With a hash, it was sent and the answer never came: it may have gone through.
      const unsure = !!(e as { hash?: string }).hash;
      if (alive.current) setError({ at: kind, text: unsure ? c.unsure : text, unsure });
    } finally {
      await Promise.all([loadState(), loadMoves(), loadMine()]);
      lock.current = false;
      if (alive.current) setBusy(null);
    }
    return ok;
  }

  const owner = () => ownerOf(demo!);
  const agent = () => Keypair.fromSecret(demo!.agent);
  const start = () =>
    run("agent", async () => {
      const hold = held(s!, demo!.bills ?? []);
      if (s!.paused) await net.setPaused(owner(), id, false);
      let sent = false;
      // Up to a few moves in a row: bringing back and sending out are separate, checked steps.
      for (let i = 0; i < 3; i++) {
        const { plan } = await net.step(agent(), id, hold);
        if (plan.do === "wait") break;
        sent ||= plan.do === "allocate";
      }
      if (sent) setLast({ code: "ok" });
      patch(() => ({ started: true }));
    });
  const back = () =>
    run("back", async () => {
      // Pause first, or the agent would send it out again on its next review.
      if (!s!.paused) await net.setPaused(owner(), id, true);
      const now = await net.state(id);
      for (const v of now.venues) {
        const out = Math.min(v.value, v.rate?.available ?? v.value);
        if (out >= 0.0001) await net.ownerRecall(owner(), id, v.id, out, "Owner brings it back");
      }
      patch(() => ({ returned: true }));
    });
  const attempt = (rule: Rule) =>
    run(rule, async () => {
      const target = s!.venues.find((v) => v.allowed);
      const blocked = s!.venues.find((v) => !v.allowed);
      const stranger = networkOf("base");
      const a =
        rule === "payee"
          ? await payer.attemptPay(agent(), id, {
              domain: stranger.domain,
              wallet: toHex(walletBytes(stranger, throwaway(stranger))),
              amount: 5,
              reference: `TEST-${Date.now()}`,
            })
          : rule === "take"
            ? await net.attemptTake(agent(), id, 10)
            : rule === "cap"
              ? await net.attemptAllocate(agent(), id, target!.id, s!.left + 1)
              : await net.attemptAllocate(agent(), id, blocked!.id, 1);
      if (!a.refused) throw new Error(c.notDone);
      setLast({ code: a.code, pay: rule === "payee" });
      patch((d) => ({
        refusals: [{ rule: a.code, at: new Date().toISOString(), tx: a.hash }, ...d.refusals].slice(0, 20),
      }));
    });
  const setRules = (kind: "limit" | "keep" | "maxPayment" | "maxFee" | "minPrice", n: number) =>
    run(kind, () =>
      net.setPolicy(owner(), id, {
        ...rulesOf(s!),
        [kind === "limit" ? "cap" : kind === "keep" ? "minIdle" : kind]: n,
      }),
    );

  const approve = (p: NewPayee) =>
    run("approve", async () => {
      // Paying a Stellar account that does not accept this dollar would fail later: say it now.
      if (p.net === "stellar")
        await net.dollarsOf(p.to).catch(() => {
          throw new Error(c.pay.noAccount);
        });
      await payer.approve(owner(), id, networkOf(p.net), p.to, p.name);
    });
  /** A transfer that carries a bill, the agent's or the owner's. */
  const billOfTrip = (x: Transfer): Bill | null => {
    const to = networkOf(x.net),
      bill = x.agent ?? x.bill;
    return bill
      ? { domain: to.domain, wallet: toHex(walletBytes(to, x.to)), amount: x.amount, reference: bill.reference }
      : null;
  };
  const wasPaid = (b: Bill) =>
    transfers.some((x) => {
      const paid = billOfTrip(x);
      return !!paid && sameBill(paid, b);
    });
  const drop = (b: Bill) => patch((d) => ({ bills: (d.bills ?? []).filter((x) => !sameBill(x, b)) }));
  /** The bill is saved first, so a closed tab never loses it, and the contract never pays it twice. */
  const pay = (b: Bill) => {
    const mine = demo && newest().bills?.find((x) => x.sent && sameBill(x, b));
    return mine
      ? payMine(mine)
      : run("pay", async () => {
          const keep = (why?: string) =>
            patch((d) => ({ bills: [...(d.bills ?? []).filter((x) => !sameBill(x, b)), { ...b, why }] }));
          keep();
          setNow("");
          const home = networkByDomain(b.domain)!.id === "stellar";
          try {
            const r = await payer.settle(agent(), id, b, (p) => p.do === "recall" && setNow(planText(lang, p, usd)));
            if (!r.done) return keep(r.plan.reason);
            drop(b);
            if (r.plan.do !== "pay") throw new Error(c.refused.AlreadyPaid);
            setLast({ code: "ok", pay: true });
            const sentAt = r.sentAt ?? Date.now();
            track({
              id: r.hash!,
              at: new Date(sentAt).toISOString(),
              net: networkByDomain(b.domain)!.id,
              to: addressOf(b),
              amount: b.amount,
              fee: r.plan.fee,
              stage: home ? "arrived" : "sent",
              seconds: home ? Math.round((Date.now() - sentAt) / 1000) : undefined,
              outTx: r.hash!,
              tx: r.hash,
              agent: { name: r.plan.name, reference: b.reference },
            });
          } finally {
            setNow("");
          }
        });
  };

  const journey = async (o: Order, from?: Transfer) => {
    const to = networkOf(o.net);
    let fee = from?.fee ?? 0;
    const quote = async () => {
      fee = await cross.fee(to);
      if (o.amount <= fee) throw new Error(c.send.small(usd(fee)));
    };
    // To finish a trip, first we ask Stellar how far it got. Circle's fee only matters if it still has to leave.
    if (!from) await quote();
    setMoving(from?.id ?? "");
    await travel(
      from ?? null,
      {
        outcome: net.outcome,
        withdraw: (signed) => net.withdraw(owner(), id, owner().publicKey(), o.amount, signed),
        prepare: async () => {
          if (from) await quote();
          await cross.prepare(owner(), o.amount);
        },
        burn: (signed) => cross.burn(owner(), to, o.to, o.amount, fee, signed),
      },
      (x) => {
        setMoving(x.id);
        track({ net: o.net, to: o.to, amount: o.amount, bill: from?.bill, ...x, fee });
      },
      forget,
    );
  };
  const sendOut = (o: Order) => run("send", () => journey(o));
  const finish = (x: Transfer) =>
    run("send", async () => {
      const at = newest().transfers?.find((y) => y.id === x.id);
      if (at && isHalfway(at)) await journey(at, { ...at, resumed: true }); // otherwise another tab already finished it
    });
  /** A bill outside the agent's rules: the owner pays this one, and the rules stay as they are. */
  const payMine = (seen: Waiting) => {
    setWay("you");
    return run("send", async () => {
      const b = newest().bills?.find((x) => sameBill(x, seen));
      if (!b) return; // another tab already paid it or removed it
      const to = networkByDomain(b.domain)!,
        home = to.id === "stellar",
        order: Order = { net: to.id, to: addressOf(b), amount: b.amount };
      if (!home) {
        const fee = await cross.fee(to);
        if (b.amount <= fee) throw new Error(c.send.small(usd(fee)));
      }
      let { sent } = b,
        seconds: number | undefined,
        when = 0;
      // An earlier try may have gone through without us hearing about it: ask before paying again.
      if (!sent || (await net.outcome(sent.tx, sent.at)) === "never") {
        await payer.payAsOwner(owner(), id, b, (tx, at) => {
          sent = { tx, at };
          when = Date.now();
          patch((d) => ({ bills: (d.bills ?? []).map((x) => (sameBill(x, b) ? { ...x, sent } : x)) }));
        });
        seconds = Math.round((Date.now() - when) / 1000);
      }
      const { tx, at } = sent!;
      const x: Transfer = {
        ...order,
        id: tx,
        at: new Date(when || at).toISOString(),
        fee: 0,
        stage: home ? "arrived" : "out",
        outTx: tx,
        ...(home && { tx, seconds }),
        ...(b.sent && { resumed: true }),
        bill: { name: s!.payees.find((p) => payeeKey(p) === payeeKey(b))?.name ?? to.name, reference: b.reference },
      };
      // One save for both: the bill is either still waiting or already on its way, never both.
      patch((d) => ({ transfers: [x, ...(d.transfers ?? [])], bills: (d.bills ?? []).filter((y) => !sameBill(y, b)) }));
      if (!home) await journey(order, x);
    });
  };
  // The last trip of the owner, the one moving now, and every one that stopped: each with its button.
  const ownTrips = transfers.filter((x) => !x.agent).filter((x, i) => i === 0 || x.id === moving || isHalfway(x));
  const waiting = (demo?.transfers ?? [])
    .filter((x) => x.stage === "sent" || x.stage === "confirmed")
    .map((x) => x.id)
    .join();
  useEffect(() => {
    if (!waiting) return;
    let on = true;
    const look = () =>
      Promise.all(
        (latestDemo.current?.transfers ?? [])
          .filter((x) => waiting.includes(x.id))
          .map(async (x) => {
            const a = await cross.arrival(x.tx!).catch(() => null);
            if (!on || !a || a.state === x.stage) return;
            track({
              ...x,
              stage: a.state,
              landed: a.tx,
              seconds:
                a.state === "arrived" && !x.resumed && Date.parse(x.at) >= opened.current
                  ? Math.round((Date.now() - Date.parse(x.at)) / 1000)
                  : undefined,
            });
          }),
      );
    look();
    const timer = setInterval(look, 3000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [waiting, track]);

  // While the page is open the agent reviews once a minute, like the one in the terminal.
  const review = useRef(() => {});
  review.current = () => {
    if (!demo || !s || s.paused || away || document.hidden) return;
    // Bills first. The fee is asked again when it pays, so here it only has to be possible.
    const due = (demo.bills ?? []).find((b) => !b.sent && decidePay(s, b, 0).do !== "wait");
    if (due) pay(due);
    else if (demo.started && decide(s, held(s, demo.bills ?? [])).do !== "wait") start();
  };
  useEffect(() => {
    if (!demo) return;
    const timer = setInterval(() => review.current(), 60_000);
    return () => clearInterval(timer);
  }, [!!demo]);

  if (!s)
    return (
      <main className="ub-loading" aria-live="polite">
        <Hop />
        {down ? c.offline : c.loading}
      </main>
    );

  const plan = decide(s, held(s, demo?.bills ?? [])),
    bye = demo && signsIn(demo.owner) ? c.signin : c;
  const working = s.total - s.idle >= 0.005 ? s.total - s.idle : 0; // ignore dust
  const err = (...at: Busy[]) =>
    error &&
    at.includes(error.at) && (
      <p className="ub-err" role="alert">
        {!error.unsure && `${c.notDone}. `}
        {error.text}
      </p>
    );
  const attempts = (
    <div className="ub-tries">
      {(["take", "payee", "cap", "place"] as const)
        .filter((k) => k === "take" || (k === "payee" ? s.pays : s.venues.some((v) => v.allowed === (k === "cap"))))
        .map((k) => (
          <button key={k} disabled={!!busy} onClick={() => attempt(k)}>
            {busy === k ? (
              <>
                <i className="ub-spin" />
                {c.sending}
              </>
            ) : (
              c.tries[k]
            )}
          </button>
        ))}
    </div>
  );
  const latest = refusals[0];
  const checked = last && (
    <Checks
      c={c}
      code={last.code}
      pay={last.pay}
      proof={last.code !== "ok" && latest ? net.link(latest.tx) : undefined}
    />
  );

  return (
    <main className="ub-stack">
      {onOpen && (
        <div className="ub-note">
          <span>{c.example}</span>
          <button className="ub-btn gold" onClick={onOpen}>
            {c.own}
          </button>
        </div>
      )}
      {down && (
        <div className="ub-note" role="status">
          {c.offline}
        </div>
      )}
      {away && (
        <div className="ub-note">
          <span>{c.signin.moved}</span>
          <button
            className="ub-btn gold"
            disabled={!!busy}
            onClick={() =>
              run("bring", async () => {
                const agent = await takeOver(demo!);
                patch(() => ({ agent }));
              })
            }
          >
            {busy === "bring" ? c.signin.bringing : c.signin.bring}
          </button>
          {err("bring")}
        </div>
      )}

      {tab === "home" && (
        <>
          <section className="ub-balance">
            <div className="ub-between">
              <span>{c.balance}</span>
              <em>{c.net}</em>
            </div>
            <strong>{usd(s.total)}</strong>
            <p>
              <b>+{usd(Math.max(0, s.earned), 6)}</b> {c.earned}
            </p>
            <div className="ub-share" aria-hidden>
              <i style={{ width: `${s.total > 0 ? (working / s.total) * 100 : 0}%` }} />
            </div>
            <dl>
              <div>
                <dt>{c.working}</dt>
                <dd>{usd(working)}</dd>
              </div>
              <div>
                <dt>{c.ready}</dt>
                <dd>{usd(s.idle)}</dd>
              </div>
            </dl>
          </section>

          <div className={demo ? "ub-cols" : "ub-stack"}>
            {demo && (
              <div className="ub-stack">
                <Guide
                  c={c}
                  demo={demo}
                  started={demo.started || working > 0.01}
                  busy={busy}
                  attempts={attempts}
                  canStart={plan.do !== "wait" || s.paused}
                  canReturn={working >= 0.01}
                  onStart={start}
                  onBack={back}
                  error={err("agent", "back", "cap", "place", "take", "payee")}
                  next={
                    <button className="ub-btn ink" onClick={() => onTab!("send")}>
                      {c.next}
                    </button>
                  }
                />
                <Cash
                  c={c}
                  usd={usd}
                  ready={s.idle}
                  mine={mine}
                  busy={busy}
                  error={err("cash")}
                  onMove={(way, n) =>
                    run("cash", () =>
                      way === "out" ? net.withdraw(owner(), id, owner().publicKey(), n) : net.deposit(owner(), id, n),
                    )
                  }
                />
              </div>
            )}
            <div className="ub-stack">
              {s.pays && <Worst c={c} usd={usd} s={s} />}
              {checked}
              <section className="ub-card lilac">
                <div className="ub-between">
                  <h2>{c.agent}</h2>
                  {demo && (
                    <button
                      className="ub-btn small"
                      disabled={!!busy}
                      onClick={() => run("pause", () => net.setPaused(owner(), id, !s.paused))}
                    >
                      {busy === "pause" ? c.saving : s.paused ? c.resume : c.pause}
                    </button>
                  )}
                </div>
                <p className="ub-plan">{s.paused ? c.paused : planText(lang, plan, usd)}</p>
                {demo && !s.paused && <p className="ub-muted">{demo.started ? c.auto : c.notStarted}</p>}
                {err("pause")}
                {demo?.returned &&
                  demo.refusals.length > 0 &&
                  !s.paused &&
                  (plan.do !== "wait" || busy === "agent") && (
                    <button className="ub-btn ink" disabled={!!busy} onClick={start}>
                      {busy === "agent" ? (
                        <>
                          <i className="ub-spin" />
                          {c.startBusy}
                        </>
                      ) : (
                        c.start
                      )}
                    </button>
                  )}
                {demo?.returned && demo.refusals.length > 0 && (busy === "back" || working >= 0.01) && (
                  <button className="ub-btn" disabled={!!busy} onClick={back}>
                    {busy === "back" ? (
                      <>
                        <i className="ub-spin" />
                        {c.bringBusy}
                      </>
                    ) : (
                      c.bring
                    )}
                  </button>
                )}
              </section>
            </div>
          </div>
        </>
      )}

      {tab === "rules" && (
        <>
          <div className="ub-head">
            <h1>{c.rules}</h1>
            {demo && <p className="ub-muted">{c.rulesLead}</p>}
          </div>
          {s.pays && <Worst c={c} usd={usd} s={s} />}
          <div className="ub-cols">
            <section className="ub-card gold">
              <Limit
                key={`l${s.cap}`}
                c={c}
                label={c.limit}
                value={s.cap}
                usd={usd}
                saving={busy === "limit"}
                disabled={!!busy}
                onSave={demo && ((n) => setRules("limit", n))}
              />
              <div
                className="ub-share"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={s.cap}
                aria-valuenow={s.used}
                aria-label={c.limit}
              >
                <i style={{ width: `${s.cap ? Math.min(100, (s.used / s.cap) * 100) : 100}%` }} />
              </div>
              <p>
                {c.used(usd(s.used, 0), usd(s.cap, 0))}
                {s.used > 0 && `. ${c.resets(resets(s.periodEndsAt))}.`}
              </p>
              {err("limit")}
            </section>
            <section className="ub-card">
              <Limit
                key={`k${s.minIdle}`}
                c={c}
                label={c.keep}
                value={s.minIdle}
                usd={usd}
                saving={busy === "keep"}
                disabled={!!busy}
                onSave={demo && ((n) => setRules("keep", n))}
              />
              <p className="ub-muted">{c.keepNote}</p>
              {err("keep")}
            </section>
          </div>
          {s.pays && (
            <div className="ub-three">
              {(
                [
                  ["maxPayment", c.pay.each, c.pay.eachNote],
                  ["maxFee", c.pay.feeLimit, c.pay.feeNote],
                  ["minPrice", c.pay.floor, s.price ? c.pay.floorNow(usd(s.price.usd, 4)) : c.pay.floorNone],
                ] as const
              ).map(([k, label, text]) => (
                <section key={k} className="ub-card">
                  <Limit
                    key={`${k}${s[k]}`}
                    c={c}
                    label={label}
                    value={s[k]}
                    d={k === "maxPayment" ? 0 : 2}
                    usd={usd}
                    saving={busy === k}
                    disabled={!!busy}
                    onSave={demo && ((n) => setRules(k, n))}
                  />
                  <p className="ub-muted">{text}</p>
                  {err(k)}
                </section>
              ))}
            </div>
          )}
          <section className="ub-card">
            <h2>{c.places}</h2>
            <ul className="ub-places">
              {s.venues.map((v) => (
                <Place
                  key={v.id}
                  c={c}
                  lang={lang}
                  v={v}
                  usd={usd}
                  busy={busy}
                  onSet={demo && ((on) => run("place_set", () => net.setVenue(owner(), id, v, on)))}
                />
              ))}
            </ul>
            {err("place_set")}
            <p className="ub-muted">{c.ratesNote}</p>
          </section>
          {demo && (
            <div className="ub-cols">
              <section className="ub-card">
                <h2>{c.test}</h2>
                <p className="ub-muted">{c.testLead}</p>
                {attempts}
                {err("cap", "place", "take", "payee")}
              </section>
              {checked}
            </div>
          )}
        </>
      )}

      {tab === "send" && demo && (
        <>
          <div className="ub-head">
            <div>
              <h1>{way === "agent" && s.pays ? c.pay.title : c.send.title}</h1>
              <p className="ub-muted">{way === "agent" && s.pays ? c.pay.lead : c.send.lead}</p>
            </div>
            {s.pays && (
              <div className="ub-seg">
                {(["agent", "you"] as const).map((w) => (
                  <button
                    key={w}
                    aria-pressed={way === w}
                    onClick={() => {
                      setWay(w);
                      setError(null);
                    }}
                  >
                    {c.pay.ways[w]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {way === "agent" && s.pays ? (
            <Pay
              c={c}
              lang={lang}
              usd={usd}
              s={s}
              busy={!!busy}
              working={busy === "pay" || busy === "approve" || busy === "payee_set" || busy === "payee" ? busy : null}
              now={now}
              bills={demo.bills ?? []}
              last={transfers.find((x) => x.agent)}
              paid={transfers.filter((x) => x.agent).length}
              error={err("pay", "approve", "payee_set", "payee")}
              refusal={last?.pay && last.code !== "ok" && checked}
              wasPaid={wasPaid}
              onApprove={approve}
              onSet={(p, on) => run("payee_set", () => payer.setPayee(owner(), id, p, on))}
              onPay={pay}
              onMine={payMine}
              onDrop={drop}
              onTry={() => attempt("payee")}
            />
          ) : (
            <Send
              c={c}
              usd={usd}
              ready={s.idle}
              busy={!!busy}
              working={busy === "send"}
              trips={ownTrips}
              moving={moving}
              error={err("send")}
              onSend={sendOut}
              onRetry={finish}
            />
          )}
        </>
      )}

      {tab === "activity" && (
        <>
          <Activity
            c={c}
            lang={lang}
            s={s}
            id={id}
            moves={moves ?? []}
            loading={moves === null}
            items={record(c, lang, s, moves ?? [], refusals, transfers)}
            share={<Share c={c} url={shareLink(id, fromLedger)} />}
            onFinish={
              demo &&
              (() => {
                setWay("you");
                onTab?.("send");
              })
            }
          />
          {onLeave &&
            (leaving ? (
              <div className="ub-note">
                <span>{bye.leaveAsk}</span>
                <div className="ub-row">
                  <button className="ub-btn" onClick={onLeave}>
                    {bye.yes}
                  </button>
                  <button className="ub-btn gold" onClick={() => setLeaving(false)}>
                    {bye.no}
                  </button>
                </div>
              </div>
            ) : (
              <button className="ub-link" onClick={() => setLeaving(true)}>
                {bye.leave}
              </button>
            ))}
        </>
      )}
    </main>
  );
}

const resets = (end: number) => {
  const h = Math.max(0, end - Date.now()) / 3_600_000;
  return h >= 1 ? `${Math.ceil(h)} h` : `${Math.max(1, Math.ceil(h * 60))} min`;
};
function Guide({
  c,
  demo,
  started,
  busy,
  attempts,
  canStart,
  canReturn,
  onStart,
  onBack,
  next,
  error,
}: {
  c: Copy;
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
  const ok = [started, demo.refusals.length > 0, !!demo.returned];
  const now = ok.indexOf(false);
  if (now === -1)
    return (
      <section className="ub-card lilac ub-finish">
        <img src={file("art/beat.webp")} alt="" width="720" height="720" />
        <h2>{c.guideDone}</h2>
        <p>{c.guideDoneLead}</p>
        {error}
        {next}
      </section>
    );
  const steps = [
    ["work", c.g1, c.g1b],
    ["stop", c.g2, c.g2b],
    ["back", c.g3, c.g3b],
  ];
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
          <li key={img} className={ok[i] ? "ok" : i === now ? "on" : ""} aria-current={i === now ? "step" : undefined}>
            <img src={file(`art/${img}.webp`)} alt="" width="720" height="720" />
            <div>
              <small>{c.stepN(i + 1)}</small>
              <b>{h}</b>
              {i === now && <p>{p}</p>}
            </div>
            {ok[i] && <span aria-hidden>✓</span>}
          </li>
        ))}
      </ol>
      {now === 1 ? (
        attempts
      ) : (
        <button
          className="ub-btn gold full"
          disabled={!!busy || (now === 0 ? !canStart : !canReturn)}
          onClick={now === 0 ? onStart : onBack}
        >
          {busy === "agent" || busy === "back" ? (
            <>
              <i className="ub-spin" />
              {busy === "agent" ? c.startBusy : c.bringBusy}
            </>
          ) : now === 0 ? (
            c.start
          ) : (
            c.bring
          )}
        </button>
      )}
      {error}
    </section>
  );
}

/** The contract's checks, in its own order, up to the one that stopped the order. */
function Checks({ c, code, pay, proof }: { c: Copy; code: string; pay?: boolean; proof?: string }) {
  const order = [
    ["Paused", c.checks.paused],
    ...(pay
      ? [
          ["PayeeNotApproved", c.checks.payee],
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
function Worst({ c, usd, s }: { c: Copy; usd: (n: number) => string; s: TreasuryState }) {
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
      <p className="ub-muted">{s.paused ? l.paused : l.note}</p>
    </section>
  );
}

function Limit({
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
    const n = Number(text);
    if (text!.trim() === "" || !(n >= 0 && n <= 1_000_000)) return setBad(true);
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
            <button className="ub-btn small" disabled={disabled} onClick={() => setText(String(value))}>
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

function Place({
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
        <p>{c.risk[v.id] ?? ""}</p>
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

function Cash({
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
    const n = Number(text);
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

function Share({ c, url }: { c: Copy; url: string }) {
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
    <button className={"ub-btn"} onClick={copy}>
      {state === "ok" ? `✓ ${c.copied}` : c.share}
    </button>
  );
}
