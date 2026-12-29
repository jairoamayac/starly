/**
 * Where somebody who was invited says which account is theirs. The link carries nothing: they come in
 * with an email or a wallet, and send the address back to whoever invited them. Until the owner adds
 * it, it can do nothing.
 */
import { useState } from "react";
import { signIn } from "../treasury/account";
import { Share } from "../treasury/Cards";
import { COPY, type Lang } from "../treasury/copy";
import { PEOPLE } from "./copy";
import "../bills/bills.css";

export default function Join({ lang }: { lang: Lang }) {
  const c = PEOPLE[lang].join,
    [who, setWho] = useState("");
  return (
    <main className="ub-stack ub-bills ub-second">
      <section className="ub-card ub-bills-top open">
        <div>
          <h1>{who ? c.yours : c.h}</h1>
          <p>{who ? c.send : c.lead}</p>
          {who ? (
            <>
              <p className="ub-whole">
                <code>{who}</code>
              </p>
              <Share c={{ ...COPY[lang], share: c.copy, copied: c.copied }} url={who} gold />
              <small>{c.check(who.slice(0, 8), who.slice(-8))}</small>
            </>
          ) : (
            <button
              className="ub-btn gold full"
              onClick={() =>
                signIn().then(setWho, () => {
                  /* they closed the window: the button is still here */
                })
              }
            >
              {c.go}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
