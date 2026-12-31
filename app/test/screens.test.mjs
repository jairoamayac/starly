/**
 * What each screen says for each state of a treasury, without a network or a browser. Vite loads
 * the same files that the page runs, and React writes them as HTML. `npm run walk` presses the
 * buttons for real.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const saved = new Map();
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, String(v)),
  removeItem: (k) => saved.delete(k),
};
globalThis.window = {};
globalThis.location = new URL("https://starly.test/");
globalThis.document = { baseURI: "https://starly.test/", querySelector: () => null, documentElement: { dataset: {} } };

let vite, react, html, cards, activity, sign, signed, copy, bills, signer, bill, networks, two, approve, people, core;
before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    logLevel: "error",
  });
  const load = (p) => vite.ssrLoadModule(p);
  react = await import("react");
  html = (await import("react-dom/server")).renderToStaticMarkup;
  cards = await load("/src/treasury/Cards.tsx");
  activity = await load("/src/treasury/Activity.tsx");
  sign = (await load("/src/bills/Sign.tsx")).default;
  signed = (await load("/src/bills/Signed.tsx")).Signed;
  copy = await load("/src/treasury/copy.ts");
  bills = (await load("/src/bills/copy.ts")).BILLS;
  signer = await load("/src/bills/signer.ts");
  bill = await load("../agent/src/treasury/bill.ts");
  networks = await load("../agent/src/treasury/crosschain.ts");
  two = await load("/src/people/Two.tsx");
  approve = await load("/src/people/Approve.tsx");
  people = (await load("/src/people/copy.ts")).PEOPLE;
  core = await load("../agent/src/treasury/core.ts");
});
after(() => vite.close());

test("an amount means the same typed in English or in Spanish", async () => {
  const { amountOf, typed } = await vite.ssrLoadModule("/src/treasury/amount.ts");
  for (const [text, n] of [
    ["40", 40],
    ["12.5", 12.5],
    ["12,50", 12.5],
    ["0.001", 0.001],
    ["0,5", 0.5],
    ["1,200", 1200],
    ["1.200", 1200],
    ["12,000", 12000],
    ["1,200.50", 1200.5],
    ["1.200,50", 1200.5],
    ["$ 1,234,567", 1234567],
    ["1234.567", 1234.567],
  ])
    assert.equal(amountOf(text), n, text);
  for (const text of ["", "abc", "-5", "1,200,50", "1.2.3", "1e3", "12,0000,000", "0x10", "01,200"])
    assert.ok(Number.isNaN(amountOf(text)), text);
  // The plan counts whole dollars and groups them while somebody types: the cents never join in.
  const { wholeOf } = await vite.ssrLoadModule("/src/treasury/amount.ts");
  const type = (text, lang) =>
    [...text].reduce(
      ({ show }, key) => {
        const { n, keep } = wholeOf(show + key);
        return { n, show: keep ? show + key : n ? n.toLocaleString(lang) : "" };
      },
      { n: 0, show: "" },
    ).n;
  for (const lang of ["en-US", "es-CO"])
    for (const text of ["1200", "1,200", "1.200", "1,200.50", "1.200,50", "1200.5", "1200,5"])
      assert.equal(type(text, lang), 1200, `${lang} ${text}`);
  assert.equal(wholeOf("1,20", true).n, 120, "one digit less");
  // A limit that nobody can read is refused. It must never travel as "no limit".
  const { toLimit } = await vite.ssrLoadModule("/src/console/ui.tsx");
  assert.deepEqual(["", "0", "1,200", "abc"].map(toLimit), [null, 0, 1200, "abc"]);
  // What the page itself writes in a field reads back as the same number.
  for (const n of [500, 0.995, 1.005, 100.125, 1234.5, 12.3456789]) assert.equal(amountOf(typed(n)), n);
});

/** What a person reads: the text of the screen, without the marks. */
const read = (screen, props) =>
  html(react.createElement(screen, props))
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const id = "CCV6WRORKIQDNBDN3HVA4IAQV3O27H45G3MY6E7YPLTZXZ4ZWOB2AF4K",
  other = "CAD5VD5ICJTGDJRW632QPGS7B47LBE4L5VZQIFNQ6W43YPBLYJV7NVBP";
