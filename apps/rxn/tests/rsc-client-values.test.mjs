// What a server component hands a tag of the page is the value itself, never a reference to a client module.
// A value taken from a `'use client'` module (a string, an object) reaches the browser as a reference to that module: the
// browser cannot write the tag until the module's script has loaded, and a tag that waits so while the page hydrates is
// taken twice by React's retry — hydration error 418, the page drawn again in the browser. Read from the build: every
// page built once, in every language, its payload as the browser gets it.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const APP = join(ROOT, ".next", "server", "app");

/** Every payload of a page built once (`*.rsc`), under the build's own folder. */
function payloads(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? payloads(path) : entry.name.endsWith(".rsc") ? [path] : [];
  });
}

/**
 * Where a payload uses a client module's export as a value: `"$<row>"` naming a row that imports a module (`<row>:I[…]`).
 * As an element's type (`["$","$<row>",…`) it is a component the browser draws, and the router's own global error (`"G"`)
 * is the framework's — neither is a value written into a tag.
 */
function clientValues(payload) {
  const imports = new Set([...payload.matchAll(/^([0-9a-f]+):I\[/gm)].map((m) => m[1]));
  const found = [];
  for (const m of payload.matchAll(/"\$([0-9a-f]+)"/g)) {
    if (!imports.has(m[1])) continue;
    const before = payload.slice(Math.max(0, m.index - 6), m.index);
    if (before.endsWith('["$",') || before.endsWith('"G":[')) continue;
    found.push(payload.slice(Math.max(0, m.index - 80), m.index + m[0].length));
  }
  return found;
}

test("a client module's value as a tag's child is found; a component and the router's own error are not", () => {
  const rows = (line) => `1c:I[4958,["80792","static/chunks/1.js"],"VALUE"]\n2:I[5000,[],"Thing"]\n0:${line}\n`;
  assert.equal(clientValues(rows('["$","style",null,{"children":"$1c"}]')).length, 1);
  assert.equal(clientValues(rows('["$","$2",null,{"children":"text"}]')).length, 0);
  assert.equal(clientValues(rows('{"G":["$2",[]]}')).length, 0);
  assert.equal(clientValues(rows('["$","style",null,{"children":"$L1c"}]')).length, 0, "a lazy row is the payload's own, not a module");
});

test("no page built once hands a tag a client module's value: the landing's rules go as text", { skip: !existsSync(APP) && "no build in .next: run npm run build first" }, () => {
  const files = payloads(APP);
  assert.ok(files.length > 100, `the built pages' payloads (${files.length})`);
  const offenders = files.flatMap((file) => clientValues(readFileSync(file, "utf8")).map((at) => `${relative(APP, file)}: …${at}`));
  assert.deepEqual(offenders, []);
  /* The landing in each language carries its installed-app rule inline, as the text it is. */
  for (const page of ["index.rsc", "uk.rsc", "es.rsc"]) {
    assert.ok(readFileSync(join(APP, page), "utf8").includes('"children":"@media (display-mode:standalone){[data-landing]{visibility:hidden}}"'), page);
  }
});
