/**
 * A build without `RXN_WIRE` carries nothing of the market wire — no line, no feed, no style sheet — and one
 * with it carries all of it. Read from the build itself (`.next/static`), where there is one.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Every file under `dir` that ends with `ext`. */
function files(dir, ext) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path, ext));
    else if (name.endsWith(ext)) out.push(path);
  }
  return out;
}

/** What only the wire's own code carries: the slot's, the line's and the feed's marks in the scripts. */
const SCRIPT_MARKS = ["data-wire-slot", "data-wire-line", "data-wire-feed"];
/** And in the style sheets: the colour of a fact's kind, a custom property no other sheet names. */
const STYLE_MARKS = ["--kind:"];

test("a build without the flag carries none of the wire — scripts and style sheets; with it, all of it", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const scripts = files(join(next, "static"), ".js").map((file) => readFileSync(file, "utf8"));
  const sheets = files(join(next, "static"), ".css").map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = [...SCRIPT_MARKS.filter((mark) => scripts.some((text) => text.includes(mark))), ...STYLE_MARKS.filter((mark) => sheets.some((text) => text.includes(mark)))];
  if (env.NEXT_PUBLIC_RXN_WIRE === "on") assert.deepEqual(carried, [...SCRIPT_MARKS, ...STYLE_MARKS], "the flag on: the whole wire is there");
  else assert.deepEqual(carried, [], `RXN_WIRE → ${env.NEXT_PUBLIC_RXN_WIRE}: not one mark of the wire`);
});
