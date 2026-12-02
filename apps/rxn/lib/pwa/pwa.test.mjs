import { test } from "node:test";
import assert from "node:assert/strict";

import { APP_ID, BACKGROUND_COLOR, ICONS, START_URL, THEME_COLOR } from "./app.ts";
import { installWay, isAppleMobile, runsInstalled } from "./install.ts";
import {
  alertPrice,
  crossing,
  deviceDecimal,
  levelOf,
  pushPayload,
  firedStatus,
  FUNDING,
  fundingCost,
  fundingNote,
  guardNote,
  liquidationNote,
  marketPath,
  newPriceAlert,
  PRICE_LIMIT,
  priceNote,
  priceReached,
  priceWords,
  QUIET_MS,
  RISK,
  riskWay,
  sanitizePriceAlerts,
} from "./notes.ts";
import { keyBytes } from "./push.ts";

test("the installed app: the terminal at its start, one identity for good, the brand's ink", () => {
  assert.equal(START_URL, "/trade", "the terminal is /trade, since / is the landing");
  assert.equal(APP_ID, "/", "fixed: a later start URL never installs a second RXN");
  assert.equal(THEME_COLOR, "#0B0A14");
  assert.equal(BACKGROUND_COLOR, "#06050C");
  assert.deepEqual(ICONS.map((i) => `${i.purpose}:${i.sizes}`), ["any:192x192", "any:512x512", "maskable:192x192", "maskable:512x512"]);
});

