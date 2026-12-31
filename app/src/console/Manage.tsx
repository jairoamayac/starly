/** What a company looks after in a project: its state, its risk, where money may go and where it works. */
import { useState } from "react";
import { networkOf, validAddress } from "../../../agent/src/treasury/crosschain";
import { outlook } from "../../../agent/src/treasury/risk";
import { NETWORK_IDS, type NetworkId, type OwnerAction, type View } from "../../../agent/src/treasury/sdk";
import { pct, reasonIn } from "../treasury/copy";
import { cfg, noteOf } from "../treasury/store";
import { NetworkLogo } from "../treasury/networks";
import { typed } from "../treasury/amount";
import { Bars, Calls, fortnight } from "./Keys";
import { ask, home, rename, type Key, type Net, type Usage } from "./service";
import { Texture } from "./Texture";
import { By, Field, Head, ICONS, Icon, Part, Spin, Switch, Tile, toLimit, useJob, useRead, type Ctx } from "./ui";

export function Overview({ c, id, name, view, canMove, lang, usd, act, reload, refresh }: Ctx) {
  const o = c.home,
    job = useJob(),
    risk = view && outlook(view);
  const [keys, rekeyed] = useRead<Key[]>(`${home(id)}/keys`, 10_000),
    [used, reused] = useRead<Usage>(`${home(id)}/usage`, 10_000);
  const live = keys?.filter((k) => k.state !== "revoked") ?? [],
    days = fortnight(used),
    people = view?.recipients.filter((r) => r.allowed) ?? [];
  const path: [keyof typeof ICONS, string, string, boolean][] = [
    ["ai", o.path.app, o.path.appNote, true],
    ["keys", c.nav.keys, keys ? c.list.keys(live.filter((k) => k.state === "on" && !k.expired).length) : "…", true],
    [
      "contract",
      c.nav.contract,
      view ? (view.paused ? c.keys.state.paused : o.path.left(usd(view.limits.left))) : "…",
      !view?.paused,
    ],
    ["networks", c.nav.networks, view ? o.path.people(people.length) : "…", !view || people.length > 0],
  ];
  const [editing, setEditing] = useState<string | null>(null);
  const steps: [keyof typeof o.todo, boolean, string][] = [
    ["work", !!view && view.balance.working > 0.01, ""],
    ["person", !!view?.recipients.some((r) => r.allowed), "networks"],
    ["key", !!keys?.some((k) => k.state === "on"), "keys"],
    ["call", !!used?.calls.some((x) => x.key !== "console"), "try"],
  ];
  return (
    <>
      <section className="ub-deck">
        <Texture seed={id} />
        <div>
          <div>
            <h1>{name}</h1>
            <p>{o.lead}</p>
          </div>
          {canMove && editing === null && (
            <button className="ub-btn small" onClick={() => setEditing(name)}>
              {o.rename}
            </button>
          )}
        </div>
        <dl>
          <Tile
            k={o.total}
            v={view ? usd(view.balance.total) : undefined}
            note={view ? `${usd(view.balance.working)} ${o.working}` : ""}
          />
          <Tile
            k={o.yearly}
            v={risk ? usd(risk.yearly) : undefined}
            note={risk ? o.yearlyNote(pct(lang, risk.rate)) : ""}
          />
          <Tile k={o.stolen} v={risk ? usd(risk.stolenNow) : undefined} note={o.stolenNote} />
        </dl>
      </section>
      {editing !== null && (
        <form
          className="ub-card ub-inline"
          onSubmit={(e) => {
            e.preventDefault();
            job.run("name", async () => {
              await rename(id, editing);
              await refresh();
              setEditing(null);
            });
          }}
        >
          <Field label={c.list.name} value={editing} onChange={setEditing} maxLength={40} autoFocus />
          <div className="ub-row">
            <button className="ub-btn gold" disabled={!editing.trim()}>
              {c.save}
            </button>
            <button type="button" className="ub-btn" onClick={() => setEditing(null)}>
              {c.cancel}
            </button>
          </div>
          {job.fail("name")}
        </form>
      )}
      <Part h={o.path.h} lead={o.path.lead}>
        <ol className="ub-path">
          {path.map(([k, name, note, fine]) => (
            <li key={k} className={fine ? "" : "no"}>
              <a href={`#console/${k === "contract" ? "risk" : k}`}>
                <Icon d={ICONS[k]} />
                <b>{name}</b>
                <small>{note}</small>
              </a>
            </li>
          ))}
        </ol>
      </Part>
      <div className="ub-two">
        <Part h={c.nav.keys} side={<a href="#console/keys">{live.length ? o.all : canMove ? c.keys.new : o.all}</a>}>
          {!keys ? (
            <i className="ub-skel" />
          ) : !live.length ? (
            <p className="ub-muted">{o.noKeys}</p>
          ) : (
            <ul className="ub-quick">
              {live.slice(0, 5).map((k) => (
                <li key={k.id}>
                  <div>
                    <b>{k.name}</b>
                    <small>
                      {k.can.includes("pay")
                        ? `${usd(k.spentToday)}${k.daily === null ? "" : ` / ${usd(k.daily)}`} ${c.keys.spent}`
                        : c.keys.cannotPay}
                    </small>
                  </div>
                  <Switch
                    on={k.state === "on" && !k.expired}
                    label={k.name}
                    busy={job.busy === k.id}
                    disabled={!canMove || k.expired}
                    onChange={(on) =>
                      job.run(k.id, async () => {
                        await ask("PATCH", `${home(id)}/keys/${k.id}`, { state: on ? "on" : "paused" });
                        await rekeyed();
                      })
                    }
                  />
                  {k.can.includes("pay") && k.daily !== null && (
                    <div className="ub-meter">
                      <i>
                        <b style={{ width: `${k.daily ? Math.min(100, (k.spentToday / k.daily) * 100) : 100}%` }} />
                      </i>
                    </div>
                  )}
                  {job.fail(k.id)}
                </li>
              ))}
            </ul>
          )}
        </Part>
        <Part h={c.usage.chart} side={<a href="#console/usage">{o.all}</a>}>
          {used ? <Bars c={c} lang={lang} usd={usd} days={days} low /> : <i className="ub-skel" />}
        </Part>
      </div>
      <section className="ub-card">
        <div className="ub-between">
          <div>
            <h2>
              {o.agent} <By c={c} who="contract" />
            </h2>
            <p className="ub-muted">{view?.paused ? o.off : o.on}</p>
          </div>
          <Switch
            on={!!view && !view.paused}
            label={o.agent}
            busy={job.busy === "pause"}
            disabled={!canMove || !view}
            onChange={(on) => job.run("pause", () => act({ do: "pause", paused: !on }))}
          />
        </div>
        {view && (
          <Meter
            used={view.limits.used}
            of={view.limits.cap}
            left={`${o.left}: ${usd(view.limits.left)}`}
            right={`${usd(view.limits.used)} / ${usd(view.limits.cap)}`}
          />
        )}
        {job.fail("pause")}
      </section>
      {canMove && view && keys && used && steps.some(([, done]) => !done) && (
        <Part h={o.steps}>
          <ol className="ub-todo">
            {steps.map(([k, done, to]) => (
              <li key={k} className={done ? "ok" : ""}>
                <i aria-hidden />
                <span>{o.todo[k][0]}</span>
                {done ? (
                  <em>{o.done}</em>
                ) : to ? (
                  <a className="ub-btn small" href={`#console/${to}`}>
                    {o.todo[k][1]}
                  </a>
                ) : (
                  <button
                    className="ub-btn small"
                    disabled={!!job.busy}
                    onClick={() =>
                      job.run("work", async () => {
                        const r = await ask<{ do: string; reason: string }>("POST", `${home(id)}/review`, {});
                        await Promise.all([reload(), reused()]);
                        if (r.do === "wait") throw new Error(reasonIn(lang, r.reason));
                      })
                    }
                  >
                    <Spin on={job.busy === "work"} />
                    {o.todo[k][1]}
                  </button>
                )}
              </li>
            ))}
          </ol>
          {job.fail("work")}
        </Part>
      )}
      {!!used?.calls.length && (
        <Part h={o.recent} side={<a href="#console/usage">{o.all}</a>}>
          <Calls
            c={c}
            usd={usd}
            calls={used.calls.slice(0, 5)}
            name={(k) => (k === "console" ? c.usage.console : (keys?.find((x) => x.id === k)?.name ?? k))}
          />
        </Part>
      )}
    </>
  );
}
const Meter = ({ used, of, left, right }: { used: number; of: number; left: string; right: string }) => (
  <div className="ub-meter">
    <div className="ub-between">
      <span>{left}</span>
      <span>{right}</span>
    </div>
    <i>
      <b style={{ width: `${of ? Math.min(100, (used / of) * 100) : 100}%` }} />
    </i>
  </div>
);

