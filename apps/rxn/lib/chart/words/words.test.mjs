/**
 * The chart core's words in every language of rxn.gg (`./pack.ts`): a pack for each language the core does not speak,
 * whole against the core's English as it is installed (`./check.ts`) — so the core's next words fail here until every
 * pack says them — and the way a page's pack reaches the chart: its own chunk, written over the core's English tables,
 * the chart drawn once it is in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LOCALES } from "../../../i18n/config.ts";
import { packFaults } from "./check.ts";
import { CHART_PARTS, CORE_LANGS, PACK_LOCALES, teach } from "./pack.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const NO_CORE = existsSync(join(ROOT, "node_modules/@ryntra/core/package.json")) ? false : "reads the chart core (@ryntra/core), which is not in this tree";
const english = async () => (await import("./english.mjs")).corePack("en");

test("every language of the site is the core's own or has a pack", () => {
  assert.deepEqual([...CORE_LANGS, ...PACK_LOCALES].sort(), [...LOCALES].sort());
  for (const locale of PACK_LOCALES) assert.ok(existsSync(join(ROOT, `lib/chart/words/${locale}.ts`)), `lib/chart/words/${locale}.ts`);
});

for (const locale of PACK_LOCALES) {
  test(`${locale}: the pack says every word of the core's English, in its own language`, { skip: NO_CORE }, async () => {
    const pack = (await import(`./${locale}.ts`)).default;
    assert.deepEqual(Object.keys(pack), [...CHART_PARTS], "the parts of a pack, in order");
    assert.deepEqual(packFaults(locale, pack, await english()), []);
  });
}

test("the three words seen in English on every page in another language now speak it", { skip: NO_CORE }, async () => {
  const en = await english();
  for (const locale of PACK_LOCALES) {
    const pack = (await import(`./${locale}.ts`)).default;
    assert.notEqual(pack.indicators.indicators, en.indicators.indicators, `${locale}: Indicators`);
    assert.notEqual(pack.chart.states.live, en.chart.states.live, `${locale}: Live`);
    assert.notEqual(pack.chart.ohlcv.change, en.chart.ohlcv.change, `${locale}: Chg`);
  }
});

test("a pack is written over the core's English tables in place, every part, and nothing else", { skip: NO_CORE }, async () => {
  const en = await english();
  // Copies of the core's tables: the core's own stay English for the other tests.
  const tables = Object.fromEntries(CHART_PARTS.map((part) => [part, { ...en[part] }]));
  const held = { ...tables };
  const pack = (await import("./es.ts")).default;
  teach(tables, pack);
  for (const part of CHART_PARTS) {
    assert.equal(tables[part], held[part], `${part}: the same object the core reads`);
    assert.deepEqual(Object.keys(tables[part]).sort(), Object.keys(en[part]).sort(), `${part}: no key added or lost`);
    for (const key of Object.keys(en[part])) assert.equal(tables[part][key], pack[part][key], `${part}.${key}`);
  }
});

test("the page's pack is its own chunk, asked for as the page opens; the core is not in the page's first code", () => {
  const load = read("lib/chart/words/load.ts");
  for (const locale of PACK_LOCALES) assert.ok(load.includes(`  ${locale}: () => import('./${locale}'),\n`), `${locale}: a chunk of its own`);
  assert.doesNotMatch(load, /from '@ryntra\/core/, "the loader imports nothing of the core");
  assert.match(load, /Promise\.all\(\[import\('\.\/tables'\), PACKS\[locale\]\(\)\]\)/);
  for (const page of ["components/Terminal.tsx", "components/workspace/DeskPage.tsx"]) assert.ok(read(page).includes("\nimport '@/lib/chart/words/load';\n"), `${page} asks for the pack at once`);
});

test("every chart of the core is drawn in the page's language, and only once it speaks it", () => {
  const lang = read("components/chart/lang.ts");
  assert.match(lang, /export function useChartLang\(\): ChartLang \| null \{/);
  // Each place that hands the core a language takes it from the hook, and draws the core's part only once it has one.
  const hosts = {
    "components/chart/SuperChart.tsx": /\{!lang \? null : shown === 'candles' \? \(\n        <RyntraChart\n/,
    "components/spot/pro/SpotChart.tsx": /\{lang && \(\n        <RyntraChart\n/,
    "components/workspace/windows/ChartWindow.tsx": /\{lang && \(\n        <RyntraChart\n/,
    "components/scalp/ScalpDesk.tsx": /  if \(!lang\) return null;\n  return MULTI/,
    "components/practice/PracticeChart.tsx": /session\.generation !== view\.generation \|\| !lang\) return null;/,
  };
  for (const [file, drawn] of Object.entries(hosts)) {
    const text = read(file);
    assert.match(text, /useChartLang\(\)/, `${file} takes the hook's language`);
    assert.match(text, drawn, `${file} waits for the page's words`);
  }
  assert.doesNotMatch(read("components/trading/ScalpKeysDesk.tsx"), /useLocale\(\) === 'uk'/, "the keys take the hook's language too");
});
