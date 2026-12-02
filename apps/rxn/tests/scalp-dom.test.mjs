import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { TRADING_NAMESPACES } from "../i18n/messages/index.ts";

/**
 * The Scalp desk of trading ladders (`RXN_DOM`, off by default): one to four ladders the whole height, traded with the
 * mouse as the person chose — button = side or column = side — and with the desk's keys; V held makes a click a stop, C
 * held a take-profit or a stop-loss; the chart a column that folds away, the ticket in a drawer. The rules are the
 * engine's (`engine/dom.test.mjs`, `engine/dom-mouse.test.mjs`); here — that the page keeps them: the ladder reaches no
 * trading code, every press goes the chart's way through the trading code's own hand, clicks do not trade on a device
 * until the person turns them on, and nothing of it stands without its flag or on a phone.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

const DESK_FILES = [
  "components/scalp/Dom.tsx",
  "components/scalp/DomDesk.tsx",
  "components/scalp/DomTape.tsx",
  "components/scalp/DomVolumes.tsx",
  "components/scalp/DomKeys.tsx",
  "components/scalp/dom-hand.ts",
  "components/scalp/dom-keys.ts",
  "components/scalp/dom-bus.ts",
  "components/scalp/paper-hand.ts",
  "components/scalp/paper-hand-door.ts",
];

test("the desk of ladders stands only with RXN_DOM; without it the desk is as it was", () => {
  const desk = read("components/scalp/ScalpDesk.tsx");
  // Between the two, only the wait for the chart's words in the page's language (components/chart/lang.ts).
  assert.match(desk, /if \(DOM\) return <DomDesk ageOut=\{ageOut\} \/>;\n(?:\s+\/\*[^\n]*\*\/\n\s+if \(!lang\) return null;\n)?\s+return MULTI \? <MultiDesk /, "the flag picks the desk of ladders, else the desk as before");
  assert.match(desk, /<ScalpBook key=\{coin\} className=\{s\.book\} source=\{feed\.source\} instrument=\{coin\}/, "one market without the flag: the core's book");
  const multi = read("components/scalp/MultiDesk.tsx");
  assert.doesNotMatch(multi, /<Dom |DomSizes|RXN_DOM \?|DOM \?/, "the pinned markets without the flag: the core's books, no ladder");
  const network = read("lib/network.ts");
  assert.match(network, /^export const DOM: boolean = process\.env\.NEXT_PUBLIC_RXN_DOM === 'on';$/m);
  const deskBlock = read("components/desk/Desk.tsx");
  assert.equal(deskBlock.match(/CHART_LADDER, (?:!?quiet|quietNow\(\)), DOM(?:, pinnedNow\(\))?\)/g)?.length, 4, "the desk's places read the flag wherever the view's places are asked");
  assert.match(deskBlock, /const pinnedNow = \(\): readonly string\[\] => \(DOM && MULTI \? usePinned\.getState\(\)\.list : \[\]\);/, "pinned ladders are windows only with the flag");
  assert.match(deskBlock, /\{DOM && view === 'scalp' && section === 'trade' \? <DomHost \/> : null\}/, "the desk's host only with the flag, on Scalp");
});

test("Scalp with the ladders: the ladders the whole height, the chart at the right and folding away, the ticket a drawer over it", async () => {
  const { domPresetOf, presetOf } = await import("../lib/blocks.ts");
  const area = { x: 0, y: 0, width: 1440, height: 800 };
  const open = domPresetOf(area, true);
  assert.deepEqual(open.order, ["book", "chart"], "the ticket and the positions are not opened with the view");
  const book = open.rects.get("book");
  const chart = open.rects.get("chart");
  const ticket = open.rects.get("trade");
  assert.equal(book.height, 800, "the ladders take the whole height");
  assert.equal(chart.height, 800);
  assert.ok(chart.x > book.x + book.width - 1, "the chart at the right of the ladders");
  assert.ok(book.width > chart.width * 2, "the ladders take most of the desk");
  assert.equal(ticket.x + ticket.width, 1440, "the ticket's drawer at the right edge");
  assert.ok(ticket.x >= chart.x, "over the chart's column, never over the ladders");
  const folded = domPresetOf(area, false);
  assert.deepEqual(folded.order, ["book"]);
  assert.equal(folded.rects.get("book").width, 1440, "the chart folded away: the ladders take its room");
  assert.deepEqual(presetOf("scalp", area, true, false, false, true), open, "the flag's preset");
  assert.notDeepEqual(presetOf("scalp", area, true, false, false, false).order, open.order, "without the flag, Scalp stands as it did");
  assert.deepEqual(presetOf("trade", area, true, false, false, true), presetOf("trade", area, true, false, false, false), "Trade never changes");
  const bar = read("components/scalp/DomDesk.tsx");
  assert.match(bar, /useTicket\.getState\(\)\.ask\(useTicket\.getState\(\)\.side\)/, "the drawer is the ticket block, asked for as a link asks for it");
  assert.match(bar, /useWindows\.getState\(\)\.stand\(narrow, wide\)/, "the chart folded: the ladders take its room");
});

test("the ladder reaches no trading code: it decides a press by the engine's rules and hands it to whoever trades", () => {
  for (const path of DESK_FILES) {
    const text = read(path);
    assert.doesNotMatch(text, /from '(?:@\/|\.\.\/\.\.\/)lib\/trading\//, path);
    assert.doesNotMatch(text, /from '\.\.\/trading\/(?!door')/, path, "only through the door");
  }
  const dom = read("components/scalp/Dom.tsx");
  // An order: the gesture first, then the hand, clicks that trade on this device, the engine's verdict — and only then the hand's place.
  const press = dom.slice(dom.indexOf("const press = (side: DomSide"), dom.indexOf("const exitAt ="));
  const order = ["isRepeat(", "if (!hand)", "hand.blocked", "useDomPrefs.getState().click", "domOrder(", "plan.kind === 'refuse'", "void hand.place("];
  let at = -1;
  for (const step of order) {
    const next = press.indexOf(step);
    assert.ok(next > at, `${step} after the step before it`);
    at = next;
  }
  // A press is read by the person's school and the key held with it — the engine's `domIntent`.
  assert.match(dom, /run\(domIntent\(\{ mouse, button, column, price: priceAt\(key\), shift: withShift, held: useDomHeld\.getState\(\)\.held \}/);
  // A drag of a limit and of an exit: the engine's drop first; a cancel needs no book.
  assert.match(dom, /const plan = domDrop\(\{ order: \{ oid: what\.oids\[0\] \?\? 0, side: what\.side, price: what\.fromPrice \}, to, book: bookNow\(\), step: stepNum, budget: useDomHand\.getState\(\)\.budget \}\);/);
  assert.match(dom, /const plan = domExitDrop\(\{ exit, to, position: holding\.position, book: bookNow\(\), step: stepNum \}\);/);
  assert.match(dom, /const cancelAt = \(key: number, side: DomSide \| null\) => cancelOids\(domCancel\(mine\.get\(key\), side\)\);/);
  // The right button trades or cancels here: the browser's menu never opens on the rows.
  assert.match(dom, /onContextMenu=\{noMenu\}/);
  // The desk's keys read the ladder's book age; the latency meter times the orders.
  assert.match(dom, /ageOut\.current = reading;/);
  assert.match(dom, /const press = waiting\.current\.find\(\(w\) => domSampleFits\(w\.flight, sample\.press\)\);/);
  // What the order became is said whatever came first, the meter's time or the hand's answer (`dom-said.ts`).
  assert.match(dom, /const said = domAnswered\(flight\.flight, answer, what, saidWords\(\)\);/);
  assert.doesNotMatch(dom, /answer && !answer\.ok \? answered\(answer, ''\)/, "a part filled is never dropped because the time came first");
});

test("a click on a market not loaded says why, Enter after the mouse places nothing, Confirm asks the book again", () => {
  const dom = read("components/scalp/Dom.tsx");
  assert.doesNotMatch(dom, /if \(szDecimals === null\) return;/, "no click goes silent while the market's lot is coming");
  assert.match(dom, /domOrder\(\{ side, how, price, book: bookAt, volume: volumeNow\(\), szDecimals,/, "the engine refuses it in words (NO_MARKET)");
  assert.match(dom, /if \(event\.repeat \|\| focusBy\.current !== 'keys'\) return;/, "Enter presses a row only when the arrows or Tab brought the focus there");
  assert.match(dom, /focusBy\.current = 'other';/, "a press of the pointer takes the keys' focus away");
  assert.match(dom, /domFocusBy\(\{ focusAt: performance\.now\(\), tabAt: tabAt\.current, pointerAt: pointerAt\.current \}\)/, "a focus given back is not the keys'");
  assert.doesNotMatch(dom, /POINTER_FOCUS_MS/, "no focus turns into the keys' by the clock alone");
  assert.match(dom, /const reason = domRecheck\(plan, bookNow\(\)\);/, "the confirmation reads the book as it is pressed");
  assert.match(dom, /void hand\.place\(coin, plan, bookAt as DomBook, recheck\)/);
  const live = read("components/trading/ScalpDom.tsx");
  const onAct = live.slice(live.indexOf("onAct={() => {"), live.indexOf("onClose={() => close(null)}"));
  assert.ok(onAct.indexOf("now.recheck?.()") > -1 && onAct.indexOf("now.recheck?.()") < onAct.indexOf("send(now.action,"), "Confirm asks the ladder's book before it sends");
  assert.match(onAct, /if \(why\) return now\.resolve\(\{ ok: false, ms: null, said: why, verdict: 'held' \}\);/);
});

test("the live hand goes the chart's way: runAction for an order, a move, an exit, a close and a cancel; reviewed unless one-click", () => {
  const live = read("components/trading/ScalpDom.tsx");
  assert.match(live, /from '\.\/chart-run';/);
  assert.doesNotMatch(live, /\.place\(|placeOrder\(|\.modify\(|\.cancel\(/, "nothing goes around runAction");
  assert.match(live, /return domRequest\(coin, plan, \{ leverage: tradeLeverage\(form, market, held\), margin: marginOf\(form, market, held\) \}\);/, "the request is the hand's own (`dom-answer.ts`), at the ticket's terms");
  const request = read("components/trading/dom-answer.ts");
  assert.match(request, /return plan\.kind === 'limit' \? \{ \.\.\.base, type: 'limit', tif: 'Alo', price: plan\.price \} : \{ \.\.\.base, type: 'market' \};/, "a limit is post-only: RXN's manual post-only rate");
  assert.match(request, /if \(plan\.kind === 'stop'\) return \{ \.\.\.base, type: 'stop', trigger: plan\.price, stopMarket: true \};/, "V and a click: a stop entry at the market once it fires");
  assert.match(request, /reduceOnly: false/);
  assert.equal(live.match(/useTrading\.getState\(\)\.armed \? send\(action[,)][^:]*: ask\(action/g)?.length, 3, "an order, a move and an exit: at once with one-click, else reviewed");
  assert.match(live, /runAction\(\{ kind: 'cancel', coin, oid \}, null\)/, "a cancel is a way out: never reviewed");
  assert.match(live, /runAction\(\{ kind: 'close', coin, share: 1,/, "a close is a way out: never reviewed");
  assert.match(live, /const flipped = planFlip\(coin\);/, "the turn round asks the person's own rules first, as the terminal's key does");
  assert.match(live, /const shown = \(useDomHand\.getState\(\)\.holdings\[coin\]\?\.orders \?\? \[\]\)\.map\(\(o\) => o\.oid\);/, "Cancel all takes the orders the ladder shows — limits and stop entries, never the position's exits or the Guard");
  assert.match(live, /shown\.map\(\(oid\) => runAction\(\{ kind: 'cancel', coin, oid \}, null\)\)/, "by their ids at once: a way out never waits for the market's list (weight 20) under the reader's ceiling");
  assert.match(live, /: answerOf\(await useTrading\.getState\(\)\.cancelMarket\(coin, true\)\)/, "none shown: the market's list is asked, exits kept");
  const keys = read("components/trading/ScalpKeysDesk.tsx");
  assert.doesNotMatch(keys, /<ScalpDom \/>/, "the hand is no longer the book block's: every ladder's window trades");
  const desk = read("components/scalp/DomDesk.tsx");
  assert.match(desk, /\{ScalpDomDoor && !practice \? <ScalpDomDoor \/> : null\}/, "the live hand stands once for the desk, outside every window and the desk's keys");
});

test("clicks that trade are off on a device until the person turns them on; the desk asks the school on the first visit", async () => {
  const items = new Map();
  globalThis.localStorage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
  try {
    const { useDomPrefs, DOM_PREFS_STORE, domPrefsOf } = await import(`../components/scalp/dom-hand.ts?t=${Date.now()}`);
    assert.deepEqual(domPrefsOf(null), { mouse: null, click: false, cap: 2_500, densities: {}, tapeMin: 0 }, "a new device: no school yet, no clicks that trade");
    useDomPrefs.getState().load();
    assert.equal(useDomPrefs.getState().click, false);
    useDomPrefs.getState().set({ mouse: "button", click: true, cap: 400 });
    assert.deepEqual(JSON.parse(items.get(DOM_PREFS_STORE)), { mouse: "button", click: true, cap: 400, densities: {}, tapeMin: 0 });
    assert.equal(domPrefsOf({ mouse: "junk", click: "yes", cap: 5 }).click, false, "only a kept true turns clicks on");
    assert.equal(domPrefsOf({ cap: 5 }).cap, 2_500, "a ceiling under $10 is not one");
  } finally {
    delete globalThis.localStorage;
  }
  const desk = read("components/scalp/DomDesk.tsx");
  assert.match(desk, /\{prefs\.loaded && prefs\.mouse === null \? <Chooser \/> : null\}/);
  assert.match(desk, /if \(DOM_SENDS\.includes\(action\) && !useDomPrefs\.getState\(\)\.click\) return useDeskNow\.getState\(\)\.say\(t\('clickOff'\)\);/, "a key that sends asks the same switch");
});

test("the working volumes: five, dollars or coins, the first single size carried over", async () => {
  const items = new Map([["rxn.desk.dom.v1", "250"]]);
  globalThis.localStorage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
  try {
    const { useDomVolumes, activeVolume, volumesFor, DOM_VOLUMES_STORE } = await import(`../components/scalp/dom-hand.ts?t=${Date.now()}`);
    useDomVolumes.getState().load();
    assert.equal(useDomVolumes.getState().active, 2, "the $250 of the first ladder is the third volume");
    useDomVolumes.getState().pick(4);
    assert.deepEqual(activeVolume(useDomVolumes.getState(), "ETH", 3_000, 4), { unit: "usd", amount: 1_000 });
    useDomVolumes.getState().edit(4, 750, "ETH", 3_000, 4);
    assert.equal(useDomVolumes.getState().usd[4], 750);
    useDomVolumes.getState().setUnit("coin");
    assert.deepEqual(volumesFor(useDomVolumes.getState(), "ETH", 3_000, 4), [0.016, 0.033, 0.083, 0.16, 0.25], "coins start from the dollars at the price");
    useDomVolumes.getState().edit(0, 0.05, "ETH", 3_000, 4);
    assert.deepEqual(useDomVolumes.getState().coins.ETH, [0.05, 0.033, 0.083, 0.16, 0.25], "a coin's volumes are its market's own");
    assert.equal(volumesFor(useDomVolumes.getState(), "BTC", null, 5), null, "no price yet: no coins to say");
    const kept = JSON.parse(items.get(DOM_VOLUMES_STORE));
    assert.equal(kept.unit, "coin");
    useDomVolumes.getState().pick(7);
    assert.equal(useDomVolumes.getState().active, 4, "no sixth volume");
  } finally {
    delete globalThis.localStorage;
  }
});

test("the desk's keys: CScalp's where a browser leaves them free, never what the browser or the system takes, one action a key", async () => {
  const { DOM_KEYS_DEFAULT, DOM_KEY_ACTIONS, bindDomKey, bindable, domKeyOf, domKeysOf, deskKeyLabel, isDeskCode } = await import("../components/scalp/dom-keys.ts");
  assert.equal(DOM_KEYS_DEFAULT.buyMarket, "KeyT");
  assert.equal(DOM_KEYS_DEFAULT.sellMarket, "KeyY");
  assert.equal(DOM_KEYS_DEFAULT.holdStop, "KeyV");
  assert.equal(DOM_KEYS_DEFAULT.holdExit, "KeyC");
  assert.equal(DOM_KEYS_DEFAULT.reverse, null, "the reverse has no key until the person gives it one");
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => DOM_KEYS_DEFAULT[`volume${n}`]), ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"]);
  const codes = DOM_KEY_ACTIONS.map((a) => DOM_KEYS_DEFAULT[a]).filter(Boolean);
  assert.equal(new Set(codes).size, codes.length, "one action a key");
  for (const taken of ["F1", "F3", "F5", "F6", "F7", "F11", "F12", "Space", "Tab", "Enter", "Escape", "Backspace", "ArrowUp", "ArrowDown", "Slash", "Quote", "MetaLeft", "AltLeft"]) assert.equal(isDeskCode(taken), false, taken);
  const press = (code, mods = {}) => ({ code, ctrl: false, alt: false, meta: false, shift: false, ...mods });
  assert.equal(bindable(press("KeyT")), true);
  assert.equal(bindable(press("KeyT", { ctrl: true })), false, "Ctrl+T is the browser's new tab");
  assert.equal(bindable(press("KeyW", { meta: true })), false, "Cmd+W closes the tab");
  assert.equal(bindable(press("KeyT", { shift: true })), false, "Shift is the column school's «at the market»");
  assert.equal(domKeyOf(DOM_KEYS_DEFAULT, press("KeyT")), "buyMarket");
  assert.equal(domKeyOf(DOM_KEYS_DEFAULT, press("KeyT", { alt: true })), null);
  const moved = bindDomKey(DOM_KEYS_DEFAULT, "reverse", "KeyT");
  assert.equal(moved.reverse, "KeyT");
  assert.equal(moved.buyMarket, null, "a key leaves the action that had it");
  assert.equal(bindDomKey(DOM_KEYS_DEFAULT, "reverse", "F5"), DOM_KEYS_DEFAULT, "a taken key is never given");
  assert.deepEqual(domKeysOf({ buyMarket: "KeyQ", sellMarket: "KeyQ", close: "F5" }).sellMarket, null, "a key named twice stays with the first");
  assert.equal(domKeysOf({ close: "F5" }).close, null);
  assert.equal(domKeysOf(null), DOM_KEYS_DEFAULT);
  assert.equal(deskKeyLabel("Equal"), "+");
  assert.equal(deskKeyLabel("Digit3"), "3");
  const desk = read("components/scalp/DomDesk.tsx");
  assert.match(desk, /if \(!event\.repeat \|\| held\) now\.act\(action, at, event\.timeStamp\);/, "a pressed key acts once; a held key's repeat keeps it held");
  assert.match(read("components/trading/Hotkeys.tsx"), /\{DOM \? <DomKeysSection headClass=\{s\.keysHead\} \/> : null\}/, "the desk's keys in the terminal's own list");
});

test("Practice trades the ladders on paper, its code loaded only while it is wanted; a phone has no ladder", () => {
  const desk = read("components/scalp/DomDesk.tsx");
  assert.match(desk, /usePaperHand\(practice\);/, "the desk's host, mounted only with the flag");
  const door = read("components/scalp/paper-hand-door.ts");
  assert.match(door, /void import\('\.\/paper-hand'\)/);
  const paper = read("components/scalp/paper-hand.ts");
  assert.match(paper, /for \(const coin of useDomHand\.getState\(\)\.desk\) void ensureBook\(coin\);/, "every ladder's market has its paper book, a pinned one's window too");
  assert.doesNotMatch(desk, /from '\.\/paper-hand'/, "never in the desk's first load");
  for (const path of ["components/phone/Phone.tsx"]) assert.doesNotMatch(read(path), /scalp\/Dom|DomDesk/, path);
});

test("the ladder's words are no trading code's: a build without trading (Demo) says them too", () => {
  assert.ok(!TRADING_NAMESPACES.includes("dom"));
});

test("the hand lent and taken back: a later one is never taken back by the one before; the holdings and the budget go with it", async () => {
  const { lendHand, useDomHand } = await import(`../components/scalp/dom-hand.ts?t=${Date.now()}`);
  const live = { kind: "live" };
  const paper = { kind: "paper" };
  const backLive = lendHand(live);
  useDomHand.getState().setHoldings({ ETH: { orders: [], exits: [], position: null, exitRate: 0, pending: [] } });
  useDomHand.getState().setBudget({ left: 5_000, tone: "ok" });
  const backPaper = lendHand(paper);
  backLive();
  assert.equal(useDomHand.getState().hand, paper, "the live hand gone does not take the paper one with it");
  backPaper();
  assert.equal(useDomHand.getState().hand, null);
  assert.deepEqual(useDomHand.getState().holdings, {}, "the holdings go with the hand");
  assert.equal(useDomHand.getState().budget, null, "and the requests read for it");
});

test("the position stays at the ladder's foot when one-click or trading changes: a new hand of the same maker keeps the holdings", async () => {
  const { handOwner, useDomHand } = await import(`../components/scalp/dom-hand.ts?t=${Date.now()}`);
  const owner = handOwner();
  const position = { size: 0.5, entry: 3000, liquidation: 2700 };
  owner.lend({ kind: "live", armed: false });
  useDomHand.getState().setHoldings({ ETH: { orders: [], exits: [], position, exitRate: 0, pending: [] } });
  useDomHand.getState().setBudget({ left: 5_000, tone: "ok" });
  const armed = { kind: "live", armed: true };
  owner.lend(armed);
  assert.equal(useDomHand.getState().hand, armed);
  assert.deepEqual(useDomHand.getState().holdings.ETH.position, position, "one-click turned on: the position is still there");
  assert.equal(useDomHand.getState().budget.left, 5_000);
  owner.lend({ kind: "live", armed: true, blocked: "Turn trading on" });
  assert.deepEqual(useDomHand.getState().holdings.ETH.position, position, "trading turned off: still there");
  owner.release();
  assert.equal(useDomHand.getState().hand, null);
  assert.deepEqual(useDomHand.getState().holdings, {}, "only the maker's going takes them");
  const live = read("components/trading/ScalpDom.tsx");
  assert.match(live, /useEffect\(\(\) => owner\.lend\(hand\), \[owner, hand\]\);/);
  assert.match(live, /useEffect\(\(\) => owner\.release, \[owner\]\);/);
  assert.doesNotMatch(live, /lendHand\(hand\)/);
});

test("V and C count wherever the pointer is as they go down; letting one go leaves the other", async () => {
  const { useDomHeld, heldKindOf } = await import(`../components/scalp/dom-keys.ts?t=${Date.now()}`);
  assert.equal(heldKindOf("holdStop"), "stop");
  assert.equal(heldKindOf("buyMarket"), null);
  const held = useDomHeld.getState();
  held.down("stop");
  held.down("exit");
  held.down("exit");
  assert.equal(useDomHeld.getState().held, "exit");
  useDomHeld.getState().up("exit");
  assert.equal(useDomHeld.getState().held, "stop", "C up with V still down: V");
  useDomHeld.getState().clear();
  assert.equal(useDomHeld.getState().held, null);
  const desk = read("components/scalp/DomDesk.tsx");
  const press = desk.slice(desk.indexOf("const press = (event: KeyboardEvent) => {"), desk.indexOf("guardKey(event"));
  assert.ok(press.indexOf("const held = heldKindOf(action);") > -1 && press.indexOf("const held = heldKindOf(action);") < press.indexOf("if (at) {"), "a held key is heard before the pointer's ladder is asked for");
  assert.match(press, /if \(held && !at\) \{\n\s+event\.preventDefault\(\);\n\s+event\.stopImmediatePropagation\(\);\n\s+useDomHeld\.getState\(\)\.down\(held\);\n\s+return;/, "off the ladders: heard, and the desk's — the terminal's C (its chase's stop) never hears it");
  assert.match(desk, /if \(event\.code === keys\.holdStop\) useDomHeld\.getState\(\)\.up\('stop'\);\n\s+if \(event\.code === keys\.holdExit\) useDomHeld\.getState\(\)\.up\('exit'\);/);
});

test("a drag ends on a row of its own ladder only; a press on the person's own is never an order", () => {
  const dom = read("components/scalp/Dom.tsx");
  const under = dom.slice(dom.indexOf("const rowUnder = "), dom.indexOf("const ownAt = "));
  assert.match(under, /const ownLadder = Boolean\(hit && root\.current\?\.contains\(hit\)\);/, "the row under the pointer is looked for inside this ladder");
  assert.match(under, /const el = ownLadder \? /);
  assert.match(dom, /const act = domPressAct\(\{ intent, own, button \}\);/);
  assert.match(dom, /const end = domRelease\(\{ own: now\.own, moved: now\.moved, over: rowUnder\(event\.clientX, event\.clientY\), from: now\.fromKey \}\);/);
  assert.doesNotMatch(dom.slice(dom.indexOf("const onCellUp = "), dom.indexOf("const onCellCancel = ")), /gesture\(/, "a release never places an order");
  assert.match(dom, /const act = domKeyAct\(\{ mouse, side, price: priceAt\(key\), shift: event\.shiftKey, held: useDomHeld\.getState\(\)\.held, own: ownAt\(key, side\)\.own,/, "Enter keeps the mouse's rule: the cell's column, never an order on the person's own");
  assert.match(dom, /if \(act\.act === 'own'\) return say\(t\(act\.own === 'stop' \? 'ownStop' : 'ownPress'\), 'info'\);/);
});

test("a confirmation opens once the press is let go, kept off the browser's menu, its Confirm focused; the market not listed says so", () => {
  const live = read("components/trading/ScalpDom.tsx");
  assert.equal(live.match(/pointerSettled\(\)\.then\(/g)?.length, 3, "an order, a reverse and a close asked: each after the press");
  assert.match(live, /if \(!request\) return Promise\.resolve\(notListed\(coin\)\);/);
  assert.doesNotMatch(live, /if \(!request\) return Promise\.resolve\(null\);/, "no click goes silent");
  const hand = read("components/scalp/dom-hand.ts");
  assert.match(hand, /own\.addEventListener\('contextmenu', noMenu, true\);/);
  const confirm = read("components/trading/Confirm.tsx");
  assert.match(confirm, /\(backFirst \? back : actRef\)\.current\?\.focus\(\);/, "the focus on Confirm once the dialog is shown");
});

test("Close and Reverse: ways through the engine's runs, done once the account is read again; a close asks first where the person asked for that", () => {
  const live = read("components/trading/ScalpDom.tsx");
  assert.match(live, /domRunClose\(runIo\(coin, null\), sizeNow\(coin\)\)/);
  assert.match(live, /domRunReverse\(runIo\(coin, request\), plan, sizeNow\(coin\)\)/);
  assert.match(live, /if \(!settingsNow\(\)\.closeConfirm\) return closeNow\(coin\);/);
  assert.doesNotMatch(live, /\.flip\(coin\)/, "never one order for twice the position");
  const dom = read("components/scalp/Dom.tsx");
  assert.match(dom, /const plan = domReverse\(\{ position: holding\.position, book: bookNow\(\), szDecimals, capUsd: useDomPrefs\.getState\(\)\.cap, budget: useDomHand\.getState\(\)\.budget \}\);/);
  const keys = read("components/scalp/dom-keys.ts");
  assert.doesNotMatch(keys.slice(keys.indexOf("export const DOM_SENDS"), keys.indexOf("export const DOM_KEYS_DEFAULT")), /'close'/, "F closes as the foot's Close does, clicks on or off");
  const paper = read("components/scalp/paper-hand.ts");
  assert.match(paper, /domRunClose\(paperIo\(coin\)/);
  assert.match(paper, /domRunReverse\(paperIo\(coin\), plan/);
});

test("the pointer is watched from the desk's load: the first confirmation of a visit waits for the press that asked for it to be let go", async () => {
  const win = new EventTarget();
  const before = globalThis.window;
  globalThis.window = win;
  try {
    /* The desk's code loads; the person presses a row — the first press of the visit — before any confirmation was asked. */
    const { pointerSettled } = await import(`../components/scalp/dom-hand.ts?pointer=${Date.now()}`);
    win.dispatchEvent(new Event("pointerdown"));
    let opened = false;
    const settled = pointerSettled().then(() => (opened = true));
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(opened, false, "the button still down: no confirmation under it");
    /* The browser's menu for a right button, opened as it comes up, is kept off the confirmation. */
    const menu = new Event("contextmenu", { cancelable: true });
    win.dispatchEvent(new Event("pointerup"));
    win.dispatchEvent(menu);
    await settled;
    assert.equal(opened, true, "let go: the confirmation opens");
    assert.equal(menu.defaultPrevented, true, "the menu that came with the release is kept off");
  } finally {
    globalThis.window = before;
  }
});

