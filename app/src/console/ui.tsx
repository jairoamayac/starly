/** The few pieces every page of the console is made of. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { amountOf } from "../treasury/amount";
import type { OwnerAction, View } from "../../../agent/src/treasury/sdk";
import type { Lang } from "../treasury/copy";
import type { Demo } from "../treasury/store";
import type { DEV } from "./copy";
import { ask } from "./service";

export type Copy = (typeof DEV)["en"];
/** What every page gets. `act` is for what only the owner can do: it asks for their signature. */
export type Ctx = {
  c: Copy;
  lang: Lang;
  usd: (n: number, d?: number) => string;
  id: string;
  name: string;
  demo: Demo | null;
  view: View | null;
  /** This place has the agent's key, so it can pay and review. */
  canMove: boolean;
  /** It is yours, and another agent moves it: the one of your server, or of another browser. */
  away: boolean;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  act: (...a: OwnerAction[]) => Promise<void>;
  onNew: () => void;
};

/** One for each page. */
export const ICONS = {
  home: "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z",
  keys: "M12.5 3a4.5 4.5 0 1 1-3.6 7.2L3 16v1.5h3V15h2v-2h2l.9-1.2M13.5 6.6v.1",
  usage: "M3 17V9M8 17V4M13 17v-6M18 17V7",
  risk: "M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5zM7 10l2 2 4-4",
  networks: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M3 10h14M10 3c-5 5-5 9 0 14M10 3c5 5 5 9 0 14",
  protocols: "M10 2l8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4",
  try: "M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14",
  ai: "M10 2.5l1.8 5.7 5.7 1.8-5.7 1.8L10 17.5l-1.8-5.7L2.5 10l5.7-1.8z",
  sdk: "M7 5l-5 5 5 5M13 5l5 5-5 5",
  api: "M3 6h14M3 10h9M3 14h6M15 11v6M12 14h6",
  contract: "M5 2h7l4 4v12H5zM12 2v4h4M8 11h5M8 14h3",
};
export const Icon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
    <path d={d} />
  </svg>
);
export const Head = ({ h, lead, children }: { h: string; lead: string; children?: ReactNode }) => (
  <header>
    <div>
      <h1>{h}</h1>
      <p>{lead}</p>
    </div>
    {children}
  </header>
);
export const Part = ({
  h,
  lead,
  side,
  children,
}: {
  h: string;
  lead?: string;
  side?: ReactNode;
  children?: ReactNode;
}) => (
  <section className="ub-card">
    {side ? (
      <div className="ub-between">
        <h2>{h}</h2>
        {side}
      </div>
    ) : (
      <h2>{h}</h2>
    )}
    {lead && <p className="ub-muted">{lead}</p>}
    {children}
  </section>
);
export const Tile = ({ k, v, note }: { k: string; v?: string; note?: string }) => (
  <div>
    <dt>{k}</dt>
    <dd>{v ?? <i className="ub-skel" />}</dd>
    {note && <small>{note}</small>}
  </div>
);
/** Who enforces a rule: nobody can skip the contract; the keys' rules live in the API. */
export const By = ({ c, who }: { c: Copy; who: "contract" | "api" }) => (
  <em className={`ub-by ${who}`} title={c.by[`${who}Why`]}>
    {c.by[who]}
  </em>
);

