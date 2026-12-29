/**
 * Where a supplier signs a bill. The company sends them here with a link, and the signed bill
 * goes back in another one. There is no server in between, and the page never sees their key.
 */
import { useMemo, useState } from "react";
import { SIGNERS, billLink, readAsk, readBill, type Sent } from "../../../agent/src/treasury/bill";
import type { NetworkId } from "../../../agent/src/treasury/crosschain";
import { billNumber } from "../../../agent/src/treasury/rules";
import { Share } from "../treasury/Cards";
import { COPY, money, type Lang } from "../treasury/copy";
import { NetworkLogo } from "../treasury/networks";
import { cfg, projects } from "../treasury/store";
import { BILLS } from "./copy";
import { Paper, short } from "./Paper";
import { askWallet, connect, hasWallet, myTestWallet, signWithKey, whoSigned } from "./signer";
import "./bills.css";

const month = () => Math.floor(Date.now() / 1000) + 30 * 86_400;
export const pageLink = (hash: string) => `${location.origin}${location.pathname}${hash}`;

export default function Sign({ lang, link }: { lang: Lang; link: string }) {
  const c = BILLS[lang],
    l = c.sign,
    usd = money(lang);
  const ask = useMemo(() => readAsk(link), [link]),
    stray = useMemo(() => readBill(link), [link]);
  // Whoever opens it next to the treasury is only trying it, so the bill comes filled in as an example.
  const [here] = useState(() => projects.all().some((d) => d.id === ask?.treasury)),
    [name, setName] = useState(here ? c.bill.studio : ""),
    [number, setNumber] = useState(here ? "INV-301" : ""),
    [amount, setAmount] = useState(here ? "40" : ""),
    [net, setNet] = useState<NetworkId>(SIGNERS[0].id),
    [busy, setBusy] = useState<"own" | "test" | null>(null),
    [error, setError] = useState(""),
    [made, setMade] = useState<(Sent & { signer: string }) | null>(null);

  if (!ask)
    return (
      <main className="ub-stack ub-bills">
        <section className="ub-card ub-bills-top">
          <div>
            <h1>{stray ? l.elsewhere : l.broken}</h1>
            <p>{stray ? l.elsewhereLead : l.brokenLead}</p>
          </div>
          {stray && (
            <Paper
              c={c}
              lang={lang}
              number={stray.bill.number}
              amount={usd(stray.bill.amount)}
              from={stray.from || l.someone}
              to={short(stray.treasury)}
              due={stray.bill.due}
              signer={whoSigned(stray.treasury, stray.bill) ?? undefined}
            />
          )}
        </section>
      </main>
    );

  const company = ask.company || c.bill.company,
    n = Math.round(Number(amount.replace(",", ".")) * 100) / 100,
    label = billNumber(number),
    network = SIGNERS.find((x) => x.id === net)!;
  const sign = async (how: "own" | "test") => {
    if (!name.trim()) return setError(l.badName);
    if (!label || new TextEncoder().encode(label).length > 64) return setError(COPY[lang].pay.badRef);
    if (!(n > 0 && n <= 1_000_000)) return setError(COPY[lang].pay.badAmount);
    setBusy(how);
    setError("");
    try {
      const who = how === "own" ? await connect() : myTestWallet(),
        b = { network, amount: n, number: label, due: month() };
      const signature = who.key ? signWithKey(who.key, ask.treasury, b) : await askWallet(who.address, ask.treasury, b),
        bill = { ...b, signature };
      // A wallet that is a contract signs in another way, and the treasury could not tell who it is.
      if (whoSigned(ask.treasury, bill) !== who.address) throw new Error(l.odd);
      setMade({ treasury: ask.treasury, from: name.trim(), bill, signer: who.address });
    } catch (e) {
      const { message, code } = e as Error & { code?: unknown };
      setError(code === 4001 ? l.no : message); // 4001 is how a wallet says that its owner said no
    } finally {
      setBusy(null);
    }
  };
  const back = made && billLink(made);

  return (
    <main className="ub-stack ub-bills">
      <section className="ub-card ub-bills-top open">
        <div>
          <h1>{made ? l.done : l.h(company)}</h1>
          <p>{made ? l.doneLead(company) : l.lead}</p>
          {made && back ? (
            <>
              <Share c={{ ...COPY[lang], share: l.copy }} url={pageLink(back)} gold />
              {here && (
                <a className="ub-btn" href={back}>
                  {l.open}
                </a>
              )}
              <button className="ub-inline" onClick={() => setMade(null)}>
                {c.supplier.another}
              </button>
            </>
          ) : (
            <form
              className="ub-sign"
              onSubmit={(e) => {
                e.preventDefault();
                sign(hasWallet() ? "own" : "test");
              }}
            >
              <label className="ub-field">
                <span>{l.name}</span>
                <div>
                  <input
                    value={name}
                    maxLength={60}
                    autoComplete="organization"
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </label>
              <div className="ub-fields">
                <label className="ub-field">
                  <span>{COPY[lang].amount}</span>
                  <div>
                    <i>$</i>
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                </label>
                <label className="ub-field">
                  <span>{COPY[lang].pay.reference}</span>
                  <div>
                    <input
                      placeholder="INV-301"
                      value={number}
                      maxLength={64}
                      onChange={(e) => setNumber(e.target.value)}
                    />
                  </div>
                </label>
              </div>
              <span className="ub-label">{l.where}</span>
              <div className="ub-nets four" role="radiogroup" aria-label={l.where}>
                {SIGNERS.map((x) => (
                  <button
                    type="button"
                    key={x.id}
                    role="radio"
                    aria-checked={net === x.id}
                    onClick={() => setNet(x.id)}
                  >
                    <NetworkLogo id={x.id} size={36} />
                    <b>{x.name}</b>
                  </button>
                ))}
              </div>
              {error && (
                <p className="ub-err" role="alert">
                  {error}
                </p>
              )}
              {hasWallet() ? (
                <button className="ub-btn gold full" disabled={!!busy}>
                  {busy === "own" ? c.supplier.signing : c.supplier.own}
                </button>
              ) : (
                <p className="ub-muted">{l.noWallet}</p>
              )}
              <button
                type={hasWallet() ? "button" : "submit"}
                className={`ub-btn full ${hasWallet() ? "" : "gold"}`}
                disabled={!!busy}
                onClick={hasWallet() ? () => sign("test") : undefined}
              >
                {l.test}
              </button>
              <small>{l.testNote}</small>
            </form>
          )}
        </div>
        <Paper
          c={c}
          lang={lang}
          number={made?.bill.number ?? (label || "INV-301")}
          amount={usd(made?.bill.amount ?? (n > 0 ? n : 0))}
          from={made?.from ?? (name.trim() || c.bill.own)}
          to={company}
          due={made?.bill.due ?? month()}
          signer={made?.signer}
        />
      </section>
      <section className="ub-card ub-bills-limits">
        <h2>{l.safe}</h2>
        <ul>
          {l.safeList.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p>
          <a href={`${cfg.explorer}/contract/${ask.treasury}`} target="_blank" rel="noreferrer">
            {l.treasury} {short(ask.treasury)}
          </a>
        </p>
      </section>
    </main>
  );
}
