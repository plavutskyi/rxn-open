import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createRequire } from "node:module";
import { dirname } from "node:path";

import { isSymbol, keyHeld, keyKindOf, MAX_PINNED, marketStateOf, PINNED_KEY, pinIn, pressOf, readPinned, SETTLE_MS, TERMINAL_KEYS_STORE, terminalKeysOf, tilesOf, unpinIn, usePinned } from "../components/scalp/pinned.ts";
import { bookReads, quietBook } from "../lib/chart/feed.ts";
import { useMarket } from "../lib/market/store.ts";

/**
 * Several markets on Scalp, behind their own build flag (`RXN_MULTI`, off by default and on rxn.gg): the desk's
 * market and up to four pinned ones, each with its own book and tape. Nothing here trades: a press on a market makes it
 * the desk's (`useMarket.select`) and an order goes the way it goes from the chart — its trading layer, its card, Review
 * unless one-click. These tests hold the rules and the one way in.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/* The chart core (`@ryntra/core`) is installed with the app where the tree has it; a tree without it skips what reads it. */
const NO_CORE = existsSync(new URL("../node_modules/@ryntra/core/package.json", import.meta.url)) ? false : "reads the chart core (@ryntra/core), which is not in this tree";

test("the device's list: symbols in order, each once, at most four; anything broken or foreign is none", () => {
  assert.equal(MAX_PINNED, 4);
  assert.deepEqual(readPinned(null), []);
  assert.deepEqual(readPinned(""), []);
  assert.deepEqual(readPinned("{oops"), []);
  assert.deepEqual(readPinned('{"BTC":1}'), []);
  assert.deepEqual(readPinned('"BTC"'), []);
  assert.deepEqual(readPinned('["BTC","ETH","BTC","xyz:TSLA"]'), ["BTC", "ETH", "xyz:TSLA"]);
  assert.deepEqual(readPinned('["A","B","C","D","E","F"]'), ["A", "B", "C", "D"], "four at most");
  assert.deepEqual(readPinned('["BTC", 7, null, "../x", "<script>", "", "ETH"]'), ["BTC", "ETH"], "never a path, a script or a number");
  for (const bad of ["", "a/b", "a b", "<b>", "@107", "x".repeat(65), 1, null, undefined]) assert.equal(isSymbol(bad), false, String(bad));
  for (const good of ["BTC", "kPEPE", "xyz:TSLA"]) assert.equal(isSymbol(good), true, good);
  assert.ok(PINNED_KEY.startsWith("rxn.desk."), "one of the desk's keys");
  for (const lang of ["en", "uk"]) assert.match(read(`lib/legal/text/${lang}.ts`), /`rxn\.desk\.\*`/, `the Cookie Policy (${lang}) names rxn.desk.*`);
});

test("pin and unpin: at the end, once, never a fifth; the same list when nothing changes", () => {
  const one = pinIn([], "BTC");
  assert.deepEqual(one, ["BTC"]);
  assert.deepEqual(pinIn(one, "ETH"), ["BTC", "ETH"]);
  assert.equal(pinIn(one, "BTC"), one, "already there");
  const full = ["A", "B", "C", "D"];
  assert.equal(pinIn(full, "E"), full, "full");
  assert.equal(pinIn(one, "a/b"), one, "not a market");
  assert.deepEqual(unpinIn(["A", "B", "C"], "B"), ["A", "C"]);
  const kept = ["A"];
  assert.equal(unpinIn(kept, "Z"), kept);
});

test("the markets on the desk: the pinned in their places, the desk's among them; not pinned, the desk's first", () => {
  assert.deepEqual(tilesOf([], "BTC"), [{ coin: "BTC", pinned: false, active: true }], "one market alone: the desk as it was");
  assert.deepEqual(tilesOf(["BTC"], "BTC"), [{ coin: "BTC", pinned: true, active: true }]);
  assert.deepEqual(
    tilesOf(["BTC", "ETH", "SOL"], "ETH"),
    [
      { coin: "BTC", pinned: true, active: false },
      { coin: "ETH", pinned: true, active: true },
      { coin: "SOL", pinned: true, active: false },
    ],
    "a click never moves a market: the desk's stands in its own place",
  );
  const tiles = tilesOf(["BTC", "ETH", "SOL", "HYPE"], "kPEPE");
  assert.deepEqual(tiles[0], { coin: "kPEPE", pinned: false, active: true }, "the desk's market is always on the desk — its book tells the keys its age");
  assert.equal(tiles.length, 5);
  for (const [pinned, desk] of [[[], "BTC"], [["BTC", "ETH"], "SOL"], [["BTC", "ETH"], "ETH"]]) {
    assert.equal(tilesOf(pinned, desk).filter((t) => t.active).length, 1, "exactly one market is the desk's");
  }
});

