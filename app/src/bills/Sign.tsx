/**
 * Where a supplier signs a bill. The company sends them here with a link, and the signed bill
 * goes back in another one. There is no server in between, and the page never sees their key.
 */
import { useEffect, useMemo, useState } from "react";
import { amountOf } from "../treasury/amount";
import { SIGNERS, billLink, readAsk, readBill, type Sent } from "../../../agent/src/treasury/bill";
import { STELLAR, type NetworkId } from "../../../agent/src/treasury/crosschain";
import { billNumber } from "../../../agent/src/treasury/rules";
import { Share } from "../treasury/Cards";
import { COPY, money, type Lang } from "../treasury/copy";
import { NetworkLogo } from "../treasury/networks";
import { cfg, projects } from "../treasury/store";
import { BILLS } from "./copy";
import { Paper, short } from "./Paper";
import { hasEmail } from "../treasury/account";
import type { Wallet } from "../treasury/wallets";
import { askWallet, connect, hasWallet, myTestWallet, signWithKey, whoSigned } from "./signer";
import { Purse } from "./Purse";
import { comeIn, mine, ready, signBill } from "./stellar";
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
    [name, setName] = useState(here ? c.bill.example : ""),
    [number, setNumber] = useState(here ? "INV-301" : ""),
    [amount, setAmount] = useState(here ? "40" : ""),
    // Only a treasury with a desk can pay a signed bill on Stellar, and its link says so.
    nets = ask?.desk ? [STELLAR, ...SIGNERS] : SIGNERS,
    [net, setNet] = useState<NetworkId>(nets[0].id),
    [own, setHere] = useState<Wallet[]>([]),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState(""),
    [made, setMade] = useState<(Sent & { signer: string }) | null>(null),
    // Whoever signed with an email finds their money here when they open the company's link again.
    [me, setMe] = useState(mine.get);
  const purse = me && <Purse key={me.address} lang={lang} who={me} onForget={() => setMe(null)} />,
    forget = () =>
      mine.forget().then(
        () => setMe(null),
        () => setMe(null),
      );

  const home = net === "stellar";
  useEffect(() => {
    let on = true;
    if (home)
      ready().then(
        (w) => on && setHere(w),
        () => {},
      );
    return () => {
      on = false;
    };
  }, [home]);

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
    n = Math.round(amountOf(amount) * 100) / 100,
    label = billNumber(number),
    network = nets.find((x) => x.id === net)!;
  /**
   * With what, the best one first: a wallet of their own, by its name when it is one of Stellar's, their
   * email, or a test wallet. Whoever is only trying it gets the test one before the email.
   */
  type Way = { id: string; name: string; wallet?: Wallet | "email" };
  const wallets: Way[] = home
      ? own.map((w) => ({ id: w.id, name: l.with(w.name), wallet: w }))
      : hasWallet()
        ? [{ id: "own", name: c.supplier.own }]
        : [],
    email: Way[] = home && hasEmail ? [{ id: "email", name: me ? l.as(me.email) : l.email, wallet: "email" }] : [],
    test: Way = { id: "test", name: l.test },
    ways = here ? [...wallets, test, ...email] : [...wallets, ...email, test];
  const sign = async (how: string, wallet?: Way["wallet"]) => {
    if (!name.trim()) return setError(l.badName);
    if (!label || new TextEncoder().encode(label).length > 64) return setError(COPY[lang].pay.badRef);
    if (!(n > 0 && n <= 1_000_000)) return setError(COPY[lang].pay.badAmount);
    setBusy(how);
    setError("");
    try {
      const b = { network, amount: n, number: label, due: month() };
      let who: { address: string; key?: string }, bill: Sent["bill"];
      if (home) {
        const { address, signature } = await signBill(ask.desk!, b, wallet);
        who = { address };
        bill = { ...b, signature, by: address, desk: ask.desk };
      } else {
        who = how === "own" ? await connect() : myTestWallet();
        bill = {
          ...b,
          signature: who.key ? signWithKey(who.key, ask.treasury, b) : await askWallet(who.address, ask.treasury, b),
        };
      }
      // A wallet that is a contract signs in another way, and the treasury could not tell who it is.
      if (whoSigned(ask.treasury, bill) !== who.address) throw new Error(home ? l.oddStellar : l.odd);
      if (wallet === "email") setMe(mine.get());
      setMade({ treasury: ask.treasury, from: name.trim(), bill, signer: who.address });
    } catch (e) {
      const { message, code } = e as Error & { code?: unknown };
      // 4001, and -4 on Stellar, is how a wallet says that its owner said no.
      setError(code === 4001 || code === -4 ? l.no : message);
    } finally {
      setBusy(null);
    }
  };
  /** They signed from another computer, and here they only want to see what they have. */
  const seeMine = async () => {
    setError("");
    try {
      await comeIn();
      setMe(mine.get());
    } catch (e) {
      setError((e as Error).message); // empty: they closed the window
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
                sign(ways[0].id, ways[0].wallet);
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
              <div className={`ub-nets ${ask.desk ? "" : "four"}`} role="radiogroup" aria-label={l.where}>
                {nets.map((x) => (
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
              {ways.map((w, i) => (
                <button
                  key={w.id}
                  type={i ? "button" : "submit"}
                  className={`ub-btn full ${i ? "" : "gold"}`}
                  disabled={!!busy}
                  onClick={i ? () => sign(w.id, w.wallet) : undefined}
                >
                  {busy === w.id ? c.supplier.signing : w.name}
                </button>
              ))}
              {!!email.length && (
                <p className="ub-muted">
                  {l.emailNote}{" "}
                  <button className="ub-inline" type="button" disabled={!!busy} onClick={me ? forget : seeMine}>
                    {me ? l.otherEmail : l.seeMine}
                  </button>
                </p>
              )}
              {!wallets.length && !email.length && <p className="ub-muted">{home ? l.noStellar : l.noWallet}</p>}
              <small>{l.testNote}</small>
            </form>
          )}
        </div>
        <Paper
          c={c}
          lang={lang}
          number={made?.bill.number ?? (label || "INV-301")}
          amount={usd(made?.bill.amount ?? (n > 0 ? n : 0))}
          from={made?.from ?? (name.trim() || l.someone)}
          to={company}
          due={made?.bill.due ?? month()}
          signer={made?.signer}
        />
      </section>
      {purse}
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
