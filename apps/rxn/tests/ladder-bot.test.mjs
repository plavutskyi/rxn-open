import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceFiles, specifiersOf } from "./guard.mjs";
import { leaves } from "../i18n/check.ts";
import { browserMessages, DICTIONARIES } from "../i18n/messages/index.ts";
import { FEATURES, stateOf } from "../lib/docs/features.ts";
import { buildEnv } from "../lib/network.ts";

/**
 * The ladder bot's board in Predictions, Demo only, behind its own build flag (`RXN_PREDICTIONS_BOTS`, off by default
 * and on rxn.gg). Without the flag the site is as it was: the tab has the boards it had and none of the bot's code is
 * reached. With it, the board trades nothing: paper orders in this browser, public reads only — no wallet, no key, no
 * order. And its words promise nothing.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const target = (file, spec) => (spec.startsWith("@/") ? rel(resolve(ROOT, spec.slice(2))) : spec.startsWith(".") ? rel(resolve(dirname(join(ROOT, file)), spec)) : null);
const bare = (path) => path?.replace(/\.tsx?$/, "") ?? "";

/** The bot's own files: the engine's ladder, the Demo run and its store, the board and its door. */
const OWN = ["engine/bots/ladder.ts", "lib/predictions/ladder.ts", "lib/predictions/ladder-loop.ts", "lib/predictions/ladder-run.ts", "components/predictions/Ladder.tsx", "components/pwa/LadderKeep.tsx", "components/pwa/ladder-keep-door.tsx", "components/predictions/ladder-door.tsx", "components/predictions/ladder.module.css", "i18n/messages/en/ladderBot.ts"];

test("off by default: a build that names nothing has no board, and the flag opens nothing but the board", () => {
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "trade", RXN_PAUSED: "false", RXN_BUILDER: `0x${"1".repeat(40)}` }).NEXT_PUBLIC_RXN_PREDICTIONS_BOTS, "off");
  const on = buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICTIONS_BOTS: "on" });
  const off = buildEnv({ RXN_PREDICTIONS: "read" });
  assert.deepEqual({ ...on, NEXT_PUBLIC_RXN_PREDICTIONS_BOTS: "off" }, off, "every other word of the build is the same");
  assert.match(read("lib/network.ts"), /^export const PREDICTIONS_BOTS: boolean = process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on';$/m);
});

test("the one way in is the flag, written out, and a chunk loaded only behind it", () => {
  const door = read("components/predictions/ladder-door.tsx");
  const exports = [...door.matchAll(/^export const (\w+) = (.+);$/gm)];
  assert.deepEqual(exports.map((m) => m[1]), ["BOTS", "LadderDoor"]);
  assert.equal(exports[0][2], "process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on'");
  assert.equal(exports[1][2], "process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on' ? dynamic(() => import('./Ladder').then((m) => m.Ladder), { ssr: false }) : null", "written out, so the bundler drops the chunk");
  assert.doesNotMatch(door, /^import (?!dynamic from 'next\/dynamic';)/m, "the door imports nothing but next/dynamic");
});