const press = (code, over = {}) => ({ code, key: code.replace(/^Key/, ""), shift: false, ctrl: false, alt: false, meta: false, repeat: false, inField: false, ...over });

test("the desk's keys by what they do: Shift B · S open, Shift C closes, Shift X clears, Esc cancels; the terminal's as the person set them", () => {
  const off = terminalKeysOf(null);
  assert.equal(off.on, false, "the terminal's keys are off until turned on");
  assert.equal(keyKindOf(press("KeyB", { shift: true }), off), "opens");
  assert.equal(keyKindOf(press("KeyS", { shift: true }), off), "opens");
  assert.equal(keyKindOf(press("KeyC", { shift: true }), off), "closes", "a close at the market trades the position");
  assert.equal(keyKindOf(press("KeyX", { shift: true }), off), "clears", "the chart's «cancel all»: the position's stop and take-profit too");
  assert.equal(keyKindOf(press("Escape"), off), "cancels");
  assert.equal(keyKindOf(press("KeyA", { shift: true }), off), "other");
  assert.equal(keyKindOf(press("ArrowUp", { shift: true }), off), "other");
  for (const p of [press("KeyB"), press("KeyN", { ctrl: true }), press("KeyB", { shift: true, inField: true }), press("KeyB", { shift: true, meta: true }), press("Tab"), press("ArrowDown")]) assert.equal(keyKindOf(p, off), null, JSON.stringify(p));
  const on = terminalKeysOf(JSON.stringify({ on: true }));
  assert.deepEqual(on.kinds, { KeyB: "opens", KeyS: "opens", KeyR: "opens", KeyF: "closes", KeyH: "closes", KeyE: "closes", KeyC: "cancels", KeyX: "cancels" }, "the defaults: the terminal's X keeps the exits");
  assert.equal(keyKindOf(press("KeyB"), on), "opens", "chase buy");
  assert.equal(keyKindOf(press("KeyR"), on), "opens", "flip");
  for (const code of ["KeyF", "KeyH", "KeyE"]) assert.equal(keyKindOf(press(code), on), "closes", code);
  for (const code of ["KeyX", "KeyC"]) assert.equal(keyKindOf(press(code), on), "cancels", code);
  assert.equal(keyKindOf(press("KeyB", { repeat: true }), on), null, "a key held down is not a press");
  const own = terminalKeysOf(JSON.stringify({ on: true, keys: { chaseBuy: "Digit1", flip: null, cancelMarket: "KeyQ", flatten: "bogus", reduceHalf: "KeyJ" } }));
  assert.deepEqual(own.kinds, { Digit1: "opens", KeyJ: "closes", KeyQ: "cancels" }, "the person's own keys; one taken away is no key");
  for (const raw of ["{oops", "[]", "7", JSON.stringify({ on: "yes" })]) assert.equal(terminalKeysOf(raw).on, false, raw);
});

test("a key in a market off the chart: only a cancel or a stop goes on to the chart's market; a close, an open and the rest stay there", () => {
  const away = { offChart: true, sinceSwitch: 60_000 };
  assert.equal(keyHeld("cancels", away), null, "Esc · the terminal's X (exits kept) · C: they take orders back, leave the exits, trade nothing");
  assert.equal(keyHeld("clears", away), "elsewhere", "Shift X would take the chart position's stop and take-profit too");
  assert.equal(keyHeld("closes", away), "elsewhere", "Shift C · F · H · E would close the chart's position, not the one under the eye");
  assert.equal(keyHeld("opens", away), "elsewhere");
  assert.equal(keyHeld("other", away), "elsewhere");
  assert.equal(keyHeld(null, away), null, "not the desk's: the page's own (Tab, a field, Ctrl+N)");
  const here = { offChart: false, sinceSwitch: 60_000 };
  for (const kind of ["opens", "closes", "clears", "cancels", "other", null]) assert.equal(keyHeld(kind, here), null, String(kind));
});

