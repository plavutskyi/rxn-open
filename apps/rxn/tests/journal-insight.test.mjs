/**
 * The trader journal's «where the money goes» behind `RXN_JOURNAL_INSIGHT`, off by default and only with the journal's
 * page: without it rxn.gg/journal is as it was — no filters, no «What costs you money», none of its words in the
 * browser, none of its marks in a build; with it, every figure the engine's (`engine/journal-insight.ts`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LOCALE_INFO, LOCALES } from "../i18n/config.ts";
import { format } from "../i18n/icu.ts";
import { browserMessages, messagesOf } from "../i18n/messages/index.ts";
import { buildEnv, JOURNAL_INSIGHT } from "../lib/network.ts";
import { CSV_BOM, csvNameOf, insightRulesFor, insightTradeOf, saveCsv } from "../lib/portfolio/journal-insight.ts";
import { NO_RULES } from "../engine/journal-insight.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

function importersOf(pattern) {
  const names = [];
  const walk = (dir) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const path = join(dir, name);
      if (name === "node_modules" || name.startsWith(".")) continue;
      if (statSync(join(ROOT, path)).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && pattern.test(read(path))) names.push(path.replaceAll("\\", "/"));
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(dir);
  return names;
}

test("off by default, and never without the journal's page", () => {
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off");
  assert.equal(buildEnv({ RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "off");
  assert.equal(buildEnv({ RXN_JOURNAL_PAGE: "on", RXN_JOURNAL_INSIGHT: "on" }).NEXT_PUBLIC_RXN_JOURNAL_INSIGHT, "on");
  assert.equal(JOURNAL_INSIGHT, false, "this test's process names none");
});

test("the page reaches «where the money goes» through one door, behind the flag", () => {
  assert.deepEqual(importersOf(/(?:from |import\()'[^']*\/JournalInsight(?:\.tsx?)?'/), ["components/portfolio/JournalBody.tsx"]);
  const lines = read("components/portfolio/JournalBody.tsx").split("\n").filter((l) => l.includes("import('./JournalInsight')"));
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes("process.env.NEXT_PUBLIC_RXN_JOURNAL_INSIGHT === 'on' ? dynamic("), lines[0].trim());
  /* Its reads and its engine: only its own component takes them. */
  assert.deepEqual(importersOf(/(?:from |import\()'[^']*journal-insight(?:\.ts)?'/).sort(), ["components/portfolio/JournalInsight.tsx", "lib/portfolio/journal-insight.ts"]);
});

test("no figure is counted in the page: the component takes every number from the engine", () => {
  const src = read("components/portfolio/JournalInsight.tsx");
  /* The engine's functions, called; no sum of a trade's money in the component. */
  for (const fn of ["moneyLeaks(", "breakMap(", "breakSummary(", "insightCuts(", "insightWeeks(", "filterTrades(", "journalCsv("]) assert.ok(src.includes(fn), fn);
  assert.doesNotMatch(src, /\.reduce\(\s*\(a, [a-z]+\) => a \+ [a-z]+\.net/);
});

test("its words ride only with the flag and the page", () => {
  const on = (locale, page, insight) => browserMessages(locale, false, false, true, false, false, false, false, false, false, false, false, false, page, insight).journalInsight;
  for (const locale of ["en", "uk", "ja"]) {
    assert.deepEqual(browserMessages(locale, true).journalInsight, {}, `${locale}: the default build`);
    assert.deepEqual(on(locale, true, false), {}, `${locale}: the page alone`);
    assert.deepEqual(on(locale, false, true), {}, `${locale}: no page`);
    assert.ok(on(locale, true, true).leaks.title, `${locale}: on`);
  }
  assert.match(read("components/Root.tsx"), /browserMessages\([^)]*\bJOURNAL_INSIGHT\b[^)]*\)/);
});

test("a row of the page as the engine reads it: the two fees and the funding apart, the reasons marked, funding only where read", () => {
  const row = {
    id: "x",
    place: "live",
    coin: "SOL",
    side: "long",
    openedAt: 1,
    closedAt: 2,
    fills: [],
    funding: [],
    feeRxn: 0.2,
    end: "stop",
    levels: [],
    levelsKnown: true,
    plan: { why: "trend", note: null, stop: 1, target: null, size: 2, lot: 0.1, riskUsd: 5, rewardUsd: null },
    market: { trend: { "1h": "up", "4h": "up", "1d": "flat" }, fundingHourly: null, news: null },
    slippageUsd: null,
    price: 10,
    fees: 1,
    funding$: -0.3,
    net: 8.7,
    peak: 2,
    entry: 100,
    exit: 105,
    funded: true,
    unfunded: null,
    fillCount: 2,
    cut: false,
  };
  const note = { why: null, enter: ["breakout", "trend"], exit: ["trend", "target"], rating: null, memo: null, own: [], at: 0 };
  const t = insightTradeOf(row, note);
  assert.deepEqual([t.fees, t.feeApp, t.funding, t.funded, t.net], [1, 0.2, -0.3, true, 8.7]);
  assert.deepEqual(t.tags, ["breakout", "trend", "target"]);
  assert.deepEqual(t.plan, { size: 2, lot: 0.1, riskUsd: 5 });
  assert.deepEqual(t.trend, row.market.trend);
  assert.equal(insightTradeOf({ ...row, funded: false, funding$: -0.3 }, undefined).funding, 0, "after fees only: no funding counted");
  assert.deepEqual(insightTradeOf(row, undefined).tags, []);
});

