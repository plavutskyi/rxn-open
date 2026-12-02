// The desk's and the phone's ladders, drawn — not their source read. `DeskLadder` and `PhoneLadder`
// (`components/book/Book.tsx`) are rendered to markup with the page's own modules (`tests/page-modules.mjs`), from views
// as the feed hands them: fresh, a few seconds old, too old, and with the socket down.
import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
const win = { name: "", localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: "https://rxn.gg/trade", pathname: "/trade", search: "", hostname: "rxn.gg" } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError("no network in this test");
};

await import("../../tests/page-modules.mjs");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { I18nProvider } = await import("../../i18n/client.tsx");
const { messagesOf } = await import("../../i18n/messages/index.ts");
const { DeskLadder, PhoneLadder } = await import("../../components/book/Book.tsx");
const { parseBbo, parseBook, shownBook, withBbo } = await import("./book.ts");

const level = (px, sz) => ({ px: String(px), sz: String(sz), n: 1 });
const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => level(from + dir * i, 1));
const WHOLE = parseBook({ coin: "BTC", time: 1_000, levels: [deep(76_858, -1), deep(76_859, 1)] });
/** A fall of eight steps past the whole book: the asks known are the top alone, the ladder keeps nineteen more. */
const FELL = parseBbo({ coin: "BTC", time: 2_000, bbo: [level(76_850, 2), level(76_851, 3)] });

function view(age, down = false, top = FELL) {
  return { coin: "BTC", grouping: "full", szDecimals: 5, book: withBbo(WHOLE, top, 1, false), shown: shownBook(WHOLE, top, 1, false), top, depthAt: WHOLE.time, cut: true, age, down };
}

const draw = (Ladder, v, rows) => renderToStaticMarkup(createElement(I18nProvider, { locale: "en", messages: messagesOf("en") }, createElement(Ladder, { view: v, rows })));
/** The rows a ladder draws, by kind: levels, old levels, waiting. CSS modules are a name a class here. */
const count = (html) => ({
  asks: (html.match(/class="row ask[^"]*"/g) ?? []).length + (html.match(/class="phoneRow ask[^"]*"/g) ?? []).length,
  bids: (html.match(/class="row bid[^"]*"/g) ?? []).length + (html.match(/class="phoneRow bid[^"]*"/g) ?? []).length,
  old: (html.match(/data-old=""/g) ?? []).length,
  wait: (html.match(/ wait"/g) ?? []).length,
  busy: html.match(/aria-busy="(true|false)"/)?.[1],
});

test("fresh — the desk's ladder fills both sides from the levels kept, none quieter, none waiting, not busy", () => {
  assert.deepEqual(count(draw(DeskLadder, view("live"), 10)), { asks: 10, bids: 10, old: 0, wait: 0, busy: "false" });
  assert.deepEqual(count(draw(PhoneLadder, view("live"), 6)), { asks: 6, bids: 6, old: 0, wait: 0, busy: "false" });
});

test("a few seconds old — the same rows, the ones kept past the top quieter, and the ladder busy", () => {
  assert.deepEqual(count(draw(DeskLadder, view("old"), 10)), { asks: 10, bids: 10, old: 9, wait: 0, busy: "true" });
  const html = draw(DeskLadder, view("old"), 10);
  assert.match(html, /class="row ask old" data-old=""/, "an old row carries the quieter class");
  assert.deepEqual(count(draw(PhoneLadder, view("old"), 6)), { asks: 6, bids: 6, old: 5, wait: 0, busy: "true" });
});

test("too old — the side as before: what is known, the rest waiting; busy", () => {
  assert.deepEqual(count(draw(DeskLadder, view("gone"), 10)), { asks: 1, bids: 10, old: 0, wait: 9, busy: "true" });
  assert.deepEqual(count(draw(PhoneLadder, view("gone"), 6)), { asks: 1, bids: 6, old: 0, wait: 5, busy: "true" });
});

test("the socket down — quieter every row, then every row waiting, as before the first book", () => {
  const still = parseBbo({ coin: "BTC", time: 1_000, bbo: [level(76_858, 1), level(76_859, 1)] });
  assert.deepEqual(count(draw(DeskLadder, view("live", true, still), 10)), { asks: 10, bids: 10, old: 0, wait: 0, busy: "false" });
  assert.deepEqual(count(draw(DeskLadder, view("old", true, still), 10)), { asks: 10, bids: 10, old: 20, wait: 0, busy: "true" });
  assert.deepEqual(count(draw(DeskLadder, view("gone", true, still), 10)), { asks: 0, bids: 0, old: 0, wait: 20, busy: "true" });
  assert.deepEqual(count(draw(PhoneLadder, view("gone", true, still), 6)), { asks: 0, bids: 0, old: 0, wait: 12, busy: "true" });
});

test("before the first whole book every row waits; twenty rows a side drawn when the book has them", () => {
  assert.deepEqual(count(draw(DeskLadder, null, 10)), { asks: 0, bids: 0, old: 0, wait: 20, busy: "true" });
  assert.deepEqual(count(draw(DeskLadder, view("live", false, null), 20)), { asks: 20, bids: 20, old: 0, wait: 0, busy: "false" });
});
