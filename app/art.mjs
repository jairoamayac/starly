/** Takes the pictures in public/art with Chrome. Needs `npm run dev` running; pass its address. */
import { execFile } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const site = process.argv[2] ?? "http://localhost:5173";
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out = "public/art", tmp = mkdtempSync(join(tmpdir(), "art-"));
mkdirSync(out, { recursive: true });
const shots = process.argv.length > 3 ? process.argv.slice(3) : ["beat", "work", "stop", "back", "send", "record", "sleep"];
const take = async (s) => {
  const png = join(tmp, `${s}.png`);
  // Chrome sometimes stays open after saving the picture, so it gets a time limit.
  await run(chrome, ["--headless=new", `--user-data-dir=${join(tmp, s)}`, "--use-angle=metal", "--default-background-color=00000000", "--window-size=720,720", "--virtual-time-budget=5000", `--screenshot=${png}`, `${site}/studio.html?shot=${s}`], { timeout: 25_000 }).catch((e) => { if (!e.killed) throw e; });
  await run("cwebp", ["-quiet", "-q", "86", "-alpha_q", "90", png, "-o", join(out, `${s}.webp`)]);
  console.log(`${out}/${s}.webp`);
};
for (let i = 0; i < shots.length; i += 3) await Promise.all(shots.slice(i, i + 3).map(take));
