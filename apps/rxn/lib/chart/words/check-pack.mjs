// A chart pack against the core's English: `node lib/chart/words/check-pack.mjs es` from apps/rxn. Prints one line a
// fault; exits 1 if there is any. Every pack is checked by the tests too (`./words.test.mjs`).
import { existsSync } from "node:fs";
import { packFaults } from "./check.ts";
import { corePack } from "./english.mjs";
import { PACK_LOCALES } from "./pack.ts";

const locale = process.argv[2];
if (!PACK_LOCALES.includes(locale)) throw new Error(`usage: node lib/chart/words/check-pack.mjs <${PACK_LOCALES.join("|")}>`);
const file = new URL(`./${locale}.ts`, import.meta.url);
if (!existsSync(file)) throw new Error(`no pack yet: lib/chart/words/${locale}.ts`);
const pack = (await import(file.href)).default;
const faults = packFaults(locale, pack, await corePack("en"));
for (const fault of faults) console.log(`${locale}.${fault}`);
console.log(faults.length ? `${faults.length} faults` : `${locale}: whole`);
process.exitCode = faults.length ? 1 : 0;