const state = (more = {}) => ({
  id,
  owner: "O",
  agent: "A",
  cap: 500,
  used: 0,
  left: 500,
  periodSeconds: 86400,
  periodEndsAt: Date.now() + 3_600_000,
  minIdle: 50,
  maxPayment: 100,
  maxFee: 0.5,
  minPrice: 0,
  price: null,
  payees: [{ domain: 6, wallet: "00".repeat(32), name: "Studio", allowed: true }],
  pays: true,
  paused: false,
  idle: 500,
  principal: 500,
  total: 500,
  earned: 0,
  venues: [],
  ...more,
});
const usd = (n) => `$${n.toFixed(2)}`;
const nothing = () => {};

test("the card of a stolen key shows what could leave, and zero when the lock or the pause is on", () => {
  const worst = (more) => read(cards.Worst, { c: copy.COPY.en, usd, s: state(more) });
  assert.match(worst(), /up to \$450\.00/);
  assert.match(worst({ gate: other }), /approved \$0\.00.*signature on every bill/);
  assert.match(worst({ paused: true }), /approved \$0\.00.*agent is paused/);
  assert.match(worst({ payees: [] }), /\$500\.00/);
});
test("the lock says if it is on, and only its owner gets a button", () => {
  const lock = (on, onSet) => read(cards.Lock, { c: copy.COPY.en, on, busy: null, onSet });
  assert.match(lock(false, nothing), /Off.*Turn it on/);
  assert.match(lock(true, nothing), /On.*Turn it off/);
  assert.doesNotMatch(lock(true), /Turn it/);
  assert.match(read(cards.Lock, { c: copy.COPY.es, on: false, busy: null, onSet: nothing }), /Apagado.*Encenderlo/);
});
test("the guide asks for one thing at a time, and shows the proof of the payment", () => {
  const guide = (demo, started = true) =>
    read(cards.Guide, {
      c: copy.COPY.en,
      usd,
      demo: { refusals: [], ...demo },
      started,
      busy: null,
      attempts: "ATTEMPTS",
      canStart: true,
      canPay: true,
      canReturn: true,
      doing: "",
      onStart: nothing,
      onPay: nothing,
      onBack: nothing,
      next: "NEXT",
      error: null,
    });
  const paid = {
    transfers: [{ id: "ab", net: "base", amount: 20, stage: "arrived", landed: "0x1", seconds: 9, agent: {} }],
  };
  assert.match(guide({}, false), /Put it to work/);
  assert.match(guide({}), /Give it the bill/);
  assert.match(guide(paid), /reached Base in 9 seconds.*ATTEMPTS/);
  assert.match(guide({ ...paid, refusals: [{}] }), /Bring it all back/);
  assert.match(guide({ ...paid, refusals: [{}], returned: "x" }), /NEXT/);
});

test("a made-up bill is refused for its signature, and the lock has its name in the activity", () => {
  const c = copy.COPY.en,
    checks = (code) => read(cards.Checks, { c, code, pay: true, proof: "https://x" });
  assert.match(checks("NotSigned"), /Someone you approved signed the bill ✕.*a stranger signed that bill/);
  assert.doesNotMatch(checks("NotSigned"), /who receives it/);
  assert.match(checks("PayeeNotApproved"), /you never approved who receives it/);
  // The newest first, as the network's record comes.
  const titles = (gate, ...agents) =>
    activity
      .record(
        c,
        "en",
        state({ gate }),
        agents.map((agent, i) => ({ kind: "agent_set", agent, tx: `t${i}`, at: `2026-12-3${1 - i}T00:00:00Z` })),
        [],
        [],
      )
      .map((x) => x.title);
  assert.deepEqual(titles("CGATE", "CGATE", "GKEY"), ["Only signed bills: on", "Agent changed"]);
  assert.deepEqual(titles(undefined, "GKEY", "CGATE"), ["Only signed bills: off", "Only signed bills: on"]);
  assert.deepEqual(titles(undefined, "COTHER"), ["Agent changed"]);
});