test("rules: only for the person's own live account, and only in a build that has them", () => {
  assert.deepEqual(insightRulesFor("demo", "0x00000000000000000000000000000000000e4a01", true), NO_RULES);
  assert.deepEqual(insightRulesFor("live", "0x00000000000000000000000000000000000e4a01", false), NO_RULES, "someone else's account");
  assert.deepEqual(insightRulesFor("live", null, true), NO_RULES);
  /* This process's build has neither «My rules» nor the day limit. */
  assert.deepEqual(insightRulesFor("live", "0x00000000000000000000000000000000000e4a01", true), NO_RULES);
});

test("the spreadsheet's name: the place and the person's own minute", () => {
  assert.equal(csvNameOf("live", Date.UTC(2026, 10, 28, 9, 5), -120), "rxn-journal-live-2026-11-28-11-05.csv");
  assert.equal(csvNameOf("demo", Date.UTC(2026, 10, 28, 23, 30), 0), "rxn-journal-demo-2026-11-28-23-30.csv");
});

test("the spreadsheet is saved with a UTF-8 mark first: Excel on Windows reads its Cyrillic and «−» whole", async () => {
  const saved = [];
  const clicked = [];
  const was = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  globalThis.document = {
    createElement: () => ({ click() { clicked.push(this.download); }, remove() {} }),
    body: { appendChild() {} },
  };
  URL.createObjectURL = (blob) => (saved.push(blob), "blob:x");
  URL.revokeObjectURL = () => {};
  try {
    saveCsv("trade,reasons\nx,Пробій −1\n", "rxn-journal-live.csv");
  } finally {
    globalThis.document = was.document;
    URL.createObjectURL = was.create;
    URL.revokeObjectURL = was.revoke;
  }
  assert.deepEqual(clicked, ["rxn-journal-live.csv"]);
  assert.equal(CSV_BOM, "\uFEFF");
  const bytes = new Uint8Array(await saved[0].arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], "the mark, as UTF-8");
  assert.equal(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes), "\uFEFFtrade,reasons\nx,Пробій −1\n");
  assert.match(saved[0].type, /^text\/csv;charset=utf-8$/);
});

/** A message of the dictionary as the site says it: the language's own plural rules (`Intl.PluralRules`). */
const say = (locale, key, values) => format(key.split(".").reduce((o, k) => o[k], messagesOf(locale).journalInsight), values, LOCALE_INFO[locale].intl);

test("plurals: «2 trades more» in the form a language needs for 2–4 — Ukrainian and Russian, the languages with a «few» form", () => {
  /* Every language with a «few» form is checked here: a new one fails this line until its words are. */
  const few = LOCALES.filter((l) => new Intl.PluralRules(LOCALE_INFO[l].intl).resolvedOptions().pluralCategories.includes("few"));
  assert.deepEqual(few.sort(), ["ru", "uk"]);
  const need = (locale, count, n) => say(locale, "leaks.need", { from: 30, count, need: n });
  assert.match(need("uk", 28, 2), /потрібні ще 2 угоди\.$/);
  assert.match(need("uk", 26, 4), /потрібні ще 4 угоди\.$/);
  assert.match(need("uk", 25, 5), /потрібно ще 5 угод\.$/);
  assert.match(need("uk", 29, 1), /потрібна ще 1 угода\.$/);
  assert.match(need("uk", 8, 22), /^Поки лише 8 угод: .*потрібні ще 22 угоди\.$/);
  assert.match(need("uk", 3, 27), /^Поки лише 3 угоди: /);
  assert.match(need("ru", 28, 2), /нужны ещё 2 сделки\.$/);
  assert.match(need("ru", 25, 5), /нужно ещё 5 сделок\.$/);
  assert.match(need("ru", 29, 1), /нужна ещё 1 сделка\.$/);
  assert.match(need("ru", 2, 28), /^Пока лишь 2 сделки: .*нужно ещё 28 сделок\.$/);
  /* The rest of its counted words, in both: 2–4 take the «few» form, 5 and on the «many». */
  for (const [locale, two, five] of [["uk", "2 угоди", "5 угод"], ["ru", "2 сделки", "5 сделок"]]) {
    assert.equal(say(locale, "filters.all", { count: 2 }), two);
    assert.equal(say(locale, "filters.all", { count: 5 }), five);
    assert.equal(say(locale, "weeks.trades", { count: 3 }), two.replace("2", "3"));
    assert.ok(say(locale, "leaks.trades", { count: 4, share: "25%" }).startsWith(two.replace("2", "4")));
    assert.ok(say(locale, "exportHintDay", { count: 2 }).startsWith(two));
  }
  assert.equal(say("uk", "details.fundingPart", { read: 2, count: 3 }).split(":")[0], "Фінансування прочитано для 2 з 3 угод");
  assert.equal(say("uk", "details.fundingPart", { read: 20, count: 21 }).split(":")[0], "Фінансування прочитано для 20 з 21 угоди");
  assert.equal(say("en", "leaks.need", { from: 30, count: 28, need: 2 }), "With 28 trades the figures say little yet: conclusions here start at 30 trades — 2 more to go.");
});