type Limits = { cap: number; minIdle: number; maxPayment: number };
export function Risk({ c, view, usd, lang, canMove, act }: Ctx) {
  const r = c.risk,
    job = useJob(),
    [draft, setDraft] = useState<Limits | null>(null),
    [saved, setSaved] = useState(false);
  if (!view)
    return (
      <>
        <Head h={r.h} lead={r.lead} />
        <i className="ub-skel" />
      </>
    );
  const l: Omit<Limits, "maxPayment"> & { maxPayment?: number; minPrice?: number } = view.limits; // the first treasuries could not pay
  const total = Math.round(view.balance.total),
    now: Limits = { cap: l.cap, minIdle: l.minIdle, maxPayment: l.maxPayment ?? 0 };
  const next = draft ?? now,
    before = outlook(view),
    after = outlook(view, next);
  const changed = (Object.keys(now) as (keyof Limits)[]).filter((k) => next[k] !== now[k]);
  const share = (cap: number, minIdle: number, maxPayment: number): Limits => ({
    cap: Math.max(1, Math.round(total * cap)),
    minIdle: Math.round(total * minIdle),
    maxPayment: Math.max(1, Math.round(total * maxPayment)),
  });
  const presets = { careful: share(0.1, 0.5, 0.05), even: share(0.5, 0.2, 0.2), open: share(1, 0.05, 0.5) };
  const slide = (k: keyof Limits, label: string) => {
    const max = Math.max(total, now[k], 1);
    return (
      <label className="ub-range" key={k}>
        <span>
          {label}
          <b>{usd(next[k], 0)}</b>
        </span>
        <input
          type="range"
          min="0"
          max={max}
          step={max > 2000 ? 10 : 1}
          value={next[k]}
          onChange={(e) => {
            setSaved(false);
            setDraft({ ...next, [k]: +e.target.value });
          }}
        />
      </label>
    );
  };
  const row = (label: string, a: number, b: number, good: 1 | -1) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      <td>{usd(a)}</td>
      <td
        className={Math.abs(a - b) < 0.005 ? "" : `${b > a ? "up" : "down"} ${(b - a) * good > 0 ? "better" : "worse"}`}
      >
        {usd(b)}
      </td>
    </tr>
  );
  return (
    <>
      <Head h={r.h} lead={r.lead} />
      <div className="ub-try">
        <section className="ub-card">
          <h2>
            {r.adjust} <By c={c} who="contract" />
          </h2>
          <div className="ub-picks three" role="group" aria-label={r.start}>
            {(Object.keys(presets) as (keyof typeof presets)[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={JSON.stringify(presets[k]) === JSON.stringify(next)}
                onClick={() => {
                  setSaved(false);
                  setDraft(presets[k]);
                }}
              >
                <b>{r.presets[k]}</b>
              </button>
            ))}
          </div>
          {slide("cap", r.cap)}
          {slide("minIdle", r.keep)}
          {l.maxPayment !== undefined && slide("maxPayment", r.pay)}
          {canMove && (
            <button
              className="ub-btn gold full"
              disabled={!changed.length || !!job.busy}
              onClick={async () => {
                if (
                  await job.run("save", () =>
                    act({ do: "limits", limits: Object.fromEntries(changed.map((k) => [k, next[k]])) } as OwnerAction),
                  )
                ) {
                  setDraft(null);
                  setSaved(true);
                }
              }}
            >
              <Spin on={!!job.busy} />
              {r.sign}
            </button>
          )}
          {saved ? (
            <p className="ub-ok" role="status">
              {r.saved}
            </p>
          ) : (
            !changed.length && <p className="ub-muted">{r.same}</p>
          )}
          {job.fail("save")}
        </section>
        <section className="ub-card">
          <div className="ub-scroll">
            <table className="ub-compare" aria-live="polite">
              <thead>
                <tr>
                  <td />
                  <th scope="col">{r.now}</th>
                  <th scope="col">{r.then}</th>
                </tr>
              </thead>
              <tbody>
                {row(r.yearly, before.yearlyAtMost, after.yearlyAtMost, 1)}
                {row(r.stolen, before.stolenNow, after.stolenNow, -1)}
                {row(r.next, before.stolenNext, after.stolenNext, -1)}
                {row(r.strangers, 0, 0, -1)}
                {row(r.reach, before.withinReach, after.withinReach, 1)}
              </tbody>
            </table>
          </div>
          <p className="ub-muted">{r.note}</p>
        </section>
      </div>
      <Part h={r.places} side={<a href="#console/protocols">{c.nav.protocols}</a>}>
        <ul className="ub-holds">
          <Hold
            name={r.keep}
            amount={view.balance.ready}
            total={view.balance.total}
            usd={usd}
            share={(p) => `${pct(lang, p)} ${r.share}`}
          />
          {view.places
            .filter((p) => p.allowed || p.amount > 0.005)
            .map((p) => (
              <Hold
                key={p.id}
                name={p.name}
                amount={p.amount}
                total={view.balance.total}
                usd={usd}
                share={(s) => `${pct(lang, s)} ${r.share}`}
                more={[
                  `${r.rate}: ${p.yearlyRate === null ? r.unknown : pct(lang, p.yearlyRate)}`,
                  p.lentOut !== null && `${r.lent}: ${pct(lang, p.lentOut)}`,
                  p.available !== null && p.amount > 0.005 && `${r.back}: ${usd(Math.min(p.available, p.amount))}`,
                ]}
              />
            ))}
        </ul>
        {before.biggest && before.biggest.share > 1 && (
          <p>{r.big(before.biggest.name, pct(lang, before.biggest.share))}</p>
        )}
        {view.dollar && (
          <p>
            {r.price(usd(view.dollar.usd, 4))}. {!!l.minPrice && r.stops(usd(l.minPrice, 2))}
          </p>
        )}
      </Part>
    </>
  );
}
const Hold = ({
  name,
  amount,
  total,
  usd,
  share,
  more = [],
}: {
  name: string;
  amount: number;
  total: number;
  usd: Ctx["usd"];
  share: (p: number) => string;
  more?: (string | false)[];
}) => {
  const p = total ? (amount / total) * 100 : 0;
  return (
    <li>
      <div className="ub-between">
        <b>{name}</b>
        <span>
          {usd(amount)} · {share(p)}
        </span>
      </div>
      <i>
        <b style={{ width: `${p}%` }} />
      </i>
      {more.some(Boolean) && <small>{more.filter(Boolean).join(" · ")}</small>}
    </li>
  );
};

