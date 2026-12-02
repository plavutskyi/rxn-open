import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { begins, DRAG_GO_PX, DRAG_START_PX, FLING_PX_MS, flipped, kindOf, onMarket, openTab, PANEL_START, settle, sizeOf, VELOCITY_WINDOW_MS, velocityOf, withSize } from "../components/phone/panel.ts";
import { DICTIONARIES, en } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";

/**
 * The panel under a phone's chart — the book, the trades, the spot, the positions — has two sizes. At rest it
 * shows whole rows under the chart; raised, it is a sheet over the chart with the chart's whole room, so a position's
 * card stands whole with its exits and its Close. The chart is never drawn again for the move.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
/** A rule of a style sheet, by its selector at the start of a line. */
const rule = (css, selector) => {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `no rule ${selector}`);
  return css.slice(at, css.indexOf("\n}", at) + 2);
};

test("the market's tabs open under the chart, the positions raised — and raised again every time they are opened", () => {
  assert.deepEqual(PANEL_START, { market: "rest", account: "full" });
  for (const tab of ["book", "trades", "spot"]) assert.equal(kindOf(tab), "market", tab);
  assert.equal(kindOf("positions"), "account");
  assert.equal(sizeOf(PANEL_START, "book"), "rest");
  assert.equal(sizeOf(PANEL_START, "positions"), "full", "a position's card with its Close is taller than the room under the chart");
  // Lowered to look at the chart, then left: back on the positions they are raised again.
  const lowered = withSize(PANEL_START, "positions", "rest");
  assert.equal(sizeOf(lowered, "positions"), "rest");
  assert.equal(sizeOf(openTab(lowered, "positions", true), "positions"), "full");
  assert.equal(openTab(PANEL_START, "positions", true), PANEL_START, "nothing to change: the same object");
  // No account here — no wallet now or before, no Demo: «No open positions» fits under the chart, and the chart stays.
  assert.equal(sizeOf(openTab(PANEL_START, "positions", false), "positions"), "rest");
  assert.equal(sizeOf(openTab(openTab(PANEL_START, "positions", false), "positions", true), "positions"), "full", "a wallet connected since: raised");
});

test("the book, the trades and the spot share the size the person gave them; another market shows its chart first", () => {
  const raised = withSize(PANEL_START, "book", "full");
  assert.equal(sizeOf(raised, "trades"), "full", "raised on the book, raised on the trades");
  assert.equal(sizeOf(raised, "spot"), "full");
  assert.equal(openTab(raised, "trades", true), raised, "a market's tab opens as it was left");
  assert.equal(openTab(raised, "trades", false), raised);
  // The positions and back: the market's tabs come back as they were.
  assert.equal(sizeOf(openTab(raised, "positions", true), "book"), "full");
  assert.equal(sizeOf(openTab(PANEL_START, "positions", true), "book"), "rest");
  assert.equal(sizeOf(onMarket(raised), "book"), "rest");
  assert.equal(sizeOf(onMarket(withSize(raised, "positions", "rest")), "positions"), "rest", "the account's size is not the market's to change");
  assert.equal(withSize(raised, "trades", "full"), raised, "the same size: the same object");
  assert.equal(onMarket(PANEL_START), PANEL_START);
});

test("a tap on the grip or on the open tab is the other size: two sizes and no third", () => {
  assert.equal(flipped("rest"), "full");
  assert.equal(flipped("full"), "rest");
  assert.equal(flipped(flipped("rest")), "rest");
});

test("a drag let go: past the threshold it goes on, short of it the panel returns", () => {
  const lift = 340;
  const slow = { lift, velocity: 0 };
  assert.equal(settle({ ...slow, from: "rest", up: DRAG_GO_PX }), "full");
  assert.equal(settle({ ...slow, from: "rest", up: DRAG_GO_PX - 1 }), "rest");
  assert.equal(settle({ ...slow, from: "full", up: lift - DRAG_GO_PX }), "rest");
  assert.equal(settle({ ...slow, from: "full", up: lift - DRAG_GO_PX + 1 }), "full");
  // Beyond either end is the end.
  assert.equal(settle({ ...slow, from: "rest", up: lift + 80 }), "full");
  assert.equal(settle({ ...slow, from: "full", up: -80 }), "rest");
  assert.ok(DRAG_START_PX < DRAG_GO_PX, "a tap's tremor never moves the panel to its other size");
});

