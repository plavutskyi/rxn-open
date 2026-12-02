import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A store's selector (`useX((st) => …)`, zustand) must hand back the same value while the store stands: one that makes a
 * new empty list or object each time it is read (`?? []`, `|| {}`) tells React the store changed on every render, and
 * the window that reads it stops at «Maximum update depth exceeded» (React error 185) — as the order book's settings
 * did, opened on a coin with no signal levels. An empty value of its own goes in a constant of the module.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIRS = ["components", "lib"];
/** `useName((st) => … ?? [])` or `|| {}` closing a selector whose body calls nothing (a call's own `?? {}` is its own). */
const FRESH_EMPTY = /\buse[A-Z][A-Za-z]*\(\(?\s*[a-z]\w*\s*\)?\s*=>[^();\n]*?(?:\?\?|\|\|)\s*(?:\[\]|\{\})\s*\)/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|tsx)$/.test(name)) yield path;
  }
}

test("no store selector makes a new empty list or object each read", () => {
  const found = [];
  for (const dir of DIRS)
    for (const path of files(join(ROOT, dir))) {
      readFileSync(path, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (FRESH_EMPTY.test(line)) found.push(`${relative(ROOT, path)}:${i + 1}: ${line.trim()}`);
        });
    }
  assert.deepEqual(found, [], "an empty value a selector hands back is a module constant (like EMPTY_LEVELS)");
});

test("the rule itself sees the shape it guards against, and lets a constant through", () => {
  assert.equal(FRESH_EMPTY.test("const levels = useSignalLevels((st) => st.byCoin[coin] ?? []);"), true);
  assert.equal(FRESH_EMPTY.test("const o = useThing((s) => s.map[k] || {});"), true);
  assert.equal(FRESH_EMPTY.test("const levels = useSignalLevels((st) => st.byCoin[coin] ?? EMPTY_LEVELS);"), false);
  assert.equal(FRESH_EMPTY.test("const open = useTrading((st) => Object.values(st.accounts ?? {}).some((a) => a.ok));"), false);
  assert.equal(FRESH_EMPTY.test("const twaps = (useTrading((st) => st.twaps) ?? []).filter((x) => x.running);"), false);
});
