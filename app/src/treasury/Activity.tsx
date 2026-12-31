/** The record: what moved, who signed it, why, and the proof of each thing. */
import { useState, type ReactNode } from "react";
import { DESK } from "../../../agent/src/treasury/bill";
import { addressOf, networkByDomain, networkOf } from "../../../agent/src/treasury/crosschain";
import type { Move, TreasuryState } from "../../../agent/src/treasury/core";
import { dayOf, hour, money, reasonIn, short, type Copy, type Lang } from "./copy";
import { isHalfway } from "./Send";
import { file, t as net, type Refusal, type Transfer } from "./session";

type Kind = "agent" | "owner" | "refused" | "sent";
type Item = {
  by: "agent" | "owner" | "anyone";
  key: string;
  at: string;
  kind: Kind;
  icon: string;
  tone: string;
  title: string;
  amount?: number;
  sign?: "+" | "−";
  why?: string;
  where?: string;
  state?: string;
  halfway?: boolean;
  ok: boolean;
  tx: string;
  landed?: { href: string; name: string };
  to?: string;
  fee?: number;
};
const ICON: Record<string, string> = { deposited: "+", withdrawn: "−", allocated: "↗", recalled: "↙", collected: "+" };

export function record(
  c: Copy,
  lang: Lang,
  s: TreasuryState,
  moves: Move[],
  refusals: Refusal[],
  transfers: Transfer[],
): Item[] {
  const usd = money(lang),
    a = c.activity;
  const name = (v?: string) => s.venues.find((x) => x.id === v)?.name ?? v ?? "";
  // A trip to another network already tells the story of its withdrawal.
  const trips = new Set(transfers.map((x) => x.outTx));
  const net_ = (d?: number) => networkByDomain(d ?? 0)?.name ?? "";
  // The lock of signed bills is a contract that takes the agent's place. Any other change is told as it is.
  const hands = moves.filter((m) => m.kind === "agent_set"),
    isLock = (m?: Move) => !!m?.agent?.startsWith("C") && (m !== hands[0] || m.agent === s.gate),
    handOver = (m: Move) =>
      c.moves[isLock(m) ? "lockOn" : isLock(hands[hands.indexOf(m) + 1]) ? "lockOff" : "agent_set"];
  return [
    ...moves
      .filter((m) => !((m.kind === "withdrawn" || m.kind === "paid") && trips.has(m.tx)))
      .map((m, i): Item => {
        const byAgent = m.kind === "allocated" || (m.kind === "recalled" && m.reason !== "Owner brings it back");
        const place = name(m.venue),
          desk = m.venue === DESK && s.desk ? c.lock.desk : undefined;
        if (m.kind === "paid")
          return {
            key: `${m.tx}-${i}`,
            at: m.at,
            tx: m.tx,
            ok: true,
            by: "agent",
            kind: "sent",
            icon: "→",
            tone: "sent",
            title: a.sentTo(net_(m.domain)),
            amount: m.amount,
            sign: "−",
            why: reasonIn(lang, m.reason ?? ""),
            to: addressOf({ domain: m.domain!, wallet: m.wallet! }),
            fee: m.maxFee,
          };
        return {
          key: `${m.tx}-${i}`,
          at: m.at,
          tx: m.tx,
          ok: true,
          by: m.kind === "collected" || (m.from && m.from !== s.owner) ? "anyone" : byAgent ? "agent" : "owner",
          kind: byAgent ? "agent" : "owner",
          icon: ICON[m.kind] ?? "•",
          tone: m.kind,
          amount: m.amount,
          sign: m.kind === "deposited" || m.kind === "collected" ? "+" : m.kind === "withdrawn" ? "−" : undefined,
          where: desk ? undefined : place || undefined,
          title:
            m.kind === "paused_set"
              ? m.paused
                ? c.pausedOn
                : c.pausedOff
              : m.kind === "payee_set"
                ? `${m.allowed ? c.pay.approved : c.pay.switchedOff}: ${m.name}, ${net_(m.domain)}`
                : desk && (m.kind === "venue_set" || m.kind === "allocated" || m.kind === "recalled")
                  ? desk[m.kind === "venue_set" ? (m.allowed ? "on" : "off") : m.kind]
                  : m.kind === "venue_set"
                    ? `${m.allowed ? c.venueOn : c.venueOff}: ${place}`
                    : m.kind === "allocated" || m.kind === "recalled"
                      ? `${c.moves[m.kind]} ${place}`
                      : m.kind === "agent_set"
                        ? handOver(m)
                        : (c.moves[m.kind] ?? m.kind),
          why:
            m.kind === "policy_set"
              ? c.ruleChange(usd(m.cap ?? 0, 0), usd(m.minIdle ?? 0, 0))
              : m.reason
                ? reasonIn(lang, m.reason)
                : undefined,
        };
      }),
    ...refusals.map((r): Item => ({
      by: "agent",
      key: r.tx,
      at: r.at,
      tx: r.tx,
      ok: false,
      kind: "refused",
      icon: "✕",
      tone: "no",
      title: c.refused[r.rule] ?? r.rule,
      why: a.refusedWhy,
    })),
    ...transfers.map((x): Item => {
      const n = networkOf(x.net);
      return {
        by: x.agent ? "agent" : "owner",
        why: x.agent && reasonIn(lang, `Bill ${x.agent.reference} from ${x.agent.name}`),
        key: x.id,
        at: x.at,
        tx: x.tx ?? x.outTx,
        ok: x.stage !== "failed",
        kind: "sent",
        icon: "→",
        tone: "sent",
        title: a.sentTo(n.name),
        amount: x.amount,
        sign: "−",
        state: x.stage,
        halfway: isHalfway(x),
        to: x.to,
        fee: x.fee,
        landed: x.landed ? { href: n.tx(x.landed), name: n.name } : undefined,
      };
    }),
  ].sort((x, y) => y.at.localeCompare(x.at));
}