test("without the flag the tab is as it was: nothing reaches the board, its run or its store but through the door", () => {
  const reach = {
    "components/predictions/Ladder": ["components/predictions/ladder-door.tsx"],
    "components/pwa/LadderKeep": ["components/pwa/ladder-keep-door.tsx"],
    "lib/predictions/ladder-run": ["components/predictions/Ladder.tsx", "components/pwa/LadderKeep.tsx"],
    "lib/predictions/ladder-loop": ["lib/predictions/ladder-run.ts", "lib/predictions/ladder-loop.test.mjs"],
    "lib/predictions/ladder": ["components/predictions/Ladder.tsx", "lib/predictions/ladder-run.ts", "lib/predictions/ladder-loop.ts", "lib/predictions/ladder.test.mjs", "lib/predictions/ladder-loop.test.mjs"],
    "components/predictions/LadderChart": ["components/predictions/Ladder.tsx"],
    "engine/bots/ladder": ["components/predictions/Ladder.tsx", "components/predictions/LadderChart.tsx", "lib/predictions/ladder.ts", "lib/predictions/ladder-loop.ts", "lib/predictions/ladder.test.mjs", "engine/bots/ladder.test.mjs", "engine/predict-ladder-hl.ts", "engine/predict-ladder-hl.test.mjs"],
  };
  const offenders = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    const text = readFileSync(path, "utf8");
    for (const spec of [...specifiersOf(text), ...[...text.matchAll(/import\('([^']+)'\)/g)].map((m) => m[1])]) {
      const to = bare(target(file, spec));
      if (to in reach && !reach[to].includes(file)) offenders.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
  /* The tab draws the board only where the door is open, lists it only where the flag is on, and reads `board=bot` only there. */
  const tab = read("components/predictions/Predictions.tsx");
  assert.equal(tab.match(/board === 'bot' && LadderDoor \?\s*\(?\s*<BotBoard\b/g)?.length, 2, "a desk and a phone, both behind the door");
  assert.match(tab, /^\s+\{LadderDoor && <LadderDoor \/>\}$/m);
  assert.equal(tab.match(/LadderDoor/g).length, 5, "the import, the board and its two places — nothing else");
  /* The ladder is a tool under «More»: listed there only where the flag is on. */
  assert.match(read("components/predictions/Browse.tsx"), /const TOOLS = \(\['bot', 'radar', 'journal'\] as const\)\.filter\([\s\S]*?\(b !== 'bot' \|\| BOTS\)/m);
  assert.match(read("components/predictions/link.ts"), /board === 'bot' && BOTS\s*\?\s*'bot'/);
});

test("a run moves while the Trade page is open, whichever board is in sight: the page keeps it behind the same door, and the board is not what starts it", () => {
  const page = read("components/Terminal.tsx");
  assert.match(page, /^import \{ LadderKeepDoor \} from '\.\/pwa\/ladder-keep-door';$/m);
  assert.match(page, /^\s+\{ready && !showcase && LadderKeepDoor && <LadderKeepDoor \/>\}$/m, "mounted with the page, not with the Predictions tab or its board");
  assert.equal(page.match(/LadderKeep/g).length, 3, "the import and its one place");
  const door = read("components/pwa/ladder-keep-door.tsx");
  assert.deepEqual([...door.matchAll(/^export const (\w+) = (.+);$/gm)].map((m) => [m[1], m[2]]), [["LadderKeepDoor", "process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on' ? dynamic(() => import('./LadderKeep').then((m) => m.LadderKeep), { ssr: false }) : null"]], "behind the bot's flag, written out, so the bundler drops it");
  assert.doesNotMatch(door, /^import (?!dynamic from 'next\/dynamic';)/m);
  const keep = read("components/pwa/LadderKeep.tsx");
  assert.match(keep, /useEffect\(\(\) => useLadder\.getState\(\)\.load\(\), \[\]\);\s+return null;/, "it reads the record, which starts the loop of a run that is on — and draws nothing");
  /* `load` starts the loop; the loop itself is tested on a stand of its own (`lib/predictions/ladder-loop.test.mjs`). */
  assert.match(read("lib/predictions/ladder-run.ts"), /set\(\{ record: readLadder\(raw, Date\.now\(\)\), read: true \}\);[\s\S]+?loop\.ensure\(\);\s+\},\s+start:/);
});

test("with the flag off the docs call the ladder bot «Building», never Demo — and Demo only where the build has the board", () => {
  const feature = FEATURES.find((f) => f.id === "ladder-bot");
  assert.deepEqual([feature.chapter, feature.anchor, feature.flag], ["predictions", "ladder-bot", { name: "predictionsBots", on: "practice" }]);
  assert.equal(stateOf(feature, { predictionsBots: false }), "building");
  assert.equal(stateOf(feature, { predictionsBots: false, predictions: true }), "building", "the Predictions tab alone does not bring it");
  assert.equal(stateOf(feature, { predictionsBots: true }), "practice");
  /* The chapter says so itself where the board is off. */
  for (const locale of Object.keys(DICTIONARIES)) assert.match(read(`lib/docs/content/${locale}.ts`), /\{ h2: '[^']+', id: 'ladder-bot' \},\n\s+\{ p: '[^\n]+' \},\n\s+\{ note: '[^\n]+', tone: 'off', when: '!predictionsBots' \},/, locale);
});

test("the words say what stands and what filled: no «orders of $10 on both sides», no «nothing filled while RXN was closed» — in any language", () => {
  const english = leaves(DICTIONARIES.en.ladderBot);
  /* Nothing on the board or in the docs says that being away fills nothing: live, orders stand and fill. */
  const chapter = (locale) => {
    const text = read(`lib/docs/content/${locale}.ts`);
    const from = text.indexOf("id: 'ladder-bot'");
    return text.slice(from, text.indexOf("{ h2:", from));
  };
  for (const text of [Object.values(english).join("\n"), chapter("en")]) assert.doesNotMatch(text, /nothing fill(s|ed)|was closed|is closed|only while RXN is open|the price reached/i);
  /* On return only the orders at or above the price found then are bought: a price that went and came back is not seen — said so. */
  assert.match(english["info.local"], /only those at or above the price it finds then: a price that went and came back is not seen/);
  assert.match(chapter("en"), /only those at or above the price it finds then — a price that went and came back is not seen/);
  const gone = { es: /nada se ejecut[óa]/, fr: /rien n’(a été|est) exécuté/, id: /tidak ada yang tereksekusi selama/, ja: /その間の約定はありません|何も約定しません/, ko: /그동안 체결된 주문은 없어요|아무것도 체결되지 않아요/, pt: /nada (foi|é) executado/, ru: /ничего не исполн/, tr: /hiçbir emir gerçekleşme(di|z)/, uk: /нічого не викон/, vi: /không có lệnh nào khớp trong lúc đó|không lệnh nào khớp khi RXN/, zh: /没有任何成交|不会有任何成交/ };
  for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
    const words = leaves(dictionary.ladderBot);
    if (locale !== "en") assert.ok(gone[locale], locale);
    if (gone[locale]) for (const text of [Object.values(words).join("\n"), chapter(locale)]) assert.doesNotMatch(text, gone[locale], locale);
    /* What filled while nobody looked comes with its figures: how many, at what prices, for how much. */
    for (const key of ["run.away", "run.awayEnd"]) for (const value of ["{count}", "{prices}", "{spent}"]) assert.ok(words[key].includes(value), `${locale}.${key}: ${value}`);
    for (const key of ["run.away", "run.awayNone"]) assert.match(words[key], /\{minutes, plural,/, `${locale}.${key}`);
    /* The line under the sum counts each side's orders and their total — what would stand, not a round figure. */
    for (const value of ["{yes}", "{yesSide}", "{no}", "{noSide}", "{total}", "{order}"]) assert.ok(words["setup.plan"].includes(value), `${locale}.setup.plan: ${value}`);
    assert.ok(!words["setup.plan"].includes("{count"), locale);
    assert.ok(words["setup.alone"].includes("{side}") && words["setup.alone"].includes("{price}"), locale);
    assert.ok(words["setup.wins"].includes("{side}"), locale);
    /* The last run's card names Demo with the board's own word: a loss in it is paper, never read as a live one. */
    const demo = { en: "Demo", es: "Demo", fr: "Démo", id: "Simulasi", ja: "デモ", ko: "모의", pt: "Simulado", ru: "Демо", tr: "Demo", uk: "Демо", vi: "Demo", zh: "模拟" }[locale];
    assert.ok(words["setup.start"].includes(demo), `${locale}: the board's word for Demo — «${words["setup.start"]}»`);
    assert.ok(words["last.title"].includes(demo), `${locale}: the last run is said to be in Demo — «${words["last.title"]}»`);
    /* A market at 99¢ is refused with its reason, and a run on one waits saying it — the price a value, not a figure in the words. */
    assert.ok(words["problems.ONE_SIDED"].includes("{price}") && words["phase.oneSided"].includes("{price}"), locale);
    /* «Those the price reached» is gone in every language: it counted a price that went and came back. */
    if (locale !== "en") assert.doesNotMatch(`${words["info.local"]}\n${chapter(locale)}`, /el precio alcanzó|que le prix a atteints|tersentuh harga|価格が届いた|가격이 닿은|o preço alcançou|до которых дошла цена|fiyatın ulaştığı|до яких дійшла ціна|giá đã chạm tới|价格触及的/, locale);
  }
  /* And the board draws them from the engine's figures. */
  const board = read("components/predictions/Ladder.tsx");
  assert.match(board, /t\('setup\.plan', \{ yes: String\(placed\.yes\), yesSide: market\.yes\.label, no: String\(placed\.no\), noSide: market\.no\.label, total: f\.usd\(placed\.usd\), order \}\)/);
  assert.match(board, /preview\.opening\.both \? \[\[t\('setup\.both'\), preview\.opening\.both\] as const\]/);
  assert.match(board, /<Opening rows=\{opening\} yes=\{market\.yes\.label\} no=\{market\.no\.label\} \/>/);
  assert.match(board, /t\(away\.throughClose \? 'run\.awayEnd' : 'run\.away', /);
  assert.match(board, /p === 'ONE_SIDED' \? t\('problems\.ONE_SIDED', \{ price: centsExact\(LADDER_HIGH\) \}\)/);
  assert.match(board, /pickLadderMarket\(markets, picked, \(m\) => topsFromMid\(m\.mid\)\)/, "the start offers a market with room on both sides first");
  assert.doesNotMatch(read("lib/predictions/ladder.ts"), /budgetUsd - spentUsd/, "what the budget has left is the engine's sum (`ladderLeft`), not the page's");
});

test("without the flag not even the board's words ride in a page: its dictionary goes to the browser only where the build has the board", () => {
  for (const locale of Object.keys(DICTIONARIES)) {
    assert.deepEqual(browserMessages(locale, false).ladderBot, {}, locale);
    assert.deepEqual(browserMessages(locale, true, true, true).ladderBot, {}, `${locale}: trading, the bridge and the season do not bring them`);
    assert.deepEqual(browserMessages(locale, false, false, true, true).ladderBot, DICTIONARIES[locale].ladderBot, `${locale}: with the board, whole`);
  }
  assert.match(read("components/Root.tsx"), /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
});

test("Demo trades nothing: the bot's code reaches no trading code, no signing, no wallet — and asks Hyperliquid only to read", () => {
  const offenders = [];
  for (const file of OWN.filter((f) => /\.tsx?$/.test(f))) {
    for (const spec of specifiersOf(read(file))) {
      const to = bare(target(file, spec));
      if (spec === "viem" || spec.startsWith("viem/") || ["lib/trading/", "lib/wallet/", "lib/deposit/", "lib/pilot/", "components/trading/"].some((dir) => to.startsWith(dir)) || /^engine\/(signing|key-vault|agent-key|actions|intent|ticket|bot-sign|mandate-sign|pilot-sign)$/.test(to)) offenders.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
  const runner = read("lib/predictions/ladder-run.ts");
  /* Its code, without what the comments say of what it does not do. */
  for (const file of ["lib/predictions/ladder-run.ts", "lib/predictions/ladder-loop.ts", "components/pwa/LadderKeep.tsx"]) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(code, /HL\.exchange|\/exchange|sign|wallet/i, `${file}: no order, no signature, no wallet in the run`);
  }
  assert.doesNotMatch(read("lib/predictions/ladder-loop.ts"), /fetch\(|HL\.|localStorage|setInterval|Date\.now/, "the loop touches only what it is handed");
  assert.deepEqual([...runner.matchAll(/hlFetch\(HL\.(\w+)/g)].map((m) => m[1]), ["info"], "one read: the underlying's minute at the close");
  assert.match(runner, /type: 'candleSnapshot'/);
  assert.doesNotMatch(read("components/predictions/Ladder.tsx"), /fetch\(|HL\./, "the board itself asks the network nothing");
  /* The engine's ladder is pure: no clock of its own, no network, no storage. */
  assert.doesNotMatch(read("engine/bots/ladder.ts"), /Date\.now|fetch\(|localStorage|setTimeout|setInterval|Math\.random/);
  assert.deepEqual(specifiersOf(read("engine/bots/ladder.ts")).sort(), ["../bot-rates.ts", "../market.ts"]);
});

test("the board's words promise nothing in any language: facts of the run, «Simulation, not results», no income and no figure of money", () => {
  const english = leaves(DICTIONARIES.en.ladderBot);
  assert.equal(english.badge, "Simulation, not results");
  assert.equal(english["setup.start"], "Start in Demo");
  for (const [key, value] of Object.entries(english)) assert.doesNotMatch(value, /\b(profit|profits|earn|earns|earning|income|guarantee|guaranteed|per day|a day|daily|APY|APR|yield|risk-free)\b/i, key);
  for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
    const words = leaves(dictionary.ladderBot);
    assert.deepEqual(Object.keys(words), Object.keys(english), locale);
    /* Money and percent come only as values the run fills in — never a figure written into the words. */
    for (const [key, value] of Object.entries(words)) assert.doesNotMatch(value.replace(/\{[^{}]*\}/g, ""), /[$€%]|\d{2,}/, `${locale}.${key}: «${value}»`);
    assert.equal(words.badge, leaves(dictionary.shadow).badge, `${locale}: the same words as every other simulation on the site`);
  }
});

test("the new files are text with Unix line ends", () => {
  for (const file of [...OWN, "engine/bots/ladder.test.mjs", "lib/predictions/ladder.test.mjs", "lib/predictions/ladder-loop.test.mjs", "tests/ladder-bot.test.mjs", ...Object.keys(DICTIONARIES).map((l) => `i18n/messages/${l}/ladderBot.ts`)]) {
    const text = read(file);
    assert.ok(!text.includes("\r"), `${file}: a carriage return`);
    assert.ok(text.endsWith("\n"), `${file}: no final newline`);
  }
});
