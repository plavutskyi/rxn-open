import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { close, FIRST_KEY, FRESH, marksOf, parseFirst, serializeFirst, stepNow, STEPS, take, takeUpTo } from "../components/phone/first.ts";
import { phoneRoom } from "../components/path/room.ts";
import { MONEY_HOLD_CEIL_MS, MONEY_HOLD_MS, moneyHold } from "../components/phone/hold.ts";
import { ASK_WAITS_MS, askConnect, CONNECT_EVENT, hearConnect } from "../lib/connect.ts";
import { BAR_CSS } from "../lib/bar/html.ts";
import { DICTIONARIES, en } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";

/**
 * The phone is a version of its own — three tabs and More, three first steps, and a first screen that carries
 * none of the desk's code (do not pile everything onto it). The three steps are one sheet, and the last is Demo.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");

const NOTHING = { practice: false, account: false };

test("three first steps on every build, and the last is Demo: no wallet is needed to walk them", () => {
  assert.deepEqual(STEPS, ["look", "sides", "practice"]);
  assert.equal(STEPS.at(-1), "practice");
});

test("the steps one at a time, in order; taken in any order, the first not taken shows", () => {
  assert.equal(stepNow(FRESH, NOTHING), "look");
  const looked = take(FRESH, "look");
  assert.equal(stepNow(looked, NOTHING), "sides");
  assert.equal(stepNow(take(looked, "sides"), NOTHING), "practice");
  assert.equal(stepNow(take(FRESH, "sides"), NOTHING), "look", "the sides before the look: the look still shows");
  assert.equal(take(looked, "look"), looked, "a step taken twice is kept once");
});

test("Long or Short tapped is the look taken too; Demo tried is the whole path walked", () => {
  assert.deepEqual(takeUpTo(FRESH, "sides").done, ["look", "sides"]);
  assert.equal(stepNow(takeUpTo(FRESH, "sides"), NOTHING), "practice");
  assert.deepEqual(takeUpTo(take(FRESH, "sides"), "practice").done, ["sides", "look", "practice"]);
  assert.equal(stepNow(takeUpTo(FRESH, "practice"), NOTHING), null);
  // A device that tried Demo under the earlier steps (the look and Demo, then the wallet) is not walked through again.
  assert.equal(stepNow(parseFirst('{"done":["look","practice"]}'), NOTHING), null);
  assert.equal(stepNow(take(FRESH, "practice"), NOTHING), null);
  const walked = takeUpTo(FRESH, "practice");
  assert.equal(takeUpTo(walked, "practice"), walked, "nothing new to keep: the same object");
});

test("closed, or with an account here, the steps never show; while Demo is on they stay out of its way", () => {
  assert.equal(stepNow(close(FRESH), NOTHING), null);
  assert.equal(stepNow(FRESH, { practice: false, account: true }), null, "a wallet connected here before: no first steps");
  assert.equal(stepNow(FRESH, { practice: true, account: false }), null);
  assert.equal(close(close(FRESH)).closed, true);
});

test("on a market its venue delisted: the look says its price is the last one, Long and Short stand nowhere — their step waits for a market that trades", () => {
  const gone = { ...NOTHING, gone: true };
  assert.equal(stepNow(FRESH, gone), "look", "the look still shows, in its delisted words");
  assert.equal(stepNow(take(FRESH, "look"), gone), null, "no step of buttons that are not there");
  assert.equal(stepNow(take(FRESH, "look"), NOTHING), "sides", "another market picked: the step comes back");
  assert.equal(stepNow(takeUpTo(FRESH, "sides"), gone), "practice", "Demo needs no market that trades");
  // The page: the look's line by the market, Long and Short in place of the ticket's one line, the tick line's badge.
  const steps = read("components/phone/FirstSteps.tsx");
  assert.match(steps, /stepNow\(first, \{ practice, account, gone \}\)/);
  assert.match(steps, /step === 'look' && gone \? 'first\.look\.lineGone'/);
  const phone = read("components/phone/Phone.tsx");
  const actions = phone.slice(phone.indexOf("data-phone-actions"), phone.indexOf("data-foot-room"));
  assert.match(actions, /\{gone \? \(\s*<Delisted coin=\{coin\} \/>\s*\) : \(/, "the ticket's line where Long and Short stood");
  assert.ok(actions.indexOf("<Delisted") < actions.indexOf("trade('long')"), "the buttons only on a market that trades");
  assert.match(read("components/phone/phone.module.css"), /\.actionsGone \{[^}]*min-height: 68px;/, "in the buttons' room: the page does not move");
  const chart = read("components/chart/SuperChart.tsx");
  const badge = chart.slice(chart.indexOf("function TickState"), chart.indexOf("function useThin"));
  assert.match(badge, /const gone = useDelisted\(coin\);[^]*const live = state === 'live' && !gone;/, "the tick line's badge says Stale on a delisted market");
  assert.match(read("lib/chart/feed.ts"), /delisted: \(coin\) => useMarket\.getState\(\)\.delisted\[coin\] === true/, "the candles' source knows what the venue delisted");
  // The desk's trade block: no Long | Short switch over the ticket's line — the build without trading's stub too.
  const blocks = read("components/blocks/Blocks.tsx");
  const trade = blocks.slice(blocks.indexOf("export function TradeBlock"), blocks.indexOf("// ---------- Positions & risk"));
  assert.match(trade, /const gone = useDelisted\(coin\);/);
  assert.match(trade, /if \(gone\)\n\s+return \(\n\s+<div className=\{`\$\{s\.column\} \$\{s\.pad\}`\}>\n\s+\{market\}\n\s+<Delisted coin=\{coin\} \/>/);
  assert.ok(trade.indexOf("if (gone)") < trade.indexOf("role=\"radiogroup\""), "before the switch is drawn");
});

test("the row of three says done, now and later", () => {
  const looked = take(FRESH, "look");
  assert.deepEqual(marksOf(looked, "sides"), [
    ["look", "done"],
    ["sides", "now"],
    ["practice", "later"],
  ]);
});

test("what the device keeps reads back the same; anything broken reads as a first visit", () => {
  const kept = take(take(FRESH, "look"), "sides");
  assert.deepEqual(parseFirst(serializeFirst(kept)), kept);
  assert.deepEqual(parseFirst(serializeFirst(close(kept))), close(kept));
  for (const raw of [null, "", "{", "[]", "null", '{"done":"look"}', '{"done":[1,"nope"],"closed":"yes"}']) assert.deepEqual(parseFirst(raw), FRESH, String(raw));
  assert.deepEqual(parseFirst('{"done":["look","look","nope"]}').done, ["look"]);
  assert.deepEqual(parseFirst('{"done":["look","connect"]}').done, ["look"], "the wallet's step of an earlier build is dropped");
  // The settings' own name: the Cookie Policy's «Settings and layout» (`rxn.settings.*`) already names it.
  assert.match(FIRST_KEY, /^rxn\.settings\./);
});

test("the first steps speak every live language, one short word a step, and the last button is the Bots page's «Try in Demo»", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].phone.first;
    assert.deepEqual(Object.keys(words.steps), STEPS, `${locale}: the row of three in the steps' order`);
    for (const step of STEPS) {
      assert.ok(words.steps[step].length <= 12, `${locale}: «${words.steps[step]}» fits the row of three`);
      assert.ok(words[step].title.length > 0 && words[step].go.length > 0, `${locale}: ${step} has its title and its button`);
      assert.ok(words[step].line.length <= 110, `${locale}: ${step}'s line is one or two lines on a phone`);
    }
    assert.ok(words.look.lineGone.length > 0 && words.look.lineGone.length <= 110 && words.look.lineGone.includes("{market}"), `${locale}: the look on a delisted market says it, in one or two lines`);
    assert.notEqual(words.look.lineGone, words.look.line, `${locale}: never «live price and chart» on a delisted market`);
    assert.equal(words.practice.go, DICTIONARIES[locale].phone.bots.tryDemo, `${locale}: one wording for the way into Demo`);
    assert.equal(words.connect, undefined, `${locale}: no wallet's step`);
  }
  assert.match(en.phone.first.look.line, /\{market\}/);
  assert.match(en.phone.first.practice.line, /\{amount\}/);
  assert.equal(en.phone.first.practice.go, "Try in Demo");
  for (const value of Object.values(en.phone.first).flatMap((v) => (typeof v === "string" ? [v] : Object.values(v)))) assert.doesNotMatch(value, /profit|earn|guarantee/i, "no promise of profit");
});

test("one hint on the first screen: a light strip at the foot of the book's room — the chart above it, Long and Short below and the book's tabs stay whole", () => {
  const phone = read("components/phone/Phone.tsx");
  const lower = phone.slice(phone.indexOf("<div ref={panel.lower} className={s.lower} "), phone.indexOf("{/* The open position on this market"));
  // The newcomer's path in Demo stands in the same room after the first steps: either one takes it.
  assert.match(phone, /const room = phoneRoom\(first\.step !== null, practice, path\);\n\s+const roomTaken = room\.taken;/);
  assert.match(lower, /<div className=\{s\.tabs\}[^>]* inert=\{roomTaken\}>/, "what the sheet covers is out of reach");
  assert.match(lower, /<div className=\{s\.pane\} inert=\{roomTaken\}>/);
  assert.match(lower, /\{first\.step && <FirstSteps /, "the sheet inside the book's room");
  assert.ok(phone.indexOf("className={s.chart}") < phone.indexOf("<div ref={panel.lower} className={s.lower} "), "under the chart");
  assert.match(phone, /<div ref=\{panel\.lower\} className=\{s\.lower\} data-panel=\{panel\.laid\} data-first=\{roomTaken \? '' : undefined\} /);
  // The sheet in the room keeps the panel at rest, and the grip is out of reach with the tabs.
  assert.match(phone, /const size = roomTaken \? 'rest' : sizeOf\(sizes, shown\);/);
  assert.match(phone, /usePanel\(\{ want: size, [^}]*locked: roomTaken \}\)/);
  assert.match(lower, /className=\{s\.lift\}[^>]* disabled=\{roomTaken\}/);
  assert.ok(phone.indexOf("<FirstSteps ") < phone.indexOf("<div className={`${s.actions}"), "over Long and Short");
  assert.equal(phone.match(/<FirstSteps /g).length, 1);
  // Long or Short tapped is the second step seen.
  assert.match(phone, /const trade = \(side: 'long' \| 'short'\) => \{\n\s+\/\/[^\n]*\n\s+first\.seen\('sides'\);/);
  const sheet = read("components/phone/FirstSteps.tsx");
  assert.match(sheet, /if \(step === 'practice'\) enterPractice\(\);\n\s+else set\(take\(first, step\)\);/, "the last button turns Demo on; the others go on");
  assert.equal(sheet.match(/<button /g).length, 2, "the step's one button, and the close");
  assert.doesNotMatch(sheet, /askConnect|ConnectWallet/, "no wallet's button in the sheet: the bar's Connect is one tap away");
  const css = read("components/phone/phone.module.css");
  const first = css.slice(css.indexOf("\n.first {"), css.indexOf("}", css.indexOf("\n.first {")));
  // At the foot of the book's room, under its rows — never over them (over them it hid half the book), never over
  // the chart, never over Long and Short: in the sheet's column after the rows, and the room grows by about its height.
  assert.doesNotMatch(first, /position: absolute;/, "under the rows, not over them");
  assert.match(first, /flex: none;\n\s+margin: 0 8px 8px;/);
  assert.doesNotMatch(first, /inset: 0;/, "a strip, not a sheet over the whole room");
  assert.match(css, /\.lower:has\(\[data-first-sheet\]\) \{\n\s+height: max\(\n\s+calc\(var\(--panel-head\) \+ 108px\),/, "a short phone's room holds the strip at least");
  assert.match(css, /clamp\(0px, var\(--stage\) - var\(--panel-head\) - var\(--panel-pane\) - 200px, 108px\)/, "the chart keeps about 200 px");
  assert.match(read("components/phone/FirstSteps.tsx"), /data-first-sheet=""/);
  // The step's whole line, never cut (beside it, «Try in Demo» left the words a column a few letters wide and
  // the line was cut in every language): the line has the strip's width beside the close, its button under it.
  assert.doesNotMatch(css.slice(css.indexOf(".firstText {"), css.indexOf("}", css.indexOf(".firstText {"))), /line-clamp/);
  assert.match(first, /grid-template-areas:\n\s+'dot text close'\n\s+'\. go go';/);
  assert.match(css, /\.firstGo \{\n\s+grid-area: go;\n\s+justify-self: end;\n\s+height: 44px;/);
  // The strip takes no room: the book's tabs and the panel stay the person's while it stands.
  assert.deepEqual(phoneRoom(true, false, null), { path: false, taken: false });
  // The first steps stand in the panel's sheet, which fills the room: `inset: 0` is still the room's box.
  assert.match(css, /\.sheet \{\n  position: absolute;\n  inset: 0;/);
  // A short phone: the room keeps the sheet's height and the chart yields, down to a height that still reads as a chart.
  assert.match(css, /\.lower\[data-panel='rest'\]\[data-first\] \{\n  flex: none;\n  height: max\(212px, calc\(var\(--panel-head\) \+ var\(--panel-pane\)\)\);\n\}/);
  assert.match(css, /\.chart \{\n  position: relative;\n  flex: 1 1 0;\n  min-height: 150px;/);
  assert.match(css, /\.firstGo \{[^}]*height: 44px;/, "a thumb's height");
  assert.match(css, /\.firstClose \{[^}]*width: 44px;\n  height: 44px;/);
});

// ---------- Connect pressed before the wallet's code has come ----------

test("Connect pressed before the wallet's code came is never lost: its window opens the moment the wallet comes, once", () => {
  globalThis.window = new EventTarget();
  let opened = 0;
  const ask = () => (opened += 1);
  askConnect();
  assert.equal(opened, 0, "nobody to hear it yet");
  const off = hearConnect(ask);
  assert.equal(opened, 1, "the wallet comes: the window opens without a second press");
  off();
  const again = hearConnect(ask);
  assert.equal(opened, 1, "answered once: the wallet coming back opens nothing");
  askConnect();
  assert.equal(opened, 2, "with the wallet here, the press opens it at once");
  window.dispatchEvent(new Event(CONNECT_EVENT));
  assert.equal(opened, 3, "the wallet hears the page's event");
  again();
  window.dispatchEvent(new Event(CONNECT_EVENT));
  assert.equal(opened, 3, "gone is gone");
});

test("a press long forgotten opens nothing by itself", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000 });
  try {
    globalThis.window = new EventTarget();
    let opened = 0;
    const ask = () => (opened += 1);
    askConnect();
    mock.timers.tick(ASK_WAITS_MS);
    const kept = hearConnect(ask);
    assert.equal(opened, 1, "still within its wait");
    kept();
    askConnect();
    mock.timers.tick(ASK_WAITS_MS + 1);
    const late = hearConnect(ask);
    assert.equal(opened, 1, "past its wait");
    late();
  } finally {
    mock.timers.reset();
  }
});

test("with an account here, or a link that asks for the wallet, nothing waits for the first screen: the wallet, the position and Panic come as the page wakes", () => {
  const settled = read("components/phone/settled.ts");
  assert.match(settled, /keptMe\(\) !== null \|\| new URLSearchParams\(location\.search\)\.get\('connect'\) === '1'/);
  assert.match(settled, /create<\{ stood: boolean \}>\(\(\) => \(\{ stood: noWait\(\) \}\)\)/);
});

test("the bar's globe and gear answer a thumb in 44 × 44, side by side", () => {
  const phone = BAR_CSS.slice(BAR_CSS.indexOf("@media (max-width:899px)"));
  const icon = Number(/\.rb-icon\{width:(\d+)px;height:\1px\}/.exec(phone)[1]);
  const border = Number(/\.rb-icon\{[^}]*border:(\d+)px/.exec(BAR_CSS)[1]);
  const grown = Number(/\.rb-icon::after\{inset:-(\d+)px\}/.exec(phone)[1]);
  const gap = Number(/\.rb-end\{gap:(\d+)px\}/.exec(phone)[1]);
  // An `::after` counts from inside its button's border.
  const room = icon - 2 * border + 2 * grown;
  assert.equal(room, 44);
  assert.ok(icon + gap >= room, "one icon's room ends where the next one's starts");
});

// ---------- What the phone's first screen carries ----------

const EXTS = ["", ".tsx", ".ts", ".mjs", ".js", "/index.tsx", "/index.ts"];
function resolveIn(spec, from) {
  let base;
  if (spec.startsWith("@/")) base = join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = join(dirname(from), spec);
  else return null;
  for (const ext of EXTS) if (existsSync(base + ext) && statSync(base + ext).isFile()) return base + ext;
  return null;
}

/** The files a module reaches by static imports alone — what rides with it — never through `import()`. */
function staticReach(entry) {
  const seen = new Set();
  const stack = [join(ROOT, entry)];
  const statics = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of readFileSync(file, "utf8").matchAll(statics)) {
      if (m[1].endsWith(".css")) continue;
      const next = resolveIn(m[1], file);
      if (next) stack.push(next);
    }
  }
  return new Set([...seen].map(rel));
}