test("one word on how many trades the figures need: with the conclusions on the page, the note «after about 20» stays out", () => {
  const body = read("components/portfolio/JournalBody.tsx");
  /* The page alone: the note as it was; with the conclusions, theirs is the only one. */
  assert.match(body, /\{fewNote && sum\.count < FEW && <p className=\{j\.few\}>/);
  assert.match(body, /book=\{\(b\) => <Book [^>]*fewNote=\{false\}/);
  const plain = body.indexOf(") : (\n        <Book rows={inPeriod}");
  assert.ok(plain > 0, "the page without the flag draws its book itself");
  assert.doesNotMatch(body.slice(plain), /fewNote=\{false\}/);
  for (const locale of LOCALES) assert.doesNotMatch(say(locale, "leaks.need", { from: 30, count: 12, need: 18 }), /20/, locale);
});

test("without the flag the page keeps its keys as before: the list starts again only on a new period or day, the curve and the calendar never remount", () => {
  const body = read("components/portfolio/JournalBody.tsx");
  const lines = body.split("\n");
  const plain = lines.filter((l) => /<Book rows=\{inPeriod\}/.test(l));
  assert.equal(plain.length, 1);
  assert.ok(plain[0].includes("listKey={`${shown}:${period}:${day ?? ''}`}"), plain[0].trim());
  /* No key on the page itself, with the flag or without it. */
  assert.doesNotMatch(body, /<Book key=/);
  assert.match(body, /<List key=\{listKey\}/);
  /* Never the count of trades: a new trade does not fold the list back. */
  assert.doesNotMatch(body, /rows\.length\}:\$\{day/);
});

test("the hints say what is measured where: Demo — stops alone, someone else's account — stops and any plan kept here, never the rules", () => {
  const src = read("components/portfolio/JournalInsight.tsx");
  assert.match(src, /place === 'demo' \? t\('breaks\.demo'\) : !own \? t\('breaks\.lookup'\) : t\('breaks\.asNow'\)/);
  /* The code behind it: no rules for Demo or someone else's account. */
  assert.deepEqual(insightRulesFor("demo", "0x00000000000000000000000000000000000e4a01", true), NO_RULES);
  const en = messagesOf("en").journalInsight.breaks;
  assert.match(en.demo, /only stops moved further/);
  assert.match(en.lookup, /stops moved further count, and any plan this device kept/);
  assert.match(en.lookup, /«My rules» count only on your own account/);
});

test("the spreadsheet holds the trades the list shows: the day picked in the calendar too, and its hint says so", () => {
  const src = read("components/portfolio/JournalInsight.tsx");
  assert.match(src, /const listed = useMemo\(\(\) => \(day \? picked\.filter\(\(x\) => dayKeyOf\(x\.closedAt, deviceOffset\) === day\) : picked\), \[picked, day\]\);/);
  assert.match(src, /saveCsv\(journalCsv\(listed, /);
  assert.match(src, /day \? t\('exportHintDay', \{ count \}\) : t\('exportHint', \{ count \}\)/);
  assert.match(read("components/portfolio/JournalBody.tsx"), /\n\s+day=\{day\}\n/);
});

test("«Details» says for how many trades the funding was read: unread funding counts as 0 in the costs, and is never silent", () => {
  const src = read("components/portfolio/JournalInsight.tsx");
  assert.match(src, /cuts\.fundingRead === cuts\.count \? t\('details\.fundingAll', \{ count: cuts\.count \}\) : t\('details\.fundingPart', \{ read: cuts\.fundingRead, count: cuts\.count \}\)/);
  assert.equal(say("en", "details.fundingPart", { read: 58, count: 61 }), "Funding read for 58 of 61 trades: the rest count after fees only, with funding as 0.");
  assert.equal(say("en", "details.fundingAll", { count: 61 }), "Funding read for all 61 trades");
});

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".js")) out.push(path);
  }
  return out;
}

/** What only its own code carries: its test ids. */
const MARKS = ["journal-leaks", "journal-filters", "journal-export"];

test("a build without the flag carries none of its marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const texts = files(join(next, "static")).map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = MARKS.filter((mark) => texts.some((text) => text.includes(mark)));
  if (env.NEXT_PUBLIC_RXN_JOURNAL_INSIGHT === "on") assert.deepEqual(carried, MARKS, "the flag on: the whole circle is there");
  else assert.deepEqual(carried, [], `RXN_JOURNAL_INSIGHT → ${env.NEXT_PUBLIC_RXN_JOURNAL_INSIGHT}: not one mark of it`);
});