const billFrom = (more = {}) => {
  const who = signer.testSupplier(),
    b = {
      network: networks.networkOf("base"),
      amount: 45,
      number: "INV-7",
      due: Math.floor(Date.now() / 1000) + 3600,
      ...more,
    };
  return { who, b: { ...b, signature: signer.signWithKey(who.key, id, b) } };
};
const company = (incoming, more = {}, wasPaid = () => false) =>
  read(signed, {
    lang: "en",
    s: state({ gate: other, ...more }),
    incoming,
    busy: false,
    approving: false,
    wasPaid,
    onCompany: nothing,
    onApprove: nothing,
    onPay: nothing,
    onDone: nothing,
    onRules: nothing,
  });
test("a signed bill shows who signed it: somebody new, somebody approved or somebody switched off", () => {
  const { who, b } = billFrom(),
    link = bill.billLink({ treasury: id, from: "Studio Norte", bill: b }),
    payee = { domain: 6, wallet: bill.signedBy(who.address, b).wallet, name: "Norte", allowed: true };
  assert.equal(signer.whoSigned(id, b), who.address);
  assert.match(company(link), /first bill signed by.*Approve them and give it to the agent/);
  assert.match(company(link, { payees: [payee] }), /signature is from Norte.*Give it to the agent/);
  assert.match(company(link, { payees: [{ ...payee, allowed: false }] }), /You switched Norte off/);
  assert.match(company(link, { gate: undefined }), /only pay signed bills/);
  // The oldest fraud with bills: a supplier you know, with a new account.
  for (const name of ["Studio Norte", "  studio-norte ", "STUDIO  NORTÉ"]) {
    const known = { domain: 6, wallet: "11".repeat(32), name, allowed: true },
      shown = company(link, { payees: [known] });
    assert.match(shown, /already approved.*Call them, at the number you already had.*I called, and it is them/, name);
    assert.doesNotMatch(shown, /first bill signed by/);
  }
  assert.doesNotMatch(company(link, { payees: [{ ...payee, wallet: "11".repeat(32), name: "Sur" }] }), /Careful/);
});
test("a bill that was changed never shows the supplier's address", () => {
  const { who, b } = billFrom();
  for (const change of [
    { amount: 95 },
    { number: "INV-8" },
    { due: b.due + 1 },
    { network: networks.networkOf("arc") },
  ])
    assert.notEqual(signer.whoSigned(id, { ...b, ...change }), who.address);
  assert.notEqual(signer.whoSigned(other, b), who.address);
});
test("a link that cannot be paid says why, and offers no way to pay it", () => {
  const { b } = billFrom(),
    link = (treasury, x = b) => bill.billLink({ treasury, from: "S", bill: x });
  for (const [shown, why] of [
    [company(link(other)), /signed for another treasury/],
    [company(link(id, billFrom({ due: 5 }).b)), /last day to pay that bill went by/],
    [company(link(id), {}, () => true), /already paid/],
    [company("#signed?t=x"), /does not carry a complete signed bill/],
  ]) {
    assert.match(shown, why);
    assert.doesNotMatch(shown, /give it to the agent/i);
  }
});
test("the supplier's page is empty for a supplier, and an example for whoever is only trying it", () => {
  const page = (link) => html(react.createElement(sign, { lang: "en", link })),
    ask = bill.askLink({ treasury: id, company: "Café <b>Uno</b>" });
  assert.match(page(ask), /Sign your bill for Café &lt;b&gt;Uno&lt;\/b&gt;/);
  assert.doesNotMatch(page(ask), /value="40"/);
  saved.set("starly_demo", JSON.stringify({ id, owner: "O", agent: "A", refusals: [] }));
  assert.match(page(ask), /value="40"/);
  saved.clear();
  assert.match(page("#sign?t=x"), /not complete/);
  assert.match(page(bill.billLink({ treasury: other, from: "S", bill: billFrom().b })), /for another browser/);
});
test("the owner's own key is worth everything with one person, and nothing with two", () => {
  const stolen = (on) => read(two.Stolen, { lang: "en", total: usd(on ? 0 : 500), two: on });
  assert.match(stolen(false), /\$500\.00.*With one owner, your key is the whole treasury/);
  assert.match(stolen(true), /\$0\.00.*second person/);
  const card = (needs, more) =>
    read(two.Two, {
      lang: "en",
      owner: "GA",
      people: { all: ["GA", "GB"].slice(0, needs), needs, odd: [] },
      busy: null,
      ...more,
    });
  assert.match(card(1, { onAsk: nothing }), /Off.*Try it with a test person/);
  assert.match(card(2, { onUndo: nothing }), /On.*Go back to one person/);
  assert.match(card(2, { onAdd: nothing }), /If one of the two keys is lost.*Add a third person/);
  const three = read(two.Two, {
    lang: "en",
    owner: "GA",
    people: { all: ["GA", "GB", "GC"], needs: 2, odd: [] },
    busy: null,
    onAdd: nothing,
    onUndo: nothing,
  });
  assert.match(three, /Any two of the three/);
  assert.doesNotMatch(three, /Add a third person/);
  assert.doesNotMatch(card(1), /Try it/);
  // Everybody with a key is named, and one that is enough alone is said to be.
  assert.match(three, /You.*Another person.*Another person/);
  const planted = (needs) => card(needs, { people: { all: ["GA", "GX"], needs, odd: ["GX"] } });
  assert.match(planted(2), /This lock is not closed.*You.*Can sign alone/);
  assert.doesNotMatch(planted(2), /takes nothing out/);
  assert.match(planted(1), /only you and the person you add stay/);
});
test("the second person sees only what changes, with what there was before", () => {
  const rows = (order) => approve.rowsOf({ owner: "GO", treasury: id, ...order }, state(), people.en.page, usd),
    same = { period: 86400, minIdle: 50, maxPayment: 100, maxFee: 0.5, minPrice: 0 };
  assert.deepEqual(rows({ does: "set_policy", cap: 9000, ...same }), [
    { k: "It can move per day", was: "$500.00", now: "$9000.00" },
  ]);
  assert.deepEqual(rows({ does: "set_policy", cap: 500, ...same }), [{ k: "It will be", now: "Nothing changes" }]);
  const out = (to) => rows({ does: "withdraw", amount: 100, to })[1].now;
  assert.match(out("GO"), /owner's own account/);
  assert.match(out("GTHIEF567890"), /Another account, GTHIEF567890/);
  const agent = (to, behind) =>
    approve
      .rowsOf({ owner: "GO", treasury: id, does: "set_agent", agent: to }, state(), people.en.page, usd, behind)
      .map((x) => x.now)
      .join(", ");
  assert.match(agent("CGATE", state().agent), /lock of signed bills, The same as now/);
  assert.match(agent("CGATE", "GTHIEF567890"), /lock of signed bills, GTHIEF567890/);
  assert.doesNotMatch(agent("GTHIEF567890"), /signed bills/);
  assert.equal(rows({ does: "add_person", who: "GTHIEF567890" })[0].now, "GTHIEF567890");
  assert.equal(rows({ does: "one_person", leave: ["GEVA", "GLUIS"] })[1].now, "GEVA, GLUIS");
  // The same address as another kind of place is another place.
  const v = { id: "v", name: "Blend", kind: "Blend", address: "CPOOL", allowed: true },
    at = state({ venues: [v] }),
    place = (x) =>
      approve.rowsOf(
        { owner: "GO", treasury: id, does: "set_venue", ...v, venue: v.id, ...x },
        at,
        people.en.page,
        usd,
      )[0].now;
  assert.equal(place({}), "Blend");
  assert.match(place({ kind: "Other" }), /^Other, /);
  assert.equal(rows({ does: "owner_recall", venue: "v", amount: 5, reason: "Rent" })[2].now, "Rent");
  assert.equal(rows({ does: "set_payee", domain: 6, wallet: "00".repeat(32), allowed: false })[0].now, "Studio");
});
test("a link with an order that hides something has no button to sign it", () => {
  const page = html(react.createElement(approve.default, { lang: "en", link: "#approve?o=AAAA" }));
  assert.match(page, /hides something/);
  assert.doesNotMatch(page, /<button/);
  assert.equal(core.orderIn(core.approveLink("a+b/c==")), "a+b/c");
});
test("the theft with a false bill: one move at a time, and only what the network answered", async () => {
  const { Theft } = await vite.ssrLoadModule("/src/bills/Bills.tsx");
  const c = bills.en,
    t = c.theft,
    nothing = () => {},
    page = (l, more) => ({
      c,
      l,
      usd: copy.money("en"),
      busy: null,
      words: copy.COPY.en.refused,
      onGreedy: nothing,
      onScam: nothing,
      onLock: nothing,
      onAgain: nothing,
      ...more,
    }),
    buttons = (l) => (html(react.createElement(Theft, page(l))).match(/<button/g) ?? []).length,
    says = (l, more) => read(Theft, page(l, more));
  const greedy = { tx: "aa", code: "PayeeNotApproved" },
    scam = { tx: "bb" };
  assert.equal(buttons({}), 1);
  assert.doesNotMatch(says({}), new RegExp(`${c.thief.no}|${t.through}`));
  assert.match(says({ greedy }), new RegExp(c.thief.no));
  assert.ok(says({ greedy, scam }).includes(t.through));
  assert.ok(says({ greedy, scam }).includes(t.lock));
  // The lock is on, and the page closed before the last try: it only offers to repeat.
  assert.ok(says({ greedy, scam, gate: id }).includes(t.repeat));
  assert.ok(!says({ greedy, scam, gate: id }).includes(t.end));
  const all = { greedy, scam, gate: id, again: greedy };
  assert.equal(buttons(all), 0);
  assert.ok(says(all).includes(t.end));
  // Refused for another reason: it says that one.
  assert.ok(says({ greedy: { tx: "aa", code: "OverCap" } }).includes(copy.COPY.en.refused.OverCap));
  assert.ok(!says({ greedy: { tx: "aa", code: "OverCap" } }).includes(t.greedyWhy));
});
test("when the network forgets the first days, the totals come from the contract and the screen says so", async () => {
  const { Activity } = await vite.ssrLoadModule("/src/treasury/Activity.tsx");
  const moves = [
      { kind: "paid", amount: 95, at: "2027-01-02T10:00:00Z", tx: "b" },
      { kind: "deposited", amount: 500, at: "2026-12-28T10:00:00Z", tx: "a" },
    ],
    show = (lang, moves, whole) =>
      read(Activity, {
        c: copy.COPY[lang],
        lang,
        s: { ...state(), principal: 405, earned: 0.13 },
        items: [],
        moves,
        whole,
        loading: false,
        id,
        share: null,
      });
  for (const lang of ["en", "es"]) {
    const a = copy.COPY[lang].activity,
      usd = copy.money(lang);
    const all = show(lang, moves, true);
    assert.ok(all.includes(`${a.put} ${usd(500)}`) && all.includes(`${a.taken} ${usd(95)}`));
    assert.ok(!all.includes(a.week));
    // The first deposit is gone from the list. Saying that nothing was put in would be false.
    const cut = show(lang, moves.slice(0, 1), false);
    assert.ok(cut.includes(`${a.net} ${usd(405)}`) && cut.includes(a.takenWeek) && cut.includes(a.week));
    assert.ok(!cut.includes(`${a.put} ${usd(0)}`));
  }
});

test("both languages say the same things, without the words of the trade", () => {
  const shape = (x) =>
    x && typeof x === "object" ? Object.fromEntries(Object.keys(x).map((k) => [k, shape(x[k])])) : typeof x;
  const words = (x) =>
    typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(words) : [];
  for (const { en, es } of [copy.COPY, bills, people]) {
    assert.deepEqual(shape(es), shape(en));
    for (const text of [...words(en), ...words(es)])
      assert.doesNotMatch(
        text,
        /blockchain|on-chain|smart contract|contrato inteligente|\bhash\b|\bgas\b|\bplata\b/i,
        text,
      );
  }
});

test("the guide of the home page: the plan adds up, and says when Starly does not pay for itself", async () => {
  const { FIRST, planOf, RATES } = await vite.ssrLoadModule("/src/treasury/forecast.ts");
  const { Plan, Result } = await vite.ssrLoadModule("/src/treasury/Plan.tsx");
  const p = planOf({ ...FIRST, refill: true });
  assert.equal(p.keep + p.work, 60_000);
  assert.equal(p.keep, 9231); // two weeks of 20,000 a month
  assert.equal(p.cap, 10_154); // five days to move it all
  assert.equal(p.days, 10); // it keeps half of its limit for payments
  assert.equal(Math.round(p.high), Math.round((p.work * RATES.high * 360.5) / 36_500));
  assert.deepEqual(p.rules, { cap: 85, minIdle: 77 }); // the same, for the 500 of the demo
  assert.equal(p.price, 360);

  // Little money and many bills: the agent can still pay the bills of one week.
  assert.equal(planOf({ ...FIRST, have: 12_000 }).cap, 5000);
  // One payment in eight weeks: it earns until three days before, and pays for two months, the last one a big one.
  const once = planOf({ ...FIRST, use: "once" });
  assert.equal(once.price, 230);
  assert.equal(Math.round(once.high), Math.round((54_000 * RATES.high * 48.5) / 36_500)); // 53 days, less the wait to go in
  // In one week almost nothing has gone in when it has to come back.
  assert.equal(Math.round(planOf({ ...FIRST, use: "once", weeks: 1 }).high), 9);

  // Nobody replaces what the bills take: it works less each month, and only until it runs out.
  const run = planOf(FIRST),
    months = p.work / 20_000;
  assert.equal(run.runs, Math.round((months * 52) / 12));
  assert.equal(Math.round(run.high), Math.round((p.work * RATES.high * ((365 * months) / 24 - 4.5)) / 36_500));
  assert.ok(run.high < p.high / 5);

  for (const lang of ["en", "es"]) {
    const c = copy.COPY[lang].plan,
      says = (more) => read(Result, { lang, a: { ...FIRST, refill: true, ...more }, onUse() {} });
    assert.match(read(Plan, { lang, onUse() {} }), new RegExp(c.wait.slice(0, 12)));
    for (const risk of c.risks) assert.ok(says({}).includes(risk));
    assert.ok(says({}).includes(c.pays.always(copy.money(lang)(360, 0))));
    assert.ok(says({ use: "once" }).includes(c.pays.sometimes(copy.money(lang)(230, 0))));
    assert.ok(says({ have: 4000, use: "later" }).includes(c.pays.never(copy.money(lang)(360, 0))));
    assert.ok(says({ use: "later" }).includes(c.long));
    assert.ok(says({}).includes(c.earnRefill)); // the result says what it takes for granted
    assert.ok(says({ refill: false }).includes(c.earnRun(c.weeksN(run.runs))));
    assert.ok(says({ have: 5000 }).includes(c.short)); // the bills need all of it
    assert.ok(!says({ have: 5000 }).includes(c.open));
  }
});