test("a case: one-click on, ETH on the chart, ETH and SOL held — a press on SOL's book and Shift C (or F, H, E) close nothing", () => {
  // One-click on: a single press on SOL's book does not bring SOL onto the chart; the focus is in SOL's rows.
  assert.equal(pressOf({ active: false, known: true }, { control: false, armed: true, double: false }), "armed");
  const terminal = terminalKeysOf(JSON.stringify({ on: true }));
  const inSol = { offChart: true, sinceSwitch: 60_000 };
  // The core's close and the terminal's flatten, half and breakeven would trade ETH's position: they stop in SOL's tile.
  for (const p of [press("KeyC", { shift: true }), press("KeyF"), press("KeyH"), press("KeyE")]) assert.equal(keyHeld(keyKindOf(p, terminal), inSol), "elsewhere", JSON.stringify(p));
  // Esc, the terminal's cancel (exits kept) and stop chase go on: they take ETH's orders back, leave its exits, trade nothing.
  for (const p of [press("Escape"), press("KeyX"), press("KeyC")]) assert.equal(keyHeld(keyKindOf(p, terminal), inSol), null, JSON.stringify(p));
  // Shift X stops there: the chart's «cancel all» would take ETH's stop and take-profit away while the eye is on SOL.
  assert.equal(keyHeld(keyKindOf(press("KeyX", { shift: true }), terminal), inSol), "elsewhere");
  const multi = read("components/scalp/MultiDesk.tsx");
  assert.match(multi, /now\.t\('notOnChart', \{ market: marketName\(at \?\? now\.coin\), chart: marketName\(now\.coin\) \}\)/, "the line names the chart's market");
  for (const lang of ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) assert.match(read(`i18n/messages/${lang}/scalp.ts`), /notOnChart: '[^']*\{chart\}/, `${lang}: the keys' market named`);
});

test("for a second after the chart's market changes, keys that open or close wait — as the desktop app's after its window comes forward", () => {
  assert.equal(SETTLE_MS, 1_000);
  const bridge = read("../rxn-desktop/bridge/bridge.js");
  assert.match(bridge, /FOCUS_SETTLE_MS = 400\b|FOCUS_SETTLE_MS/, "the desktop's own wait");
  assert.equal(keyHeld("opens", { offChart: false, sinceSwitch: 0 }), "settling");
  assert.equal(keyHeld("closes", { offChart: false, sinceSwitch: SETTLE_MS - 1 }), "settling", "a close meant for the market that went waits too");
  assert.equal(keyHeld("opens", { offChart: false, sinceSwitch: SETTLE_MS }), null);
  assert.equal(keyHeld("clears", { offChart: false, sinceSwitch: 0 }), "settling", "a «cancel all» meant for the market that went waits too");
  assert.equal(keyHeld("cancels", { offChart: false, sinceSwitch: 0 }), null, "a cancel that keeps the exits never waits");
  assert.equal(keyHeld("other", { offChart: false, sinceSwitch: 0 }), null);
});