test("Reverse: its confirmation asks the book and the position again as Confirm is pressed — an old book turns nothing round", () => {
  const dom = read("components/scalp/Dom.tsx");
  const flip = dom.slice(dom.indexOf("const flipAll = () => {"), dom.indexOf("const cancelEvery = () => {"));
  assert.match(flip, /const again = domReverse\(\{ position: useDomHand\.getState\(\)\.holdings\[coin\]\?\.position \?\? null, book: bookNow\(\),/, "the book and the position of the moment Confirm is pressed");
  assert.match(flip, /void hand\.flip\(coin, plan, recheck\)/);
  const live = read("components/trading/ScalpDom.tsx");
  assert.match(live, /setAsked\(\{ action: \[\], flip: \{ coin, plan, request, what: `\$\{what\}\. \$\{td\('reverseSteps'\)\}` \}, recheck, resolve \}\)/);
  const onAct = live.slice(live.indexOf("onAct={() => {"), live.indexOf("onClose={() => close(null)}"));
  assert.ok(onAct.indexOf("now.recheck?.()") > -1 && onAct.indexOf("now.recheck?.()") < onAct.indexOf("if (now.flip)"), "asked before the reverse runs");
});

test("every ladder a window of its own: the chart's market's and each pinned one's stand in a row the whole height, the chart at their right", async () => {
  const { domPresetOf, ladderId, ladderCoinOf, isLadderId } = await import("../lib/blocks.ts");
  const area = { x: 0, y: 0, width: 1440, height: 800 };
  const preset = domPresetOf(area, true, ["BTC", "xyz:XYZ100"]);
  assert.deepEqual(preset.order, ["book", "book:BTC", "book:xyz:XYZ100", "chart"]);
  const book = preset.rects.get("book");
  const btc = preset.rects.get("book:BTC");
  const hip3 = preset.rects.get("book:xyz:XYZ100");
  const chart = preset.rects.get("chart");
  for (const r of [book, btc, hip3, chart]) assert.equal(r.height, 800, "the whole height");
  assert.ok(Math.abs(book.width - btc.width) <= 1 && Math.abs(btc.width - hip3.width) <= 1, "as wide as one another");
  assert.ok(book.x < btc.x && btc.x < hip3.x && hip3.x + hip3.width < chart.x, "side by side, the chart at the right");
  assert.equal(ladderId("xyz:XYZ100"), "book:xyz:XYZ100");
  assert.equal(ladderCoinOf("book:xyz:XYZ100"), "xyz:XYZ100", "a HIP-3 market's name keeps its dex");
  assert.equal(ladderCoinOf("book"), null);
  assert.equal(isLadderId("book:"), false);
  const { parseDetachUrl } = await import("../lib/window/detach.ts");
  assert.deepEqual(parseDetachUrl("?id=book%3Axyz%3AXYZ100&market=xyz%3AXYZ100", ["book", ladderId("xyz:XYZ100")])?.id, "book:xyz:XYZ100", "a ladder's window goes out onto another monitor with its market");
});

test("a ladder added or closed: a row stays a row; a layout the person arranged stays theirs, the new ladder floating", async () => {
  const { deskRow, ladderChange } = await import("../lib/blocks.ts");
  const area = { x: 0, y: 0, width: 1440, height: 800 };
  const rowOf = (ids) => deskRow(area, ids, true);
  // In a row: BTC pinned — its window opens and the row is stood again, three ladders now.
  const two = rowOf(["book", "book:ETH"]);
  const added = ladderChange({ area, placed: two, before: ["ETH"], after: ["ETH", "BTC"], chart: true, locked: false });
  assert.deepEqual(added.open, ["book:BTC"]);
  assert.deepEqual(added.close, []);
  assert.deepEqual([...added.row.keys()], ["book", "book:ETH", "book:BTC", "chart"]);
  assert.ok(added.row.get("book").width < two.get("book").width, "each a little narrower");
  // The person dragged ETH's ladder away: nothing else moves, BTC's window floats.
  const moved = new Map(two).set("book:ETH", { x: 300, y: 120, width: 320, height: 500 });
  const floating = ladderChange({ area, placed: moved, before: ["ETH"], after: ["ETH", "BTC"], chart: true, locked: false });
  assert.deepEqual(floating.open, ["book:BTC"]);
  assert.equal(floating.row, null);
  // ETH unpinned by the cross in its head (its window still open): closed, and the row closes the gap.
  const three = rowOf(["book", "book:ETH", "book:BTC"]);
  const unpinned = ladderChange({ area, placed: three, before: ["ETH", "BTC"], after: ["BTC"], chart: true, locked: false });
  assert.deepEqual(unpinned.close, ["book:ETH"]);
  assert.deepEqual([...unpinned.row.keys()], ["book", "book:BTC", "chart"]);
  // ETH's window closed by its frame (gone already): counted where it stood — the row closes the gap all the same.
  const framed = new Map(three);
  framed.delete("book:ETH");
  const closed = ladderChange({ area, placed: framed, before: ["ETH", "BTC"], after: ["BTC"], chart: true, locked: false });
  assert.deepEqual(closed.close, [], "nothing left to close");
  assert.deepEqual([...closed.row.keys()], ["book", "book:BTC", "chart"]);
  // A locked desk, or one on the whole screen: windows open and close, nothing is moved.
  assert.equal(ladderChange({ area, placed: two, before: ["ETH"], after: ["ETH", "BTC"], chart: true, locked: true }).row, null);
  // The device's first visit to the windows: one book the width of the old desk, the pinned markets to open — a row.
  const first = ladderChange({ area, placed: rowOf(["book"]), before: ["ETH", "BTC"], after: ["ETH", "BTC"], chart: true, locked: false });
  assert.deepEqual(first.open, ["book:ETH", "book:BTC"]);
  assert.deepEqual([...first.row.keys()], ["book", "book:ETH", "book:BTC", "chart"]);
});

test("the ladders' windows on the desk: a window's frame closing a pinned ladder unpins it; the bar adds one and stands them in a row", () => {
  const specs = read("components/blocks/specs.tsx");
  assert.match(specs, /onClose: \(\) => usePinned\.getState\(\)\.unpin\(coin\)/);
  assert.match(specs, /detach: \{ market: coin \}/, "out onto another monitor with its own market");
  const desk = read("components/scalp/DomDesk.tsx");
  assert.match(desk, /<MarketSearch onClose=\{\(\) => setAdding\(false\)\} left=\{addButton\.current\?\.getBoundingClientRect\(\)\.left\} onPick=\{add\} \/>/, "«+ Ladder» picks any market in the desk's own screener");
  assert.match(desk, /store\.arrange\(deskRow\(areaOf\(store\.viewport\), openLadders\(\), chart\)\);/, "«Row» stands the open ladders in a row, the chart at their right");
  const search = read("components/desk/MarketSearch.tsx");
  assert.match(search, /if \(onPick\) onPick\(c\);\n\s+else useMarket\.getState\(\)\.select\(c\);/, "a ladder of its own never moves the chart");
  // Out on a browser window of its own, a ladder has no hand (the desk's page holds it): it says so, never «trading opens soon».
  const out = read("components/window/OutPage.tsx");
  assert.match(out, /const ladder = ladderCoinOf\(id\);\n\s+if \(ladder\) openWindow\(ladderSpec\(ladder\)\);/);
  const dom = read("components/scalp/Dom.tsx");
  assert.match(dom, /const alone = useWindows\(\(st\) => st\.alone\);\n\s+const bookOnly = alone \? t\('windows\.out'\) : t\('readOnly'\);/);
  assert.equal((dom.match(/t\('readOnly'\)/g) ?? []).length, 1, "every read-only word goes through bookOnly");
  assert.match(read("i18n/messages/en/dom.ts"), /out: 'This window shows the book only: trade from the desk’s own window\.'/);
});
