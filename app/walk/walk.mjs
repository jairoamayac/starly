/**
 * Walks the app as a person would, in a real Chrome and on testnet: npm run walk
 *
 * It builds the page, opens it on a phone in Spanish and on a computer in English, and presses
 * the buttons. The treasury, the ways in and the signed bills (inside a treasury, and the page to cheat them)
 * are walked at the same time, each in its own Chrome.
 * One line per check; it exits with 1 if any fails. Needs Chrome (CHROME_PATH if it is somewhere
 * unusual). About a minute. With SHOTS=folder it leaves pictures of what it saw.
 */
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import { extname, join } from "node:path";
import { Keypair, TransactionBuilder, hash } from "@stellar/stellar-sdk";

const here = new URL(".", import.meta.url).pathname,
  dir = mkdtempSync(join(tmpdir(), "starly-walk-"));
// Only the agent has viem. It signs as MetaMask would, with code that is not ours.
const { generatePrivateKey, privateKeyToAccount } = createRequire(join(here, "../../agent/package.json"))(
  "viem/accounts",
);
const CHROME =
  process.env.CHROME_PATH ??
  [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ].find(existsSync);
if (!CHROME) throw new Error("Chrome was not found. Say where it is with CHROME_PATH");
if (process.env.SHOTS) mkdirSync(process.env.SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The page with email, where the walk's own door.js stands in for Privy, and the page without it. */
const [site, plain] = [
  ["email", "walk"],
  ["plain", ""],
].map(([folder, app]) => {
  const out = join(dir, folder);
  execFileSync("npx", ["vite", "build", "--outDir", out, "--logLevel", "error"], {
    cwd: join(here, ".."),
    env: { ...process.env, VITE_PRIVY_APP_ID: app },
    stdio: "inherit",
  });
  return out;
});
rmSync(join(site, "account"), { recursive: true, force: true });
cpSync(join(here, "door.js"), join(site, "account/index.js"));
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const serve = async (folder) => {
  const server = createServer((q, r) => {
    const path = join(folder, decodeURI(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!path.startsWith(folder) || !existsSync(path)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${server.address().port}/`;
};
const withEmail = await serve(site),
  without = await serve(plain);
let failed = 0;

async function walk(device, { lang, width, height, theme }, part) {
  const name = `${device}, ${part}`,
    profile = join(dir, name),
    began = Date.now();
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--enable-unsafe-swiftshader",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const port = await (async () => {
    for (let i = 0; i < 80; i++) {
      try {
        return readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
      } catch {
        await sleep(250);
      }
    }
    throw new Error("Chrome did not start");
  })();
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl),
    waiting = new Map(),
    errors = [];
  await new Promise((r) => {
    socket.onopen = r;
  });
  socket.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waiting.get(d.id)?.(d.result ?? {});
    if (d.method === "Runtime.bindingCalled") {
      const q = JSON.parse(d.params.payload);
      if (q.ethereum) {
        ethereum(q).then((r) => see(`ethereum.answers[${q.ethereum}](${JSON.stringify(r)})`));
        return;
      }
      // A slow computer: the wallet does not say in time that it is here.
      if (q.type === "REQUEST_CONNECTION_STATUS" && wallet.slow-- > 0) return;
      see(
        `postMessage(${JSON.stringify({ source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: q.messageId, ...answer(q) })}, location.origin)`,
      );
    }
    if (d.method === "Runtime.exceptionThrown")
      errors.push(d.params.exceptionDetails.exception?.description?.split("\n")[0]);
  };
  // A wallet extension: the page asks it as it would ask a real one, and the key stays out here.
  const wallet = { key: Keypair.random(), asked: 0, no: false, slow: 0 };
  const answer = (q) => {
    if (q.type === "REQUEST_CONNECTION_STATUS") return { isConnected: true };
    // A supplier's bill on Stellar: the wallet signs the call it was shown, and sends nothing.
    if (q.type === "SUBMIT_AUTH_ENTRY")
      return {
        signedAuthEntry: Buffer.from(wallet.key.sign(hash(Buffer.from(q.entryXdr, "base64")))).toString("base64"),
        signerAddress: wallet.key.publicKey(),
      };
    if (q.type !== "SUBMIT_TRANSACTION") return { publicKey: wallet.key.publicKey() };
    wallet.asked++;
    if (wallet.no) return { apiError: { code: -4, message: "The user rejected this request." } };
    const tx = TransactionBuilder.fromXDR(q.transactionXdr, q.networkPassphrase);
    tx.sign(wallet.key);
    return { signedTransaction: tx.toXDR(), signerAddress: wallet.key.publicKey() };
  };
  // And one of an Ethereum-style network, for the supplier who signs bills.
  const supplier = privateKeyToAccount(generatePrivateKey());
  const ethereum = async ({ method, params }) => {
    if (method === "eth_requestAccounts") return [supplier.address];
    if (method !== "eth_signTypedData_v4") throw new Error(method);
    const { EIP712Domain, ...types } = JSON.parse(params[1]).types;
    return supplier.signTypedData({ ...JSON.parse(params[1]), types });
  };
  let n = 0;
  const cmd = (method, params = {}) =>
    new Promise((r) => {
      waiting.set(++n, r);
      socket.send(JSON.stringify({ id: n, method, params }));
    });
  const see = async (js) =>
    (await cmd("Runtime.evaluate", { expression: js, returnByValue: true, awaitPromise: true })).result?.value;
  const say = (ok, what, more = "") => {
    if (!ok) failed++;
    console.log(
      `${ok ? "ok  " : "FAIL"} ${name.padEnd(18)} ${String(Math.round((Date.now() - began) / 1000)).padStart(3)}s  ${what} ${more}`,
    );
    return ok;
  };
  /** Waits until it is true on the page. Whatever comes later depends on it, so a miss ends the walk. */
  const until = async (what, js, seconds = 30, look = see) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200))
      if ((await look(`!!(${js})`)) === true) return say(true, what);
    say(
      false,
      what,
      await look(
        "[...document.querySelectorAll('.ub-err, .ub-error')].map((x) => x.innerText).join(' ') || location.hash",
      ),
    );
    throw new Error("stopped");
  };
  const find = (selector, text = "") =>
    `[...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.offsetParent !== null && !x.disabled && x.innerText.includes(${JSON.stringify(text)}))`;
  const press = async (selector, text) => {
    for (let i = 0; i < 150; i++) {
      if (await see(`(() => { const b = ${find(selector, text)}; b?.click(); return !!b; })()`)) return;
      await sleep(200);
    }
    say(
      false,
      `there is no button ${selector} ${text ?? ""}`,
      await see(
        "location.hash + ' ' + [...document.querySelectorAll('button')].filter((x) => x.offsetParent).map((x) => x.innerText.trim() + (x.disabled ? ' (off)' : '')).join(' | ')",
      ),
    );
    throw new Error("stopped");
  };
  /** Like `press`, it waits for the field: on a slow computer it can come after the button that opens it. */
  const type = async (selector, value) => {
    for (let i = 0; i < 150; i++) {
      if (
        await see(
          `(() => { const i = document.querySelector(${JSON.stringify(selector)}); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`,
        )
      )
        return;
      await sleep(200);
    }
    say(false, `there is no field ${selector}`);
    throw new Error("stopped");
  };
  const shot = async (what, on = cmd) => {
    if (process.env.SHOTS) {
      await sleep(700);
      writeFileSync(
        join(process.env.SHOTS, `${device}-${what}.png`),
        Buffer.from((await on("Page.captureScreenshot", { format: "png" })).data, "base64"),
      );
    }
  };
  /** Another tab of the same browser, next to the first one: for what two people do at the same time. */
  const another = async (url) => {
    const opened = await (
      await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })
    ).json();
    const line = new WebSocket(opened.webSocketDebuggerUrl),
      answers = new Map();
    await new Promise((r) => {
      line.onopen = r;
    });
    line.onmessage = (m) => {
      const d = JSON.parse(m.data);
      answers.get(d.id)?.(d.result ?? {});
    };
    let i = 0;
    const cmd = (method, params = {}) =>
      new Promise((r) => {
        answers.set(++i, r);
        line.send(JSON.stringify({ id: i, method, params }));
      });
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    return {
      cmd,
      see: async (js) =>
        (await cmd("Runtime.evaluate", { expression: js, returnByValue: true, awaitPromise: true })).result?.value,
    };
  };
  const kept = () => see("JSON.parse(localStorage.getItem('starly_demo') ?? 'null')");
  const fits = async (where) =>
    say((await see("document.documentElement.scrollWidth - innerWidth")) <= 0, `nothing hangs off the side, ${where}`);
  const T = (en, es) => (lang === "es" ? es : en);
  const HOME = "document.querySelector('.on-story') && !document.querySelector('.ub-out')",
    TREASURY = "document.querySelector('.ub-balance') && !document.querySelector('.ub-setup')",
    CODE = ".ub-signin input[autocomplete=one-time-code]";
  const signIn = async (email) => {
    await type(".ub-signin input[type=email]", email);
    await press(".ub-signin .gold");
    await until("the code is asked for", `document.querySelector('${CODE}')`, 10);
    await type(CODE, "123456");
    await press(".ub-signin .gold");
  };

  try {
    await cmd("Page.enable");
    await cmd("Runtime.enable");
    await cmd("Runtime.addBinding", { name: "toExtension" });
    await cmd("Page.addScriptToEvaluateOnNewDocument", {
      source:
        `if (location.protocol !== "about:") { localStorage.lang ??= "${lang}"; localStorage.theme ??= "${theme}"; }` +
        'addEventListener("message", (e) => { if (e.data?.source === "FREIGHTER_EXTERNAL_MSG_REQUEST") toExtension(JSON.stringify(e.data)); })' +
        (part === "guide" || part === "bills"
          ? ';{ const real = fetch; window.fetch = async (...a) => { const r = await real(...a); if (window.cut && String(a[1]?.body ?? "").includes("sendTransaction")) { window.cut++; throw new TypeError("Failed to fetch"); } return r; }; }'
          : "") +
        (/bills|signed/.test(part) && device === "computer"
          ? ";window.ethereum = { n: 0, answers: {}, request(q) { return new Promise((r) => { this.answers[++this.n] = r; toExtension(JSON.stringify({ ...q, ethereum: this.n })); }); } };"
          : ""),
    });
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await cmd("Page.navigate", { url: part === "wallet" ? without : withEmail });

    await until("the address opens the home page", HOME);
    if (part === "treasury") {
      await fits("in the home page");
      const example = ".ub-shift-screen";
      await press(".ub-shift-orders button", T("Take all", "Llevarse"));
      await until(
        "the example refuses the thief and keeps the money",
        `document.querySelector('${example} li.no') && document.querySelector('${example} strong').innerText.replace(/\\D/g, "") === "50000"`,
        5,
      );
      await press(".ub-shift-orders button", T("Pay the designer", "Pagarle"));
      await until(
        "and pays who was approved",
        `document.querySelector('${example} li.ok') && document.querySelector('${example} strong').innerText.replace(/\\D/g, "") === "48800"`,
        5,
      );
      await press(".on-story main .ub-btn");
      await until("a demo opens", TREASURY, 120);
      const demo = await kept();
      for (const [way, js] of [
        ["the button", "document.querySelector('.ub-out').click()"],
        ["the logo", "document.querySelector('.ub-brand').click()"],
        ["the browser's Back", "history.back()"],
      ]) {
        await see(js);
        await until(`home with ${way}`, HOME, 10);
        await press(".on-story main .ub-btn");
        await until("and in again", TREASURY, 20);
      }
      await press(".ub-card .ub-btn.gold", T("Put it to work", "Ponerlo a rendir"));
      await until(
        "the agent puts money to work",
        "document.querySelector('.ub-balance dd').innerText.match(/[1-9]/) && !document.querySelector('.ub-spin')",
        90,
      );
      await press(".ub-guide .gold", T("Give it the bill", "Darle la factura"));
      await until(
        "the guided payment reaches Base",
        "JSON.parse(localStorage.getItem('starly_demo')).transfers?.[0]?.stage === 'arrived' && document.querySelector('.ub-guide li p a') && !document.querySelector('.ub-spin')",
        180,
      );
      await press(".ub-tabs button", T("Send", "Enviar"));
      await press(".ub-send .ub-between .ub-btn.small", T("Approve someone", "Aprobar a alguien"));
      await until(
        "approving somebody says that they could sign their bills",
        `document.querySelector('.ub-approve .ub-inline')?.innerText === ${JSON.stringify(T("See the lock", "Ver el candado"))}`,
        10,
      );
      await shot("approve");
      await press(".ub-send .ub-between .ub-btn.small", T("Cancel", "Cancelar"));
      const bill = async (amount) => {
        await type(".ub-send .ub-fields input", amount);
        await press(".ub-send form .ub-btn.gold", T("Give the bill", "Darle la factura"));
      };
      // One for another day: it waits, it says how much its money makes, and it can still go today.
      const when = new Date(Date.now() + 10 * 864e5);
      const day = [when.getFullYear(), when.getMonth() + 1, when.getDate()].map((n) => String(n).padStart(2, "0"));
      await type(".ub-when input", day.join("-"));
      await until(
        "a bill for another day says what its money makes until then",
        `document.querySelector('.ub-send form > .ub-muted')?.innerText.includes(${JSON.stringify(T("10 days", "10 días"))})`,
        10,
      );
      await shot("scheduled");
      await bill("10");
      await until(
        "and it waits for its day",
        "JSON.parse(localStorage.getItem('starly_demo')).bills?.some((b) => b.amount === 10 && b.payOn && b.why) && !document.querySelector('.ub-send .ub-ask .ub-btn.ink') && !document.querySelector('.ub-spin')",
        60,
      );
      await press(".ub-send .ub-ask .ub-btn", T("Pay it now", "Pagarla ya"));
      await until(
        "or goes out now if the owner prefers",
        "JSON.parse(localStorage.getItem('starly_demo')).transfers?.some((x) => x.amount === 10) && !document.querySelector('.ub-send .ub-ask') && !document.querySelector('.ub-spin')",
        180,
      );
      await bill("70");
      await until(
        "a bill on Base is paid, and its dollars arrive",
        "document.querySelector('.ub-took') && JSON.parse(localStorage.getItem('starly_demo')).transfers?.some((x) => x.amount === 70 && x.stage === 'arrived') && !document.querySelector('.ub-spin')",
        180,
      );
      await bill("120");
      await until(
        "a bill over the limit waits for the owner instead",
        "document.querySelector('.ub-send .ub-ask .ub-btn.ink')?.offsetParent && !document.querySelector('.ub-spin')",
        60,
      );
      await press(".ub-tries button", T("Pay someone you never approved", "Pagarle a alguien que nunca aprobaste"));
      await until(
        "the network refuses a payment to a stranger",
        "JSON.parse(localStorage.getItem('starly_demo')).refusals[0]?.rule === 'PayeeNotApproved' && document.querySelector('main a[href*=\"/tx/\"]')",
        90,
      );
      await press(".ub-send .ub-ask .ub-btn.ink");
      await until(
        "the owner pays that bill, and its dollars arrive",
        "JSON.parse(localStorage.getItem('starly_demo')).transfers?.some((x) => x.bill && x.amount === 120 && x.stage === 'arrived') && !document.querySelector('.ub-spin')",
        240,
      );
      say(!(await see("!!document.querySelector('.ub-err')")), "without stopping halfway");
      await see("location.hash = 'console/risk'");
      await until(
        "the console opens the same treasury",
        `document.querySelector('.ub-dev-pick select')?.value === "${demo.id}" && document.querySelector('.ub-dev input[type=range]')`,
        30,
      );
      await see("location.hash = 'console/ai'");
      await until(
        "the console says how to connect an AI",
        "document.querySelector('.ub-dev pre')?.innerText.includes('git clone')",
        10,
      );
      await shot("ai");
      say(
        await see(`document.querySelector('.ub-dev pre').innerText.includes("treasury -- join ${demo.id}")`),
        "with the commands for this same treasury",
      );
      // What "join" prints on somebody's server: the address of its agent.
      await type(".ub-dev form input", Keypair.random().publicKey());
      await press(".ub-dev form .gold");
      await until("the owner lets their server's agent move it", "document.querySelector('.ub-dev .ub-said')", 60);
      await see("location.hash = 'console/try'");
      await until(
        "the console says another agent moves it",
        "document.querySelector('.ub-look') && document.querySelector('.ub-try .gold')",
        15,
      );
      await press(".ub-try .gold");
      await until(
        "and a payment from here gets a no, in words",
        `document.querySelector('.ub-said.no')?.innerText.includes("${T("Another agent works", "Ahora trabaja otro agente")}")`,
        30,
      );
      await shot("away");
      await press(".ub-look .ub-btn");
      await press(".ub-note .ub-btn.gold");
      await until(
        "and the work comes back to this browser",
        "document.querySelector('.ub-balance') && !document.querySelector('.ub-note .ub-btn.gold')",
        60,
      );
      await fits("in the console");
    } else if (part === "guide") {
      // What somebody new does: the five steps on the first screen, to the end.
      const saved = "JSON.parse(localStorage.getItem('starly_demo'))",
        free = "!document.querySelector('.ub-spin')",
        next = () => press(".ub-guide .gold");
      await press(".on-story main .ub-btn");
      await until("a demo opens", TREASURY, 120);
      await shot("guide");
      await next();
      await until("one, the agent puts money to work", `${saved}.started && ${free}`, 90);
      // The payment goes out, and the answer never comes back.
      await see("window.cut = 1");
      await next();
      await until("a payment without an answer says so", `document.querySelector('.ub-err') && ${free}`, 60);
      say((await see("window.cut")) > 1 && !(await see(`${saved}.transfers?.length`)), "and nothing is counted yet");
      await see("window.cut = 0");
      await next();
      await until("two, it pays a bill on Base, and only once", `${saved}.transfers?.[0]?.id && ${free}`, 90);
      await press(".ub-guide .ub-tries button", T("Go over the limit", "Pasarse del límite"));
      await until("three, a forbidden order is refused", `${saved}.refusals.length && ${free}`, 60);
      await next();
      await until(
        "four, the lock of signed bills is on",
        `document.querySelector('.ub-guide li.on p')?.innerText.match(/${T("Now be the thief", "Ahora haz de ladrón")}/) && ${free}`,
        60,
      );
      await shot("guide-lock");
      await fits("in the guide");
      await next();
      await until("and a made-up bill is refused", `${saved}.faked && ${free}`, 60);
      await next();
      await until("five, everything comes back", `document.querySelector('.ub-finish') && ${free}`, 90);
      await shot("guide-end");
      await press(".ub-finish .ink");
      await until("and it ends where a supplier can be asked for a bill", "document.querySelector('.ub-asked')", 10);
    } else if (part === "email") {
      // Someone who wants to come back.
      const email = `walk-${device}-${Date.now()}@example.com`;
      await fits("at home");
      await shot("home");
      await press(".ub-enter");
      await until("it finds the wallets of this browser", "document.querySelector('.ub-wallets button')");
      await shot("signin");
      await signIn(email);
      await until("signing in opens a treasury of their own", `${TREASURY}`, 120);
      const mine = await kept();
      say(/^G/.test(mine.owner), "the owner's key is not in the page");
      await see(
        "localStorage.removeItem('starly_demo'); localStorage.removeItem('starly_projects'); localStorage.removeItem('walk_in'); location.hash = ''",
      );
      await cmd("Page.reload");
      await until("another computer, with nothing saved", HOME);
      await press(".ub-enter");
      await signIn(email);
      await until(
        "the email finds the same treasury",
        `${TREASURY} && JSON.parse(localStorage.getItem('starly_demo'))?.id === "${mine.id}"`,
        60,
      );
      await see("localStorage.removeItem('walk_in')");
      await press(".ub-card.lilac .ub-btn.small");
      await until(
        "without a session, it asks who it is before signing",
        "document.querySelector('.ub-signin[open]')",
        15,
      );
      await signIn(email);
      await until(
        "and the owner pauses the agent",
        `document.querySelector('.ub-plan').innerText.match(/${T("Paused", "En pausa")}/)`,
        45,
      );
      // The console, from the home page: with the email, and with Google.
      const leave = async () => {
        await see(
          "localStorage.removeItem('starly_demo'); localStorage.removeItem('starly_projects'); localStorage.removeItem('walk_in'); sessionStorage.clear(); location.hash = ''",
        );
        await cmd("Page.reload");
        await sleep(300);
        await until("signed out, back home", HOME);
      };
      const inConsole = `location.hash === "#console/home" && document.querySelector('.ub-dev-pick select')?.value === "${mine.id}" && document.querySelectorAll('.ub-path li').length === 4`;
      await leave();
      await press(".ub-panel .ub-switch");
      await until("the home page shows what switching a key off does", "document.querySelector('.ub-panel em.no')", 5);
      await fits("at home, with the console");
      await press(".ub-control.lilac .ub-btn.ink");
      await signIn(email);
      await until("the email opens the console itself", inConsole, 60);
      await press(".ub-dev aside button", T("Sign out", "Cerrar sesión"));
      await until("the console can sign out", `${HOME} && !localStorage.getItem('starly_demo')`, 15);
      await leave();
      await see(`localStorage.setItem('walk_google', '${email}'); location.hash = 'console'`);
      await press(".ub-come .ub-btn");
      await press(".ub-signin .ub-google");
      await until("and so does Google, after leaving the page", inConsole, 60);
      say(!(await see("location.search")), "with nothing left in the address");
      // A key: made, used, and switched off from the summary.
      await see("location.hash = 'console/keys'");
      await press(".ub-dev-page > header .gold");
      await until("the form of a key", "document.querySelector('.ub-form input')", 15);
      await type(".ub-form input", "Walk");
      await press(".ub-form .gold");
      await until("a key is made", "document.querySelector('.ub-made')", 15);
      await see("location.hash = 'console/home'");
      await press(".ub-quick .ub-switch");
      await until(
        "the summary switches it off",
        "document.querySelector('.ub-quick .ub-switch').getAttribute('aria-checked') === 'false'",
        15,
      );
      await shot("console");
      await fits("in the summary");
      await see("location.hash = 'console/try'");
      await until(
        "the playground offers the key only while it is on",
        "document.querySelector('.ub-try select') && !document.querySelector('.ub-try select').innerText.includes('Walk')",
        15,
      );
      await press(".ub-try .gold");
      await until("and says the answer in words", "document.querySelector('.ub-said')?.innerText.length > 10", 30);
    } else if (part === "people") {
      // Two people behind the treasury: one asks in one tab, and the other approves in another.
      const idle = "!document.querySelector('.ub-spin') && !document.querySelector('.ub-wait')",
        two = (more = "") => `document.querySelectorAll('.ub-lock')[1]${more}`,
        limit = "document.querySelector('.ub-card.gold strong')?.innerText";
      await press(".on-story main .ub-btn");
      await until("a demo opens", TREASURY, 120);
      await press(".ub-tabs button", T("Rules", "Reglas"));
      await until("the rules open", two());
      await see(`${two(".querySelector('.gold')")}.click()`);
      await until("a second person joins", `${two()}.classList.contains("lilac") && ${idle}`, 60);
      say(
        (await see(`[...document.querySelectorAll('.ub-signers b')].map((x) => x.innerText).join()`)) ===
          T("You,Your test person", "Tú,Tu persona de prueba"),
        "and the card names everybody who can sign",
      );
      await shot("two");
      await fits("with two people");
      const was = await see(limit);
      await press(".ub-card.gold button");
      await type(".ub-card.gold input", "300");
      await press(".ub-card.gold form button");
      await until("a change waits for the other person", "document.querySelector('.ub-wait a')", 40);
      say((await see(limit)) === was || !(await see(limit)), "and nothing has changed yet");
      await shot("waits");
      await fits("while it waits");
      const second = await another(await see("document.querySelector('.ub-wait a').href"));
      await until(
        "they read the change in the order itself",
        "document.querySelector('.ub-sign .gold') && document.querySelector('.ub-order dd s') && document.querySelector('.ub-order dl').innerText.includes('$300')",
        40,
        second.see,
      );
      await shot("order", second.cmd);
      say(
        (await second.see("document.documentElement.scrollWidth - innerWidth")) <= 0,
        "nothing hangs off the side, in the order",
      );
      await second.see("document.querySelector('.ub-sign .gold').click()");
      await until("they approve it", "document.querySelector('.ub-order.signed')", 60, second.see);
      await until("and only then it changes", `${limit}.includes("300") && ${idle}`, 40);
      await see(`${two(".querySelector('.ub-btn')")}.click()`);
      await until("going back to one person also waits", "document.querySelector('.ub-wait a')", 40);
      await press(".ub-wait button:last-child");
      await until("and whoever asked can stop waiting", `${idle} && ${two()}.classList.contains("lilac")`, 60);
      await see(`${two(".querySelector('summary')")}.click()`);
      await see(`${two(".querySelector('details .gold')")}.click()`);
      await until("a third person can join", "document.querySelector('.ub-wait a')", 40);
      const again = await another(await see("document.querySelector('.ub-wait a').href"));
      await until(
        "the second person sees who it is",
        "document.querySelector('.ub-order dl')?.innerText.match(/G\\w{55}/) && document.querySelector('.ub-sign .gold')",
        40,
        again.see,
      );
      await again.see("document.querySelector('.ub-sign .gold').click()");
      await until("they say yes", "document.querySelector('.ub-order.signed')", 60, again.see);
      await until("and one lost key leaves nobody out", `!${two(".querySelector('details')")} && ${idle}`, 40);
      await shot("three");
      await press(".ub-tabs button", T("Overview", "Resumen"));
      await press(".ub-guide .gold");
      await until(
        "the agent needs nobody to do its work",
        "document.querySelector('.ub-balance dd').innerText.match(/[1-9]/) && !document.querySelector('.ub-spin')",
        90,
      );
    } else if (part === "signed") {
      // The lock in the app: the owner turns it on, and the supplier signs from a link.
      const saved = "JSON.parse(localStorage.getItem('starly_demo'))",
        tab = (en, es) => press(".ub-tabs button", T(en, es));
      await press(".on-story main .ub-btn");
      await until("a demo opens", TREASURY, 120);
      await tab("Rules", "Reglas");
      await until(
        "before, a thief could send money to the supplier",
        "document.querySelector('.ub-worst div:nth-child(2) dd').innerText.match(/[1-9]/)",
      );
      await shot("lock-off");
      // The phone turns it on from where the bill is asked for. With it off, the page does not promise an email there.
      if (device === "phone") {
        await tab("Send", "Enviar");
        say(
          !(await see("/correo|email/.test(document.querySelector('.ub-asked h2 + p').innerText)")),
          "with the lock off, nobody is told that a supplier can sign with an email",
        );
        await shot("ask-off");
        await press(".ub-asked .ub-inline", T("turn it on", "encenderlo"));
        await until(
          "the lock turns on from there",
          `${T("/with their email/", "/con su correo/")}.test(document.querySelector('.ub-asked h2 + p').innerText)`,
          60,
        );
        await tab("Rules", "Reglas");
      } else await press(".ub-lock .ub-btn.gold");
      await until(
        "with the lock on, the stolen key takes out nothing",
        "document.querySelector('.ub-lock.lilac') && !document.querySelector('.ub-worst div:nth-child(2) dd').innerText.match(/[1-9]/) && !document.querySelector('.ub-spin')",
        60,
      );
      await shot("lock-on");
      await fits("in the rules");
      for (const [what, en, es, code] of [
        [
          "a stranger's bill, signed by the thief",
          "Pay someone you never approved",
          "Pagarle a alguien que nunca aprobaste",
          "NotSigned",
        ],
        ["more than the limit", "Go over the limit", "Pasarse del límite", "OverCap"],
      ]) {
        await press(".ub-tries button", T(en, es));
        await until(
          `the network refuses ${what}`,
          `${saved}.refusals[0]?.rule === "${code}" && !document.querySelector('.ub-spin')`,
          60,
        );
      }
      await tab("Overview", "Resumen");
      await press(".ub-guide .gold");
      await until(
        "the same agent still puts money to work",
        "document.querySelector('.ub-balance dd').innerText.match(/[1-9]/) && !document.querySelector('.ub-spin')",
        90,
      );
      await tab("Send", "Enviar");
      say(!(await see("!!document.querySelector('.ub-send .ub-fields')")), "nobody can type a bill by hand now");
      await type(".ub-asked input", "Walk & Co");
      await shot("ask");
      await fits("where it asks for a bill");
      const ask = await see("document.querySelector('.ub-asked a.ub-btn').href");
      await see(`location.href = ${JSON.stringify(ask)}`);
      await until(
        "the link opens a page for the supplier",
        "document.querySelector('.ub-sign') && document.querySelector('h1').innerText.includes('Walk & Co')",
      );
      // On the phone they get paid on Stellar, which is what the page offers first. On the computer, on Base.
      const home = device === "phone";
      say(
        (await see("document.querySelector('.ub-nets [aria-checked=true]').innerText")).trim() === "Stellar",
        "and they can get paid on Stellar",
      );
      const example = await see("document.querySelector('.ub-sign label:nth-of-type(1) input').value");
      say(
        example && !["Design studio", "Estudio de diseño"].includes(example),
        "the example is not somebody that the demo already pays",
      );
      if (!home) await press(".ub-nets button", "Base");
      await type(".ub-sign label:nth-of-type(1) input", "Studio Norte");
      await type(".ub-sign .ub-fields label:nth-child(1) input", "45");
      await type(".ub-sign .ub-fields label:nth-child(2) input", "sn - 7");
      await shot("sign");
      await fits("on the supplier's page");
      const signedIt =
        "document.querySelector('.ub-bill.signed') && document.querySelector('a.ub-btn[href^=\"#signed\"]')";
      if (home) await press(".ub-sign .ub-btn", "billetera de prueba");
      else await press(".ub-sign .ub-btn.gold");
      await until("they sign it", signedIt, 60);
      await shot("signed");
      const back = await see("document.querySelector('a.ub-btn[href^=\"#signed\"]').href");
      if (device === "computer")
        say(
          (await see("document.querySelector('.ub-bill small').innerText"))
            .toLowerCase()
            .includes(supplier.address.slice(-4).toLowerCase()),
          "with a wallet of their own",
        );
      const who = "document.querySelector('.ub-asked .ub-bill small')?.innerText";
      await see(`location.href = ${JSON.stringify(back.replace("amount=45", "amount=95"))}`);
      if (home) {
        await until(
          "a bill that was changed on the way is not taken",
          "document.querySelector('.ub-asked .ub-err')",
          30,
        );
        await see(`location.href = ${JSON.stringify(back)}`);
        await until("the company can open the real one", who);
      } else {
        await until("the company can open it", who, 30);
        const forged = await see(who);
        await see(`location.href = ${JSON.stringify(back)}`);
        await until(
          "a bill that was changed on the way shows another signer",
          `${who} && ${who} !== ${JSON.stringify(forged)}`,
        );
      }
      await shot("came");
      await fits("with the signed bill");
      await press(".ub-asked .ub-btn.gold");
      await until(
        "the owner approves them once, and the agent pays",
        `${saved}.transfers?.[0]?.agent?.reference === "SN-7" && !document.querySelector('.ub-spin')`,
        120,
      );
      await until(
        `and it reaches the supplier on ${home ? "Stellar" : "Base"}`,
        `${saved}.transfers[0].stage === "arrived"`,
        180,
      );
      say((await see("location.hash")) === "#treasury", "the signed link is gone from the address");
      await type(".ub-asked label:nth-of-type(2) input", back);
      await until("the same bill does not go twice", "document.querySelector('.ub-asked .ub-err')", 10);
      if (home) {
        // Another supplier has no wallet at all, only an email. Their account is opened when they sign.
        const paidTo = await see(`${saved}.transfers[0].to`);
        await see(`location.href = ${JSON.stringify(ask)}`);
        await type(".ub-sign label:nth-of-type(1) input", "Taller Sur");
        await type(".ub-sign .ub-fields label:nth-child(1) input", T("1,200", "1.200"));
        await until(
          "a thousand is a thousand",
          "/1[.,]200[.,]00/.test(document.querySelector('.ub-bill').innerText)",
          5,
        );
        await type(".ub-sign .ub-fields label:nth-child(1) input", "20");
        await type(".ub-sign .ub-fields label:nth-child(2) input", "ts-1");
        await press(".ub-sign .ub-btn", T("Sign with my email", "Firmar con mi correo"));
        await until("the window asks for an email and nothing else", "document.querySelector('.ub-signin[open]')", 10);
        say(
          !(await see("!!document.querySelector('.ub-signin .ub-wallets, .ub-signin .ub-google')")),
          "with no wallets",
        );
        await press(".ub-signin .ub-link");
        await until(
          "closing it signs nothing",
          "!document.querySelector('.ub-signin') && !document.querySelector('.ub-sign .ub-btn:disabled')",
          10,
        );
        say(!(await see("!!document.querySelector('.ub-sign .ub-err')")), "and it is not an error");
        await press(".ub-sign .ub-btn", T("Sign with my email", "Firmar con mi correo"));
        const email = `supplier-${Date.now()}@example.com`;
        await signIn(email);
        await until("a supplier signs with an email, without a wallet", signedIt, 60);
        await shot("email-signed");
        await fits("with their money");
        await see("document.querySelector('a.ub-btn[href^=\"#signed\"]').click()");
        await press(".ub-asked .ub-btn.gold");
        await until(
          "and they are paid too",
          `${saved}.transfers?.[0]?.agent?.reference === "TS-1" && ${saved}.transfers[0].stage === "arrived" && !document.querySelector('.ub-spin')`,
          120,
        );
        await see(`location.href = ${JSON.stringify(ask)}`);
        await until(
          "the link shows them their money",
          "document.querySelector('.ub-purse strong')?.innerText.includes('20')",
          30,
        );
        await shot("purse");
        // On another computer nothing is kept, and the same email finds the same money.
        await press(".ub-sign .ub-inline", T("Use another email", "Usar otro correo"));
        await until("the page forgets them", "!document.querySelector('.ub-purse')", 10);
        const look = () => press(".ub-sign .ub-inline", T("See what I was paid", "Ver lo que me pagaron"));
        await look();
        await signIn(`other-${email}`);
        await until(
          "another email is empty, and the page says why that can be",
          `document.querySelector('.ub-purse')?.innerText.includes(${T('"the email you signed with"', '"el correo con el que firmaste"')})`,
          30,
        );
        await press(".ub-sign .ub-inline", T("Use another email", "Usar otro correo"));
        await until("and lets them go back", "!document.querySelector('.ub-purse')", 10);
        await look();
        await signIn(email);
        await until(
          "their email finds their money again",
          "document.querySelector('.ub-purse strong')?.innerText.includes('20')",
          30,
        );
        say(
          (await see("[...document.querySelectorAll('.ub-sign .ub-btn')].map((x) => x.innerText).join()")).includes(
            email,
          ),
          "and the button says who signs",
        );
        await type(".ub-purse form label:nth-of-type(1) input", "GABC");
        await press(".ub-purse form .ub-btn");
        await until("a wrong account is not taken", "document.querySelector('.ub-purse .ub-err')", 10);
        await type(".ub-purse form label:nth-of-type(1) input", paidTo);
        await press(".ub-purse form .ub-btn");
        await until(
          "and they take it to another account",
          "document.querySelector('.ub-purse [role=status]') && document.querySelector('.ub-purse strong').innerText.match(/^\\$0[.,]00/)",
          60,
        );
        await fits("after moving it");
        await see("location.href = '#treasury'");
      } else {
        // Another supplier, on Stellar, with the wallet they already have. It is new, so the page opens its account.
        await see(`location.href = ${JSON.stringify(ask)}`);
        await type(".ub-sign label:nth-of-type(1) input", "Taller Sur");
        await type(".ub-sign .ub-fields label:nth-child(1) input", "20");
        await type(".ub-sign .ub-fields label:nth-child(2) input", "ts-1");
        await press(".ub-sign .ub-btn.gold", "Varial");
        await until("a supplier on Stellar signs with their own wallet", signedIt, 60);
        await see("document.querySelector('a.ub-btn[href^=\"#signed\"]').click()");
        await press(".ub-asked .ub-btn.gold");
        await until(
          "and they are paid on Stellar",
          `${saved}.transfers?.[0]?.agent?.reference === "TS-1" && ${saved}.transfers[0].stage === "arrived" && !document.querySelector('.ub-spin')`,
          120,
        );
      }
      await tab("Rules", "Reglas");
      await press(".ub-lock .ub-btn", T("Turn it off", "Apagarlo"));
      await until(
        "the owner can turn it off",
        "!document.querySelector('.ub-lock.lilac') && !document.querySelector('.ub-spin')",
        60,
      );
      await tab("Overview", "Resumen");
      await press("main button", T("Pause", "Pausar"));
      await until(
        "the agent can be paused",
        `[...document.querySelectorAll('main button')].some((x) => x.innerText.includes(${JSON.stringify(T("Resume", "Reanudar"))}))`,
        60,
      );
      await tab("Send", "Enviar");
      await shot("paused");
      await press(".ub-note .ub-btn.gold", T("Resume", "Reanudar"));
      await until(
        "and wakes up from the page that pays",
        "!document.querySelector('.ub-note') && document.querySelector('.ub-send')",
        60,
      );
    } else if (part === "bills") {
      const lab = "JSON.parse(localStorage.getItem('starly_bills'))";
      await press(".ub-signed a.ub-btn");
      await press(".ub-bills-top .ub-btn.gold");
      await until("the theft with a false bill opens", "document.querySelector('.ub-theft')", 120);
      await press(".ub-theft li.on button");
      await until(
        "with limits only, a thief cannot pay themselves",
        `${lab}.greedy?.code === "PayeeNotApproved" && document.querySelector('.ub-theft .no a')`,
        60,
      );
      // On the phone the answer never comes back, and the page has to find the payment by itself.
      if (device === "phone") await see("window.cut = 1");
      await press(".ub-theft li.on button");
      await until(
        "but a false bill from somebody approved gets through, once",
        `${lab}.scam && document.querySelector('.ub-theft .paid a')`,
        90,
      );
      if (device === "phone") {
        say((await see("window.cut")) > 1, "even when the answer is lost on the way");
        await see("window.cut = 0");
      }
      await press(".ub-theft li.on button");
      if (device === "computer") {
        // The page closes while the lock goes on. The network knows, and there is only one.
        await sleep(7000);
        await cmd("Page.reload");
        await press(".ub-theft li.on button");
      }
      await until(
        "and with the lock on, another like it is refused",
        `${lab}.gate && ${lab}.again?.code === "PayeeNotApproved" && document.querySelectorAll('.ub-theft li.ok').length === 3`,
        120,
      );
      await shot("theft");
      await fits("with the theft");
      await until("then the three parts open", "document.querySelector('.ub-bills-who')", 20);
      if (device === "computer") {
        await press(".ub-bills-who form .ub-inline");
        await until(
          "a supplier comes with a wallet of their own",
          `${lab}.supplier.address === "${supplier.address.toLowerCase()}" && !${lab}.supplier.key`,
          60,
        );
      }
      await press(".ub-bills-who form .ub-btn.ink");
      await until("the supplier signs a bill", `${lab}.bill?.signature.length === 132`, 30);
      const cheat = async (what, nth, code) => {
        await press(`.ub-bills-who .dark li:nth-child(${nth}) button`);
        await until(
          `refused: ${what}`,
          `Object.values(${lab}.refused)[${nth - 1}]?.code === "${code}" && document.querySelector('.ub-bills-said.no a')`,
          60,
        );
      };
      await cheat("the same bill for more money", 1, "PayeeNotApproved");
      await cheat("a bill that the thief invents and signs", 2, "PayeeNotApproved");
      await cheat("a payment without any bill", 3, "NotOwner");
      if (device === "phone") await see("window.cut = 1");
      await press(".ub-bills-who .lilac .ub-btn.ink");
      await until("the agent pays the real one, and its dollars arrive", `${lab}.paid[0]?.landed`, 180);
      if (device === "phone") {
        say((await see("window.cut")) > 1, "and this answer was lost too");
        await see("window.cut = 0");
      }
      await cheat("the same bill, twice", 4, "AlreadyPaid");
      await until(
        "what left is the signed bill, and the false one from before the lock",
        `[...document.querySelectorAll('.ub-bills-sum dd')].map((x) => x.innerText).join().replaceAll(",00", ".00") === "$420.00,$40.00,$40.00"`,
        20,
      );
      await shot("bills");
      await see("document.querySelector('.ub-bills-who').scrollIntoView()");
      await shot("bills-who");
      await fits("with the bills");
      say(!(await kept()), "and the app's own treasury was never touched");
      await cmd("Page.reload");
      await until(
        "it is still there after a reload",
        "document.querySelectorAll('.ub-bills-who .dark li.no').length === 4",
        20,
      );
    } else {
      // The same, with a wallet instead of an email.
      await press(".ub-enter");
      await until(
        "without Privy, a wallet is the way in",
        "document.querySelector('.ub-wallets button') && !document.querySelector('.ub-signin input')",
      );
      await shot("wallets");
      wallet.slow = 3; // the machine that runs this can add a few of its own
      await press(".ub-wallets button", "Varial");
      await until(
        "a wallet that is slow to answer still opens a treasury of its own",
        `${TREASURY} && JSON.parse(localStorage.getItem('starly_demo'))?.owner === "${wallet.key.publicKey()}"`,
        120,
      );
      say(wallet.asked === 2, "and it only had to approve twice", `${wallet.asked}`);
      wallet.no = true;
      await press(".ub-card.lilac .ub-btn.small");
      await until(
        "when the wallet says no, the page says so",
        "document.querySelector('.ub-signin[open] .ub-err')",
        20,
      );
      await shot("wallet-no");
      wallet.no = false;
      await press(".ub-signin .gold");
      await until(
        "and trying again pauses the agent",
        `document.querySelector('.ub-plan').innerText.match(/${T("Paused", "En pausa")}/)`,
        45,
      );
      say(
        !(await see("Object.values(localStorage).join().includes('" + wallet.key.secret() + "')")),
        "the wallet's key never reached the page",
      );
      // And as the one who was invited to approve with somebody else.
      await see("location.hash = '#join'");
      await until("an invitation asks them to come in", "document.querySelector('.ub-second .ub-btn.gold')");
      await shot("invited");
      await press(".ub-second .ub-btn.gold");
      await press(".ub-wallets button", "Varial");
      await until(
        "and gives them the account to send back",
        `document.querySelector('.ub-second code')?.innerText === "${wallet.key.publicKey()}"`,
        40,
      );
      await shot("joined");
      await fits("in the invitation");
    }
    say(!errors.length, "no errors in the page", errors.join(" | "));
  } catch (e) {
    if (e.message !== "stopped") say(false, e.message);
    await shot("stopped").catch(() => {});
  }
  socket.close();
  chrome.kill();
}

const phone = { lang: "es", width: 390, height: 844, theme: "dark" },
  computer = { lang: "en", width: 1280, height: 860, theme: "light" };
// One part alone: npm run walk -- bills
const only = process.argv.slice(2);
const parts = ["guide", "treasury", "email", "wallet", "signed", "people", "bills"].filter(
  (x) => !only.length || only.includes(x),
);
const walks = parts.flatMap((part) => [() => walk("phone", phone, part), () => walk("computer", computer, part)]);
// Two browsers drown a small machine and eight drown a big one, and wallets give up on a page that takes 2 seconds to answer.
const lane = async () => {
  for (let next = walks.shift(); next; next = walks.shift()) await next();
};
await Promise.all(Array.from({ length: availableParallelism() < 8 ? 1 : 6 }, lane));
await sleep(500);
rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
console.log(failed ? `${failed} failed` : "all checks passed");
process.exit(failed ? 1 : 0);