test("a fling decides by its way alone, however short; a slow move never does", () => {
  const lift = 340;
  assert.equal(settle({ from: "rest", lift, up: 12, velocity: FLING_PX_MS }), "full");
  assert.equal(settle({ from: "full", lift, up: lift - 12, velocity: -FLING_PX_MS }), "rest");
  // Pulled far up, then flicked back down: down.
  assert.equal(settle({ from: "rest", lift, up: 300, velocity: -1.2 }), "rest");
  assert.equal(settle({ from: "full", lift, up: 40, velocity: 1.2 }), "full");
  assert.equal(settle({ from: "rest", lift, up: 12, velocity: FLING_PX_MS - 0.01 }), "rest");
  assert.equal(settle({ from: "rest", lift, up: 300, velocity: Number.NaN }), "full", "no speed known: the length decides");
});

test("where the chart's room is short the threshold is half of it; with no room there is nothing to move", () => {
  assert.equal(settle({ from: "rest", lift: 80, up: 40, velocity: 0 }), "full");
  assert.equal(settle({ from: "rest", lift: 80, up: 39, velocity: 0 }), "rest");
  assert.equal(settle({ from: "rest", lift: 0, up: 0, velocity: 3 }), "rest");
  assert.equal(settle({ from: "full", lift: 0, up: 0, velocity: -3 }), "full");
});

test("the finger's speed is its last moment's: one that stood still before it lifted has none", () => {
  // 120 px up over 60 ms.
  const quick = [0, 20, 40, 60].map((t) => ({ t, y: 500 - t * 2 }));
  assert.equal(velocityOf(quick, 60), 2);
  // The same move down is negative.
  assert.equal(velocityOf(quick.map((s) => ({ t: s.t, y: 500 + s.t * 2 })), 60), -2);
  // It moved fast, then held still for longer than the window before lifting.
  assert.equal(velocityOf(quick, 60 + VELOCITY_WINDOW_MS + 1), 0);
  assert.equal(velocityOf([], 10), 0);
  assert.equal(velocityOf([{ t: 0, y: 10 }], 10), 0);
  assert.equal(velocityOf([{ t: 5, y: 10 }, { t: 5, y: 90 }], 10), 0, "two moves of one instant: no speed");
});

test("a drag begins only towards the panel's other size: up from its rest, down from raised — far enough, and not along the tabs", () => {
  assert.equal(begins({ from: "rest", dx: 0, dy: -DRAG_START_PX }), true);
  assert.equal(begins({ from: "rest", dx: 0, dy: -(DRAG_START_PX - 1) }), false, "not far yet: still a tap");
  assert.equal(begins({ from: "rest", dx: 0, dy: 60 }), false, "down from the rest there is nowhere to go: no room is raised for it");
  assert.equal(begins({ from: "full", dx: 0, dy: DRAG_START_PX }), true);
  assert.equal(begins({ from: "full", dx: 0, dy: -60 }), false, "up from raised: nowhere to go");
  assert.equal(begins({ from: "rest", dx: 30, dy: -20 }), false, "along the tabs: their own scroll");
  assert.equal(begins({ from: "rest", dx: -20, dy: -20 }), false, "neither way more than the other: not a drag");
  assert.equal(begins({ from: "rest", dx: 12, dy: -40 }), true);
});

