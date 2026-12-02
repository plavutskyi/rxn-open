import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages, DICTIONARIES, wordsOf } from "../i18n/messages/index.ts";
import { PAGE_WORDS, ROOT_WORDS } from "../i18n/page-words.ts";
import { pageWords, pageWordsSource, reach, saysOf, siteOf, BAR, ROOT_LAYOUT } from "../scripts/page-words.mjs";
import { PAGE_FILES } from "../scripts/locales.mjs";
import { PREFIXED_LOCALES } from "../i18n/config.ts";

/**
 * Every page hands the browser only the words it can say: the root those of the root's parts and the site's
 * bar, a section's `<Words at>` its own pages' — read from the code (`scripts/page-words.mjs`). Before, the root handed
 * every page every section's words: some 510 kB of the page's 718 kB on rxn.gg/desk.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const size = (value) => Buffer.byteLength(JSON.stringify(value), "utf8");
/** Some pages (the rewards' among them) are not in the open copy of the code, so neither is all that the list is read from. */
const WHOLE = existsSync(join(ROOT, "app/(site)/rewards/page.tsx"));
/** A build as rxn.gg is: trading, the bridge, the boards, the Seeker, Spot, «My rules», the journals, the desk, the catch. */
const LIVE = (locale) => browserMessages(locale, true, true, false, true, true, true, true, true, true, true, false, true, true, true, true);

test("the list of each section's words is the one the code says: run node scripts/page-words.mjs after a page's words change", { skip: !WHOLE && "the open copy reads the list from fewer pages" }, () => {
  const words = pageWords();
  assert.deepEqual(words.problems, []);
  assert.equal(read("i18n/page-words.ts"), pageWordsSource(words), "i18n/page-words.ts out of step: run node scripts/page-words.mjs");
});

test("every page has every word it can say: the root's, and its sections' around it", () => {
  const { entries, problems } = siteOf();
  assert.deepEqual(problems, []);
  assert.ok(entries.length > 80, `${entries.length} pages read`);
  for (const entry of entries) {
    const given = new Set([...ROOT_WORDS, ...entry.around.flatMap((at) => PAGE_WORDS[at] ?? assert.fail(`${entry.file}: no words listed for ${at}: run node scripts/page-words.mjs`))]);
    const missing = [...saysOf(entry.file)].filter((ns) => !given.has(ns));
    assert.deepEqual(missing, [], `${entry.file} would show the keys of ${missing.join(", ")}: run node scripts/page-words.mjs, or give its section a layout with <Words at="…">`);
  }
});

test("the root's words are its own parts' and the site's bar's; every namespace named is a dictionary's", () => {
  assert.deepEqual([...ROOT_WORDS], [...new Set([...saysOf(ROOT_LAYOUT), ...saysOf(BAR)])].sort());
  for (const ns of [...ROOT_WORDS, ...Object.values(PAGE_WORDS).flat()]) assert.ok(ns in DICTIONARIES.en, ns);
  /* A section names only what the root does not already hand. */
  for (const [at, names] of Object.entries(PAGE_WORDS)) for (const ns of names) assert.ok(!ROOT_WORDS.includes(ns), `${at}: ${ns} is the root's`);
});

