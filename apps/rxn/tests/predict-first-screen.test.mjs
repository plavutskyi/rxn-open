// The first screen of Predictions on a slow first load — a side waits for its book's first answer, not for a
// clock: until the book answers it keeps its own colours with a light passing over it — never a grey bar, never «No one is
// selling» or «No price yet»; once it answers with no one selling, it says so at once. A Fast card's price now is the live
// middle until its line is read; its line not read yet is a shimmer for a while, never words, and never a shimmer that
// stays; the words under a side wrap to a second line, by whole words, never cut.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const win = { name: "", localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: "https://rxn.gg/trade", pathname: "/trade", search: "", hostname: "rxn.gg" } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError("no network in this test");
};

await import("./page-modules.mjs");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { I18nProvider } = await import("../i18n/client.tsx");
const { messagesOf } = await import("../i18n/messages/index.ts");
const { READ_WAIT_MS, PRICE_WAIT_MS, readOf, SideButton, sidesOf } = await import("../components/predictions/parts.tsx");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const draw = (el, locale = "uk") => renderToStaticMarkup(createElement(I18nProvider, { locale, messages: messagesOf(locale) }, el));
const market = { yes: { coin: "#91010" }, no: { coin: "#91011" } };
const side = (over) => draw(createElement(SideButton, { name: "Вище", price: null, state: "none", tone: "yes", onPick: () => {}, ...over }));

test("a book has answered once its top is in the store, priced or not — either side", () => {
  assert.equal(readOf({}, market), false, "nothing yet: still reading");
  assert.equal(readOf({ "#91010": { bid: null, ask: null, at: 1 } }, market), true, "answered, empty: read");
  assert.equal(readOf({ "#91011": { bid: 0.4, ask: 0.41, at: 1 } }, market), true, "the other side's book counts");
  assert.ok(READ_WAIT_MS >= 10_000 && READ_WAIT_MS > PRICE_WAIT_MS, "a first load gets seconds, not a blink");
});

test("a side whose book has not answered waits in its own colours; one whose book answered with no one selling says so at once", () => {
  const waiting = side({ read: false });
  assert.match(waiting, /sideLoading/, "the button's own light where the price will be");
  assert.match(waiting, /aria-busy="true"/, "busy, for a screen reader");
  assert.doesNotMatch(waiting, /skeleton/, "never a grey bar on the button");
  assert.doesNotMatch(waiting, /Немає заявок/, "never «No offers» before the book answers");
  const empty = side({ read: true });
  assert.doesNotMatch(empty, /sideLoading|aria-busy/, "no waiting once the book answered");
  assert.match(empty, /Немає заявок/, "no one sells it: said at once, as no offers");
  assert.match(side({ read: true, price: 0.534, state: sidesOf({ yes: 0.534, no: 0.475 }).yes }), /53\.4¢/, "priced: its price");
});

test("a Fast card: its price now from the live middle until its line is read; its line a shimmer, never words; the words under a side wrap", () => {
  const fast = read("components/predictions/Fast.tsx");
  assert.match(fast, /export function usePerpNow\(coin: string, points: readonly PerpPoint\[\]\): number \| null \{\n  const mid = useMarket\(\(st\) => st\.mids\[coin\] \?\? null\);/, "the terminal's own live middle, at once");
  for (const file of ["components/predictions/Fast.tsx", "components/predictions/FastRail.tsx"]) {
    const code = read(file);
    assert.match(code, /const price = usePerpNow\(strip\.coin, points\);/, file);
    assert.doesNotMatch(code, /: '—'\}<\/dd>/, `${file}: no bare dash for a figure not read`);
  }
  const rail = read("components/predictions/FastRail.tsx");
  assert.match(rail, /const waiting = useWaiting\(price, read\);/, "the card's sides wait for their book, not a clock");
  assert.doesNotMatch(rail, /s\.skeleton\} \$\{s\.sideWait|sideWait/, "no grey bar on a card's side");
  const line = read("components/predictions/chart/PerpLine.tsx");
  assert.doesNotMatch(line, /fillText\(t\('fast\.reading'\)/, "no words drawn in place of the line");
  assert.match(line, /\{waiting && !late && <i className=\{s\.plotWait\} aria-hidden="true" \/>\}/, "a shimmer while the minutes are read");
  assert.match(line, /setTimeout\(\(\) => setLate\(true\), LINE_WAIT_MS\)/, "…and not for ever: past the wait, the level alone");
  const css = read("components/predictions/predictions.module.css");
  const under = css.slice(css.indexOf(".cardSideUnder {"), css.indexOf("}", css.indexOf(".cardSideUnder {")));
  assert.match(under, /-webkit-line-clamp: 2;/, "two lines at most");
  assert.doesNotMatch(under, /text-overflow: ellipsis|white-space: nowrap/, "never cut with «…»");
  assert.match(under, /overflow-wrap: break-word;/, "by whole words");
});

test("a card whose every row's book answered with no one selling: no column of empty sides, «No price yet» said once", () => {
  const tile = read("components/predictions/Tile.tsx");
  assert.match(tile, /const silent = ranked\.length > 1 && ranked\.every\(\(r\) => readOf\(state\.tops, r\.market\) && unpriced\(asksOf\(state\.tops, r\.market\)\)\);/);
  assert.match(tile, /\{!look && !silent && \(/);
  assert.match(tile, /const waiting = useWaiting\(empty \? null : 1, coins\.every\(\(c\) => state\.tops\[c\] !== undefined\)\);/, "the card's books all answered before «No price yet»");
});
