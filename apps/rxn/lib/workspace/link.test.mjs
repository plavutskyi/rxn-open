import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ACCOUNT_WINDOWS, LINK_COLORS, WINDOW_TYPES } from "./contract.ts";
import { DESK_COLORS, LINK_HEX } from "./colors.ts";
import { addWindow, apply, emptyWorkspace, normalize, openPair, openTicker, parseWorkspace, popOut, serialize, setInstrument, setLink, setLockKind, windowsOfPage } from "./model.ts";

/**
 * One contract and one link for every window of the desk: each type registered once and opened, linked, moved and kept
 * the same way; a coin picked in any window moves its colour; a ticker typed opens the coin's perp and spot books and
 * charts; the colours of the link groups never meet the desk's colours of meaning.
 */

const perp = (coin, dex) => (dex ? { coin, kind: "perp", dex } : { coin, kind: "perp" });
const spot = (coin) => ({ coin, kind: "spot" });
const here = (ws) => ({ page: ws.active, near: null, side: "right" });

test("every window type has one line in the registry, and every component takes the window contract", () => {
  const registry = readFileSync(new URL("./registry.ts", import.meta.url), "utf8");
  const lazy = readFileSync(new URL("../../components/workspace/windows/lazy.ts", import.meta.url), "utf8");
  for (const type of WINDOW_TYPES) assert.equal(registry.match(new RegExp(`\\{ id: '${type}',`, "g"))?.length, 1, type);
  assert.ok(WINDOW_TYPES.includes("dom") && !WINDOW_TYPES.includes("book"), "the order book's type is `dom`");
  assert.ok(WINDOW_TYPES.includes("screener") && WINDOW_TYPES.includes("alerts"));
  assert.doesNotMatch(registry + lazy, /Soon/, "no window stands as a placeholder");
  for (const [file, name] of [["prodom/ProDom.tsx", "ProDom"], ["tape/TapeWindow.tsx", "TapeWindow"], ["clusters/ClustersWindow.tsx", "ClustersWindow"], ["quotes/Quotes.tsx", "Quotes"], ["deskscreener/DeskScreener.tsx", "DeskScreener"], ["deskalerts/DeskAlerts.tsx", "DeskAlerts"]]) {
    const source = readFileSync(new URL(`../../components/${file}`, import.meta.url), "utf8");
    assert.match(source, /import type \{ WindowProps \} from '@\/lib\/workspace\/contract'|type WindowProps|WindowProps\b/, `${name} takes the contract`);
    assert.match(lazy, new RegExp(`m\\.${name}\\)`), `${name} is the registry's component`);
  }
});

test("every type opens, links, follows its colour and is kept the same way", () => {
  let ws = emptyWorkspace();
  const ids = {};
  for (const type of WINDOW_TYPES) {
    const account = ACCOUNT_WINDOWS.includes(type);
    let id;
    [ws, id] = addWindow(ws, type, perp("BTC"), account ? null : "violet", here(ws));
    ws = normalize(ws);
    assert.ok(id, type);
    ids[type] = id;
    assert.equal(ws.windows[id].lockKind, true, `${type}: its kind is kept by default`);
  }
  /* A coin picked in any window of the colour — the quotes, the screener, the alerts, a book — moves them all. */
  for (const from of ["quotes", "screener", "alerts", "dom", "tape", "clusters", "chart"]) {
    const coin = `C${from.length}${from[0].toUpperCase()}`;
    ws = apply(ws, { t: "instrument", id: ids[from], instrument: perp(coin) });
    for (const type of WINDOW_TYPES) {
      if (ACCOUNT_WINDOWS.includes(type)) assert.equal(ws.windows[ids[type]].instrument.coin, "BTC", `${type} holds no colour`);
      else assert.equal(ws.windows[ids[type]].instrument.coin, coin, `${from} → ${type}`);
    }
  }
  const back = parseWorkspace(JSON.parse(serialize(ws)));
  assert.deepEqual(back, ws, "kept and read back: every type, its colour and its lock");
});

