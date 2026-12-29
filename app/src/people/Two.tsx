/** Two people behind a treasury: the card in the rules, and the wait for the second signature. */
import { useEffect, useState, type ReactNode } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { approveLink, type Half, type People } from "../../../agent/src/treasury/core";
import { pageLink } from "../bills/Sign";
import { Share } from "../treasury/Cards";
import { COPY, type Lang } from "../treasury/copy";
import type { Busy } from "../treasury/useBoard";
import { PEOPLE, type Words } from "./copy";
import { second } from "./second";

/** What the owner's own key is worth to a thief: everything, or nothing if there are two people. */
export function Stolen({ lang, total, two }: { lang: Lang; total: string; two: boolean }) {
  const c = PEOPLE[lang].stolen;
  return (
    <section className="ub-card dark ub-worst">
      <h2>{c.h}</h2>
      <dl>
        <div className="big">
          <dt>{c.out}</dt>
          <dd>{total}</dd>
        </div>
      </dl>
      <p className="ub-muted">{two ? c.two : c.one}</p>
    </section>
  );
}

export function Two({
  lang,
  people,
  busy,
  onAsk,
  onAdd,
  onUndo,
}: {
  lang: Lang;
  people: People;
  busy: Busy;
  onAsk?: (who: string) => void;
  onAdd?: (who: string) => void;
  onUndo?: () => void;
}) {
  const c = PEOPLE[lang].card,
    on = people.needs > 1;
  const saving = busy === "people" && (
    <>
      <i className="ub-spin" />
      {on ? c.waiting : COPY[lang].saving}
    </>
  );
  return (
    <section className={`ub-card ub-lock ${on ? "lilac" : ""}`}>
      <div className="ub-between">
        <h2>{c.h}</h2>
        <em>{on ? c.isOn : c.tag}</em>
      </div>
      <p>{on ? c.on : c.off}</p>
      <p className="ub-muted">{people.all.length > 2 ? c.three : c.needs}</p>
      {on && onUndo && (
        <button className="ub-btn" disabled={!!busy} onClick={onUndo}>
          {saving || c.undo}
        </button>
      )}
      {on && onAdd && people.all.length === 2 && (
        <details>
          <summary>{c.third}</summary>
          <Who c={c} lang={lang} test={c.thirdTest} people={people} busy={busy} pick={second.another} onPick={onAdd} />
        </details>
      )}
      {!on && onAsk && (
        <Who
          c={c}
          lang={lang}
          test={saving || c.test}
          people={people}
          busy={busy}
          pick={() => second.make().publicKey()}
          onPick={onAsk}
        />
      )}
    </section>
  );
}

/** Who joins: somebody made up for trying it, or the account of a real person. */
function Who({
  c,
  lang,
  test,
  people,
  busy,
  pick,
  onPick,
}: {
  c: Words["card"];
  lang: Lang;
  test: ReactNode;
  people: People;
  busy: Busy;
  pick: () => string;
  onPick: (who: string) => void;
}) {
  const [who, setWho] = useState(""),
    [bad, setBad] = useState(false);
  return (
    <>
      <button className="ub-btn gold" disabled={!!busy} onClick={() => onPick(pick())}>
        {test}
      </button>
      <Share c={{ ...COPY[lang], share: c.invite }} url={pageLink("#join")} />
      <form
        className="ub-one"
        onSubmit={(e) => {
          e.preventDefault();
          const to = who.trim(),
            ok = StrKey.isValidEd25519PublicKey(to) && !people.all.includes(to);
          setBad(!ok);
          if (ok) onPick(to);
        }}
      >
        <label className="ub-field">
          <span>{c.own}</span>
          <div>
            <input value={who} placeholder="G…" maxLength={80} onChange={(e) => setWho(e.target.value)} />
          </div>
        </label>
        <button className="ub-btn" disabled={!!busy || !who.trim()}>
          {c.add}
        </button>
      </form>
      <p className="ub-muted">{c.ownNote}</p>
      {bad && (
        <p className="ub-err" role="alert">
          {c.bad}
        </p>
      )}
    </>
  );
}

export function Waiting({
  lang,
  half,
  people,
  onStop,
}: {
  lang: Lang;
  half: Half;
  people: People;
  onStop: () => void;
}) {
  const c = PEOPLE[lang].wait,
    link = approveLink(half.order);
  const [stopping, setStopping] = useState(false),
    test = second.get();
  // It is asked from any place of the page, and it shows at the top.
  useEffect(() => {
    scrollTo({ top: 0, behavior: "smooth" });
  }, [half.hash]);
  return (
    <section className="ub-card lilac ub-wait" role="status">
      <h2>{c.h}</h2>
      <p>{c.lead}</p>
      <div className="ub-row">
        <Share c={{ ...COPY[lang], share: c.copy }} url={pageLink(link)} gold />
        {test && people.all.includes(test.publicKey()) && (
          <a className="ub-btn" href={link} target="_blank" rel="noreferrer">
            {c.open}
          </a>
        )}
        <button
          className="ub-btn"
          disabled={stopping}
          onClick={() => {
            setStopping(true);
            onStop();
          }}
        >
          {stopping ? c.stopping : c.stop}
        </button>
      </div>
      <p className="ub-muted">{c.stopNote}</p>
    </section>
  );
}