export function Networks(x: Ctx) {
  const { c, id, view, canMove } = x,
    n = c.networks;
  const [nets, reload, error] = useRead<Net[]>(`${home(id)}/networks`);
  return (
    <>
      <Head h={n.h} lead={n.lead} />
      {error && <p className="ub-err">{error}</p>}
      <ul className="ub-keys two">
        {NETWORK_IDS.map((k) => (
          <Network
            key={k}
            {...x}
            canMove={canMove && !!view}
            net={nets?.find((y) => y.network === k) ?? null}
            network={k}
            people={view?.recipients.filter((r) => r.network === k) ?? []}
            saved={reload}
          />
        ))}
      </ul>
    </>
  );
}
function Network({
  c,
  id,
  usd,
  canMove,
  act,
  net,
  network,
  people,
  saved,
}: Ctx & { net: Net | null; network: NetworkId; people: View["recipients"]; saved: () => Promise<void> }) {
  const n = c.networks,
    job = useJob(),
    info = networkOf(network),
    [open, setOpen] = useState(false);
  const [max, setMax] = useState<string | null>(null),
    [daily, setDaily] = useState<string | null>(null),
    [name, setName] = useState(""),
    [to, setTo] = useState("");
  const set = (at: string, body: object) =>
    job.run(at, async () => {
      await ask("PATCH", `${home(id)}/networks/${network}`, body);
      await saved();
    });
  const some = people.some((p) => p.allowed),
    shown = (v: string | null, now?: number | null) => v ?? (now == null ? "" : typed(now));
  return (
    <li className={`ub-card ub-spot ${net?.on === false ? "is-off" : ""}`}>
      <div className="ub-between">
        <div className="ub-spot-name">
          <NetworkLogo id={network} size={32} />
          <div>
            <h2>{info.name}</h2>
            <small>{network === "stellar" ? n.instant : n.viaCircle}</small>
          </div>
        </div>
        <Switch
          on={!!net?.on}
          label={`${n.on}: ${info.name}`}
          busy={job.busy === "on"}
          disabled={!canMove || !net}
          onChange={(on) => set("on", { on })}
        />
      </div>
      <p className="ub-muted">
        {net && !net.on
          ? n.off
          : people.length
            ? people
                .filter((p) => p.allowed)
                .map((p) => p.name)
                .join(", ") || n.nobody
            : n.nobody}
        {net && net.spentToday > 0 && ` · ${usd(net.spentToday)} ${n.spent}`}
      </p>
      {job.fail("on")}
      {canMove && (
        <button className="ub-btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {n.manage}
        </button>
      )}
      {open && (
        <div className="ub-spot-more">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set("limits", {
                maxPayment: toLimit(shown(max, net?.maxPayment)),
                daily: toLimit(shown(daily, net?.daily)),
              }).then((ok) => ok && (setMax(null), setDaily(null)));
            }}
          >
            <h3>
              {n.on} <By c={c} who="api" />
            </h3>
            <div className="ub-fields">
              <Field
                label={n.max}
                unit="$"
                inputMode="decimal"
                placeholder={n.none}
                value={shown(max, net?.maxPayment)}
                onChange={setMax}
              />
              <Field
                label={n.daily}
                unit="$"
                inputMode="decimal"
                placeholder={n.none}
                value={shown(daily, net?.daily)}
                onChange={setDaily}
              />
            </div>
            <button className="ub-btn small" disabled={(max ?? daily) === null || !!job.busy}>
              <Spin on={job.busy === "limits"} />
              {c.save}
            </button>
            {job.fail("limits")}
          </form>
          <div>
            <h3>
              {n.people} <By c={c} who="contract" />
            </h3>
            {people.length ? (
              <ul className="ub-people">
                {people.map((p) => (
                  <li key={p.to}>
                    <div>
                      <b>{p.name}</b>
                      <code>
                        {p.to.slice(0, 8)}…{p.to.slice(-6)}
                      </code>
                    </div>
                    <Switch
                      on={p.allowed}
                      label={p.name}
                      busy={job.busy === p.to}
                      disabled={!!job.busy}
                      onChange={(allowed) => job.run(p.to, () => act({ do: "allow", network, to: p.to, allowed }))}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ub-muted">{n.nobody}</p>
            )}
            {people.map((p) => (
              <span key={p.to}>{job.fail(p.to)}</span>
            ))}
            {people.length > 1 && (
              <>
                <button
                  className="ub-btn small"
                  disabled={!!job.busy}
                  onClick={() =>
                    job.run("all", () =>
                      act(
                        ...people
                          .filter((p) => p.allowed === some)
                          .map((p): OwnerAction => ({ do: "allow", network, to: p.to, allowed: !some })),
                      ),
                    )
                  }
                >
                  <Spin on={job.busy === "all"} />
                  {some ? n.offAll : n.onAll}
                </button>
                {job.fail("all")}
              </>
            )}
            {people.length > 0 && <p className="ub-muted">{n.offWhy}</p>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              job.run("add", async () => {
                if (!validAddress(info, to)) throw new Error(n.badAddress);
                await act({ do: "approve", network, to, name: name.trim() });
                setName("");
                setTo("");
              });
            }}
          >
            <h3>
              {n.add} <By c={c} who="contract" />
            </h3>
            <Field label={n.name} value={name} onChange={setName} maxLength={40} />
            <Field
              label={`${n.address} · ${info.name}`}
              value={to}
              onChange={(v) => setTo(v.trim())}
              spellCheck={false}
            />
            <button className="ub-btn gold small" disabled={!name.trim() || !to || !!job.busy}>
              <Spin on={job.busy === "add"} />
              {n.approve}
            </button>
            <p className="ub-muted">{n.fixed}</p>
            {job.fail("add")}
          </form>
        </div>
      )}
    </li>
  );
}

