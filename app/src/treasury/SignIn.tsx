import { useEffect, useRef, useState, type FormEvent } from "react";
import { door, onAsk, type Ask } from "./account";
import { COPY, type Lang } from "./copy";

/** The only form for signing in. It opens when something needs to know who the owner is. */
export function SignIn({ lang }: { lang: Lang }) {
  const c = COPY[lang].signin;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [email, setEmail] = useState(""), [code, setCode] = useState("");
  const [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const box = useRef<HTMLDialogElement>(null);

  useEffect(() => onAsk((a) => { setAsk(a); setSent(false); setCode(""); setError(""); }), []);
  useEffect(() => { if (ask) { box.current?.showModal(); door().catch(() => {}); } }, [ask]);
  if (!ask) return null;

  const close = () => { ask.no(); setAsk(null); };
  async function next(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await door();
      if (!sent) {
        // Someone else may still be in on this computer.
        if (await d.who()) await d.leave();
        await d.sendCode(email.trim());
        return setSent(true);
      }
      const who = await d.enter(code.trim());
      if (ask!.only && ask!.only !== who.address) { await d.leave(); setSent(false); setCode(""); return setError(c.wrong); }
      ask!.done(who);
      setAsk(null);
    } catch {
      setError(sent ? c.badCode : c.badSend);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog ref={box} className="ub-signin" aria-label={c.h} onCancel={(e) => { e.preventDefault(); close(); }}>
      <form onSubmit={next}>
        <h2>{ask.only ? c.again : c.h}</h2>
        <p>{sent ? c.sent(email.trim()) : c.lead}</p>
        {sent ? <label className="ub-field" key="code"><span>{c.code}</span><div><input autoFocus required inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} /></div></label>
          : <label className="ub-field" key="email"><span>{c.email}</span><div><input autoFocus required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div></label>}
        {error && <p className="ub-err" role="alert">{error}</p>}
        <button className="ub-btn gold full" disabled={busy}>{busy ? <><i className="ub-spin" />{sent ? c.entering : c.sending}</> : sent ? c.enter : c.send}</button>
        <div className="ub-between"><button type="button" className="ub-link" onClick={close}>{c.close}</button>{sent && <button type="button" className="ub-link" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>{c.other}</button>}</div>
        <small>{c.by}</small>
      </form>
    </dialog>
  );
}