/** Something that takes a moment and can fail, with both shown where it was pressed. */
export function useJob() {
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState<{ at: string; text: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const run = async (at: string, job: () => Promise<unknown>) => {
    setBusy(at);
    setError(null);
    try {
      await job();
      return true;
    } catch (e) {
      if (alive.current && (e as Error).message) setError({ at, text: (e as Error).message });
      return false;
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  return {
    busy,
    run,
    fail: (at: string) =>
      error?.at === at && (
        <p className="ub-err" role="alert">
          {error.text}
        </p>
      ),
  };
}
export const Spin = ({ on }: { on: boolean }) => (on ? <i className="ub-spin" /> : null);
export const Switch = ({
  on,
  label,
  busy,
  disabled,
  onChange,
}: {
  on: boolean;
  label: string;
  busy?: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    aria-busy={busy}
    className="ub-switch"
    disabled={disabled || busy}
    onClick={() => onChange(!on)}
  >
    <i />
  </button>
);
export const Field = ({
  label,
  value,
  onChange,
  unit,
  ...more
}: { label: string; value: string; onChange: (v: string) => void; unit?: string } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
>) => (
  <label className="ub-field">
    <span>{label}</span>
    <div>
      {unit && <i>{unit}</i>}
      <input value={value} onChange={(e) => onChange(e.target.value)} {...more} />
    </div>
  </label>
);
/**
 * An empty box means "no limit of this kind", which is not the same as zero. Something that is not a
 * number goes as it was typed, and the API refuses it: as NaN it would travel as "no limit".
 */
export const toLimit = (s: string) => {
  if (s.trim() === "") return null;
  const n = amountOf(s);
  return Number.isNaN(n) ? s : n;
};

/** Reads something of the project again each time `deps` change. */
export function useRead<T>(path: string | null, every = 0): [T | null, () => Promise<void>, string | null] {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState<string | null>(null),
    now = useRef(path);
  now.current = path;
  const read = useMemo(
    () => async () => {
      if (path)
        await ask<T>("GET", path).then(
          (d) => {
            if (now.current === path) {
              setData(d);
              setError(null);
            }
          },
          (e) => now.current === path && setError(e.message),
        );
    },
    [path],
  );
  useEffect(() => {
    setData(null);
    read();
    if (!every) return;
    const t = setInterval(read, every);
    return () => clearInterval(t);
  }, [read, every]);
  return [data, read, error];
}

/** Strings and numbers in colour: enough to read a snippet, without a library. */
export const paint = (text: string) =>
  text
    .split(
      /("(?:[^"\\]|\\.)*"(?:\s*:)?|\b\d+(?:\.\d+)?\b|\b(?:true|false|null|import|from|const|await|if|let|use|mod)\b|(?:^|\s)(?:\/\/|#).*$)/m,
    )
    .map((s, i) =>
      i % 2 ? (
        <span
          key={i}
          className={
            /^\s*(\/\/|#)/.test(s)
              ? "rem"
              : /:$/.test(s)
                ? "key"
                : s[0] === '"'
                  ? "str"
                  : /^\d/.test(s)
                    ? "num"
                    : "word"
          }
        >
          {s}
        </span>
      ) : (
        s
      ),
    );
export const paintAll = (text: string) =>
  text.split("\n").map((l, i) => (
    <span key={i}>
      {paint(l)}
      {"\n"}
    </span>
  ));
export function Copier({ c, text, className = "copy" }: { c: Copy; text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          },
          () => {},
        )
      }
    >
      {done ? c.copied : c.copy}
    </button>
  );
}
export function Code({ c, text, tabs }: { c: Copy; text?: string; tabs?: [string, string][] }) {
  const [at, setAt] = useState(0),
    now = tabs ? tabs[at][1] : text!;
  const lines = useMemo(() => paintAll(now), [now]);
  return (
    <div className="ub-code">
      <div>
        {tabs?.map(([name], i) => (
          <button key={name} aria-pressed={i === at} onClick={() => setAt(i)}>
            {name}
          </button>
        ))}
        <Copier c={c} text={now} />
      </div>
      <pre tabIndex={0}>
        <code>{lines}</code>
      </pre>
    </div>
  );
}
export const ago = (at: string | number | null, c: Copy) => {
  if (!at) return c.never;
  const s = (Date.now() - new Date(at).getTime()) / 1000;
  return s < 60
    ? c.now
    : s < 3600
      ? c.ago(`${Math.round(s / 60)} min`)
      : s < 86_400
        ? c.ago(`${Math.round(s / 3600)} h`)
        : c.ago(`${Math.round(s / 86_400)} d`);
};
