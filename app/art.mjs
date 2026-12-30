/** Takes the pictures in public/art with Chrome. Needs `npm run dev` running; pass its address. */
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const site = process.argv[2] ?? "http://localhost:5173";
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SIZE = { "poster-wide": [1800, 900], "poster-tall": [700, 900] };
const shots =
  process.argv.length > 3
    ? process.argv.slice(3)
    : ["starly", "work", "stop", "back", "send", "record", "sleep", "poster-wide", "poster-tall"];
const out = "public/art",
  tmp = mkdtempSync(join(tmpdir(), "art-")),
  port = 9345;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
mkdirSync(out, { recursive: true });

const app = spawn(
  chrome,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(tmp, "profile")}`,
    "--use-angle=metal",
    "--no-first-run",
    "about:blank",
  ],
  { stdio: "ignore" },
);
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await wait(200);
    page = await fetch(`http://127.0.0.1:${port}/json`)
      .then((r) => r.json())
      .then(
        (l) => l.find((x) => x.type === "page"),
        () => null,
      );
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl),
    answers = new Map();
  await new Promise((ok) => (ws.onopen = ok));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    answers.get(d.id)?.(d.result);
  };
  let id = 0;
  const ask = (method, params = {}) =>
    new Promise((ok) => {
      answers.set(++id, ok);
      ws.send(JSON.stringify({ id, method, params }));
    });
  await ask("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const s of shots) {
    const [width, height] = SIZE[s] ?? [720, 720],
      png = join(tmp, `${s}.png`);
    await ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await ask("Page.navigate", { url: `${site}/studio.html?shot=${s}` });
    await wait(3000);
    writeFileSync(png, Buffer.from((await ask("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await promisify(execFile)("cwebp", [
      "-quiet",
      "-m",
      "6",
      "-q",
      "84",
      "-alpha_q",
      "80",
      png,
      "-o",
      join(out, `${s}.webp`),
    ]);
    console.log(`${out}/${s}.webp`);
  }
  ws.close();
} finally {
  app.kill();
  await wait(500);
  rmSync(tmp, { recursive: true, force: true });
}