test("every namespace and every module a page can load is named in place, so the list can read it", () => {
  /* A page's whole reach: its parts, its layouts, the root's and the bar's. */
  const files = new Set([ROOT_LAYOUT, BAR, ...siteOf().entries.map((entry) => entry.file)].flatMap((file) => reach(join(ROOT, file))));
  assert.ok(files.size > 500, `${files.size} modules read`);
  for (const path of files) {
    const text = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
    const file = path.slice(ROOT.length).replaceAll("\\", "/");
    /* `useT('<namespace>')` with the name written out; the hook's own definition aside. */
    for (const m of text.matchAll(/(?<!function\s+)\buseT(?:<[^>]*>)?\(\s*([^)\s]?)/g)) assert.match(m[1], /^['"]$/, `${file}: useT( without a written namespace`);
    /* A dynamic import with its path written out — a server's file read past the bundle (`webpackIgnore`) aside. */
    const raw = readFileSync(path, "utf8");
    for (const m of raw.matchAll(/\bimport\(\s*(\/\*[^*]*\*\/\s*)?([^)\s]?)/g)) if (!/webpackIgnore/.test(m[1] ?? "")) assert.match(m[2], /^['"]$/, `${file}: import( without a written path`);
  }
});

test("a door's dynamic import counts only for a page that names that door", () => {
  const files = (entry) => reach(join(ROOT, entry)).map((path) => path.slice(ROOT.length).replaceAll("\\", "/"));
  /* The bar opens «My rules» through the trading door, and nothing else of it. */
  const bar = files("components/bar/Bar.tsx");
  assert.ok(bar.includes("components/trading/door.tsx"));
  assert.ok(bar.includes("components/trading/Rules.tsx"));
  for (const part of ["components/trading/TradingChart.tsx", "components/trading/Trade2Panel.tsx", "components/trading/BotsLive.tsx", "components/trading/PredictionTicket.tsx"]) assert.ok(!bar.includes(part), part);
  /* The terminal's blocks name the chart and the ticket: those ride. */
  const blocks = files("components/blocks/Blocks.tsx");
  for (const part of ["components/trading/TradingChart.tsx", "components/trading/TradePanel.tsx"]) assert.ok(blocks.includes(part), part);
});

test("the root and each section hand the browser their own words, in the page's language", () => {
  const root = read("components/Root.tsx");
  assert.match(root, /<I18nProvider locale=\{locale\} messages=\{wordsOf\(siteMessages\(locale\), ROOT_WORDS\)\}>/);
  assert.match(root, /<MoreWords messages=\{wordsOf\(siteMessages\(locale\), PAGE_WORDS\[at\]\)\}>/);
  assert.match(read("i18n/client.tsx"), /messages: \{ \.\.\.parent\.messages, \.\.\.messages \}/, "a section's words come beside the root's, never instead");
  /* Each section's boundary stands in its folder, in English and in each language served. */
  for (const [at, { file }] of siteOf().boundaries) {
    assert.match(read(file), new RegExp(`<Words locale="en" at="${at.replace(/\//g, "\\/")}">`), file);
    const copy = file.replace("app/(site)/", "");
    if (!PAGE_FILES.includes(copy)) continue;
    for (const locale of PREFIXED_LOCALES) assert.ok(read(`app/${locale}/${copy}`).includes(`<Words locale="${locale}" at="${at}">`), `app/${locale}/${copy}`);
  }
});

test("a page of the site is far lighter than every section's words together, in every language", () => {
  for (const locale of Object.keys(DICTIONARIES)) {
    const all = size(LIVE(locale));
    const root = size(wordsOf(LIVE(locale), ROOT_WORDS));
    assert.ok(root * 6 < all, `${locale}: the root ${root} of ${all} bytes`);
    for (const [at, names] of Object.entries(PAGE_WORDS)) {
      const page = root + size(wordsOf(LIVE(locale), names));
      assert.ok(page < all * 0.85, `${locale} ${at}: ${page} of ${all} bytes`);
    }
  }
  /* The docs, the bots, the predictions and the desk ride only on their own pages. */
  for (const ns of ["docs", "bots", "predictions", "predictPro", "prodom", "workspace", "traderJournal", "landing"]) assert.ok(!ROOT_WORDS.includes(ns), ns);
  for (const ns of ["prodom", "workspace", "quotes", "tape"]) assert.ok(!PAGE_WORDS["/trade"].includes(ns), `/trade: the desk's own ${ns} stays on the desk`);
  /* The front door adds its own block's words and little else. */
  assert.ok(PAGE_WORDS["/"].includes("landing"));
  assert.ok(size(wordsOf(LIVE("en"), PAGE_WORDS["/"])) < 20_000);
});
