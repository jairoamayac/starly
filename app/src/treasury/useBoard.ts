/** What a treasury's screen knows and can do. What it looks like is in Board.tsx. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import {
  Refused,
  decide,
  rulesOf,
  toHex,
  withSecond,
  type Half,
  type Holding,
  type Move,
  type People,
  type TreasuryState,
} from "../../../agent/src/treasury/core";
import { addressOf, networkByDomain, networkOf, payeeKey, walletBytes } from "../../../agent/src/treasury/crosschain";
import { decidePay, held } from "../../../agent/src/treasury/pay";
import { sameBill, type Bill, type Payee } from "../../../agent/src/treasury/rules";
import { DESK } from "../../../agent/src/treasury/bill";
import { travel } from "../../../agent/src/treasury/trip";
import { COPY, money, planText, reasonIn, type Lang } from "./copy";
import { signWithKey, testSupplier } from "../bills/signer";
import type { NewPayee } from "./Pay";
import { isHalfway, type Order } from "./Send";
import {
  cross,
  demoStore,
  gates,
  ownerOf,
  payer,
  setLock,
  t as net,
  takeOver,
  type Demo,
  type Refusal,
  type Transfer,
  type Waiting,
} from "./session";

export type Tab = "home" | "rules" | "send" | "activity";
type Rule = "cap" | "place" | "take" | "payee";
export type Busy =
  | null
  | "agent"
  | "bring"
  | "lock"
  | "people"
  | "back"
  | "pause"
  | "limit"
  | "keep"
  | "cash"
  | "place_set"
  | "send"
  | "pay"
  | "approve"
  | "payee_set"
  | "maxPayment"
  | "maxFee"
  | "minPrice"
  | Rule;
export type Props = {
  lang: Lang;
  tab: Tab;
  id: string;
  fromLedger: number;
  refusals: Refusal[];
  transfers?: Transfer[];
  demo?: Demo;
  save?: (d: Demo) => void;
  onLeave?: () => void;
  onTab?: (t: Tab) => void;
  onOpen?: () => void;
  /** The link that opened the page, when it brings a signed bill, and what to do once it was read. */
  incoming?: string;
  onTaken?: () => void;
};