test("one market name for every window: the asset's own, a kind and a HIP-3 dex — never the venue's «@142»", () => {
  let ws = emptyWorkspace();
  let book;
  [ws, book] = addWindow(ws, "dom", perp("BTC"), "orange", here(ws));
  let tape;
  [ws, tape] = addWindow(ws, "tape", spot("BTC"), "orange", { page: ws.active, near: book, side: "right" });
  ws = normalize(ws);
  assert.deepEqual(ws.windows[tape].instrument, spot("BTC"), "the tape of BTC's spot holds «BTC», kind spot");
  assert.equal(apply(ws, { t: "instrument", id: book, instrument: { coin: "@142", kind: "spot" } }), ws, "a venue's name is no market a window holds");
  ws = apply(ws, { t: "instrument", id: book, instrument: perp("TSLA", "xyz") });
  assert.deepEqual(ws.windows[book].instrument, perp("TSLA", "xyz"));
  assert.deepEqual(ws.windows[tape].instrument, spot("TSLA"), "the spot window keeps its kind, without a dex");
});

test("the kind lock: on by default a spot book stays spot; off, the window takes the market as picked", () => {
  let ws = emptyWorkspace();
  let perpBook;
  let spotBook;
  [ws, perpBook] = addWindow(ws, "dom", perp("BTC"), "orange", here(ws));
  [ws, spotBook] = addWindow(ws, "dom", spot("BTC"), "orange", { page: ws.active, near: perpBook, side: "right" });
  ws = normalize(ws);
  ws = setInstrument(ws, perpBook, perp("ETH"));
  assert.deepEqual(ws.windows[spotBook].instrument, spot("ETH"), "locked: the coin, its own kind");
  ws = setLockKind(ws, spotBook, false);
  ws = setInstrument(ws, perpBook, perp("SOL"));
  assert.deepEqual(ws.windows[spotBook].instrument, perp("SOL"), "unlocked: the market as picked");
  ws = apply(ws, { t: "lockKind", id: spotBook, lock: true });
  assert.equal(ws.windows[spotBook].lockKind, true);
  /* An old layout without the lock reads as locked. */
  const raw = JSON.parse(serialize(ws));
  delete raw.windows[spotBook].lockKind;
  assert.equal(parseWorkspace(raw).windows[spotBook].lockKind, true);
});

test("ticker typed → the books and charts of the coin's perp and spot open, in the colour of the window in front", () => {
  let ws = emptyWorkspace();
  let quotes;
  [ws, quotes] = addWindow(ws, "quotes", perp("BTC"), "blue", here(ws));
  ws = normalize(ws);
  const [next, opened] = openTicker(ws, { instrument: perp("ETH"), spot: true, from: quotes, page: ws.active });
  ws = normalize(next);
  const made = opened.map((id) => ws.windows[id]);
  assert.deepEqual(
    made.map((w) => `${w.type} ${w.instrument.kind} ${w.instrument.coin}`).sort(),
    ["chart perp ETH", "chart spot ETH", "dom perp ETH", "dom spot ETH"],
  );
  assert.ok(made.every((w) => w.link === "blue"), "all in the group's colour");
  assert.equal(ws.windows[quotes].instrument.coin, "ETH", "the window in front moved with them");
  assert.ok(opened.every((id) => windowsOfPage(ws.pages[0]).includes(id)), "on the page in front");
  /* Typed again: nothing is missing, nothing opens twice; the group moves. */
  const [again, more] = openTicker(ws, { instrument: perp("SOL"), spot: true, from: quotes, page: ws.active });
  assert.deepEqual(more, []);
  assert.ok(Object.values(normalize(again).windows).every((w) => w.instrument.coin === "SOL"));
});

test("ticker of a coin with no spot opens its perp alone; of a spot-only token its spot alone; a HIP-3 perp never a spot", () => {
  const start = () => {
    let ws = emptyWorkspace();
    let chart;
    [ws, chart] = addWindow(ws, "chart", perp("BTC"), "pink", here(ws));
    return [normalize(ws), chart];
  };
  let [ws, chart] = start();
  let [next, opened] = openTicker(ws, { instrument: perp("WIF"), spot: false, from: chart, page: ws.active });
  assert.deepEqual(opened.map((id) => `${next.windows[id].type} ${next.windows[id].instrument.kind}`), ["dom perp"], "the perp's chart stood already");
  [ws, chart] = start();
  [next, opened] = openTicker(ws, { instrument: perp("PURR"), perp: false, spot: true, from: chart, page: ws.active });
  assert.deepEqual(opened.map((id) => `${next.windows[id].type} ${next.windows[id].instrument.kind}`).sort(), ["chart spot", "dom spot"]);
  [ws, chart] = start();
  [next, opened] = openTicker(ws, { instrument: perp("TSLA", "xyz"), spot: true, from: chart, page: ws.active });
  assert.ok(opened.every((id) => next.windows[id].instrument.kind === "perp" && next.windows[id].instrument.dex === "xyz"));
});