export function Protocols({ c, view, usd, lang, canMove, act }: Ctx) {
  const p = c.protocols,
    job = useJob(),
    [kind, setKind] = useState<"Blend" | "Defindex">("Blend"),
    [address, setAddress] = useState(""),
    [name, setName] = useState("");
  const top = (allowed: boolean) =>
    view?.places
      .filter((v) => v.allowed === allowed && (v.yearlyRate ?? 0) > 0)
      .sort((a, b) => b.yearlyRate! - a.yearlyRate!)[0];
  const best = top(true),
    other = top(false),
    tempting = best && other && other.yearlyRate! > best.yearlyRate! ? other : null;
  return (
    <>
      <Head h={p.h} lead={p.lead} />
      <section className="ub-card">
        {view ? (
          <table className="ub-places">
            <thead>
              <tr>
                <th scope="col">{p.place}</th>
                <th scope="col">{p.rate}</th>
                <th scope="col">{p.lent}</th>
                <th scope="col">{p.in}</th>
                <th scope="col">{p.allowed}</th>
              </tr>
            </thead>
            <tbody>
              {view.places.map((v) => (
                <tr key={v.id} className={v.allowed ? "" : "is-off"}>
                  <th scope="row">
                    <b>{v.name}</b>
                    <a href={`${cfg.explorer}/contract/${v.address}`} target="_blank" rel="noreferrer">
                      <code>
                        {v.address.slice(0, 5)}…{v.address.slice(-5)}
                      </code>
                    </a>
                    <small>{p.about[noteOf(v)] ?? `${v.kind === "Blend" ? "Blend" : "DeFindex"} · ${p.custom}`}</small>
                    {job.fail(v.id)}
                    {job.fail(`${v.id} back`)}
                  </th>
                  <td data-of={p.rate}>
                    {v.yearlyRate === null ? p.unknown : pct(lang, v.yearlyRate)}
                    {v === best && <em className="ok">{p.best}</em>}
                  </td>
                  <td data-of={p.lent}>{v.lentOut === null ? "–" : pct(lang, v.lentOut)}</td>
                  <td data-of={p.in}>
                    {usd(v.amount)}
                    {canMove && v.amount > 0.005 && (
                      <button
                        className="ub-btn small"
                        disabled={!!job.busy}
                        onClick={() => job.run(`${v.id} back`, () => act({ do: "bring_back", place: v.id }))}
                      >
                        <Spin on={job.busy === `${v.id} back`} />
                        {p.back}
                      </button>
                    )}
                  </td>
                  <td>
                    <Switch
                      on={v.allowed}
                      label={`${p.allow}: ${v.name}`}
                      busy={job.busy === v.id}
                      disabled={!canMove || !!job.busy}
                      onChange={(allowed) => job.run(v.id, () => act({ do: "place", place: v.id, allowed }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <i className="ub-skel" />
        )}
        {best && tempting && (
          <p className="ub-muted">
            {p.tempting(tempting.name, pct(lang, tempting.yearlyRate!), best.name, pct(lang, best.yearlyRate!))}
          </p>
        )}
      </section>
      {canMove && view && (
        <form
          className="ub-card ub-form"
          onSubmit={(e) => {
            e.preventDefault();
            job.run("add", async () => {
              await act({ do: "add_place", kind, address, name: name.trim() }).catch((x) => {
                throw x.status === 400 ? new Error(p.badPlace) : x;
              });
              setAddress("");
              setName("");
            });
          }}
        >
          <div>
            <h2>
              {p.add} <By c={c} who="contract" />
            </h2>
            <p className="ub-muted">{p.addLead}</p>
          </div>
          <div className="ub-seg">
            {(["Blend", "Defindex"] as const).map((k) => (
              <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === "Blend" ? "Blend" : "DeFindex"}
              </button>
            ))}
          </div>
          <div className="ub-fields">
            <Field label={p.name} value={name} onChange={setName} maxLength={30} />
            <Field
              label={p.address}
              value={address}
              onChange={(v) => setAddress(v.trim())}
              placeholder="C…"
              spellCheck={false}
            />
          </div>
          <button className="ub-btn gold" disabled={!name.trim() || !address || !!job.busy}>
            <Spin on={job.busy === "add"} />
            {p.addGo}
          </button>
          {job.fail("add")}
        </form>
      )}
      <Part h={p.later} lead={p.laterLead}>
        <ul className="ub-later">
          {p.others.map(([n, href, why]) => (
            <li key={n}>
              <b>{n}</b>
              <p>{why}</p>
              <a href={href} target="_blank" rel="noreferrer">
                {p.visit}
              </a>
            </li>
          ))}
        </ul>
      </Part>
    </>
  );
}