export function useBoard({ lang, tab, id, fromLedger, refusals, transfers = [], demo, save }: Props) {
  const c = COPY[lang];
  const usd = money(lang);
  const [s, setS] = useState<TreasuryState | null>(null);
  const [mine, setMine] = useState<number | null>(null);
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [whole, setWhole] = useState(true);
  const [busy, setBusy] = useState<Busy>(null);
  const [down, setDown] = useState(false);
  const [error, setError] = useState<{ at: Busy; text: string; unsure?: boolean } | null>(null);
  const [last, setLast] = useState<{ code: string; pay?: boolean } | null>(null);
  const [way, setWay] = useState<"you" | "agent">("agent");
  const [now, setNow] = useState("");
  const [moving, setMoving] = useState("");
  const [people, setPeople] = useState<People | null>(null);
  /** An order that waits for the second person, and how to stop waiting. */
  const [half, setHalf] = useState<Half | null>(null);
  const waitingFor = useRef<AbortController | null>(null);
  const opened = useRef(Date.now()); // what was sent before this page opened may have arrived long ago
  const lock = useRef(false);
  // Several saves can happen inside one operation, so each starts from the newest copy.
  const latestDemo = useRef(demo);
  latestDemo.current = demo;
  // Another tab may have saved since: what is stored wins over what this tab remembers.
  const newest = useCallback(() => {
    const d = demoStore.get();
    return d?.id === id ? d : latestDemo.current!;
  }, [id]);
  // If another tab closed this treasury or opened a new one, saving here would erase the only keys to the new one.
  const mineNow = useCallback(() => demoStore.get()?.id === id, [id]);
  const patch = useCallback(
    (f: (d: Demo) => Partial<Demo>) => {
      if (!mineNow()) return;
      const now = newest(),
        d = { ...now, ...f(now) };
      latestDemo.current = d;
      save!(d);
    },
    [save, newest, mineNow],
  );
  const track = useCallback(
    (x: Transfer) =>
      patch((d) => ({
        transfers: [x, ...(d.transfers ?? []).filter((y) => y.id !== x.id)].sort((a, b) => b.at.localeCompare(a.at)),
      })),
    [patch],
  );
  const forget = useCallback(
    (id: string) => patch((d) => ({ transfers: (d.transfers ?? []).filter((x) => x.id !== id) })),
    [patch],
  );
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => setError(null), [tab]);

  const loadState = useCallback(async () => {
    try {
      const x = await net.state(id),
        all = await net.peopleOf(x.owner);
      if (alive.current) {
        setS(x);
        setPeople(all);
        setDown(false);
      }
    } catch {
      if (alive.current) setDown(true);
    }
  }, [id]);
  const loadMoves = useCallback(
    () =>
      Promise.all([net.history(id, fromLedger), net.keepsAll(fromLedger)]).then(
        ([m, all]) => {
          if (!alive.current) return;
          setMoves(m);
          setWhole(all);
        },
        () => {},
      ),
    [id, fromLedger],
  );
  const ownerKey = demo && ownerOf(demo).publicKey();
  /** Whoever signs in can have the agent working in another browser: there is only one at a time. */
  const away = !!demo && !!s && Keypair.fromSecret(demo.agent).publicKey() !== s.agent;
  const loadMine = useCallback(async () => {
    if (ownerKey)
      await net.dollarsOf(ownerKey).then(
        (n) => alive.current && setMine(n),
        () => {},
      );
  }, [ownerKey]);

  useEffect(() => {
    loadState();
    loadMoves();
    loadMine();
    const timer = setInterval(() => {
      if (!document.hidden && !lock.current) {
        loadState();
        if (tab === "activity") loadMoves();
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [loadState, loadMoves, loadMine, tab]);

  /** One operation at a time, in all the tabs together: both keys sign in order. */
  async function run(kind: Busy, job: () => Promise<unknown>): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(kind);
    setError(null);
    let ok = true;
    try {
      if (demo && !mineNow()) throw new Error(c.elsewhere);
      if (!navigator.locks)
        await job(); // only missing on pages without https
      else
        await navigator.locks.request(`starly-${id}`, { ifAvailable: true }, (free) => {
          if (!free) throw new Error(c.otherTab);
          return job();
        });
    } catch (e) {
      ok = false;
      const text = e instanceof Refused ? (c.refused[e.code] ?? e.message) : reasonIn(lang, (e as Error).message);
      // With a hash, it was sent and the answer never came: it may have gone through.
      const unsure = !!(e as { hash?: string }).hash;
      if (alive.current) setError({ at: kind, text: unsure ? c.unsure : text, unsure });
    } finally {
      await Promise.all([loadState(), loadMoves(), loadMine()]);
      lock.current = false;
      if (alive.current) {
        setBusy(null);
        setHalf(null);
      }
    }
    return ok;
  }

  /** With two people behind the treasury, each order waits here until the other one signs it too. */
  const owner = () =>
    people && people.needs > 1
      ? withSecond(ownerOf(demo!), (h) => {
          waitingFor.current = new AbortController();
          setHalf(h);
          return waitingFor.current.signal;
        })
      : ownerOf(demo!);
  const agent = () => Keypair.fromSecret(demo!.agent);
  const start = () =>
    run("agent", async () => {
      const hold = held(s!, demo!.bills ?? []);
      if (s!.paused) await net.setPaused(owner(), id, false);
      let sent = false;
      // Up to a few moves in a row: bringing back and sending out are separate, checked steps.
      for (let i = 0; i < 3; i++) {
        const { plan } = await net.step(agent(), id, hold);
        if (plan.do === "wait") break;
        sent ||= plan.do === "allocate";
      }
      if (sent) setLast({ code: "ok" });
      patch(() => ({ started: true }));
    });
  const back = () =>
    run("back", async () => {
      // Pause first, or the agent would send it out again on its next review.
      if (!s!.paused) await net.setPaused(owner(), id, true);
      const now = await net.state(id);
      for (const v of now.venues) {
        const out = Math.min(v.value, v.rate?.available ?? v.value);
        if (out >= 0.0001) await net.ownerRecall(owner(), id, v.id, out, "Owner brings it back");
      }
      if (now.desk && now.desk.waiting >= 0.0001)
        await net.ownerRecall(owner(), id, DESK, now.desk.waiting, "Owner brings it back");
      patch(() => ({ returned: true }));
    });
  const attempt = (rule: Rule) =>
    run(rule, async () => {
      const target = s!.venues.find((v) => v.allowed);
      const blocked = s!.venues.find((v) => !v.allowed);
      const stranger = networkOf("base"),
        reference = `TEST-${Date.now()}`,
        gate = s!.gate;
      // With the lock on, orders go through it, and a thief needs a signature: here, their own.
      const steal = () => {
        const thief = testSupplier(),
          b = { network: stranger, amount: 5, number: reference, due: Math.floor(Date.now() / 1000) + 3600 },
          wallet = walletBytes(stranger, thief.address);
        return gate
          ? gates.attemptPay(agent(), gate, id, { ...b, signature: signWithKey(thief.key!, id, b) }, wallet)
          : payer.attemptPay(agent(), id, { domain: stranger.domain, wallet: toHex(wallet), amount: 5, reference });
      };
      const put = (place: string, n: number) =>
        gate ? gates.attemptAllocate(agent(), gate, id, place, n) : net.attemptAllocate(agent(), id, place, n);
      const a = await (rule === "payee"
        ? steal()
        : rule === "take"
          ? net.attemptTake(agent(), id, 10)
          : rule === "cap"
            ? put(target!.id, s!.left + 1)
            : put(blocked!.id, 1));
      if (!a.refused) throw new Error(c.notDone);
      // Behind the lock, nobody approved the address because it came out of a stranger's signature.
      const code = gate && a.code === "PayeeNotApproved" ? "NotSigned" : a.code;
      setLast({ code, pay: rule === "payee" });
      patch((d) => ({
        ...(rule === "payee" && gate && a.hash && { faked: a.hash }),
        refusals: [{ rule: code, at: new Date().toISOString(), tx: a.hash }, ...d.refusals].slice(0, 20),
      }));
    });
  const setRules = (kind: "limit" | "keep" | "maxPayment" | "maxFee" | "minPrice", n: number) =>
    run(kind, () =>
      net.setPolicy(owner(), id, {
        ...rulesOf(s!),
        [kind === "limit" ? "cap" : kind === "keep" ? "minIdle" : kind]: n,
      }),
    );

  const approve = (p: NewPayee) =>
    run("approve", async () => {
      // Paying a Stellar account that does not accept this dollar would fail later: say it now.
      if (p.net === "stellar")
        await net.dollarsOf(p.to).catch(() => {
          throw new Error(c.pay.noAccount);
        });
      await payer.approve(owner(), id, networkOf(p.net), p.to, p.name);
    });
  /** A transfer that carries a bill, the agent's or the owner's. */
  const billOfTrip = (x: Transfer): Bill | null => {
    const to = networkOf(x.net),
      bill = x.agent ?? x.bill;
    return bill
      ? { domain: to.domain, wallet: toHex(walletBytes(to, x.to)), amount: x.amount, reference: bill.reference }
      : null;
  };
  const wasPaid = (b: Bill) =>
    transfers.some((x) => {
      const paid = billOfTrip(x);
      return !!paid && sameBill(paid, b);
    });
  const drop = (b: Bill) => patch((d) => ({ bills: (d.bills ?? []).filter((x) => !sameBill(x, b)) }));
  /** The bill is saved first, so a closed tab never loses it, and the contract never pays it twice. */
  const pay = (b: Bill) => {
    const mine = demo && newest().bills?.find((x) => x.sent && sameBill(x, b));
    return mine
      ? payMine(mine)
      : run("pay", async () => {
          // Still here from before: if the network says it is paid, an earlier try of ours went through.
          const tried = newest().bills?.some((x) => sameBill(x, b));
          const keep = (why?: string) =>
            patch((d) => ({ bills: [...(d.bills ?? []).filter((x) => !sameBill(x, b)), { ...b, why }] }));
          keep();
          setNow("");
          const home = networkByDomain(b.domain)!.id === "stellar";
          try {
            const r = await payer
              .settle(agent(), id, b, (p) => p.do === "recall" && setNow(planText(lang, p, usd)))
              // It was paid between our look and our order.
              .catch((e) => {
                if (e instanceof Refused && e.code === "AlreadyPaid") return null;
                throw e;
              });
            if (r && !r.done) return keep(r.plan.reason);
            const paid = r?.plan.do === "pay" ? r.plan : null,
              before =
                !paid && tried
                  ? await net.paymentOf(
                      id,
                      b,
                      fromLedger,
                      transfers.flatMap((x) => x.tx ?? []),
                    )
                  : null;
            // Paid, but the network has not written it down yet: it stays here, and the next look finds it.
            if (tried && !paid && !before && !wasPaid(b)) return keep(c.refused.AlreadyPaid);
            drop(b);
            if (!paid && !tried) throw new Error(c.refused.AlreadyPaid);
            setLast({ code: "ok", pay: true });
            if (!paid && !before) return;
            const hash = before?.tx ?? r!.hash!,
              sentAt = before ? Date.parse(before.at) : (r!.sentAt ?? Date.now());
            track({
              id: hash,
              at: new Date(sentAt).toISOString(),
              net: networkByDomain(b.domain)!.id,
              to: addressOf(b),
              amount: b.amount,
              fee: paid?.fee ?? before!.maxFee ?? 0,
              stage: home ? "arrived" : "sent",
              seconds: home && paid ? Math.round((Date.now() - sentAt) / 1000) : undefined,
              outTx: hash,
              tx: hash,
              agent: {
                name: paid?.name ?? s!.payees.find((p) => payeeKey(p) === payeeKey(b))!.name,
                reference: b.reference,
              },
            });
          } finally {
            setNow("");
          }
        });
  };

  const journey = async (o: Order, from?: Transfer) => {
    const to = networkOf(o.net);
    let fee = from?.fee ?? 0;
    const quote = async () => {
      fee = await cross.fee(to);
      if (o.amount <= fee) throw new Error(c.send.small(usd(fee)));
    };
    // To finish a trip, first we ask Stellar how far it got. Circle's fee only matters if it still has to leave.
    if (!from) await quote();
    setMoving(from?.id ?? "");
    await travel(
      from ?? null,
      {
        outcome: net.outcome,
        withdraw: (signed) => net.withdraw(owner(), id, owner().publicKey(), o.amount, signed),
        prepare: async () => {
          if (from) await quote();
          await cross.prepare(owner(), o.amount);
        },
        burn: (signed) => cross.burn(owner(), to, o.to, o.amount, fee, signed),
      },
      (x) => {
        setMoving(x.id);
        track({ net: o.net, to: o.to, amount: o.amount, bill: from?.bill, ...x, fee });
      },
      forget,
    );
  };
  const sendOut = (o: Order) => run("send", () => journey(o));
  const finish = (x: Transfer) =>
    run("send", async () => {
      const at = newest().transfers?.find((y) => y.id === x.id);
      if (at && isHalfway(at)) await journey(at, { ...at, resumed: true }); // otherwise another tab already finished it
    });
  /** A bill outside the agent's rules: the owner pays this one, and the rules stay as they are. */
  const payMine = (seen: Waiting) => {
    setWay("you");
    return run("send", async () => {
      const b = newest().bills?.find((x) => sameBill(x, seen));
      if (!b) return; // another tab already paid it or removed it
      const to = networkByDomain(b.domain)!,
        home = to.id === "stellar",
        order: Order = { net: to.id, to: addressOf(b), amount: b.amount };
      if (!home) {
        const fee = await cross.fee(to);
        if (b.amount <= fee) throw new Error(c.send.small(usd(fee)));
      }
      let { sent } = b,
        seconds: number | undefined,
        when = 0;
      // An earlier try may have gone through without us hearing about it: ask before paying again.
      if (!sent || (await net.outcome(sent.tx, sent.at)) === "never") {
        await payer.payAsOwner(owner(), id, b, (tx, at) => {
          sent = { tx, at };
          when = Date.now();
          patch((d) => ({ bills: (d.bills ?? []).map((x) => (sameBill(x, b) ? { ...x, sent } : x)) }));
        });
        seconds = Math.round((Date.now() - when) / 1000);
      }
      const { tx, at } = sent!;
      const x: Transfer = {
        ...order,
        id: tx,
        at: new Date(when || at).toISOString(),
        fee: 0,
        stage: home ? "arrived" : "out",
        outTx: tx,
        ...(home && { tx, seconds }),
        ...(b.sent && { resumed: true }),
        bill: { name: s!.payees.find((p) => payeeKey(p) === payeeKey(b))?.name ?? to.name, reference: b.reference },
      };
      // One save for both: the bill is either still waiting or already on its way, never both.
      patch((d) => ({ transfers: [x, ...(d.transfers ?? [])], bills: (d.bills ?? []).filter((y) => !sameBill(y, b)) }));
      if (!home) await journey(order, x);
    });
  };
  // The last trip of the owner, the one moving now, and every one that stopped: each with its button.
  const ownTrips = transfers.filter((x) => !x.agent).filter((x, i) => i === 0 || x.id === moving || isHalfway(x));
  const waiting = (demo?.transfers ?? [])
    .filter((x) => x.stage === "sent" || x.stage === "confirmed")
    .map((x) => x.id)
    .join();
  useEffect(() => {
    if (!waiting) return;
    let on = true;
    const look = () =>
      Promise.all(
        (latestDemo.current?.transfers ?? [])
          .filter((x) => waiting.includes(x.id))
          .map(async (x) => {
            const a = await cross.arrival(x.tx!).catch(() => null);
            if (!on || !a || a.state === x.stage) return;
            track({
              ...x,
              stage: a.state,
              landed: a.tx,
              seconds:
                a.state === "arrived" && !x.resumed && Date.parse(x.at) >= opened.current
                  ? Math.round((Date.now() - Date.parse(x.at)) / 1000)
                  : undefined,
            });
          }),
      );
    look();
    const timer = setInterval(look, 3000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [waiting, track]);

  // While the page is open the agent reviews once a minute, like the one in the terminal.
  const review = useRef(() => {});
  review.current = () => {
    if (!demo || !s || s.paused || away || document.hidden) return;
    // Bills first. The fee is asked again when it pays, so here it only has to be possible.
    const due = (demo.bills ?? []).find((b) => !b.sent && decidePay(s, b, 0).do !== "wait");
    if (due) pay(due);
    else if (demo.started && decide(s, held(s, demo.bills ?? [])).do !== "wait") start();
  };
  useEffect(() => {
    if (!demo) return;
    const timer = setInterval(() => review.current(), 60_000);
    return () => clearInterval(timer);
  }, [!!demo]);

  return {
    c,
    usd,
    s,
    people,
    half,
    mine,
    moves,
    whole,
    busy,
    down,
    away,
    last,
    way,
    setWay,
    now,
    moving,
    ownTrips,
    error,
    clearError: () => setError(null),
    wasPaid,
    // What only the owner's key can do.
    move: (to: "out" | "in", n: number) =>
      run("cash", () =>
        to === "out" ? net.withdraw(owner(), id, owner().publicKey(), n) : net.deposit(owner(), id, n),
      ),
    lockBills: (on: boolean) => run("lock", () => setLock(demo!, owner(), on)),
    askForTwo: (who: string) => run("people", () => net.askForTwo(ownerOf(demo!), [who])),
    addPerson: (who: string) => run("people", () => net.addPerson(owner(), who)),
    askForOne: () =>
      run("people", () =>
        net.askForOne(
          owner(),
          people!.all.filter((x) => x !== ownerKey),
        ),
      ),
    /** The order is not undone: one key alone can do nothing, not even that. It expires by itself. */
    stopWaiting: () => waitingFor.current?.abort(),
    setCompany: (company: string) => patch(() => ({ company })),
    pause: () => run("pause", () => net.setPaused(owner(), id, !s!.paused)),
    setPlace: (v: Holding, on: boolean) => run("place_set", () => net.setVenue(owner(), id, v, on)),
    setPayee: (p: Payee, on: boolean) => run("payee_set", () => payer.setPayee(owner(), id, p, on)),
    bringAgent: () =>
      run("bring", async () => {
        const agent = await takeOver(demo!, owner());
        patch(() => ({ agent }));
      }),
    setRules,
    approve,
    back,
    payMine,
    sendOut,
    finish,
    drop,
    // What the agent does, and what it tries.
    start,
    pay,
    attempt,
  };
}
