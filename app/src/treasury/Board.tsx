/** A treasury's screen, in four tabs. What it knows and does is in useBoard.ts. */
import { useState } from "react";
import { decide, twoToMove } from "../../../agent/src/treasury/core";
import { networkOf } from "../../../agent/src/treasury/crosschain";
import { held } from "../../../agent/src/treasury/pay";
import { signsIn } from "./account";
import { Activity, record } from "./Activity";
import { Hop } from "./brand";
import { Signed } from "../bills/Signed";
import { PEOPLE } from "../people/copy";
import { Stolen, Two, Waiting } from "../people/Two";
import { Cash, Checks, Guide, Limit, Lock, Place, Share, Worst, resets } from "./Cards";
import { planText, reasonIn } from "./copy";
import { Pay } from "./Pay";
import { Send } from "./Send";
import { shareLink, t as net } from "./session";
import { useBoard, type Busy, type Props } from "./useBoard";

export function Board(props: Props) {
  const {
    lang,
    tab,
    id,
    fromLedger,
    refusals,
    transfers = [],
    demo,
    onLeave,
    onTab,
    onOpen,
    incoming,
    onTaken,
  } = props;
  const b = useBoard(props);
  const {
    c,
    usd,
    s,
    people,
    half,
    mine,
    moves,
    whole,
    busy,
    down,
    away,
    last,
    way,
    setWay,
    now,
    moving,
    ownTrips,
    error,
  } = b;
  const [leaving, setLeaving] = useState(false);

  if (!s)
    return (
      <main className="ub-loading" aria-live="polite">
        <Hop />
        {down ? c.offline : c.loading}
      </main>
    );

  const payee = s.payees.find((p) => p.allowed && p.domain === networkOf("base").domain),
    waits = demo?.bills?.find((x) => x.why)?.why;
  const plan = decide(s, held(s, demo?.bills ?? [])),
    bye = demo && signsIn(demo.owner) ? c.signin : c;
  const two = !!people && people.needs > 1,
    safe = !!people && twoToMove(people);
  const working = s.total - s.idle >= 0.005 ? s.total - s.idle : 0; // ignore dust
  // What is still free to work, what `decide` keeps of each day's limit for bills, and what is left of it to invest.
  const rest = s.idle - s.minIdle,
    kept = s.payees.some((p) => p.allowed) ? Math.min(s.maxPayment, s.cap / 2) : 0,
    aDay = s.cap - kept;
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
          <button key={k} disabled={!!busy} onClick={() => b.attempt(k)}>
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
          <button className="ub-btn gold" disabled={!!busy} onClick={b.bringAgent}>
            {busy === "bring" ? c.signin.bringing : c.signin.bring}
          </button>
          {err("bring")}
        </div>
      )}

      {half && people && <Waiting lang={lang} half={half} people={people} onStop={b.stopWaiting} />}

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
                  usd={usd}
                  demo={demo}
                  started={demo.started || working > 0.01}
                  busy={busy}
                  attempts={attempts}
                  onOthers={() => onTab!("rules")}
                  slow={
                    // Not until the money that just went in shows: "0 is working" would be false.
                    !s.paused && working >= 0.01 && rest > working && aDay > 0
                      ? { now: working, kept, days: Math.ceil(rest / aDay) }
                      : undefined
                  }
                  canStart={plan.do !== "wait" || s.paused}
                  canPay={!!payee && !s.paused && !s.gate}
                  canReturn={working >= 0.01}
                  doing={b.now}
                  waits={waits && reasonIn(lang, waits)}
                  onStart={b.start}
                  onPay={() =>
                    b.pay({ domain: payee!.domain, wallet: payee!.wallet, amount: 20, reference: "INV-001" })
                  }
                  locked={!!s.gate}
                  onLock={() => b.lockBills(true)}
                  onFake={() => b.attempt("payee")}
                  onBack={b.back}
                  error={err("agent", "pay", "back", "cap", "place", "take", "payee", "lock")}
                  next={
                    <button className="ub-btn ink" onClick={() => onTab!(demo.faked ? "send" : "rules")}>
                      {demo.faked ? c.nextSend : c.next}
                    </button>
                  }
                />
                <Cash c={c} usd={usd} ready={s.idle} mine={mine} busy={busy} error={err("cash")} onMove={b.move} />
              </div>
            )}
            <div className="ub-stack">
              {s.pays && <Worst c={c} usd={usd} s={s} />}
              {checked}
              <section className="ub-card lilac">
                <div className="ub-between">
                  <h2>{c.agent}</h2>
                  {demo && (
                    <button className="ub-btn small" disabled={!!busy} onClick={b.pause}>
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
                    <button className="ub-btn ink" disabled={!!busy} onClick={b.start}>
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
                  <button className="ub-btn" disabled={!!busy} onClick={b.back}>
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
            {demo && <p className="ub-muted">{two ? PEOPLE[lang].lead : c.rulesLead}</p>}
          </div>
          {s.pays && (
            <div className="ub-cols even">
              <div className="ub-stack">
                <Worst c={c} usd={usd} s={s} />
                {people && <Stolen lang={lang} total={usd(safe ? 0 : s.total)} two={safe} />}
              </div>
              <div className="ub-stack">
                <Lock c={c} on={!!s.gate} busy={busy} onSet={demo && b.lockBills} />
                {err("lock")}
                {people && (
                  <Two
                    lang={lang}
                    owner={s.owner}
                    people={people}
                    busy={busy}
                    onAsk={demo && b.askForTwo}
                    onAdd={demo && b.addPerson}
                    onUndo={demo && b.askForOne}
                  />
                )}
                {err("people")}
              </div>
            </div>
          )}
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
                onSave={demo && ((n) => b.setRules("limit", n))}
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
                onSave={demo && ((n) => b.setRules("keep", n))}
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
                    onSave={demo && ((n) => b.setRules(k, n))}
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
                  onSet={demo && ((on) => b.setPlace(v, on))}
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
              <h1>{(way === "agent" || two) && s.pays ? c.pay.title : c.send.title}</h1>
              <p className="ub-muted">{(way === "agent" || two) && s.pays ? c.pay.lead : c.send.lead}</p>
            </div>
            {s.pays && !two && (
              <div className="ub-seg">
                {(["agent", "you"] as const).map((w) => (
                  <button
                    key={w}
                    aria-pressed={way === w}
                    onClick={() => {
                      setWay(w);
                      b.clearError();
                    }}
                  >
                    {c.pay.ways[w]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {way === "agent" && s.pays && s.paused && (
            <div className="ub-note">
              <span>{c.pausedPay}</span>
              <button className="ub-btn gold" disabled={!!busy} onClick={b.pause}>
                {busy === "pause" ? c.saving : c.resume}
              </button>
              {err("pause")}
            </div>
          )}
          {two && <p className="ub-muted">{PEOPLE[lang].alone}</p>}
          {s.pays && (way === "agent" || two) ? (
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
              wasPaid={b.wasPaid}
              onApprove={b.approve}
              onSet={b.setPayee}
              onPay={b.pay}
              onMine={b.payMine}
              canMine={(x) => !two || x.domain === networkOf("stellar").domain}
              onDrop={b.drop}
              onTry={() => b.attempt("payee")}
              onRules={() => onTab!("rules")}
              signed={
                <Signed
                  lang={lang}
                  s={s}
                  company={demo.company}
                  incoming={incoming}
                  busy={!!busy}
                  approving={busy === "approve"}
                  wasPaid={b.wasPaid}
                  onCompany={b.setCompany}
                  onApprove={b.approve}
                  onPay={b.pay}
                  onDone={() => onTaken?.()}
                  onLock={() => b.lockBills(true)}
                  locking={busy === "lock"}
                  error={err("lock")}
                  onRules={() => onTab!("rules")}
                />
              }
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
              onSend={b.sendOut}
              onRetry={b.finish}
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
            whole={whole}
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
