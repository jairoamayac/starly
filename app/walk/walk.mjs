/**
 * Walks the app as a person would, in a real Chrome and on testnet: npm run walk
 *
 * It builds the page, opens it on a phone in Spanish and on a computer in English at the same
 * time, and presses the buttons. One line per check; it exits with 1 if any fails. Needs Chrome
 * (CHROME_PATH if it is somewhere unusual). About three minutes.
 */
import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const here = new URL(".", import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), "upbeat-walk-")), site = join(dir, "site");
const CHROME = process.env.CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(existsSync);
if (!CHROME) throw new Error("Chrome was not found. Say where it is with CHROME_PATH");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

execFileSync("npx", ["vite", "build", "--outDir", site, "--logLevel", "error"], { cwd: join(here, ".."), env: { ...process.env, VITE_PRIVY_APP_ID: "walk" }, stdio: "inherit" });
rmSync(join(site, "account"), { recursive: true, force: true });
cpSync(join(here, "door.js"), join(site, "account/index.js"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer((q, r) => {
  const path = join(site, decodeURI(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!path.startsWith(site) || !existsSync(path)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;
let failed = 0;

async function walk(name, { lang, width, height, theme }) {
  const profile = join(dir, name), began = Date.now();
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
  const port = await (async () => { for (let i = 0; i < 80; i++) { try { return readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { await sleep(250); } } throw new Error("Chrome did not start"); })();
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = [];
  await new Promise((r) => { socket.onopen = r; });
  socket.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result ?? {}); if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.split("\n")[0]); };
  let n = 0;
  const cmd = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); socket.send(JSON.stringify({ id: n, method, params })); });
  const see = async (js) => (await cmd("Runtime.evaluate", { expression: js, returnByValue: true, awaitPromise: true })).result?.value;
  const say = (ok, what, more = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(8)} ${String(Math.round((Date.now() - began) / 1000)).padStart(3)}s  ${what} ${more}`); return ok; };
  /** Waits until it is true on the page. Whatever comes later depends on it, so a miss ends the walk. */
  const until = async (what, js, seconds = 30) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) if ((await see(`!!(${js})`)) === true) return say(true, what);
    say(false, what, await see("[...document.querySelectorAll('.ub-err, .ub-error')].map((x) => x.innerText).join(' ') || location.hash"));
    throw new Error("stopped");
  };
  const find = (selector, text = "") => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.offsetParent !== null && !x.disabled && x.innerText.includes(${JSON.stringify(text)}))`;
  const press = async (selector, text) => { for (let i = 0; i < 150; i++) { if (await see(`(() => { const b = ${find(selector, text)}; b?.click(); return !!b; })()`)) return; await sleep(200); } say(false, `there is no button ${selector} ${text ?? ""}`, await see("location.hash + ' ' + [...document.querySelectorAll('button')].filter((x) => x.offsetParent).map((x) => x.innerText.trim() + (x.disabled ? ' (off)' : '')).join(' | ')")); throw new Error("stopped"); };
  const type = (selector, value) => see(`(() => { const i = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const kept = () => see("JSON.parse(localStorage.getItem('upbeat_demo') ?? 'null')");
  const T = (en, es) => (lang === "es" ? es : en);
  const HOME = "document.querySelector('.on-story') && !document.querySelector('.ub-out')", TREASURY = "document.querySelector('.ub-balance') && !document.querySelector('.ub-setup')", CODE = ".ub-signin input[autocomplete=one-time-code]";
  const signIn = async (email) => { await type(".ub-signin input[type=email]", email); await press(".ub-signin .gold"); await until("the code is asked for", `document.querySelector('${CODE}')`, 10); await type(CODE, "123456"); await press(".ub-signin .gold"); };

  try {
    await cmd("Page.enable"); await cmd("Runtime.enable");
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await cmd("Page.navigate", { url });
    await sleep(500);
    await see(`localStorage.setItem("lang", "${lang}"); localStorage.setItem("theme", "${theme}")`);
    await cmd("Page.reload");

    await until("the address opens the home page", HOME);
    await press(".on-story main .ub-btn");
    await until("a demo opens", TREASURY, 120);
    const demo = await kept();
    for (const [way, js] of [["the button", "document.querySelector('.ub-out').click()"], ["the logo", "document.querySelector('.ub-brand').click()"], ["the browser's Back", "history.back()"]]) {
      await see(js); await until(`home with ${way}`, HOME, 10);
      await press(".on-story main .ub-btn"); await until("and in again", TREASURY, 20);
    }
    await press(".ub-card .ub-btn.gold", T("Put it to work", "Ponerlo a rendir"));
    await until("the agent puts money to work", "document.querySelector('.ub-balance dd').innerText.match(/[1-9]/) && !document.querySelector('.ub-spin')", 90);
    await press(".ub-tabs button", T("Send", "Enviar"));
    const bill = async (amount) => { await type(".ub-send .ub-fields input", amount); await press(".ub-send form .ub-btn.gold", T("Give the bill", "Darle la factura")); };
    await bill("80");
    await until("a bill on Base is paid, and its dollars arrive", "document.querySelector('.ub-took') && !document.querySelector('.ub-spin')", 180);
    await bill("120");
    await until("a bill over the limit waits for the owner instead", "document.querySelector('.ub-send .ub-ask .ub-btn.ink')?.offsetParent && !document.querySelector('.ub-spin')", 60);
    await press(".ub-tries button", T("Pay someone you never approved", "Pagarle a alguien que nunca aprobaste"));
    await until("the network refuses a payment to a stranger", "JSON.parse(localStorage.getItem('upbeat_demo')).refusals[0]?.rule === 'PayeeNotApproved' && document.querySelector('main a[href*=\"/tx/\"]')", 90);
    await see("location.hash = 'console/risk'");
    await until("the console opens the same treasury", `document.querySelector('.ub-dev-pick select')?.value === "${demo.id}" && document.querySelector('.ub-dev input[type=range]')`, 30);
    say((await see("document.documentElement.scrollWidth - innerWidth")) <= 0, "nothing hangs off the side");

    // Someone who wants to come back.
    const email = `walk-${name}-${Date.now()}@example.com`;
    await see("document.querySelector('.ub-out').click()"); await until("home", HOME, 10);
    await press(".ub-inline"); await signIn(email);
    await until("signing in opens a treasury of their own", `${TREASURY} && JSON.parse(localStorage.getItem('upbeat_demo')).id !== "${demo.id}"`, 120);
    const mine = await kept();
    say(/^G/.test(mine.owner), "the owner's key is not in the page");
    await see("localStorage.removeItem('upbeat_demo'); localStorage.removeItem('upbeat_projects'); localStorage.removeItem('walk_in'); location.hash = ''"); await cmd("Page.reload");
    await until("another computer, with nothing saved", HOME);
    await press(".ub-inline"); await signIn(email);
    await until("the email finds the same treasury", `${TREASURY} && JSON.parse(localStorage.getItem('upbeat_demo'))?.id === "${mine.id}"`, 60);
    await see("localStorage.removeItem('walk_in')");
    await press(".ub-card.lilac .ub-btn.small"); await until("without a session, it asks who it is before signing", "document.querySelector('.ub-signin[open]')", 15);
    await signIn(email); await until("and the owner pauses the agent", `document.querySelector('.ub-plan').innerText.match(/${T("Paused", "En pausa")}/)`, 45);
    say(!errors.length, "no errors in the page", errors.join(" | "));
  } catch (e) { if (e.message !== "stopped") say(false, e.message); }
  socket.close(); chrome.kill();
}

await Promise.all([walk("phone", { lang: "es", width: 390, height: 844, theme: "dark" }), walk("computer", { lang: "en", width: 1280, height: 860, theme: "light" })]);
server.close();
await sleep(500);
rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
console.log(failed ? `${failed} failed` : "all checks passed");
process.exit(failed ? 1 : 0);
