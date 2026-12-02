/**
 * The newcomer's path in Demo, by what it does: off unless a deployment names it, and then its doors are the
 * only way to its code; its words ride only with it, whole in all twelve languages, a step no longer than a short read;
 * it imports nothing that trades; the plan's sentence goes to the bot page in the tab's own storage, never the address;
 * and the phone's first steps and the path never stand in the book's room together.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { LOCALES } from "../i18n/config.ts";
import { browserMessages, DICTIONARIES } from "../i18n/messages/index.ts";
import { FEATURES } from "../lib/docs/features.ts";
import legalEn from "../lib/legal/text/en.ts";
import legalUk from "../lib/legal/text/uk.ts";
import { buildEnv } from "../lib/network.ts";
import { PATH_KEY } from "../lib/path/path.ts";
import { SAID_KEY } from "../lib/sentence/said.ts";
import { phoneRoom } from "../components/path/room.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(resolve(ROOT, file), "utf8");

/** The module specifiers a source imports — statically or by `import()` — and nothing else of its text. */
const importsOf = (file) => [...read(file).matchAll(/(?:^|\n)\s*import\s+(?:type\s+)?(?:[\s\S]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]);

/**
 * The doors, run as the bundler sees them: `process.env.NEXT_PUBLIC_RXN_PATH` is the build's constant, `dynamic` the
 * loader. Returns the two doors and what the loader was asked to load.
 */
function doorsIn(build) {
  const asked = [];
  const dynamic = (load) => {
    asked.push(load);
    return function Door() {};
  };
  const body = read("components/path/door.tsx")
    .split("\n")
    .filter((line) => line !== "'use client';" && !/^import\b/.test(line))
    .join("\n")
    .replace(/export const (\w+) =/g, "exports.$1 =");
  const exports = {};
  new Function("dynamic", "process", "exports", body)(dynamic, { env: { NEXT_PUBLIC_RXN_PATH: build } }, exports);
  return { doors: exports, asked };
}

test("off unless a deployment names it: then both doors are null and nothing asks for the path's code", () => {
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PATH, "off");
  assert.equal(buildEnv({ RXN_PATH: "on" }).NEXT_PUBLIC_RXN_PATH, "on");
  const off = doorsIn("off");
  assert.deepEqual(off.doors, { PathCardDoor: null, PathSheetDoor: null });
  assert.equal(off.asked.length, 0, "no loader made: the bundler has nothing of the path to carry");
  const on = doorsIn("on");
  assert.equal(typeof on.doors.PathCardDoor, "function");
  assert.equal(typeof on.doors.PathSheetDoor, "function");
  assert.equal(on.asked.length, 2);
});

