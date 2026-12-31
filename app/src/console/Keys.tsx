/** The keys of a project and what they have done. */
import { useState } from "react";
import { CAN, type Can } from "../../../agent/src/treasury/keys";
import { networkOf } from "../../../agent/src/treasury/crosschain";
import { NETWORK_IDS, type NetworkId } from "../../../agent/src/treasury/sdk";
import { NetworkLogo } from "../treasury/networks";
import { typed } from "../treasury/amount";
import { ask, home, onServer, type Key, type Usage as Used } from "./service";
import { By, Copier, Field, Head, Part, Spin, Tile, ago, toLimit, useJob, useRead, type Ctx } from "./ui";

/** Keys made in this tab, so the playground can use them. They are kept nowhere else. */
export const secrets = new Map<string, string>();
const PRESETS: Record<"look" | "pay" | "all", Can[]> = {
  look: ["read", "check"],
  pay: ["read", "check", "pay"],
  all: [...CAN],
};
const presetOf = (can: Can[]) =>
  (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((k) => PRESETS[k].join() === can.join());

export function Keys(x: Ctx) {
  const { c, id, usd } = x,
    k = c.keys,
    path = `${home(id)}/keys`;
  const [keys, reload, error] = useRead<Key[]>(path);
  const [form, setForm] = useState<Key | "new" | null>(null),
    [made, setMade] = useState<{ name: string; secret: string } | null>(null),
    [sure, setSure] = useState("");
  const job = useJob();
  const set = (key: Key, state: string) =>
    job.run(key.id, async () => {
      await ask("PATCH", `${path}/${key.id}`, { state });
      setSure("");
      await reload();
    });
  const on = keys?.filter((y) => y.state !== "revoked"),
    gone = keys?.filter((y) => y.state === "revoked") ?? [];
  const card = (y: Key) => {
    const state = y.state !== "revoked" && y.expired ? "expired" : y.state;
    return (
      <li key={y.id} className="ub-card ub-key">
        <div className="ub-between">
          <div>
            <h2>{y.name}</h2>
            <code>starly_test_…{y.hint}</code>
          </div>
          <em className={state === "on" ? "ok" : "no"}>{k.state[state]}</em>
        </div>
        <ul className="ub-chips">
          {y.can.map((z) => (
            <li key={z}>{k.can[z]}</li>
          ))}
          {y.networks.map((n) => (
            <li key={n}>
              <NetworkLogo id={n} size={18} />
              {networkOf(n).name}
            </li>
          ))}
          {y.can.includes("pay") && !y.networks.length && <li>{k.cannotPay}</li>}
        </ul>
        {y.can.includes("pay") && (
          <div className="ub-meter">
            <div className="ub-between">
              <span>
                {usd(y.spentToday)}
                {y.daily !== null && ` / ${usd(y.daily)}`} {k.spent}
              </span>
              <span>
                {k.max}: {y.maxPayment === null ? k.noLimit : usd(y.maxPayment)}
              </span>
            </div>
            {y.daily !== null && (
              <i>
                <b style={{ width: `${y.daily ? Math.min(100, (y.spentToday / y.daily) * 100) : 100}%` }} />
              </i>
            )}
          </div>
        )}
        <div className="ub-between">
          <small>
            {k.used}: {ago(y.lastUsedAt, c)}
            {y.expiresAt &&
              ` · ${k.expires}: ${new Date(y.expiresAt).toLocaleDateString(x.lang === "es" ? "es-CO" : "en-US")}`}
          </small>
          {y.state !== "revoked" &&
            (sure === y.id ? (
              <div className="ub-row">
                <span>{k.sure}</span>
                <button className="ub-btn small red" disabled={!!job.busy} onClick={() => set(y, "revoked")}>
                  {k.yes}
                </button>
                <button className="ub-btn small" onClick={() => setSure("")}>
                  {c.cancel}
                </button>
              </div>
            ) : (
              <div className="ub-row">
                <button className="ub-btn small" onClick={() => setForm(y)}>
                  {k.edit}
                </button>
                <button
                  className="ub-btn small"
                  disabled={!!job.busy}
                  onClick={() => set(y, y.state === "on" ? "paused" : "on")}
                >
                  <Spin on={job.busy === y.id} />
                  {y.state === "on" ? k.pause : k.resume}
                </button>
                <button className="ub-btn small" onClick={() => setSure(y.id)}>
                  {k.revoke}
                </button>
              </div>
            ))}
        </div>
        {job.fail(y.id)}
      </li>
    );
  };
  return (
    <>
      <Head h={k.h} lead={k.lead}>
        {x.canMove && !form && (
          <button
            className="ub-btn gold"
            onClick={() => {
              setForm("new");
              setMade(null);
            }}
          >
            {k.new}
          </button>
        )}
      </Head>
      {made && (
        <section className="ub-card gold ub-made">
          <h2>{k.once}</h2>
          <p>{k.onceLead}</p>
          <div className="ub-secret">
            <code>{made.secret}</code>
            <Copier c={c} text={made.secret} className="ub-btn ink small" />
          </div>
          <button className="ub-btn small" onClick={() => setMade(null)}>
            {k.ok}
          </button>
        </section>
      )}
      {form &&
        (x.view ? (
          <Form
            key={form === "new" ? "new" : form.id}
            {...x}
            from={form === "new" ? null : form}
            onClose={() => setForm(null)}
            onDone={async (r) => {
              setForm(null);
              if (r.secret) {
                secrets.set(r.id, r.secret);
                setMade({ name: r.name, secret: r.secret });
              }
              await reload();
            }}
          />
        ) : (
          <i className="ub-skel" />
        ))}
      {error ? (
        <p className="ub-err">{error}</p>
      ) : !keys ? (
        <i className="ub-skel" />
      ) : on!.length ? (
        <ul className="ub-keys">{on!.map(card)}</ul>
      ) : (
        !form && (
          <section className="ub-card">
            <p>{k.none}</p>
          </section>
        )
      )}
      {gone.length > 0 && (
        <details className="ub-gone">
          <summary>
            {k.revoked} ({gone.length})
          </summary>
          <ul className="ub-keys">{gone.map(card)}</ul>
        </details>
      )}
      {!onServer && x.canMove && (
        <p className="ub-look">
          <span>{k.here}</span>
          <a className="ub-btn small" href="#console/api">
            {k.how}
          </a>
        </p>
      )}
    </>
  );
}

function Form({
  c,
  id,
  view,
  from,
  onClose,
  onDone,
}: Ctx & { from: Key | null; onClose: () => void; onDone: (k: Key & { secret?: string }) => Promise<void> }) {
  const k = c.keys,
    job = useJob();
  const has = [...new Set(view?.recipients.filter((r) => r.allowed).map((r) => r.network as NetworkId) ?? [])];
  const [name, setName] = useState(from?.name ?? ""),
    [can, setCan] = useState<Can[]>(from?.can ?? PRESETS.pay);
  const [nets, setNets] = useState<NetworkId[]>(from?.networks ?? (has.length ? has : ["stellar"]));
  const fill = (n?: number | null) => (n == null ? "" : typed(n));
  const [max, setMax] = useState(from ? fill(from.maxPayment) : "50"),
    [daily, setDaily] = useState(from ? fill(from.daily) : "200"),
    [minute, setMinute] = useState(`${from?.perMinute ?? 60}`);
  const [expiry, setExpiry] = useState(from ? "keep" : "never");
  const flip = <T,>(all: readonly T[], list: T[], v: T) =>
    all.filter((x) => (x === v ? !list.includes(x) : list.includes(x)));
  const save = () =>
    job.run("save", async () => {
      const days = { d30: 30, d90: 90 }[expiry];
      const body = {
        name,
        can,
        networks: can.includes("pay") ? nets : [],
        maxPayment: toLimit(max),
        daily: toLimit(daily),
        perMinute: Number(minute),
        ...(expiry !== "keep" && { expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null }),
      };
      await onDone(
        await ask<Key & { secret?: string }>(
          from ? "PATCH" : "POST",
          `${home(id)}/keys${from ? `/${from.id}` : ""}`,
          body,
        ),
      );
    });
  return (
    <form
      className="ub-card ub-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2>{from ? `${k.edit}: ${from.name}` : k.new}</h2>
      <Field
        label={k.name}
        value={name}
        onChange={setName}
        placeholder={k.placeholder}
        maxLength={40}
        required
        autoFocus
      />
      <fieldset>
        <legend>{k.may}</legend>
        <div className="ub-picks">
          {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((p) => (
            <button type="button" key={p} aria-pressed={presetOf(can) === p} onClick={() => setCan(PRESETS[p])}>
              <b>{k.presets[p][0]}</b>
              <span>{k.presets[p][1]}</span>
            </button>
          ))}
        </div>
        <div className="ub-checks">
          {CAN.map((z) => (
            <label key={z}>
              <input type="checkbox" checked={can.includes(z)} onChange={() => setCan(flip(CAN, can, z))} />
              {k.can[z]}
            </label>
          ))}
        </div>
      </fieldset>
      {can.includes("pay") && (
        <>
          <fieldset>
            <legend>{k.where}</legend>
            <div className="ub-checks nets">
              {NETWORK_IDS.map((n) => (
                <label key={n}>
                  <input
                    type="checkbox"
                    checked={nets.includes(n)}
                    onChange={() => setNets(flip(NETWORK_IDS, nets, n))}
                  />
                  <NetworkLogo id={n} size={18} />
                  {networkOf(n).name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="ub-fields">
            <Field label={k.max} unit="$" value={max} onChange={setMax} inputMode="decimal" placeholder={k.noLimit} />
            <Field
              label={k.daily}
              unit="$"
              value={daily}
              onChange={setDaily}
              inputMode="decimal"
              placeholder={k.noLimit}
            />
          </div>
        </>
      )}
      <div className="ub-fields">
        <Field label={k.minute} value={minute} onChange={setMinute} inputMode="numeric" />
        <label className="ub-field">
          <span>{k.expires}</span>
          <div>
            <select value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {(["keep", "never", "d30", "d90"] as const)
                .filter((e) => from || e !== "keep")
                .map((e) => (
                  <option key={e} value={e}>
                    {k.expiry[e]}
                  </option>
                ))}
            </select>
          </div>
        </label>
      </div>
      <div className="ub-row">
        <button className="ub-btn gold" disabled={!!job.busy}>
          <Spin on={!!job.busy} />
          {from ? c.save : k.create}
        </button>
        <button type="button" className="ub-btn" onClick={onClose}>
          {c.cancel}
        </button>
        <By c={c} who="api" />
      </div>
      {job.fail("save")}
    </form>
  );
}

const dayOf = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
type Sum = { calls: number; refused: number; paid: number };
const add = (list: Sum[]): Sum =>
  list.reduce((a, b) => ({ calls: a.calls + b.calls, refused: a.refused + b.refused, paid: a.paid + b.paid }), {
    calls: 0,
    refused: 0,
    paid: 0,
  });
/** The last 14 days, of every key or of one. */
export const fortnight = (used: Used | null, only = "") =>
  Array.from({ length: 14 }, (_, i) => dayOf(13 - i)).map((d) => ({
    d,
    ...add(
      Object.entries(used?.days[d] ?? {})
        .filter(([key]) => !only || key === only)
        .map(([, v]) => v),
    ),
  }));
export function Bars({
  c,
  lang,
  usd,
  days,
  low,
}: Pick<Ctx, "c" | "lang" | "usd"> & { days: ReturnType<typeof fortnight>; low?: boolean }) {
  const u = c.usage,
    [over, setOver] = useState<number | null>(null),
    top = Math.max(1, ...days.map((d) => d.calls));
  const say = (d: (typeof days)[number]) =>
    u.day(
      new Date(`${d.d}T12:00`).toLocaleDateString(lang === "es" ? "es-CO" : "en-US", {
        day: "numeric",
        month: "short",
      }),
      d.calls,
      d.refused,
      usd(d.paid),
    );
  return (
    <>
      <p className="ub-muted" aria-live="polite">
        {over === null ? u.hint : say(days[over])}
      </p>
      <ul className={`ub-bars ${low ? "low" : ""}`} onPointerLeave={() => setOver(null)}>
        {days.map((d, i) => (
          <li
            key={d.d}
            tabIndex={0}
            aria-label={say(d)}
            className={over === i ? "on" : ""}
            onPointerEnter={() => setOver(i)}
            onFocus={() => setOver(i)}
            onBlur={() => setOver(null)}
          >
            {d.calls > 0 && d.calls === top && <b>{d.calls}</b>}
            <i style={{ height: `${(d.calls / top) * 100}%` }} />
            <span>{Number(d.d.slice(8))}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
export function Usage({ c, id, lang, usd }: Ctx) {
  const u = c.usage,
    [used, , error] = useRead<Used>(`${home(id)}/usage`, 10_000),
    [keys] = useRead<Key[]>(`${home(id)}/keys`);
  const [only, setOnly] = useState("");
  const name = (key: string) => (key === "console" ? u.console : (keys?.find((y) => y.id === key)?.name ?? key));
  const days = fortnight(used, only);
  const all = add(days),
    who = [...new Set(Object.values(used?.days ?? {}).flatMap((d) => Object.keys(d)))];
  const calls = used?.calls.filter((y) => !only || y.key === only).slice(0, 50) ?? [];
  return (
    <>
      <Head h={u.h} lead={u.lead}>
        <label className="ub-field">
          <div>
            <select aria-label={u.key} value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="">{u.every}</option>
              {who.map((w) => (
                <option key={w} value={w}>
                  {name(w)}
                </option>
              ))}
            </select>
          </div>
        </label>
      </Head>
      {error && <p className="ub-err">{error}</p>}
      <dl className="ub-tiles three">
        <Tile k={u.calls} v={used ? `${all.calls}` : undefined} />
        <Tile k={u.refused} v={used ? `${all.refused}` : undefined} />
        <Tile k={u.paid} v={used ? usd(all.paid) : undefined} />
      </dl>
      <Part h={u.chart}>
        <Bars c={c} lang={lang} usd={usd} days={days} />
      </Part>
      {who.length > 0 && (
        <Part h={u.byKey}>
          <div className="ub-scroll">
            <table>
              <thead>
                <tr>
                  <th>{u.key}</th>
                  <th>{u.count}</th>
                  <th>{u.refused}</th>
                  <th>{u.sum}</th>
                </tr>
              </thead>
              <tbody>
                {who.map((w) => {
                  const s = add(days.map((d) => used!.days[d.d]?.[w]).filter(Boolean));
                  return (
                    <tr key={w}>
                      <td>{name(w)}</td>
                      <td>{s.calls}</td>
                      <td>{s.refused}</td>
                      <td>{usd(s.paid)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Part>
      )}
      <Part h={u.log}>
        {calls.length ? <Calls c={c} calls={calls} name={name} usd={usd} /> : <p className="ub-muted">{u.empty}</p>}
      </Part>
    </>
  );
}
/** A check that says no is a good call with a no inside. */
const YES = ["ok", "paid", "already_paid", "sent", "confirmed", "arrived"];
export function Calls({
  c,
  calls,
  name,
  usd,
}: {
  c: Ctx["c"];
  calls: Used["calls"];
  name: (k: string) => string;
  usd: Ctx["usd"];
}) {
  const u = c.usage;
  return (
    <div className="ub-scroll">
      <table className="ub-calls-log">
        <thead>
          <tr>
            <th>{u.when}</th>
            <th>{u.key}</th>
            <th>{u.action}</th>
            <th>{u.result}</th>
            <th>{u.took}</th>
          </tr>
        </thead>
        <tbody>
          {calls.map((y, i) => (
            <tr key={`${y.at}${i}`}>
              <td>{ago(y.at, c)}</td>
              <td>{name(y.key)}</td>
              <td>
                {u.names[y.action] ?? y.action}
                {y.amount !== undefined && ` ${usd(y.amount)}`}
                {y.network && ` · ${y.network}`}
              </td>
              <td>
                <em className={y.status < 400 && YES.includes(y.code) ? "ok" : "no"}>{y.code}</em>
              </td>
              <td>{(y.ms / 1000).toFixed(1)} s</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