/** A payment by the agent is both the agent's and money sent out. */
const fits = (k: "all" | Kind, x: Item) =>
  k === "all" || (k === "agent" ? x.by === "agent" && x.ok : k === "owner" ? x.by === "owner" : x.kind === k);

/**
 * What went in and out. The network forgets the record after a week, so once part of it is gone
 * the sums would be false: then we show what the contract remembers, what went in minus what left.
 */
export function totals(moves: Move[], principal: number, whole: boolean) {
  const sum = (...kinds: Move["kind"][]) =>
    moves.filter((m) => kinds.includes(m.kind)).reduce((n, m) => n + (m.amount ?? 0), 0);
  return { put: whole ? sum("deposited", "collected") : principal, taken: sum("withdrawn", "paid") };
}

export function Activity({
  c,
  lang,
  s,
  items,
  moves,
  whole,
  loading,
  id,
  share,
  onFinish,
}: {
  c: Copy;
  lang: Lang;
  s: TreasuryState;
  items: Item[];
  moves: Move[];
  /** Whether `moves` goes back to the first day. */
  whole: boolean;
  loading: boolean;
  id: string;
  share: ReactNode;
  onFinish?: () => void;
}) {
  const usd = money(lang),
    a = c.activity;
  const [only, setOnly] = useState<"all" | Kind>("all");
  const count = (k: "all" | Kind) => items.filter((x) => fits(k, x)).length;
  const { put, taken } = totals(moves, s.principal, whole);
  const shown = items.filter((x) => fits(only, x));
  const days = [...new Set(shown.map((x) => dayOf(lang, x.at)))];
  const signer = (x: Item) => ({ agent: a.agent, owner: a.owner, anyone: a.anyone })[x.by];

  const statement = () => {
    const rows = [...items]
      .reverse()
      .map((x) => [
        x.at,
        x.title,
        signer(x),
        x.to ?? x.where ?? "",
        x.amount === undefined ? "" : x.amount.toFixed(7),
        x.why ?? "",
        x.state ? a.state[x.state] : x.ok ? c.done : c.no_,
        net.link(x.tx),
        x.landed?.href ?? "",
      ]);
    // The agent writes the reasons: a leading = + - @ must not run as a spreadsheet formula.
    const cell = (v: string) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    download("\uFEFF" + [c.csv, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"));
  };

  return (
    <>
      <div className="ub-head">
        <div>
          <h1>{a.title}</h1>
          <p className="ub-muted">{a.lead}</p>
        </div>
        <div className="ub-row">
          <button className="ub-btn gold" disabled={!items.length} onClick={statement}>
            {c.statement}
          </button>
          {share}
        </div>
      </div>
      <dl className="ub-figures">
        <div>
          <dt>{whole ? a.put : a.net}</dt>
          <dd>{usd(put)}</dd>
        </div>
        <div>
          <dt>{whole ? a.taken : a.takenWeek}</dt>
          <dd>{usd(taken)}</dd>
        </div>
        <div className="gold">
          <dt>{a.earned}</dt>
          <dd>+{usd(Math.max(0, s.earned), 4)}</dd>
        </div>
        <div className="lilac">
          <dt>{a.stopped}</dt>
          <dd>{count("refused")}</dd>
        </div>
      </dl>
      {!whole && <p className="ub-muted">{a.week}</p>}
      <div className="ub-filters" role="group" aria-label={a.title}>
        {(["all", "agent", "owner", "sent", "refused"] as const).map((k) => (
          <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>
            {a.filters[k]}
            <i>{count(k)}</i>
          </button>
        ))}
      </div>
      {loading ? (
        <section className="ub-card">
          <p className="ub-muted">{c.loading}</p>
        </section>
      ) : !shown.length ? (
        <section className="ub-card ub-none">
          <img src={file("art/sleep.webp")} alt="" width="720" height="720" />
          <p>{items.length ? a.none : c.empty}</p>
        </section>
      ) : (
        days.map((d) => (
          <section key={d} className="ub-card ub-day">
            <h2>{d}</h2>
            <ul className="ub-log">
              {shown
                .filter((x) => dayOf(lang, x.at) === d)
                .map((x) => (
                  <li key={x.key}>
                    <details>
                      <summary>
                        <i className={x.tone} aria-hidden>
                          {x.icon}
                        </i>
                        <div>
                          <b>{x.title}</b>
                          <p>{x.why ?? (x.state ? a.state[x.state] : signer(x))}</p>
                        </div>
                        <span>
                          {x.amount !== undefined && (
                            <b>
                              {x.sign}
                              {usd(x.amount)}
                            </b>
                          )}
                          <time dateTime={x.at}>{hour(lang, x.at)}</time>
                        </span>
                        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden>
                          <path d="M5 8l5 5 5-5" />
                        </svg>
                      </summary>
                      <dl>
                        <div>
                          <dt>{a.who}</dt>
                          <dd>{signer(x)}</dd>
                        </div>
                        {x.why && (
                          <div>
                            <dt>{a.why}</dt>
                            <dd>{x.why}</dd>
                          </div>
                        )}
                        {x.where && (
                          <div>
                            <dt>{a.place}</dt>
                            <dd>{x.where}</dd>
                          </div>
                        )}
                        {x.to && (
                          <div>
                            <dt>{a.recipient}</dt>
                            <dd className="mono">{x.to}</dd>
                          </div>
                        )}
                        {x.fee !== undefined && (
                          <div>
                            <dt>{a.fee}</dt>
                            <dd>{usd(x.fee)}</dd>
                          </div>
                        )}
                        <div>
                          <dt>{a.id}</dt>
                          <dd className="mono">{short(x.tx)}</dd>
                        </div>
                      </dl>
                      {x.halfway && onFinish && (
                        <button className="ub-btn small gold" onClick={onFinish}>
                          {c.send.retry}
                        </button>
                      )}
                      <p className="ub-proofs">
                        <a href={net.link(x.tx)} target="_blank" rel="noreferrer">
                          {x.to ? c.send.seeOut : c.proof}
                        </a>
                        {x.landed && (
                          <a href={x.landed.href} target="_blank" rel="noreferrer">
                            {c.send.seeIn(x.landed.name)}
                          </a>
                        )}
                      </p>
                    </details>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
      <p className="ub-muted ub-center">
        {c.older}{" "}
        <a href={`${net.cfg.explorer}/contract/${id}`} target="_blank" rel="noreferrer">
          {c.ledger}
        </a>
      </p>
    </>
  );
}

function download(csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `starly-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