test("a tap with a tremor is still a tap: under a tap's own slop the panel takes nothing from the tab under the finger", () => {
  assert.ok(DRAG_START_PX >= 15, "no drag begins inside the browser's tap slop: the pointer stays the tab's, and its click picks the tab");
  for (const dy of [-4, -8, -12, -15]) assert.equal(begins({ from: "rest", dx: 0, dy }), false, `${dy} px is a tap`);
  for (const dy of [4, 8, 12, 15]) assert.equal(begins({ from: "full", dx: 0, dy }), false, `${dy} px is a tap`);
  // The pointer is taken — and the click after it is the drag's — only once a drag has begun.
  const hook = read("components/phone/usePanel.ts");
  assert.ok(hook.indexOf("if (!begins({ from: d.from, dx: event.clientX - d.x, dy })) return;") < hook.indexOf("event.currentTarget.setPointerCapture(d.id);"));
  assert.match(hook, /if \(!d\.on\) return;\n\s+lower\.current\?\.removeAttribute\('data-dragging'\);\n\s+\/\/[^\n]*\n\s+swallow\.current = true;/);
});

test("one finger moves the panel, and nothing leaves it half-way: a second finger, a button let go elsewhere, a pointer taken away, a size the page did not take", () => {
  const hook = read("components/phone/usePanel.ts");
  // A second finger while the panel is held changes nothing.
  assert.match(hook, /if \(locked \|\| !event\.isPrimary \|\| drag\.current\?\.on \|\| \(event\.pointerType === 'mouse' && event\.button !== 0\)\) return;/);
  // A mouse whose button came up outside the handle holds nothing. A finger is never asked for its buttons: a browser
  // that writes none for a touch must not make the panel impossible to pull.
  assert.match(hook, /if \(event\.pointerType !== 'touch' && event\.buttons === 0\) \{\n\s+if \(d\.on\) end\(event, true\);\n\s+else drag\.current = null;\n\s+return;\n\s+\}/);
  assert.doesNotMatch(hook, /if \(event\.buttons === 0\)/);
  // The browser took the pointer away: as a cancel — back to where the drag began.
  assert.match(hook, /onPointerCancel: \(event: ReactPointerEvent<HTMLElement>\) => end\(event, true\),/);
  // Only the handle's own loss: as a drag begins the tab under the finger loses the pointer to the handle, and that is no cancel.
  assert.match(hook, /onLostPointerCapture: \(event: ReactPointerEvent<HTMLElement>\) => \{\n\s+if \(event\.target === event\.currentTarget\) end\(event, true\);\n\s+\},/);
  assert.match(hook, /const to = cancelled \? d\.from : settle\(/);
  // While the panel follows a finger its moves are taken from the browser: no fling is read into a flick's end, and the
  // tap that follows it is picked. Only a drag's moves — a move along the tabs stays the browser's.
  assert.match(hook, /const own = \(event: TouchEvent\) => \{\n\s+if \(drag\.current\?\.on && event\.cancelable\) event\.preventDefault\(\);\n\s+\};\n\s+el\.addEventListener\('touchmove', own, \{ passive: false \}\);/);
  // The page asks for another size, or did not take the drag's: out of the finger's hold, to what the page wants.
  assert.match(hook, /useEffect\(\(\) => \{\n\s+if \(want === aim\.current\) return;\n\s+drop\(\);\n\s+go\(want\);\n\s+\}, \[want, settled\]\);/);
  assert.match(hook, /if \(locked && drop\(\)\) go\(wanted\.current\);/);
  // The chart is covered only by a raised room: never out of sight while the room is at rest.
  assert.match(hook, /if \(laidNow\.current === 'full'\) cover\(true\);/);
  assert.match(hook, /if \(laid === 'rest'\) \{\n\s+rest\(\);\n\s+cover\(false\);\n\s+return;\n\s+\}/);
  // The click after a drag is the drag's — but never a key's, and never one that comes long after.
  assert.match(hook, /if \(!swallow\.current\) return;\n\s+swallow\.current = false;\n\s+if \(event\.detail === 0\) return;/);
  assert.match(hook, /swallowTimer\.current = setTimeout\(\(\) => \{\n\s+swallowTimer\.current = null;\n\s+swallow\.current = false;\n\s+\}, CLICK_WAIT_MS\);/);
  assert.match(hook, /if \(!begins\(\{ from: d\.from, dx: event\.clientX - d\.x, dy \}\)\) return;/);
});

test("the page: the tabs are the handle, the grip at their end is the same move for a tap, the positions' strip opens them raised", () => {
  const phone = read("components/phone/Phone.tsx");
  assert.match(phone, /const \[sizes, setSizes\] = useState<PanelSizes>\(PANEL_START\);/);
  assert.match(phone, /<div className=\{s\.handle\} \{\.\.\.panel\.handle\}>/);
  // A tab picked; the tab already open, tapped again, turns the panel.
  // The positions raised only with something open to show — a position, an order or a running TWAP: an account
  // with nothing open keeps them under the chart.
  assert.match(phone, /const open = useHeld\(\(st\) => st\.open\);/);
  assert.match(phone, /if \(id === shown\) return setSizes\(\(was\) => withSize\(was, id, flipped\(sizeOf\(was, id\)\)\)\);\n\s+setSizes\(\(was\) => openTab\(was, id, \(account \|\| practice\) && open !== 0\)\);\n\s+setTab\(id\);/);
  assert.match(read("components/phone/PositionStrip.tsx"), /useEffect\(\(\) => \{\n\s+useHeld\.setState\(\{ open: known \? open : null, first: known \? first : 'positions' \}\);\n\s+\}, \[open, first, known\]\);/, "what the tab tells is what the panel reads");
  assert.match(read("components/phone/PositionStrip.tsx"), /<TabCount n=\{usePractice\(practiceHeld\)\} open=\{usePractice\(practiceOpen\)\} first=\{usePractice\(practiceFirst\)\} \/>/, "Demo: its positions written, its paper orders weighed too");
  const count = read("components/trading/PhoneCount.tsx");
  assert.match(count, /openCount\(\{ positions: st\.account\?\.positions\.length \?\? null, orders: st\.orders\?\.length \?\? null, twaps: st\.twaps\?\.filter\(\(x\) => x\.running\)\.length \?\? null \}\)/, "the live account: positions, orders and running TWAPs");
  assert.match(count, /<TabCount n=\{n \?\? 0\} open=\{open\} first=\{first\} known=\{n !== null\} \/>/, "an account not read yet says nothing: its positions open raised, as before; the count beside the word stays the positions'");
  assert.match(phone, /role="tab" aria-selected=\{shown === id\} className=\{s\.tab\} onClick=\{\(\) => pick\(id\)\}/);
  // The grip is a button of its own, outside the tablist, and says where the panel stands.
  const tablistEnd = phone.indexOf("</div>", phone.indexOf('role="tablist"'));
  const grip = phone.indexOf("className={s.lift}");
  assert.ok(grip > tablistEnd, "the grip is not a tab");
  assert.match(phone, /className=\{s\.lift\} data-panel-lift="" aria-expanded=\{size === 'full'\} aria-label=\{words\(size === 'full' \? 'panel\.lower' : 'panel\.raise'\)\}/);
  // A tap on the open position's strip: the positions, raised.
  assert.equal(phone.match(/onOpen=\{\(\) => pick\('positions'\)\}/g).length, 2, "Demo's strip and the live account's");
  assert.doesNotMatch(phone, /onOpen=\{\(\) => setTab\(/);
  // Another market shows its chart; Back on a raised panel lowers it and never leaves the page.
  assert.match(phone, /useEffect\(\(\) => setSizes\(onMarket\), \[coin\]\);/);
  assert.match(phone, /if \(size !== 'full' \|\| front !== null \|\| predicting \|\| botting\) return;\n\s+return watchClose\(\(\) => setSizes\(\(was\) => withSize\(was, shown, 'rest'\)\)\);/);
});

test("Long and Short stand under every tab: on the positions only the strip, which their card repeats, steps away", () => {
  const phone = read("components/phone/Phone.tsx");
  const actions = phone.indexOf("<div className={`${s.actions}");
  assert.ok(actions > 0);
  assert.doesNotMatch(phone.slice(actions - 60, actions), /shown !== 'positions' && \(\s*$/, "no condition before Long and Short");
  assert.match(phone, /\{shown !== 'positions' &&\n\s+\(practice \? \(\n\s+<PracticePosition /);
});

test("the chart is never drawn again for the move: the room reaches over it, and only the sheet's transform runs", () => {
  const css = read("components/phone/phone.module.css");
  // The chart takes what the rows leave, and keeps its own layers under the sheet.
  assert.match(rule(css, ".upper"), /flex: 1 1 0;/);
  assert.match(rule(css, ".chart"), /isolation: isolate;/);
  assert.match(rule(css, ".lower"), /position: relative;\n  z-index: 2;\n  flex: 0 1 auto;\n  height: calc\(var\(--panel-head\) \+ var\(--panel-pane\)\);/);
  // Raised: as much higher as the chart's room is tall, by a negative margin of the same — nothing more of the column.
  const full = rule(css, ".lower[data-panel='full']");
  assert.match(full, /height: calc\(var\(--panel-head\) \+ var\(--panel-pane\) \+ var\(--panel-lift, 0px\)\);/);
  assert.match(full, /margin-top: calc\(-1 \* var\(--panel-lift, 0px\)\);/);
  assert.match(full, /overflow: hidden;/, "the sheet on its way is cut at the room's foot, over Long and Short");
  assert.match(rule(css, ".upper[data-covered]"), /visibility: hidden;/);
  const hook = read("components/phone/usePanel.ts");
  assert.match(hook, /low\.style\.setProperty\('--panel-lift', `\$\{up\.offsetHeight\}px`\);/);
  assert.match(hook, /el\.style\.transform = `translate3d\(0, \$\{Math\.max\(0, px\)\}px, 0\)`;/);
  assert.doesNotMatch(hook, /\.style\.(height|top|marginTop|flex)\b/, "nothing but the transform moves");
  assert.match(hook, /el\.toggleAttribute\('data-covered', on\);\n\s+el\.inert = on;/, "what the raised sheet covers is out of sight and out of reach");
  // Reduced motion: the sizes change at once.
  assert.match(hook, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  // The room is raised under the finger in the same frame the drag begins.
  assert.match(hook, /flushSync\(\(\) => setLaid\('full'\)\);/);
});

test("whole rows, never half a row: the pane keeps what it shows, and the rows are counted for the screen", () => {
  const css = read("components/phone/phone.module.css");
  assert.match(rule(css, ".pane"), /overflow: hidden;/);
  // Three to six rows of 26 px and the book's 12 px, as many as leave the chart about 280 px.
  assert.match(css, /--panel-pane: clamp\(90px, round\(down, var\(--stage\) - 292px, 26px\) \+ 12px, 168px\);/);
  assert.match(rule(css, ".lower"), /--panel-pane: 116px;/, "a browser without round(): four rows");
  const book = read("components/book/Book.tsx");
  assert.match(book, /const ROW_PHONE = 26;/);
  assert.match(book, /useRowsThatFit\(box, ROW_PHONE, 12, 1\)/, "the phone's book draws whole rows down to one");
  assert.match(book, /useRowsThatFit\(box, phone \? ROW_TAPE_PHONE : ROW_TAPE, HEADS_DESK, phone \? 1 : 3\)/);
  // A short phone: the wire's line gives its room to the chart and the rows.
  assert.match(css, /@media \(max-height: 700px\) \{\n  \.upper > \[data-wire-slot\] \{\n    display: none;\n  \}\n\}/);
});

test("a finger's targets: the grip 44 px, the handle's moves up and down its own, the tabs' words free to scroll along", () => {
  const css = read("components/phone/phone.module.css");
  assert.match(rule(css, ".lift"), /width: 44px;\n  height: 44px;/);
  assert.match(css, /\.handle,\n\.handle \* \{\n  touch-action: pan-x;\n\}/);
  assert.match(rule(css, ".tabs"), /overflow-x: auto;/);
  assert.match(css, /\.lift:disabled \{\n  visibility: hidden;\n\}/);
  assert.match(css, /\.market:focus-visible,\n\.tab:focus-visible,\n\.lift:focus-visible,/);
});

test("the grip speaks every live language, and says two different things", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].phone.panel;
    assert.ok(words.raise.length > 0 && words.lower.length > 0, locale);
    assert.notEqual(words.raise, words.lower, locale);
  }
  assert.equal(en.phone.panel.raise, "Raise the panel over the chart");
  assert.equal(en.phone.panel.lower, "Lower the panel, show the chart");
});

test("the strip writes the position's size whole, as its card does, and the P/L's percent beside the sum", () => {
  const strip = read("components/phone/PositionStrip.tsx");
  assert.match(strip, /const wholeSize = \(size: number\) => String\(Number\(Math\.abs\(size\)\.toFixed\(8\)\)\);/);
  assert.match(strip, /const size = `\$\{wholeSize\(held\.size\)\} \$\{symbolOf\(coin\)\}`;/);
  assert.doesNotMatch(strip, /formatSize/, "never rounded to fit");
  assert.match(strip, /<span data-pnl="">\{pnl\}<\/span>\n\s+\{held\.roeText && <span className=\{s\.heldRoe\}>\{held\.roeText\}<\/span>\}/, "the sum's mark holds the sum alone");
  // On a narrow phone the percent gives way — it wraps out of the one line shown — and no figure of the size is cut for it.
  const css = read("components/phone/phone.module.css");
  assert.match(rule(css, ".heldPnl"), /flex: 0 1000 auto;\n  display: flex;\n  flex-wrap: wrap;/);
  assert.match(rule(css, ".heldPnl"), /min-width: min-content;\n  height: 1\.3em;/);
  assert.match(rule(css, ".heldPnl"), /overflow: hidden;/);
  assert.match(read("components/trading/PhonePosition.tsx"), /roeText: h\.roe === null \? undefined : figure\(signedPercent\(h\.roe\)\)/);
});

test("orders and no position: the positions open raised on the orders, not on «No open positions» beside «Orders 1»", () => {
  const phone = read("components/phone/Phone.tsx");
  assert.match(phone, /const inner = useHeld\(\(st\) => st\.first\);/);
  // The live account's tabs and Demo's open where the panel was told: Demo has no TWAP tab.
  assert.match(phone, /<PracticeAccount phone tab=\{inner === 'twap' \? 'positions' : inner\} \/>/);
  assert.match(phone, /<PositionsDoor tab=\{inner\} \/>/);
  assert.match(read("components/practice/PracticeAccount.tsx"), /export function PracticeAccount\(\{ phone = false, tab: first = 'positions' \}: \{ phone\?: boolean; tab\?: Tab \}\) \{\n\s+const \[tab, setTab\] = useState<Tab>\(first\);/);
  assert.match(read("components/trading/Positions.tsx"), /export default function Positions\(\{ account = false, tab: first = 'positions' \}: \{ account\?: boolean; tab\?: Tab \}\) \{[^]*?const \[tab, setTab\] = useState<Tab>\(first\);/);
  // The live account tells it from what it read.
  assert.match(read("components/trading/PhoneCount.tsx"), /const first = useTrading\(\(st\) => openFirst\(\{ positions: st\.account\?\.positions\.length \?\? null, orders: st\.orders\?\.length \?\? null, twaps: st\.twaps\?\.filter\(\(x\) => x\.running\)\.length \?\? null \}\)\);/);
  // Gone with the count: the next account opens on its positions.
  assert.match(read("components/phone/PositionStrip.tsx"), /useEffect\(\(\) => \(\) => useHeld\.setState\(\{ open: null, first: 'positions' \}\), \[\]\);/);
});
