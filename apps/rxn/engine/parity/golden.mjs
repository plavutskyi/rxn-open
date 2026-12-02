/**
 * Writes `golden.json`: the original futures engine's answer to every parity
 * case — the bytes RXN's copy must keep giving once the original is no longer
 * beside it. Run from a checkout that has the original (`lib/arc/perps`):
 *
 *   node parity/golden.mjs
 *
 * It refuses to write when the original is not there, and it refuses when the
 * copy disagrees with the original: golden bytes come only from an original
 * the copy matches — the copy with the two differences it has by right
 * written back (`load.mjs`): the key's name and the rates and
 * the builder on post-only.
 */

import { writeFileSync } from "node:fs";

import { outputs } from "./cases.mjs";
import { loadCopyAsOriginal, loadOriginal } from "./load.mjs";

const original = await loadOriginal();
if (!original) {
  console.error("The original engine is not in this checkout: nothing to record.");
  process.exit(1);
}
const recorded = await outputs(original);
const copy = await outputs(await loadCopyAsOriginal());
const differ = Object.keys(recorded).filter((name) => recorded[name] !== copy[name]);
if (differ.length > 0) {
  console.error(`The copy differs from the original in ${differ.length} case(s), first: ${differ[0]}`);
  process.exit(1);
}
const file = new URL("./golden.json", import.meta.url);
writeFileSync(file, `${JSON.stringify({ source: "lib/arc/perps", cases: Object.keys(recorded).length, outputs: recorded }, null, 1)}\n`);
console.log(`golden.json: ${Object.keys(recorded).length} cases from the original.`);