test("outside the path, only its doors and the room's own store are imported — and the room's store carries nothing of it", () => {
  const files = (dir) => readdirSync(resolve(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  for (const file of [...files("components"), ...files("app")]) {
    if (file.startsWith("components/path/")) continue;
    for (const spec of importsOf(file)) {
      const to = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? relative(ROOT, resolve(ROOT, dirname(file), spec)) : null;
      if (to?.startsWith("components/path/")) assert.match(to, /^components\/path\/(door|room)(\.tsx?)?$/, `${file} imports ${spec}`);
    }
  }
  assert.deepEqual(importsOf("components/path/room.ts"), ["zustand"]);
});

test("paper only: nothing the path imports trades, signs or calls RXN's server", () => {
  const own = readdirSync(resolve(ROOT, "components/path")).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `components/path/${f}`);
  for (const file of [...own, "lib/path/path.ts", "lib/path/trend.ts", "lib/sentence/said.ts"]) {
    for (const spec of importsOf(file)) assert.doesNotMatch(spec, /lib\/trading|components\/trading|wagmi|viem|exchange|\/api\//, `${file} imports ${spec}`);
  }
});

test("its words ride to the browser only with the switch — and are whole in every language", () => {
  const keys = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${at}${k}.`) : [`${at}${k}`])).sort();
  const en = keys(DICTIONARIES.en.path);
  for (const locale of LOCALES) {
    assert.deepEqual(browserMessages(locale, true).path, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, false, false, true, false, false, false, false, false, false, false).path, {}, `${locale}: off`);
    assert.ok(browserMessages(locale, false, false, true, false, false, false, false, false, false, true).path.trade.title, `${locale}: on, with no trading code — Demo is paper`);
    assert.deepEqual(keys(DICTIONARIES[locale].path), en, `${locale}: the same words as English, none missing`);
  }
});

test("no long text: a step is a short read — about thirty words at most — and each line three lines of a phone", () => {
  /* A phone's line of the sheet holds about 46 Latin letters at 13 px; a CJK sign takes two. */
  const width = (text) => [...text].reduce((n, c) => n + (/[　-鿿가-힯＀-￯]/.test(c) ? 1.9 : 1), 0);
  for (const locale of LOCALES) {
    const words = DICTIONARIES[locale].path;
    for (const step of ["trade", "stop", "exit", "plan", "bot"]) {
      /* The bot's step has a second action line: the one shown when a sentence carries the plan. */
      for (const doKey of step === "bot" ? ["do", "doPlan", "doPlanTake"] : ["do"]) {
        for (const key of [doKey, "why"]) assert.ok(width(words[step][key]) <= 3 * 46, `${locale} ${step}.${key}: «${words[step][key]}» runs past three lines`);
        const all = [words[step].title, words[step][doKey], words[step].why].join(" ");
        if (locale === "ja" || locale === "zh") assert.ok([...all.replace(/\s/g, "")].length <= 75, `${locale} ${step}: ${[...all].length} signs`);
        else assert.ok(all.split(/\s+/).filter(Boolean).length <= 30, `${locale} ${step}: «${all}» is more than thirty words`);
      }
      assert.ok(width(words.steps[step]) <= 12, `${locale} steps.${step}: one short word`);
    }
    assert.doesNotMatch(words.stop.do + words.stop.why, /Guard|liquid|ліквід|ликвид|likid|thanh lý|清算|강제|청산|强平/i, `${locale}: the stop step says the stop, not the Guard's liquidation`);
  }
});

test("the bot's step says what is true: a bot runs while RXN is open, as the Bots section's cards say it", () => {
  for (const locale of LOCALES) {
    const words = DICTIONARIES[locale].path;
    const open = DICTIONARIES[locale].phone.bots.where.open;
    assert.match(words.bot.why, /RXN/, `${locale}: «${words.bot.why}» names where a bot runs`);
    /* The cards' words, or their stem, in the step's line: «While RXN is open» → «while RXN is open». */
    const stem = open.toLowerCase().replace(/[.,]/g, "").split(/\s+/).filter((w) => !/rxn/i.test(w)).map((w) => w.slice(0, 3));
    for (const w of stem) assert.ok(words.bot.why.toLowerCase().includes(w), `${locale}: «${words.bot.why}» against the cards' «${open}» (${w})`);
    /* The sentence names the trend only in its trend form: a level, news or another reason sets no such condition. */
    assert.ok(words.bot.sayTrend.length > words.bot.say.length && words.bot.sayTrendTake.length > words.bot.sayTake.length, locale);
  }
});

test("no language says «take» when the plan has none: the bot step's line and «Keep the plan» name the stop alone", () => {
  /* The take, in each language's words for it. The guard proves it reads them: each line with a take is caught. */
  const TAKE = /\btake\b|тейк|利確|익절|chốt lời|止盈|ambil untung/i;
  for (const locale of LOCALES) {
    const words = DICTIONARIES[locale].path;
    for (const line of [words.bot.doPlanTake, words.plan.kept, words.plan.notKeptOnPosition, words.bot.sayTake, words.bot.sayTrendTake]) assert.match(line, TAKE, `${locale}: «${line}» should name the take`);
    for (const line of [words.bot.doPlan, words.plan.keptStop, words.plan.notKeptOnPositionStop, words.bot.say, words.bot.sayTrend]) assert.doesNotMatch(line, TAKE, `${locale}: «${line}» says a take the plan does not have`);
    /* Each still names the stop it hands over or sets. */
    for (const line of [words.bot.doPlan, words.plan.keptStop, words.plan.notKeptOnPositionStop]) assert.match(line, /stop|стоп|損切り|손절|cắt lỗ|止损/i, `${locale}: «${line}» names the stop`);
  }
});

test("the step reads its words from the plan kept, its ring's tags are real words, and a price it offered says whose it is, promising none", () => {
  const source = read("components/path/Path.tsx");
  /* The bot step's two lines from one place, and «Keep the plan» told the take outright. */
  assert.match(source, /botWords\(state\.plan, SENTENCE\)/, "the action line from the plan in the path's state");
  assert.match(source, /botWords\(plan, SENTENCE\)/, "the sentence from the same plan");
  assert.match(source, /keptWords\(stored, onHeld, target !== null\)/, "the take said outright");
  assert.doesNotMatch(source, /\bas '[a-z]+\.[a-zA-Z.]+'/, "no key cast past the type check");
  /* Every ring's tag is a word of the path in English, the shape every language fills. */
  const tags = [...source.matchAll(/tag: '([a-z]+\.[a-zA-Z]+)'/g)].map((m) => m[1]);
  assert.ok(tags.length >= 8, `the rings' tags: ${tags}`);
  for (const tag of tags) {
    const [step, word] = tag.split(".");
    assert.equal(typeof DICTIONARIES.en.path[step]?.[word], "string", `${tag} is a word of the path`);
  }
  /* The Guard's price offered in «Where I'm wrong»: one short line under it, in every language, naming the Guard and its
     close at the market — a price that jumps fills past it, so the line promises no price («no further», «the farthest»)
     and never reads as advice for the stop. The words for the market close, and for the price going past, each language's. */
  const MARKET = { en: /at market/, uk: /за ринком/, ru: /по рынку/, es: /a mercado/, fr: /au marché/, pt: /a mercado/, id: /harga pasar/, tr: /piyasa/, vi: /thị trường/, ja: /成行/, ko: /시장가/, zh: /市价/ };
  const PAST = { en: /fill past/, uk: /проскочити/, ru: /проскочить/, es: /pasarlo/, fr: /dépasser/, pt: /passá-lo/, id: /terlewati/, tr: /geçebilir/, vi: /xa hơn/, ja: /先で約定/, ko: /더 멀리 체결/, zh: /越过/ };
  const PROMISE = /no further|farthest|не далі|найдальш|не дальше|самая дальн|no más lejos|más lejano|pas plus loin|plus éloigné|no limite|mais distante|paling jauh|terjauh|en geç|en uzak|không xa hơn|xa nhất|最も遠い|가장 먼|最远/i;
  assert.deepEqual(Object.keys(MARKET).sort(), [...LOCALES].sort(), "a market word for every language");
  for (const locale of LOCALES) {
    const line = DICTIONARIES[locale].path.plan.wrongGuard;
    assert.match(line, /Guard/, `${locale}: «${line}» names the Guard`);
    assert.ok(line.length <= 60, `${locale}: «${line}» is one short line`);
    assert.match(line, MARKET[locale], `${locale}: «${line}» says the Guard closes at the market`);
    assert.match(line, PAST[locale], `${locale}: «${line}» says a price can go past it`);
    assert.doesNotMatch(line, PROMISE, `${locale}: «${line}» promises no price`);
    assert.doesNotMatch(line, /suggest|propos|sugeri|sugerid|usulan|öner|đề xuất|提案|제안|建议|пропону|предлага/i, `${locale}: «${line}» reads as no advice`);
    /* A stop beyond the Guard: said, never taken in silence. */
    const beyond = DICTIONARIES[locale].path.plan.problems.guard;
    assert.match(beyond, /Guard/, `${locale}: «${beyond}» names the Guard`);
    assert.match(beyond, /stop|стоп|損切り|손절|cắt lỗ|止损/i, `${locale}: «${beyond}» names the stop`);
  }
  /* The step itself: the line only while the field holds the Guard's price as it is now, and a stop beyond it not taken. */
  assert.match(source, /fromGuard = offered && guardText !== null && wrong === guardText/, "the line is said of the Guard's price as it is now");
  assert.match(source, /if \(offered\) setWrong\(guardText \?\? ''\)/, "the offered field follows the Guard, empty when it is off");
  assert.match(source, /planProblem\(side, entry, stop, target, onHeld && guardText !== null \? Number\(guardText\) : null\)/, "the Guard of the position held is passed to the plan's check");
});

test("no promise of profit, no advice to buy or sell", () => {
  for (const locale of LOCALES) {
    const all = JSON.stringify(DICTIONARIES[locale].path);
    assert.doesNotMatch(all, /guaranteed|risk-free|get rich|profit for sure|гарантован|без ризику|гарантирован|garantizad|garantid|稳赚|保本|수익 보장/i, locale);
  }
});

test("kept under Demo's own name, as the Cookie Policy says — the path's memory and the plan's sentence to the bot page", () => {
  assert.ok(PATH_KEY.startsWith("rxn.practice."));
  assert.ok(SAID_KEY.startsWith("rxn.practice."));
  for (const [text, path, sentence] of [[legalEn, /Demo path/, /sentence of your Demo plan/], [legalUk, /шляху в Де/, /речення вашого демо-плану/]]) {
    const all = JSON.stringify(text);
    const row = all.match(/`rxn\.practice\.\*`[^\]]*/)?.[0] ?? "";
    assert.match(row, path, "the Demo row says the path");
    assert.match(row, sentence, "and the sentence handed to the bot page");
  }
});

test("documented ahead: its part in /docs/start, in Demo once switched on", () => {
  const feature = FEATURES.find((f) => f.id === "newcomer-path");
  assert.deepEqual({ chapter: feature.chapter, anchor: feature.anchor, state: feature.state, flag: feature.flag }, { chapter: "start", anchor: "path", state: "building", flag: { name: "path", on: "practice" } });
});

test("the phone's book room: the first steps while they last, then the path in Demo — never both; an open sheet takes the book", () => {
  assert.deepEqual(phoneRoom(true, true, null), { path: false, taken: false }, "first steps: no path yet — a light strip, the book still the person's");
  assert.deepEqual(phoneRoom(true, true, "open"), { path: false, taken: false }, "a path still saying «open» does not stand beside them");
  assert.deepEqual(phoneRoom(false, false, null), { path: false, taken: false }, "Live: the book is the person's");
  assert.deepEqual(phoneRoom(false, true, null), { path: true, taken: false }, "Demo: the path may stand; until it says so, the book is free");
  assert.deepEqual(phoneRoom(false, true, "open"), { path: true, taken: true });
  assert.deepEqual(phoneRoom(false, true, "folded"), { path: true, taken: false }, "folded: a line at the foot, the book free");
});
