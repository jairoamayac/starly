/** A bill on paper: what it says, and who signed it. */
import type { Copy } from "./copy";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function Paper({
  c,
  lang,
  number,
  amount,
  from,
  to,
  due,
  signer,
  paid,
}: {
  c: Copy;
  lang: string;
  number: string;
  amount: string;
  from: string;
  to: string;
  /** In seconds. */
  due: number;
  signer?: string;
  paid?: boolean;
}) {
  const b = c.bill;
  return (
    <figure className="ub-bill-at">
      <article className={`ub-bill ${signer ? "signed" : ""}`}>
        <header>
          <b>{b.title}</b>
          <span>{number}</span>
        </header>
        <strong>{amount}</strong>
        <dl>
          <div>
            <dt>{b.from}</dt>
            <dd>{from}</dd>
          </div>
          <div>
            <dt>{b.to}</dt>
            <dd>{to}</dd>
          </div>
          <div>
            <dt>{b.until}</dt>
            <dd>{new Date(due * 1000).toLocaleDateString(lang)}</dd>
          </div>
        </dl>
        <footer>
          {signer ? (
            <>
              <svg viewBox="0 0 150 44" aria-hidden>
                <path d="M4 32C16 6 26 2 27 14S14 40 24 36 42 10 48 14s-8 22 0 20 12-16 18-16-4 16 4 15 10-14 16-13-2 12 6 11 12-9 20-9 12 6 34-3" />
              </svg>
              <small>
                {b.signed} {short(signer)}
              </small>
            </>
          ) : (
            <small>{b.not}</small>
          )}
        </footer>
        {paid && <em>{b.stamp}</em>}
      </article>
    </figure>
  );
}