test("an iPhone or iPad, whatever the browser, installs through Share; an iPad that says it is a Mac too", () => {
  assert.equal(isAppleMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1", "iPhone", 5), true);
  assert.equal(isAppleMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0 Mobile/15E148", "iPhone", 5), true);
  assert.equal(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", "MacIntel", 5), true, "iPadOS");
  assert.equal(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", "MacIntel", 0), false, "a Mac");
  assert.equal(isAppleMobile("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130.0 Mobile Safari/537.36", "Linux armv8l", 5), false);
});

test("the row offers the browser's dialog, else Share on Apple's phones, else nothing — and nothing once installed", () => {
  const prompt = { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: "accepted" }) };
  assert.equal(installWay({ installed: false, prompt, apple: false }), "prompt");
  assert.equal(installWay({ installed: false, prompt: null, apple: true }), "share");
  assert.equal(installWay({ installed: false, prompt: null, apple: false }), null);
  assert.equal(installWay({ installed: true, prompt, apple: true }), null);
  const media = (standalone) => ({ matchMedia: (q) => ({ matches: standalone && q.includes("standalone") }), navigator: {} });
  assert.equal(runsInstalled(media(true)), true);
  assert.equal(runsInstalled(media(false)), false);
  assert.equal(runsInstalled({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true, "iOS");
});

test("the four notifications say what happened in one line and open their market", () => {
  const guard = guardNote({ coin: "BTC", side: "long", price: 61240.5, oid: 77 });
  assert.equal(guard.title, "Guard fired · BTC");
  assert.equal(guard.body, "Your long closed near 61,240.5, before liquidation.");
  assert.equal(guard.tag, "guard:77");
  assert.equal(guard.url, "/trade?market=BTC");
  assert.equal(guard.urgent, true);
  assert.equal(guardNote({ coin: "BTC", side: "short", price: null, oid: 1 }).body, "Your short closed, before liquidation.");
  const filled = guardNote({ coin: "RUNE", side: "long", price: null, oid: 700000000123, filled: { size: 31.2 + 40.3, price: 0.611204, pnl: -3.871022 } });
  assert.equal(filled.body, "Your long closed at 0.611204 — 71.5 RUNE, −$3.87, before liquidation.");
  assert.equal(filled.tag, "guard:700000000123", "the same tag as the order's note: said once");

  const liq = liquidationNote({ coin: "xyz:TSLA", side: "short", mark: 412.37, liquidation: 455.1 });
  assert.equal(liq.title, "Liquidation risk · TSLA");
  assert.equal(liq.body, "Your short: mark 412.37, liquidation 455.1.");
  assert.equal(liq.url, "/trade?market=xyz%3ATSLA");
  assert.equal(liq.urgent, true);

  const price = priceNote({ id: "abcd1234", coin: "ETH", op: "above", level: 4000, price: 4001.2 });
  assert.equal(price.title, "ETH above 4,000");
  assert.equal(price.body, "Now 4,001.2.");
  assert.equal(price.tag, "price:abcd1234");
  assert.equal(price.urgent, false);

  const funding = fundingNote({ coin: "SOL", side: "long", rate: 0.00015 });
  assert.equal(funding.title, "Funding against you · SOL");
  assert.equal(funding.body, "Your long pays 0.0150% an hour, 131.4% a year.");
  for (const n of [guard, liq, price, funding]) {
    assert.ok(n.title.length <= 80 && n.body.length <= 240, n.title);
    assert.ok(QUIET_MS[n.kind] > 0);
  }
  assert.equal(marketPath("BTC"), "/trade?market=BTC");
  assert.equal(priceWords(0.000123456789), "0.000123457");
});

test("liquidation risk: the way from the entry to the liquidation, long and short; unknown when anything is missing", () => {
  assert.equal(riskWay({ side: "long", entry: 100, liquidation: 50, mark: 70 }), 0.6);
  assert.equal(riskWay({ side: "long", entry: 100, liquidation: 50, mark: 110 }), 0, "in profit: none of the way");
  assert.equal(riskWay({ side: "short", entry: 100, liquidation: 150, mark: 130 }), 0.6);
  assert.equal(riskWay({ side: "short", entry: 100, liquidation: 150, mark: 90 }), 0);
  assert.equal(riskWay({ side: "long", entry: 100, liquidation: null, mark: 70 }), null, "no liquidation price: nothing to fear");
  assert.equal(riskWay({ side: "long", entry: 100, liquidation: 50, mark: null }), null);
  assert.equal(riskWay({ side: "long", entry: 100, liquidation: 120, mark: 90 }), null, "a liquidation on the wrong side is not read");
  // Before the Guard: it fires at 80 % of the way.
  assert.ok(RISK.warn < 0.8 && RISK.rearm < RISK.warn);
});

test("a level is said once per crossing: again only after it came back under its re-arm line", () => {
  let armed = true;
  const say = [];
  for (const way of [0.2, 0.5, 0.61, 0.7, 0.9, 0.55, 0.5, 0.62, 0.44, 0.65, null, 0.3]) {
    const step = crossing(armed, way, RISK.warn, RISK.rearm);
    armed = step.armed;
    say.push(step.fire);
  }
  assert.deepEqual(say, [false, false, true, false, false, false, false, false, false, true, false, false]);
  // Already past the line when first seen: said (the page opened on a position at risk).
  assert.equal(crossing(true, 0.7, RISK.warn, RISK.rearm).fire, true);
  // Not known: nothing changes.
  assert.deepEqual(crossing(false, null, RISK.warn, RISK.rearm), { fire: false, armed: false });
});

test("funding against a position: a long pays positive funding, a short negative", () => {
  assert.equal(fundingCost("long", 0.0002), 0.0002);
  assert.equal(fundingCost("short", 0.0002), -0.0002);
  assert.equal(fundingCost("short", -0.0002), 0.0002);
  assert.equal(crossing(true, fundingCost("long", 0.0001), FUNDING.high, FUNDING.rearm).fire, true);
  assert.equal(crossing(true, fundingCost("short", 0.0001), FUNDING.high, FUNDING.rearm).fire, false, "a short is paid");
  assert.equal(crossing(true, fundingCost("long", 0.00009), FUNDING.high, FUNDING.rearm).fire, false);
});

test("a price alert: above when set over the price, below when under; reached at the level; none at the price", () => {
  const above = newPriceAlert({ coin: "BTC", level: 70000, price: 65000, now: 1, id: "aaaa1111" });
  assert.equal(above.op, "above");
  assert.equal(priceReached(above, 69999), false);
  assert.equal(priceReached(above, 70000), true);
  const below = newPriceAlert({ coin: "BTC", level: 60000, price: 65000, now: 1, id: "bbbb2222" });
  assert.equal(below.op, "below");
  assert.equal(priceReached(below, 60001), false);
  assert.equal(priceReached(below, 59000), true);
  assert.equal(priceReached(below, null), false);
  assert.equal(newPriceAlert({ coin: "BTC", level: 65000, price: 65000, now: 1, id: "cccc3333" }), null);
  assert.equal(newPriceAlert({ coin: "BTC", level: -1, price: 65000, now: 1, id: "cccc3333" }), null);
  assert.equal(newPriceAlert({ coin: "BTC", level: 1, price: 0, now: 1, id: "cccc3333" }), null);
});

test("price alerts from storage or a request are checked: bad rows go, ids once, at most the limit", () => {
  const good = { id: "abcd1234", coin: "xyz:TSLA", op: "below", level: 300, at: 5 };
  const rows = [good, { ...good }, { ...good, id: "BAD!" }, { ...good, id: "eeee5555", coin: "<script>" }, { ...good, id: "ffff6666", op: "near" }, { ...good, id: "gggg7777", level: Number.NaN }, null, "x"];
  assert.deepEqual(sanitizePriceAlerts(rows), [good]);
  assert.deepEqual(sanitizePriceAlerts("nope"), []);
  const many = Array.from({ length: 40 }, (_, i) => ({ ...good, id: `id${String(i).padStart(4, "0")}` }));
  assert.equal(sanitizePriceAlerts(many).length, PRICE_LIMIT);
});

test("the Guard fired only when Hyperliquid says its order triggered or filled", () => {
  assert.equal(firedStatus({ status: "order", order: { order: {}, status: "triggered", statusTimestamp: 1 } }), true);
  assert.equal(firedStatus({ status: "order", order: { order: {}, status: "filled", statusTimestamp: 1 } }), true);
  for (const word of ["canceled", "reduceOnlyCanceled", "marginCanceled", "open", "rejected"]) {
    assert.equal(firedStatus({ status: "order", order: { status: word } }), false, word);
  }
  assert.equal(firedStatus({ status: "unknownOid" }), false);
  assert.equal(firedStatus(null), false);
});

test("the server's public key becomes the bytes the browser subscribes with", () => {
  const key = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
  const bytes = keyBytes(key);
  assert.equal(bytes.length, 65);
  assert.equal(bytes[0], 4);
  assert.equal(Buffer.from(bytes).toString("base64url"), key);
});

test("a typed level reads as meant: grouping or a decimal comma, the device's language deciding only «1,234»", () => {
  for (const [text, decimal, want] of [
    ["61240.5", ".", 61240.5],
    ["61,240.5", ".", 61240.5],
    ["61.240,5", ",", 61240.5],
    ["61 240,5", ",", 61240.5],
    ["61240,5", ".", 61240.5],
    ["0,45", ".", 0.45],
    ["0,45", ",", 0.45],
    ["1,234", ".", 1234],
    ["1,234", ",", 1.234],
    ["1.234.567", ".", 1234567],
    ["61,240,000", ".", 61240000],
  ]) {
    assert.equal(levelOf(text, decimal), want, `${text} (${decimal})`);
  }
  for (const text of ["", "abc", "1.2.3", "6,12,40", "1,234.567,8", "-5", "0", "1e5"]) assert.equal(levelOf(text, "."), null, text);
  assert.equal(deviceDecimal("uk-UA"), ",");
  assert.equal(deviceDecimal("en-US"), ".");
});

test("a price alert reads one price — the live mid, else the mark — when it is set and when it is watched", () => {
  assert.equal(alertPrice({ mids: { BTC: 100.05 }, ctx: { BTC: { markPx: 100 } } }, "BTC"), 100.05);
  assert.equal(alertPrice({ mids: {}, ctx: { "xyz:TSLA": { markPx: 412 } } }, "xyz:TSLA"), 412);
  assert.equal(alertPrice({ mids: {}, ctx: {} }, "ETH"), null);
  // Set beside the price, it never fires the moment it is added.
  const market = { mids: { BTC: 100.05 }, ctx: { BTC: { markPx: 100 } } };
  const alert = newPriceAlert({ coin: "BTC", level: 100.02, price: alertPrice(market, "BTC"), now: 1, id: "hhhh8888" });
  assert.equal(alert.op, "below");
  assert.equal(priceReached(alert, alertPrice(market, "BTC")), false);
});

test("the server's message carries the note and whether it must stay until seen", () => {
  const payload = JSON.parse(pushPayload(guardNote({ coin: "BTC", side: "long", price: 1, oid: 9 })));
  assert.deepEqual(Object.keys(payload).sort(), ["body", "tag", "title", "urgent", "url"]);
  assert.equal(payload.urgent, true);
  assert.ok(Buffer.byteLength(pushPayload(fundingNote({ coin: "SOL", side: "long", rate: 0.0002 }))) < 3000);
});

test("funding against a position is the engine's line: the tab and the Telegram Monitor say it at the same numbers", async () => {
  const engine = await import("../../engine/alerts-monitor.ts");
  assert.deepEqual({ ...FUNDING }, { ...engine.FUNDING });
  assert.equal(fundingCost, engine.fundingCost);
  assert.equal(crossing, engine.crossing);
});
