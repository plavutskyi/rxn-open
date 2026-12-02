/**
 * The chart's trading layer and an order placed outside RXN. The chart core marks an order with no client
 * order id — placed on Hyperliquid's own site, in another app or by a bot — with a note of its own, and the core's note
 * names another product. RXN's words for that note, in every language of the site, and the way they reach the chart:
 * written over the core's own note in its two languages, and carried by every other language's chart pack.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LIVE_LOCALES } from "../i18n/config.ts";
import { DICTIONARIES, en } from "../i18n/messages/index.ts";
import { PACK_LOCALES, teachForeign } from "../lib/chart/words/pack.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const NO_CORE = existsSync(join(ROOT, "node_modules/@ryntra/core/package.json")) ? false : "reads the chart core (@ryntra/core), which is not in this tree";

test("every language says an order came from outside RXN in RXN's own words — short, and never another product's name", () => {
  assert.equal(en.chartTrading.foreign, "Placed outside RXN");
  assert.equal(LIVE_LOCALES.length, 12);
  for (const locale of LIVE_LOCALES) {
    const word = DICTIONARIES[locale]?.chartTrading?.foreign;
    assert.equal(typeof word, "string", locale);
    assert.ok(word.includes("RXN"), `${locale}: «${word}» names RXN`);
    assert.doesNotMatch(word, /ryntra/i, locale);
    // A note on a line's tag, beside the order's name and its P/L: one short phrase, never a sentence.
    assert.ok(word.length <= 24 && !/[.!?。]$/.test(word), `${locale}: «${word}» is a short note`);
    if (locale !== "en") assert.notEqual(word, en.chartTrading.foreign, `${locale}: written in its own language`);
  }
});

test("RXN's note is written over the core's own in both its languages, and nothing else of the table moves", () => {
  const trading = { en: { foreign: "not from Ryntra", cancel: "Cancel" }, uk: { foreign: "не з Ryntra", cancel: "Скасувати" } };
  teachForeign(trading, { en: DICTIONARIES.en.chartTrading.foreign, uk: DICTIONARIES.uk.chartTrading.foreign });
  assert.deepEqual(trading, { en: { foreign: "Placed outside RXN", cancel: "Cancel" }, uk: { foreign: DICTIONARIES.uk.chartTrading.foreign, cancel: "Скасувати" } });
});

test("the browser writes it as the chart's code loads, and leaves a taught pack's note standing", () => {
  const lang = read("components/chart/lang.ts");
  assert.match(lang, /if \(typeof window !== 'undefined'\) teachForeign\(TRADING_WORDS, \{ en: packTaught\(\) \? TRADING_WORDS\.en\.foreign : en\.foreign, uk: uk\.foreign \}\);/);
});

test("every other language's pack carries the note its dictionary says", { skip: NO_CORE }, async () => {
  for (const locale of PACK_LOCALES) {
    const pack = (await import(`../lib/chart/words/${locale}.ts`)).default;
    assert.equal(pack.trading.foreign, DICTIONARIES[locale].chartTrading.foreign, locale);
  }
});

test("the core still writes its own note: what RXN's words are written over", { skip: NO_CORE }, async () => {
  const { TRADING_WORDS } = await import("@ryntra/core/chart");
  assert.equal(TRADING_WORDS.en.foreign, "not from Ryntra");
  assert.equal(TRADING_WORDS.uk.foreign, "не з Ryntra");
});
