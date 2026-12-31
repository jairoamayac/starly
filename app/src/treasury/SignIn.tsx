import { useEffect, useRef, useState, type FormEvent } from "react";
import { door, hasEmail, onAsk, wallet, type Ask } from "./account";
import { COPY, type Lang } from "./copy";
import type { Wallet } from "./wallets";

/** The only window for signing in, and for what a wallet has to approve. It opens when something needs the owner. */
export function SignIn({ lang }: { lang: Lang }) {
  const c = COPY[lang].signin;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [email, setEmail] = useState(""),
    [code, setCode] = useState("");
  const [sent, setSent] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const [wallets, setWallets] = useState<Wallet[] | null>(null),
    [google, setGoogle] = useState(false);
  const box = useRef<HTMLDialogElement>(null),
    turn = useRef(0); // what a closed or older question answers is ignored

  useEffect(
    () =>
      onAsk((a) => {
        turn.current++;
        setAsk(a);
        setSent(false);
        setCode("");
        setError("");
        setBusy("");
      }),
    [],
  );
  useEffect(() => {
    if (!ask) return;
    box.current?.showModal();
    if ("sign" in ask) {
      import("./wallets").then(
        (w) => {
          const mine = w.walletOf(ask.sign.id);
          setWallets([mine]);
          if (!mine.opensWindow) approve(mine);
        },
        () => setError(COPY[lang].notDone),
      );
      return;
    }
    setWallets(null);
    setGoogle(false);
    if (ask.email) return; // a supplier who signs a bill: Google would take them away from it
    import("./wallets").then((w) => w.list()).then(setWallets, () => setWallets([]));
    if (hasEmail)
      door().then(
        (d) => setGoogle(!!d.google),
        () => {},
      );
  }, [ask]);
  if (!ask) return null;

  const close = () => {
    turn.current++;
    ask.no();
    setAsk(null);
  };
  /** One thing at a time, and only while the same question is open. */
  async function run(what: string, wrong: string, job: (still: () => boolean) => Promise<void>) {
    const mine = ++turn.current,
      still = () => mine === turn.current;
    setBusy(what);
    setError("");
    try {
      await job(still);
    } catch {
      if (still()) setError(wrong);
    } finally {
      if (still()) setBusy("");
    }
  }
  const finish = (x: string) => {
    ask.done(x as never);
    turn.current++;
    setBusy("");
    setAsk(null);
  };
  const isOwner = (address: string) => !("only" in ask && ask.only && ask.only !== address);

  const next = (e: FormEvent) => {
    e.preventDefault();
    run("email", sent ? c.badCode : c.badSend, async (still) => {
      const d = await door();
      if (!sent) {
        // Someone else may still be in on this computer.
        if (await d.who()) await d.leave();
        await d.sendCode(email.trim());
        if (still()) setSent(true);
        return;
      }
      const who = await d.enter(code.trim());
      if (!still()) return;
      if (isOwner(who.address)) return finish(who.address);
      await d.leave();
      setSent(false);
      setCode("");
      setError(c.wrong);
    });
  };
  const withGoogle = () =>
    run("google", c.badGoogle, async () => {
      const d = await door();
      if (await d.who()) await d.leave();
      await d.google!();
      await new Promise(() => {});
    });
  // Called straight from the click: a wallet that opens a window is blocked otherwise.
  const connect = (w: Wallet) =>
    run(w.id, c.badWallet(w.name), async (still) => {
      const address = await (await import("./wallets")).connect(w.id);
      if (!still()) return;
      if (!isOwner(address)) return setError(c.wrong);
      wallet.set({ id: w.id, address });
      finish(address);
    });
  function approve(w: Wallet) {
    if (!ask || !("sign" in ask)) return;
    const { sign, transaction, passphrase } = ask;
    run(w.id, c.badWallet(w.name), async (still) => {
      const signed = await (await import("./wallets")).sign(sign.id, sign.address, transaction, passphrase);
      if (still()) finish(signed);
    });
  }

  const cancel = (
    <button type="button" className="ub-link" onClick={close}>
      {c.close}
    </button>
  );
  const problem = error && (
    <p className="ub-err" role="alert">
      {error}
    </p>
  );
  const [mine] = wallets ?? [];
  return (
    <dialog
      ref={box}
      className="ub-signin"
      aria-label={"sign" in ask ? c.approve : c.h}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {"sign" in ask ? (
        <div className="ub-ways">
          {mine && <img src={mine.icon} alt="" width="56" height="56" />}
          <h2>{c.approve}</h2>
          {mine && <p>{c.approveLead(mine.name)}</p>}
          {problem}
          {mine && (
            <button className="ub-btn gold full" disabled={!!busy && !mine.opensWindow} onClick={() => approve(mine)}>
              {busy && <i className="ub-spin" />}
              {busy ? c.waits(mine.name) : error ? c.retry : c.openIt(mine.name)}
            </button>
          )}
          {cancel}
        </div>
      ) : (
        <div className="ub-ways">
          <h2>{ask.email ? c.byEmail : ask.only ? c.again : c.h}</h2>
          <p>{sent ? c.sent(email.trim()) : ask.email ? c.byEmailLead : c.lead}</p>
          {hasEmail && (
            <form onSubmit={next}>
              {sent ? (
                <label className="ub-field" key="code">
                  <span>{c.code}</span>
                  <div>
                    <input
                      autoFocus
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </div>
                </label>
              ) : (
                <label className="ub-field" key="email">
                  <span>{c.email}</span>
                  <div>
                    <input
                      autoFocus
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </label>
              )}
              <button className="ub-btn gold full" disabled={busy === "email"}>
                {busy === "email" ? (
                  <>
                    <i className="ub-spin" />
                    {sent ? c.entering : c.sending}
                  </>
                ) : sent ? (
                  c.enter
                ) : (
                  c.send
                )}
              </button>
            </form>
          )}
          {!sent && !ask.email && (
            <>
              {google && (
                <button type="button" className="ub-btn full ub-google" disabled={!!busy} onClick={withGoogle}>
                  {busy === "google" ? <i className="ub-spin" /> : <Google />}
                  {c.google}
                </button>
              )}
              {hasEmail && <span className="ub-or">{c.or}</span>}
              {!wallets ? (
                <p className="ub-muted">
                  <i className="ub-spin" /> {c.looking}
                </p>
              ) : (
                <>
                  <ul className="ub-wallets">
                    {wallets
                      .filter((w) => w.here)
                      .map((w) => (
                        <li key={w.id}>
                          <button type="button" onClick={() => connect(w)}>
                            <img src={w.icon} alt="" width="28" height="28" />
                            <b>{busy === w.id ? c.waits(w.name) : w.name}</b>
                            {busy === w.id && <i className="ub-spin" />}
                          </button>
                        </li>
                      ))}
                  </ul>
                  {wallets.some((w) => !w.here) && (
                    <p className="ub-others">
                      {c.notHere}{" "}
                      {wallets
                        .filter((w) => !w.here)
                        .map((w) => (
                          <a key={w.id} href={w.url} target="_blank" rel="noreferrer">
                            {w.name}
                          </a>
                        ))}
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {problem}
          <div className="ub-between">
            {cancel}
            {sent && (
              <button
                type="button"
                className="ub-link"
                disabled={!!busy}
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setError("");
                }}
              >
                {c.other}
              </button>
            )}
          </div>
          <small>{ask.email ? c.byPrivy : c.by}</small>
        </div>
      )}
    </dialog>
  );
}
const Google = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
    <path
      fill="#4285F4"
      d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.1z"
    />
    <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5a13.2 13.2 0 0 1-19.7-7H4.3v5.7A22 22 0 0 0 24 46z" />
    <path fill="#FBBC05" d="M11.7 28.2a13.2 13.2 0 0 1 0-8.4v-5.7H4.3a22 22 0 0 0 0 19.8z" />
    <path
      fill="#EA4335"
      d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3A22 22 0 0 0 4.3 14.1l7.4 5.7A13.1 13.1 0 0 1 24 10.8z"
    />
  </svg>
);