test("the terminal fetches the desk or the phone, never both: each is its own chunk", () => {
  const terminal = read("components/Terminal.tsx");
  assert.match(terminal, /const loadDesk = \(\) => import\('\.\/desk\/Desk'\);/);
  assert.match(terminal, /const loadPhone = \(\) => import\('\.\/phone\/Phone'\);/);
  assert.match(terminal, /const MarketsPage = dynamic\(\(\) => import\('\.\/markets\/MarketsPage'\)/);
  // The version the screen draws is asked for while the page wakes: no extra step before the first screen.
  assert.match(terminal, /window\.innerWidth >= WINDOWED_FROM \? loadDesk\(\) : Promise\.all\(\[loadPhone\(\), import\('\.\/chart\/SuperChart'\)\]\)/);
  // On a phone the trading code comes once the first screen stands; on a desk at once.
  assert.match(terminal, /const settled = useFirstScreen\(\(st\) => st\.stood\) \|\| desk;/);
  assert.match(terminal, /\{ready && settled && TradingRoot && !showcase && <TradingRoot \/>\}/);
  const reach = staticReach("components/Terminal.tsx");
  for (const file of ["components/desk/Desk.tsx", "components/phone/Phone.tsx", "components/markets/MarketsPage.tsx"]) assert.ok(!reach.has(file), `${file} rides with every terminal`);
});

test("the phone's first screen carries none of the desk: no blocks, no scalper's desk, no search, no English dictionary; the chart's engine comes on its own", () => {
  const reach = staticReach("components/phone/Phone.tsx");
  const desk = ["components/chart/SuperChart.tsx", "components/desk/Desk.tsx", "components/blocks/Blocks.tsx", "components/blocks/specs.tsx", "components/desk/MarketSearch.tsx", "components/markets/MarketsPage.tsx", "i18n/messages/index.ts", "i18n/messages/en/index.ts"];
  for (const file of desk) assert.ok(!reach.has(file), `${file} rides with the phone's first screen`);
  // The scalper's desk itself (its ladder and tape); the chart's own count of trades (`scalp/desk.ts`) is the chart's.
  for (const file of reach) assert.ok(!/^components\/scalp\/.*\.tsx$/.test(file), `${file}: the scalper's desk rides with the phone`);
  // The chart's trading layer only with an account; the bar's wallet once the first screen stands.
  const phone = read("components/phone/Phone.tsx");
  assert.match(phone, /ChartDoor && account \? <ChartDoor place="phone" \/> : <SuperChart place="phone" \/>/);
  assert.match(phone, /wallet=\{WalletDoor && settled \? <WalletDoor \/> : undefined\}/);
  // The account's money is a tap away, not on the first screen (there it crowded the trade): at the top of
  // Me's sheet, through the bar — never in Demo, whose strip is its own.
  assert.match(phone, /money=\{PhoneMoneyDoor && !practice \? <MoneyRoom kept=\{kept\}>\{settled && <PhoneMoneyDoor \/>\}<\/MoneyRoom> : undefined\}/);
  // Its room stands from the first moment for an account this device knows: the tiles under it never move
  // under a thumb while the wallet is read again; empty after the hold, it takes none.
  assert.match(phone, /const \[hold, setHold\] = useState\(kept\);/);
  assert.match(read("components/phone/phone.module.css"), /\.moneyRoom\[data-hold\]:empty \{[^}]*height: 64px;/);
  assert.equal(phone.match(/<PhoneMoneyDoor /g).length, 1, "only in Me's sheet");
  assert.ok(phone.indexOf("<PhoneMoneyDoor ") < phone.indexOf('<div className={s.under}'), "with the bar, over none of the first screen");
  const bar = read("components/bar/Bar.tsx");
  assert.match(bar, /<div className="rb-sheet-in">\n\s+\{money\}\n\s+<div style=\{\{ display: 'contents' \}\} dangerouslySetInnerHTML=\{html\.head\} \/>/, "first in Me's sheet, over the account's row");
  const money = read("components/trading/PhoneMoney.tsx");
  assert.equal(money.match(/closeMe\(\);\n\s+use(Deposit|Withdraw)\.getState\(\)\.show\(\);/g).length, 2, "a press closes the sheet, then opens its window");
  assert.match(money, /document\.querySelector<HTMLElement>\('\[data-sheet\]\[aria-expanded="true"\]'\)\?\.click\(\);/, "closed as its own tab closes it");
  // The account window behind the address keeps both ways (`AccountFacts`).
  const parts = read("components/trading/parts.tsx");
  assert.match(parts, /useDeposit\.getState\(\)\.show\(\);/);
  assert.match(parts, /useWithdraw\.getState\(\)\.show\(\);/);
  // The sheets come when asked for, or once the first screen stands idle.
  const sheets = read("components/phone/sheets.tsx");
  assert.match(sheets, /const blocks = \(\) => import\('\.\.\/blocks\/Blocks'\);/);
  assert.match(sheets, /requestIdleCallback\(go/);
});

test("the money's room in Me waits from Me's first opening, not from the page's load, and never goes while Me is seen", () => {
  assert.equal(MONEY_HOLD_MS, 6_000);
  assert.equal(MONEY_HOLD_CEIL_MS, 20_000);
  // A row that never comes: the ceiling ends the room even while Me is seen.
  assert.equal(moneyHold({ filled: false, seen: true, over: true, spent: true }), "end");
  assert.equal(moneyHold({ filled: false, seen: true, over: false, spent: true }), "end");
  // Me shut since the load: nothing runs — the room cannot move what nobody sees, and its wait has not begun.
  assert.equal(moneyHold({ filled: false, seen: false, over: false }), "keep");
  // Me opened: the wait begins then.
  assert.equal(moneyHold({ filled: false, seen: true, over: false }), "time");
  // The wait over with Me open: the room stays under the thumb until Me is shut, then goes.
  assert.equal(moneyHold({ filled: false, seen: true, over: true }), "keep");
  assert.equal(moneyHold({ filled: false, seen: false, over: true }), "end");
  // The row came: it is the row from then on, whatever the wait.
  for (const seen of [true, false]) for (const over of [true, false]) assert.equal(moneyHold({ filled: true, seen, over }), "end");
  // The phone: the wait starts at Me's opening, as the bar's script shows the sheet, and the row ends it.
  const phone = read("components/phone/Phone.tsx");
  assert.doesNotMatch(phone, /const MONEY_HOLD_MS/, "one wait, in hold.ts");
  assert.match(phone, /const sheet = el\.closest<HTMLElement>\('\[data-sheet-panel\]'\);/);
  assert.match(phone, /const now = moneyHold\(\{ filled: el\.childElementCount > 0, seen: !sheet \|\| !sheet\.hidden, over, spent \}\);/);
  assert.match(phone, /else if \(now === 'time' && timer === null\) \{\n\s+timer = setTimeout\(\(\) => \{\n\s+over = true;\n\s+look\(\);\n\s+\}, MONEY_HOLD_MS\);\n\s+ceil = setTimeout\(\(\) => \{\n\s+spent = true;\n\s+look\(\);\n\s+\}, MONEY_HOLD_CEIL_MS\);/);
  assert.match(phone, /watch\.observe\(el, \{ childList: true \}\);\n\s+if \(sheet\) watch\.observe\(sheet, \{ attributes: true, attributeFilter: \['hidden'\] \}\);/);
  // Me's sheet is the one the script opens by its `hidden`.
  assert.match(read("components/bar/Bar.tsx"), /<div className="rb-sheet" id="rb-sheet" data-sheet-panel="" hidden>/);
});