test("the keys' kinds are the core's and the terminal's own: the core's list, the terminal's defaults, what opens there and where it keeps them", { skip: NO_CORE }, () => {
  const require = createRequire(join(ROOT, "package.json"));
  const keys = readFileSync(join(dirname(require.resolve("@ryntra/core/chart/scalp")), "keys.js"), "utf8");
  const core = [...keys.matchAll(/\{ action: "(\w+)", code: "(\w+)", shift: (true|false)/g)].map(([, action, code, shift]) => ({ action, code, shift: shift === "true" }));
  assert.equal(core.length, 8, "the core's eight keys");
  const kinds = { buy: "opens", sell: "opens", close: "closes", cancelAll: "clears", escape: "cancels", arm: "other", sizeUp: "other", sizeDown: "other" };
  for (const k of core) assert.equal(keyKindOf(press(k.code, { shift: k.shift }), terminalKeysOf(null)), kinds[k.action], k.action);
  const hotkeys = read("lib/trading/hotkeys.ts");
  assert.match(hotkeys, /return action === 'chaseBuy' \|\| action === 'chaseSell' \|\| action === 'flip' \|\| action === 'bidBuy' \|\| action === 'askSell';/, "what opens, as the terminal has it");
  for (const [action, code] of Object.entries({ chaseBuy: "KeyB", chaseSell: "KeyS", stopChase: "KeyC", flatten: "KeyF", flip: "KeyR", breakeven: "KeyE", reduceHalf: "KeyH", cancelMarket: "KeyX", bidBuy: "KeyQ", askSell: "KeyW" })) assert.match(hotkeys, new RegExp(`  ${action}: '${code}',`), action);
  assert.match(hotkeys, /const ADDED_LATER: readonly HotkeyAction\[\] = \['bidBuy', 'askSell'\];/, "the actions added later, as the desk has them");
  assert.match(read("components/trading/Hotkeys.tsx"), new RegExp(`const STORE = '${TERMINAL_KEYS_STORE.replace(/\./g, "\\.")}';`));
});

test("a pinned market the venue does not list: never a book, never the desk's — delisted, or a dex's list still to come", () => {
  const venue = { known: { BTC: {}, "xyz:TSLA": {} }, listed: true, dexes: ["xyz"], dexList: [{ name: "xyz" }, { name: "flx" }] };
  assert.equal(marketStateOf("BTC", venue), "known");
  assert.equal(marketStateOf("xyz:TSLA", venue), "known");
  assert.equal(marketStateOf("OLDCOIN", venue), "gone", "the venue's list came without it");
  assert.equal(marketStateOf("OLDCOIN", { ...venue, listed: false }), "reading", "before the list, nothing is judged");
  assert.equal(marketStateOf("xyz:GONE", venue), "gone", "its dex was read without it");
  assert.equal(marketStateOf("flx:GOLD", venue), "reading", "its dex is listed, its markets still to come");
  assert.equal(marketStateOf("old:THING", venue), "gone", "a dex the venue no longer lists");
  const multi = read("components/scalp/MultiDesk.tsx");
  assert.match(multi, /state=\{tile\.active \? 'known' : marketStateOf\(tile\.coin, venue\)\}/, "the chart's own market is the page's to judge");
  assert.match(multi, /const feed = useDeskFeed\(coin, known && shown\);/, "no book and no tape for a market not listed, nor while the page is hidden");
  assert.match(multi, /if \(known && !active\) useMarket\.getState\(\)\.select\(coin\);/, "never the desk's market");
});

test("a pinned market's book follows the socket alone: the info API's reads stay the market every block follows", () => {
  useMarket.setState({ coin: "ETH" });
  assert.equal(bookReads("SOL"), true, "nothing pinned: as before");
  const release = quietBook("SOL");
  const again = quietBook("SOL");
  assert.equal(bookReads("SOL"), false);
  assert.equal(bookReads("ETH"), true);
  release();
  assert.equal(bookReads("SOL"), false, "held by another tile still");
  useMarket.setState({ coin: "SOL" });
  assert.equal(bookReads("SOL"), true, "on the chart, its book is read again");
  useMarket.setState({ coin: "ETH" });
  again();
  release();
  assert.equal(bookReads("SOL"), true, "let go twice is let go once");
  assert.match(read("lib/chart/feed.ts"), /new BookFeed\(\{ socket, market: marketOf, snapshot: bookSnapshot, reads: bookReads, socketOnly: bookSocketOnly, pace: paceOf \}\)/, "the desk of trading ladders paces its own (`paceBook`); a quiet book is never read for anything else");
  assert.match(read("components/scalp/MultiDesk.tsx"), /useEffect\(\(\) => \(known && !active \? quietBook\(coin\) : undefined\), \[coin, known, active\]\);/);
});

test("with one-click on, a single press never changes the market: its name or a double click do; the new market's book tells the keys no age for a second", () => {
  const off = { active: false, known: true };
  assert.equal(pressOf(off, { control: false, armed: false, double: false }), "trade", "one-click off: a press on a book or a tape brings it");
  assert.equal(pressOf(off, { control: false, armed: true, double: false }), "armed", "one-click on: a single press only says how");
  assert.equal(pressOf(off, { control: false, armed: true, double: true }), "trade", "a double click brings it, one-click or not");
  assert.equal(pressOf(off, { control: true, armed: false, double: false }), null, "its own step, units, fields stay its own");
  assert.equal(pressOf({ active: true, known: true }, { control: false, armed: false, double: true }), null, "on the chart already");
  assert.equal(pressOf({ active: false, known: false }, { control: false, armed: false, double: true }), null, "a market the venue does not list never comes");
  const multi = read("components/scalp/MultiDesk.tsx");
  assert.match(multi, /armed: armedNow\(\), double: false/);
  assert.match(multi, /onDoubleClick=\{onDoubleClick\}/);
  // Its name is a button of its own: a deliberate press, whatever one-click says.
  assert.match(multi, /<button type="button" className=\{s\.tileName\} onClick=\{trade\}/);
  assert.match(multi, /ageOut=\{tile\.active && settled === coin \? ageOut : null\}/);
  assert.match(multi, /const timer = setTimeout\(\(\) => setSettled\(coin\), SETTLE_MS\);/);
  // The guard stands ahead of every key of the desk's: on the window, in the capture phase.
  assert.match(multi, /w\.addEventListener\('keydown', press, true\)/);
});

test("the store keeps the list on the device; without storage it keeps it for the visit", () => {
  const st = usePinned.getState();
  st.load();
  assert.equal(usePinned.getState().loaded, true);
  usePinned.getState().pin("BTC");
  usePinned.getState().pin("ETH");
  usePinned.getState().pin("BTC");
  assert.deepEqual(usePinned.getState().list, ["BTC", "ETH"]);
  usePinned.getState().unpin("BTC");
  assert.deepEqual(usePinned.getState().list, ["ETH"]);
});

test("the one way in: the desk holds several markets only with RXN_MULTI on, and places nothing of its own", () => {
  const network = read("lib/network.ts");
  assert.match(network, /^export const MULTI: boolean = process\.env\.NEXT_PUBLIC_RXN_MULTI === 'on';$/m);
  const desk = read("components/scalp/ScalpDesk.tsx");
  assert.match(desk, /^  return MULTI \? <MultiDesk ageOut=\{ageOut\} lang=\{lang\} zone=\{zone\} head=\{head\} \/> : <OneDesk ageOut=\{ageOut\} lang=\{lang\} zone=\{zone\} head=\{head\} \/>;$/m);
  const multi = read("components/scalp/MultiDesk.tsx");
  // The keys read the age of the desk's market's book, and of no other — and not in its first second.
  assert.match(multi, /ageOut=\{tile\.active && settled === coin \? ageOut : null\}/);
  // A press brings a market onto the chart; nothing here drafts, sends or reaches trading code.
  assert.match(multi, /if \(known && !active\) useMarket\.getState\(\)\.select\(coin\);/);
  // The chart's hand is only asked whether one-click is on (`trade.state()`), never to draft.
  for (const word of [/\.trade\.(?!state\(\))/, /onIntent/, /offerAt/, /\bplace\(/, /lib\/trading/, /components\/trading/, /\.\.\/trading/, /engine\//]) assert.doesNotMatch(multi, word, String(word));
  assert.doesNotMatch(read("components/scalp/pinned.ts"), /from ['"][^'"]*trading/, "the terminal's keys are read from the device, never imported");
  // The ticket's line and the trading code are not touched: the keys still wrap the one desk.
  assert.match(read("components/trading/ScalpKeysDesk.tsx"), /<ScalpDesk ageOut=\{age\} \/>/);
});

test("one store of trades per market, however many markets are drawn in one pass", () => {
  const desk = read("components/scalp/desk.ts");
  assert.match(desk, /now - e\.made > UNHELD_MS/, "a store made in this pass is not dropped by the next market's");
  assert.match(desk, /if \(held\.get\(coin\) !== entry\) held\.set\(coin, entry\);/, "a store a block holds is back in the list");
});

test("a hidden page: the pinned markets' books and tapes stay drawn on a silent source — their step and units kept — and ask for nothing", async () => {
  const { silentSource } = await import("../components/scalp/silent.ts");
  {
    let heard = 0;
    // A class with a private field, as a source may be: its methods still reach their own state through the silent one.
    class Source {
      #reads = 0;
      contract = "2.6";
      async instrument(id) {
        this.#reads += 1;
        return { id, reads: this.#reads };
      }
      subscribe() { heard += 1; return () => {}; }
      subscribeBook() { heard += 1; return () => {}; }
      subscribeTrades() { heard += 1; return () => {}; }
      subscribePerp() { heard += 1; return () => {}; }
      async book() { heard += 1; return {}; }
    }
    const source = new Source();
    const quiet = silentSource(source);
    assert.equal(silentSource(source), quiet, "the same silent source each time: the book is not asked again for nothing");
    assert.deepEqual(await quiet.instrument("ETH"), { id: "ETH", reads: 1 }, "the instrument as it is, the source's own state reached");
    assert.equal(quiet.contract, "2.6");
    quiet.subscribe({}, () => {})();
    quiet.subscribeBook("ETH", "0.1", () => {})();
    quiet.subscribeTrades("ETH", () => {})();
    quiet.subscribePerp("ETH", () => {})();
    assert.equal(await quiet.book("ETH", "0.1"), null);
    assert.equal(heard, 0, "no stream, no read");
  }
  const multi = read("components/scalp/MultiDesk.tsx");
  assert.match(multi, /const drawn = known \? \(feed \?\? last\.current\) : null;/, "the last feed stays drawn while hidden");
  assert.match(multi, /const source = drawn \? \(feed \? feed\.source : silentSource\(drawn\.source\)\) : null;/);
  assert.match(multi, /<ScalpBook key=\{coin\} className=\{s\.book\} source=\{source\}/, "the same book, its own step and units, on whichever source");
});

test("a key kept twice: the first action in the terminal's order takes it, as the terminal itself decides (sanitizeHotkeys, hotkeyOf)", () => {
  const dup = terminalKeysOf(JSON.stringify({ on: true, keys: { chaseBuy: "KeyQ", cancelMarket: "KeyQ", stopChase: "KeyX", flatten: "KeyX" } }));
  assert.equal(dup.kinds.KeyQ, "opens", "chase buy before cancel: KeyQ opens, as the terminal reads it");
  assert.equal(dup.kinds.KeyX, "cancels", "stop chase before flatten");
  // The order the desk reads them in is the terminal's own.
  const hotkeys = read("lib/trading/hotkeys.ts");
  const order = JSON.parse(hotkeys.match(/export const ALL_HOTKEY_ACTIONS = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const pinned = read("components/scalp/pinned.ts");
  const ours = [...pinned.match(/const TERMINAL_DEFAULTS[^=]*= \{([^}]+)\}/)[1].matchAll(/(\w+): '/g)].map((m) => m[1]);
  assert.deepEqual(ours, order);
  assert.match(pinned, /kinds\[code\] \?\?= TERMINAL_KINDS\[action\]!;/);
  assert.match(read("components/trading/Hotkeys.tsx"), /useTrading\.getState\(\)\.cancelMarket\(coin, true\)/, "the terminal's X keeps the exits");
});

test("the keys at the best price (RXN_SPEED) open: from a market off the chart, or in the second after a switch, they wait", () => {
  const on = terminalKeysOf(JSON.stringify({ on: true }), true);
  assert.equal(keyKindOf(press("KeyQ"), on), "opens", "Q, a buy at the best bid");
  assert.equal(keyKindOf(press("KeyW"), on), "opens", "W, a sell at the best ask");
  assert.equal(keyHeld(keyKindOf(press("KeyQ"), on), { offChart: true, sinceSwitch: 5_000 }), "elsewhere");
  assert.equal(keyHeld(keyKindOf(press("KeyW"), on), { offChart: false, sinceSwitch: 0 }), "settling");
  // A set kept before them names neither: no key for them, at the terminal and at the desk alike.
  const before = JSON.stringify({ on: true, keys: { chaseBuy: "KeyB", chaseSell: "KeyS", stopChase: "KeyC", flatten: "KeyQ", flip: "KeyR", breakeven: "KeyE", reduceHalf: "KeyH", cancelMarket: "KeyX" } });
  const kept = terminalKeysOf(before, true);
  assert.equal(kept.kinds.KeyQ, "closes", "Q kept for flatten stays flatten's");
  assert.equal(kept.kinds.KeyW, undefined, "W is no key: the set does not name the sell at the ask");
  assert.equal(terminalKeysOf(JSON.stringify({ on: true, keys: { bidBuy: "KeyQ", askSell: "KeyW" } }), true).kinds.KeyW, "opens", "given under «?»");
  assert.equal(terminalKeysOf(JSON.stringify({ on: true, keys: { bidBuy: null, askSell: "KeyJ" } }), true).kinds.KeyQ, undefined, "taken away: no key");
  assert.equal(terminalKeysOf(JSON.stringify({ on: true, keys: { bidBuy: null, askSell: "KeyJ" } }), true).kinds.KeyJ, "opens");
  // Without the flag the build has no such keys: Q and W are no key of the desk's.
  assert.equal(keyKindOf(press("KeyQ"), terminalKeysOf(JSON.stringify({ on: true }), false)), null);
  assert.equal(keyKindOf(press("KeyQ"), terminalKeysOf(JSON.stringify({ on: true }))), null, "this test's process names no flag");
});
