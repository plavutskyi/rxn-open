import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { acceptedLanguages, appLanguageDoorOf, appLanguageOf } from "../lib/app-language.ts";
import { doneShare, needsComputer, signedUsd, startsOf, toneOf, whereRuns, WHERES } from "../lib/phone-bots.ts";
import { doorOf } from "../lib/route.ts";
import { sectionOf } from "../lib/section.ts";
import { LOCALES } from "../i18n/config.ts";
import { messagesOf } from "../i18n/messages/index.ts";

/**
 * The Bots page says only what the build has, and where each bot runs — from what the code does; the app's first
 * launch opens in the phone's own language, and nobody on the site is moved by a browser's.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const ALL = { trading: true, grid: true, pilot: true, sentence: true };
const NONE = { trading: false, grid: false, pilot: false, sentence: false };
const TRADES = { trading: true, grid: false, pilot: false, sentence: false };
const by = (list) => Object.fromEntries(list.map((s) => [s.id, s]));

test("the starts, in the page's order — each says where it runs, and none is left out when the build lacks it", () => {
  for (const build of [ALL, NONE, TRADES]) for (const demo of [true, false]) for (const phone of [true, false]) assert.deepEqual(startsOf(build, demo, phone).map((s) => s.id), ["agent", "sentence", "grid", "dca", "twap"]);
  for (const start of startsOf(NONE, false, true)) assert.ok(WHERES.includes(start.where), start.id);
});

test("an agent runs on the person's computer; one sentence is a page of its own only where the build has it", () => {
  assert.deepEqual(by(startsOf(NONE, false, true)).agent, { id: "agent", way: "link", where: "computer", href: "/agents" });
  assert.deepEqual(by(startsOf(NONE, false, true)).sentence, { id: "sentence", way: "soon", where: "open" });
  assert.deepEqual(by(startsOf(ALL, false, true)).sentence, { id: "sentence", way: "link", where: "open", href: "/autopilot" });
});

test("Demo starts the grid, DCA and TWAP right on the page — loops of the open page, all three", () => {
  for (const build of [ALL, NONE, TRADES]) {
    const s = by(startsOf(build, true, true));
    for (const id of ["grid", "dca", "twap"]) assert.deepEqual(s[id], { id, way: "panel", where: "open" }, id);
  }
});

test("with real money nothing starts from a phone's page: no start is a form there, and the live grid's is never drawn", () => {
  for (const build of [ALL, NONE, TRADES, { ...ALL, pilot: false }]) assert.ok(!startsOf(build, false, true).some((s) => s.way === "panel"), "a phone's page sleeps: real money is started on a computer");
  // The grid with real money: on a phone started on a computer and shown here once it runs; on a desk, its own form.
  assert.deepEqual(by(startsOf(ALL, false, true)).grid, { id: "grid", way: "desk", where: "open" });
  assert.equal(by(startsOf(ALL, false, false)).grid.way, "panel");
  assert.match(read("components/phone/bots/Bots.tsx"), /\{demo \? <PracticeAlgo \/> : BotsLiveDoor && start\.id === 'grid' && !phone \? <BotsLiveDoor part="grid" \/> : null\}/, "the one place the live grid's start is drawn: never on a phone");
  assert.equal(read("components/phone/bots/Bots.tsx").match(/part="grid"/g).length, 1);
  // What runs stays in sight on a phone, with its Stop.
  assert.match(read("components/phone/bots/Bots.tsx"), /\{demo \? <DemoMine \/> : BotsLiveDoor \? <BotsLiveDoor part="mine" \/> : <Mine bots=\{\[\]\} \/>\}/);
});

test("with real money: the grid only behind its flag; DCA only through the autopilot on a computer; TWAP is Hyperliquid's own", () => {
  assert.equal(by(startsOf(TRADES, false, true)).grid.way, "demo", "no flag — Demo only, said so");
  assert.equal(by(startsOf({ ...ALL, trading: false }, false, true)).grid.way, "demo", "a build that does not trade starts no live grid");
  // The autopilot's page starts nothing from a phone: there the start says «on a computer» and tries in Demo instead.
  assert.deepEqual(by(startsOf(ALL, false, true)).dca, { id: "dca", way: "desk", where: "computer" });
  assert.deepEqual(by(startsOf(ALL, false, false)).dca, { id: "dca", way: "link", where: "computer", href: "/autopilot" });
  assert.deepEqual(by(startsOf(TRADES, false, true)).dca, { id: "dca", way: "demo", where: "open" });
  // A phone's ticket starts no «Algo»: the TWAP is started on a desk and shown — with its Stop — on the phone.
  assert.deepEqual(by(startsOf(TRADES, false, true)).twap, { id: "twap", way: "desk", where: "exchange" });
  assert.deepEqual(by(startsOf(TRADES, false, false)).twap, { id: "twap", way: "link", where: "exchange", href: "/trade" });
  assert.equal(by(startsOf(NONE, false, true)).twap.way, "demo");
});

test("a phone's Bots page is no dead end: every start has an action, and one card hands the page over to a computer", () => {
  for (const build of [ALL, NONE, TRADES, { ...ALL, pilot: false }, { ...ALL, grid: false }]) {
    // Each start is a link, a form, a «Try in Demo» — or says «Soon», which promises nothing.
    for (const start of startsOf(build, false, true)) assert.ok(["link", "demo", "desk", "soon"].includes(start.way), `${start.id}: ${start.way}`);
    for (const start of startsOf(build, false, true)) if (start.way === "link") assert.ok(start.href, `${start.id} leads somewhere`);
    assert.equal(needsComputer(startsOf(build, false, true)), true, "an agent runs on a computer in every build");
  }
  assert.equal(needsComputer(startsOf(ALL, false, true).filter((s) => s.id === "sentence")), false);
  assert.equal(needsComputer([{ id: "twap", way: "desk", where: "exchange" }]), true, "started on a computer");
  assert.equal(needsComputer([{ id: "dca", way: "link", where: "computer", href: "/autopilot" }]), true, "run on a computer");
  assert.equal(needsComputer([{ id: "grid", way: "panel", where: "open" }, { id: "dca", way: "demo", where: "open" }]), false);
  const page = read("components/phone/bots/Bots.tsx");
  assert.match(page, /\{\(start\.way === 'demo' \|\| start\.way === 'desk'\) && \(\n\s+<button type="button" className=\{s\.tryDemo\} onClick=\{onTry\}>/, "«Try in Demo» on a start real money cannot reach here");
  assert.match(page, /const tryInDemo = \(id: StartId\) => \{\n[^}]*setOpen\(id\);\n\s+enterPractice\(\);/, "Demo on, and that start's own form open");
  assert.match(page, /\{phone && needsComputer\(starts\) && <OnComputer \/>\}/, "once, under the starts, on a phone only");
  assert.match(page, /new URL\(href\(BOTS_PATH\), location\.origin\)\.href/, "the page's own link, in the page's language");
  for (const locale of LOCALES) {
    const words = messagesOf(locale).phone.bots;
    for (const key of ["title", "line", "send", "copied"]) assert.ok(words.computer[key].length > 0, `${locale}: computer.${key}`);
    assert.match(words.computer.line, /rxn\.gg/, `${locale}: where to go on the computer`);
    assert.ok(words.note.desk.length <= 60, `${locale}: the note is one line beside its button`);
  }
});

test("where a running bot runs: Hyperliquid's own TWAP on the exchange; every other — and every Demo bot — while RXN is open", () => {
  assert.equal(whereRuns("twap", false), "exchange");
  assert.equal(whereRuns("twap", true), "open", "Demo's TWAP is the page's own slices");
  for (const kind of ["grid", "dca", "trend", "earnings", "legs", "chase"]) for (const demo of [true, false]) assert.equal(whereRuns(kind, demo), "open", kind);
  // Nothing says «Runs by itself» yet: no executor runs without an open page.
  for (const build of [ALL, NONE]) for (const demo of [true, false]) assert.ok(!startsOf(build, demo, true).some((s) => s.where === "self"));
});

test("a card's figures: a loss as large as a gain, a share never past 100", () => {
  assert.equal(signedUsd(12.4), "+$12.40");
  assert.equal(signedUsd(-3.051), "−$3.05");
  assert.equal(signedUsd(0.001), "$0.00");
  assert.equal(signedUsd(-1234.5), "−$1,234.50");
  assert.deepEqual([toneOf(1), toneOf(-1), toneOf(0.001)], ["up", "down", "flat"]);
  assert.equal(doneShare(2, 5), "40%");
  assert.equal(doneShare(7, 5), "100%");
  assert.equal(doneShare(1, 0), "0%");
});

test("Bots is a section of the terminal, one tap from the foot; the page reaches trading code through the door alone", () => {
  assert.equal(sectionOf("bots"), "bots");
  assert.equal(sectionOf("bots", false), "bots", "with or without the Predictions tab");
  assert.match(read("components/Terminal.tsx"), /\{ready && bots && <BotsDoor desk=\{desk\} \/>\}/);
  assert.match(read("components/bar/terminal.ts"), /\} else if \(place === 'bots'\) \{\n\s+event\.preventDefault\(\);\n\s+useSection\.getState\(\)\.go\('bots'\);/);
  const page = read("components/phone/bots/Bots.tsx");
  assert.match(page, /\{demo \? <DemoMine \/> : BotsLiveDoor \? <BotsLiveDoor part="mine" \/> : <Mine bots=\{\[\]\} \/>\}/, "what runs: Demo's, the account's, or the plain «nothing»");
  assert.doesNotMatch(page, /from '@\/lib\/(?:trading\/(?!algo\/grid')|wallet|pilot)/, "no trading code but the pure grid");
  assert.match(read("components/trading/door.tsx"), /^export const BotsLiveDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' \? dynamic\(\(\) => import\('\.\/BotsLive'\), \{ ssr: false \}\) : null;$/m);
  // «Stop all» stops exactly what the list shows, each by its own stop.
  assert.match(read("components/phone/bots/parts.tsx"), /onClick=\{\(\) => live\.forEach\(\(bot\) => bot\.stop\?\.\(\)\)\}/);
});

test("the bots' page keeps a live TWAP and Chase in sight, each card with its own Stop — the board draws the bots, never twice", () => {
  const board = read("components/bots/Board.tsx");
  // The account's door is drawn, not hidden: of what runs it shows only the ticket's orders that run.
  assert.match(board, /\{BotsLiveDoor && \(\s*<MineKinds\.Provider value=\{ORDER_KINDS\}>\s*<BotsLiveDoor part="mine" \/>\s*<\/MineKinds\.Provider>\s*\)\}/);
  assert.doesNotMatch(board, /<div hidden aria-hidden="true">\s*<BotsLiveDoor/, "never a hidden TWAP");
  const parts = read("components/phone/bots/parts.tsx");
  assert.match(parts, /export const ORDER_KINDS: readonly BotKind\[\] = \['twap', 'chase', 'trail'\];/, "TWAP, Chase and RXN's own trailing stop: the kinds the board does not draw");
  assert.match(parts, /return only \? <Orders orders=\{bots\.filter\(\(bot\) => only\.includes\(bot\.kind\)\)\} \/> : <AllMine bots=\{bots\} \/>;/);
  // Each order's card is the same card, with the Stop its panel in the ticket hands it; with none, nothing is drawn.
  assert.match(parts, /function Orders\(\{ orders \}[^]*?if \(orders\.length === 0\) return null;[^]*?<BotCard key=\{bot\.id\} bot=\{bot\} \/>/);
  // Its words in every language, and the line names that page's own «Stop all», which leaves them.
  for (const locale of LOCALES) {
    const page = messagesOf(locale).bots.page;
    assert.ok(page.orders && page.ordersLine, locale);
    assert.ok(page.ordersLine.includes(`«${page.stopAll}»`), `${locale}: ${page.ordersLine}`);
  }
});

test("the ticket's line on a phone says what is true in every language: with real money on a computer, in Demo from More → Bots", () => {
  for (const locale of LOCALES) {
    const line = messagesOf(locale).phone.ticket.algoDesk;
    assert.match(line, /\{algo\}/, locale);
    assert.match(line, /\{grid\}/, locale);
    assert.ok(line.includes(messagesOf(locale).phone.tabs.bots), `${locale}: names Bots as More does`);
    assert.ok(line.includes(messagesOf(locale).chrome.nav.more), `${locale}: names More as the foot does`);
  }
  assert.equal(messagesOf("en").phone.ticket.algoDesk, "Live, {algo} and {grid} start on a computer. In Demo, from More → Bots.");
  const lines = new Set(LOCALES.map((locale) => messagesOf(locale).phone.ticket.algoDesk));
  assert.equal(lines.size, LOCALES.length, "each language says it in its own words");
});

test("a Fast card counts «wins» only in Demo, with the paper ticket's own function; with real money it says the payout for a dollar", () => {
  const rail = read("components/predictions/FastRail.tsx");
  assert.match(rail, /const quote = useMemo\(\(\) => \(paper && priced \? paperBuy\(book\?\.asks \?\? null, CARD_STAKE, feeScale, OUTCOME_BUY_FEE\) : null\), \[paper, priced, book, feeScale\]\);/, "RXN's fee on a buy as the deployment sets it");
  assert.match(rail, /quote && quote\.problem === null \? \(\n\s+<span className=\{s\.num\}>\{p\('predict\.wins'[^\n]+\n\s+\) : \(\n\s+<span className=\{s\.num\}>\{payoutTimes\(price\)\}<\/span>/, "no quote — the payout for a dollar");
  assert.match(read("components/predictions/PaperTicket.tsx"), /paperBuy\(book\?\.asks \?\? null, Number\(amount\) \|\| 0, market\.feeScale, OUTCOME_BUY_FEE\)/, "the sheet a Demo card opens counts with the same function");
  assert.match(read("components/predictions/Predictions.tsx"), /<FastRail paper=\{practice\} onOpen=\{open\} onSide=\{onSide\} \/>/);
  // A card out of sight holds no book and draws no second anew.
  assert.match(rail, /const now = useClock\(seen\);/);
  assert.match(rail, /useBookWhile\(seen && paper, market\.yes\.coin\)/);
});

test("a tab's word is short enough for five tabs at 360 px, in every language", () => {
  // The foot's words are the bar's own (`chrome.nav`) and, for Predict, the phone's short one: ten letters at most —
  // «Rastreador», «Thị trường» — measured whole at 360 px on the built page.
  for (const locale of LOCALES) {
    const { markets, trade, screener, more } = messagesOf(locale).chrome.nav;
    for (const word of [markets, trade, screener, messagesOf(locale).phone.tabs.predict, more]) assert.ok([...word].length <= 10, `${locale}: «${word}»`);
  }
});

test("the app's first launch: the phone's language where RXN has it, only for the app, never over a choice", () => {
  const uk = ["uk-UA", "uk", "en-US", "en"];
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/trade", languages: uk }), "uk");
  assert.equal(appLanguageOf({ app: false, chosen: null, pathname: "/trade", languages: uk }), null, "a browser's tab is never moved");
  assert.equal(appLanguageOf({ app: true, chosen: "en", pathname: "/trade", languages: uk }), null, "the person chose English");
  assert.equal(appLanguageOf({ app: true, chosen: "es", pathname: "/trade", languages: uk }), null, "a choice is the middleware's own door");
  assert.equal(appLanguageOf({ app: true, chosen: "xx", pathname: "/trade", languages: uk }), "uk", "a cookie that is no language is no choice");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/uk/trade", languages: ["es"] }), null, "a page already in a language stays");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/window", languages: uk }), null, "a page that has no languages stays");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/trade", languages: ["pl-PL", "pl"] }), null, "a language RXN has not");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/trade", languages: ["en-GB", "uk"] }), null, "English first is English");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/trade", languages: ["zh-TW", "ja"] }), "ja", "Traditional Chinese is not offered Simplified");
  assert.equal(appLanguageOf({ app: true, chosen: null, pathname: "/markets/btc", languages: ["pt-BR"] }), "pt");
});

test("…and before the page is drawn: the same address in that language, the app's word and the query kept", () => {
  assert.deepEqual(acceptedLanguages("uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7"), ["uk-UA", "uk", "en-US", "en"]);
  assert.deepEqual(acceptedLanguages(null), []);
  assert.deepEqual(acceptedLanguages("*, <script>;q=1"), []);
  assert.deepEqual(appLanguageDoorOf("/trade?app=android", undefined, "uk-UA,uk;q=0.9,en;q=0.8"), { to: "/uk/trade?app=android", locale: "uk" });
  assert.deepEqual(appLanguageDoorOf("/trade?app=android&market=ETH", undefined, "ja"), { to: "/ja/trade?app=android&market=ETH", locale: "ja" });
  assert.equal(appLanguageDoorOf("/trade", undefined, "uk"), null, "no app's word — the site");
  assert.equal(appLanguageDoorOf("/trade?app=ios", undefined, "uk"), null);
  assert.equal(appLanguageDoorOf("/trade?app=android", "en", "uk"), null, "a choice made");
  assert.equal(appLanguageDoorOf("/trade?app=android", undefined, "en-US,uk;q=0.5"), null);
  // An old link that names the terminal's market or section, opened by the app: the front door first, then the language —
  // the terminal on that market in the phone's language, never the landing.
  const through = (query) => {
    const door = doorOf("/", new URLSearchParams(query));
    return appLanguageDoorOf(door ?? `/?${query}`, undefined, "uk-UA,uk;q=0.9");
  };
  assert.deepEqual(through("market=ETH&app=android"), { to: "/uk/trade?market=ETH&app=android", locale: "uk" });
  assert.deepEqual(through("tab=predictions&app=android"), { to: "/uk/trade?tab=predictions&app=android", locale: "uk" });
  assert.deepEqual(through("app=android"), { to: "/uk?app=android", locale: "uk" }, "the landing itself, where the link names nothing of the terminal");
  const middleware = read("middleware.ts");
  assert.match(middleware, /const door = doorOf\(request\.nextUrl\.pathname, request\.nextUrl\.searchParams\);\n[\s\S]{0,420}const app = appLanguageDoorOf\(door \?\? request\.nextUrl\.pathname \+ request\.nextUrl\.search, request\.cookies\.get\(LOCALE_COOKIE\)\?\.value, request\.headers\.get\('accept-language'\)\);/, "after the front door, on the address it chose");
  // Known only as the referrer, the app is noted before the page moves, and its word rides on.
  assert.match(read("components/AppNote.tsx"), /rememberApp\(window\);\n\s+rememberLocale\(theirs\);\n\s+const url = new URL\(location\.href\);\n\s+url\.searchParams\.set\(APP_PARAM, ANDROID_APP\);/);
  assert.match(middleware, /response\.headers\.set\('Cache-Control', 'private, no-store'\);\n\s+response\.cookies\.set\(LOCALE_COOKIE, app\.locale,/, "the move is this phone's own, and the choice is kept");
});