test("ticker from a window with no colour takes a free colour; the windows out on another monitor count as standing", () => {
  let ws = emptyWorkspace();
  let book;
  [ws, book] = addWindow(ws, "dom", perp("BTC"), null, here(ws));
  ws = normalize(ws);
  let [next, opened] = openTicker(ws, { instrument: perp("ETH"), spot: true, from: book, page: ws.active });
  next = normalize(next);
  const color = next.windows[book].link;
  assert.ok(LINK_COLORS.includes(color), "the window in front joined a free colour");
  assert.ok(opened.every((id) => next.windows[id].link === color));
  /* The spot book out on another monitor: a ticker there opens no second one. */
  const spotBook = opened.find((id) => next.windows[id].type === "dom" && next.windows[id].instrument.kind === "spot");
  [next] = popOut(next, next.active, [spotBook], spotBook);
  const [after, more] = openTicker(normalize(next), { instrument: perp("SOL"), spot: true, from: book, page: next.active });
  assert.ok(!more.some((id) => after.windows[id].type === "dom" && after.windows[id].instrument.kind === "spot"));
});

test("the model's ticker action is what the desk dispatches; the quotes' double click opens a pair in a free colour", () => {
  let ws = emptyWorkspace();
  let quotes;
  [ws, quotes] = addWindow(ws, "quotes", perp("BTC"), "orange", here(ws));
  ws = normalize(ws);
  const after = apply(ws, { t: "ticker", instrument: perp("ETH"), perp: true, spot: true, from: quotes, page: ws.active });
  assert.equal(Object.values(after.windows).filter((w) => w.type === "dom").length, 2);
  assert.equal(apply(ws, { t: "ticker", instrument: { coin: "../x", kind: "perp" }, spot: true, from: quotes, page: ws.active }), ws, "a broken coin changes nothing");
  const [paired, ids] = openPair(after, spot("ETH"), after.active);
  const made = ids.map((id) => paired.windows[id]);
  assert.deepEqual(made.map((w) => w.type), ["chart", "dom"]);
  assert.ok(made.every((w) => w.link && w.link !== "orange" && w.instrument.kind === "spot"), "a colour of their own");
});

test("one language of colour: the link groups never take a colour the windows give a meaning", () => {
  const meanings = Object.values(DESK_COLORS).map((c) => c.toLowerCase());
  assert.equal(new Set(meanings).size, meanings.length, "buy, sale, position, orders and a large order: five colours");
  for (const c of LINK_COLORS) assert.ok(!meanings.includes(LINK_HEX[c].toLowerCase()), c);
  assert.deepEqual([...LINK_COLORS], Object.keys(LINK_HEX), "one set of link colours");
  const css = readFileSync(new URL("../../components/workspace/workspace.module.css", import.meta.url), "utf8");
  for (const c of LINK_COLORS) assert.match(css, new RegExp(`--link-${c}: ${LINK_HEX[c]};`, "i"), `the stylesheet's ${c}`);
  for (const [k, v] of Object.entries(DESK_COLORS)) assert.match(css, new RegExp(`--desk-${k}: ${v};`, "i"), `the stylesheet's ${k}`);
  /* One link: a window joining a colour takes it the same way whatever its type. */
  let ws = emptyWorkspace();
  let a;
  let b;
  [ws, a] = addWindow(ws, "screener", perp("BTC"), "steel", here(ws));
  [ws, b] = addWindow(ws, "clusters", perp("ETH"), null, here(ws));
  ws = setLink(normalize(ws), b, "steel");
  assert.equal(ws.windows[b].instrument.coin, "BTC");
  assert.equal(ws.windows[a].link, "steel");
});
