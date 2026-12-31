/**
 * The decisions in docs/adr, checked by a machine. If one of these fails, either the change
 * breaks the architecture or the decision needs a new record.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { REFUSALS } from "./core.ts";

const text = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
/** What a file imports. `types` are erased when it is built, so they do not count as weight. */
const imports = (path: string) =>
  [...text(path).matchAll(/^(?:import|export)\s+(type\s)?[^;]*?from\s+"([^"]+)"/gm)].map((m) => ({
    types: !!m[1],
    from: m[2],
  }));
const lib = text("../../../contracts/policy-treasury/src/lib.rs");
const app = "../../../app/src/treasury/";

test("the rules depend on nothing (ADR 4)", () => {
  for (const f of ["./rules.ts", "./trip.ts"]) assert.deepEqual(imports(f), []);
  assert.doesNotMatch(text("./rules.ts"), /\bfetch\(|\bawait\b|stellar-sdk/);
});
test("modules never import each other in a circle", () => {
  const files = readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".ts"));
  const next = new Map(
    files.map((f) => [
      f,
      imports(`./${f}`)
        .filter((i) => i.from.startsWith("./"))
        .map((i) => i.from.slice(2)),
    ]),
  );
  const walk = (f: string, path: string[]): void => {
    assert.ok(!path.includes(f), [...path, f].join(" -> "));
    for (const n of next.get(f) ?? []) walk(n, [...path, f]);
  };
  for (const f of files) walk(f, []);
});
test("the app only uses the agent's modules, never its scripts or a server (ADR 5)", () => {
  for (const dir of [app, "../../../app/src/console/", "../../../app/src/bills/", "../../../app/src/people/"])
    for (const f of readdirSync(new URL(dir, import.meta.url)).filter((x) => /\.tsx?$/.test(x)))
      for (const i of imports(dir + f))
        if (i.from.includes("agent/src"))
          assert.match(
            i.from,
            /treasury\/(rules|trip|core|crosschain|pay|bill|demo|sdk|gateway|keys|risk)$/,
            `${f} imports ${i.from}`,
          );
});
test("what the browser runs never needs Node, and checking keys and risk needs no network (ADR 7)", () => {
  const core = ["core", "config", "network", "values", "addresses", "direct", "opening", "people"];
  for (const f of [...core, "crosschain", "pay", "bill", "demo", "sdk", "gateway", "keys", "risk"])
    for (const i of imports(`./${f}.ts`)) assert.doesNotMatch(i.from, /^node:/, `${f} imports ${i.from}`);
  for (const f of ["keys", "risk"])
    for (const i of imports(`./${f}.ts`)) assert.ok(i.types || i.from === "./rules.ts", `${f} loads ${i.from}`);
});
test("the first page loads without the Stellar SDK", () => {
  for (const f of ["store.ts", "Welcome.tsx", "Treasury.tsx", "copy.ts"])
    for (const i of imports(app + f))
      if (/agent\/src|stellar-sdk|\.\/session|\/console|\/bills|\/people/.test(i.from))
        assert.ok(i.types, `${f} loads ${i.from}`);
});
test("each line of code that the README points to still holds what it names", () => {
  const links = [...text("../../../README.md").matchAll(/\[`(\w+)`\]\(([^)#]+)#L(\d+)\)/g)];
  assert.ok(links.length > 10);
  for (const [, name, file, line] of links)
    assert.match(
      text(`../../../${file}`).split("\n")[Number(line) - 1] ?? "",
      new RegExp(`\\b${name}\\b`),
      `${file}#L${line} is not ${name}`,
    );
});
test("nobody can replace the contract's code (ADR 1)", () => assert.doesNotMatch(lib, /update_current_contract_wasm/));
test("every refusal of the contract has a test and a name in the agent", () => {
  const errors = [
    ...lib
      .slice(lib.indexOf("pub enum Error"), lib.indexOf("}", lib.indexOf("pub enum Error")))
      .matchAll(/(\w+) = (\d+),/g),
  ];
  const tests = text("../../../contracts/policy-treasury/src/test.rs");
  assert.ok(errors.length > 20);
  for (const [, name, number] of errors) {
    assert.equal(REFUSALS[Number(number)], name);
    assert.match(tests, new RegExp(`Error::${name}\\b`), `no test breaks ${name}`);
  }
});
