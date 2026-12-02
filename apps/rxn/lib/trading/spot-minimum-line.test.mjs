/**
 * The spot ticket's line for dollars at or over Hyperliquid's $10 minimum that still fall under it: the real
 * cause — the lot, a market order's room, or one lot worth more than typed — and the least that goes through, as the
 * page writes it in English from the engine's own figures.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { quoteSpot } from "../../engine/spot-order.ts";
import { centDown, spotMinimumLine } from "../../components/trading/spot-pro/minimum-line.ts";
import { LOCALES } from "../../i18n/config.ts";
import { messagesOf } from "../../i18n/messages/index.ts";
import { coinDigits } from "../spot/digits.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/* The ticket's line as the page writes it, in English: `spotMinimumLine` in the words of `spot.ticket`. */
const usd = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const say = (key, slots) => Object.entries(slots).reduce((line, [k, v]) => line.replaceAll(`{${k}}`, v), messagesOf("en").spot.ticket[key]);
const lineFor = (input) => {
  const quote = quoteSpot(input);
  assert.equal(quote.problem, "BELOW_MINIMUM");
  const sz = input.pair.szDecimals;
  const coins = (v) => new Intl.NumberFormat("en-US", coinDigits(v, sz)).format(v);
  const line = spotMinimumLine(input, quote, { name: input.pair.base, usd, coins });
  return line ? say(line.key, line.slots) : null;
};
const ladder = (mid, step) => ({
  bids: [1, 2, 3].map((n) => ({ price: mid - step * n, size: 1e6 })),
  asks: [1, 2, 3].map((n) => ({ price: mid + step * n, size: 1e6 })),
});
const order = (pair, mid, step, typed, side = "buy", type = "market", price = null) => ({
  request: { side, type, tif: type === "limit" ? "Gtc" : "Ioc", amount: { usd: typed }, price },
  pair,
  mid,
  book: ladder(mid, step),
  balances: { base: 1_000, quote: 1_000 },
  builderRides: true,
});
const pair = (base, szDecimals) => ({ asset: 10_000, coin: "@0", base, quote: "USDC", szDecimals });

test("dollars at or over the minimum that fall under it — the line names the real cause and the least that goes through", () => {
  /* $11 of HYPE at $162.80 on a lot of 0.01: the lot cut it to 0.06 — worth $9.76 at the expected price, cut to the cent. */
  assert.equal(lineFor(order(pair("HYPE", 2), 162.8, 0.01, 11)), "Rounded down to the lot: 0.06 HYPE for $9.76. The least here is $11.46");
  /* $10 of a $1 coin on a lot of 0.01: the lot takes a cent at most — the market order's room is why, not the lot. */
  assert.equal(lineFor(order(pair("ONE", 2), 1, 0.0001, 10)), "A market order keeps room for the price to move: the least here is $10.01");
  /* UBTC: one lot is about a dollar, so a market buy starts near $10.73, not at $10. */
  assert.equal(lineFor(order(pair("UBTC", 5), 106_700, 1, 10)), "Rounded down to the lot: 0.00009 UBTC for $9.60. The least here is $10.73");
});

test("a market sale in dollars that nothing was cut from is short by the room — never «rounded down to the lot» at $10.00", () => {
  /* HYPE sold for $10 at $40: 0.25 is $10.00 at the walk and $9.95 at the price named. */
  assert.equal(lineFor(order(pair("HYPE", 2), 40, 0.001, 10, "sell")), "A market order keeps room for the price to move: the least here is $10.40");
  /* A $100 bid on a lot of 0.01: the walk sells exactly 0.10 — the next lot, $11.00, is the least. */
  const flat = { ...order(pair("X", 2), 100, 0.1, 10, "sell"), mid: null, book: { bids: [{ price: 100, size: 1e6 }], asks: [{ price: 100.1, size: 1e6 }] } };
  assert.equal(lineFor(flat), "A market order keeps room for the price to move: the least here is $11.00");
});

test("a lot worth more than $10 names the lot and its price, not «Orders start at $10.00»", () => {
  assert.equal(lineFor(order(pair("C", 0), 25, 0.01, 10)), "One lot of C is 1 C: the least here is $25.14");
  assert.equal(lineFor(order(pair("C", 0), 25, 0.01, 10, "buy", "limit", 25)), "One lot of C is 1 C: the least here is $25.00");
  assert.equal(lineFor(order(pair("C", 0), 25, 0.01, 10, "sell")), "One lot of C is 1 C: the least here is $24.99");
});

test("what the lot leaves is cut down to the cent — $9.997 reads $9.99 next to the refusal, never $10.00", () => {
  /* A limit at $99.97 on a lot of 0.1 for $10.05: 0.1 is $9.997. */
  assert.equal(lineFor(order(pair("Y", 1), 99.97, 0.01, 10.05, "buy", "limit", 99.97)), "Rounded down to the lot: 0.1 Y for $9.99. The least here is $20.00");
  assert.equal(centDown(9.997), 9.99);
  assert.equal(centDown(9.77), 9.77);
  /* Under $10, or in coins: the ticket's plain problem says it. */
  assert.equal(lineFor(order(pair("HYPE", 2), 162.8, 0.01, 9)), null);
  const coinsTyped = { ...order(pair("C", 0), 25, 0.01, 10), request: { side: "buy", type: "market", tif: "Ioc", amount: { coins: 0.4 }, price: null } };
  assert.equal(spotMinimumLine(coinsTyped, quoteSpot(coinsTyped), { name: "C", usd, coins: String }), null);

  assert.match(read("components/trading/spot-pro/TicketForm.tsx"), /const line = spotMinimumLine\(quoteInput, quote, \{ name: pair\.name, usd, coins \}\);/);
  for (const locale of LOCALES) {
    const { belowLot, belowRoom, belowOneLot } = messagesOf(locale).spot.ticket;
    for (const slot of ["{size}", "{name}", "{value}", "{usd}"]) assert.ok(belowLot.includes(slot), `${locale}: belowLot ${slot}`);
    assert.ok(typeof belowRoom === "string" && belowRoom.includes("{usd}"), `${locale}: belowRoom`);
    for (const slot of ["{size}", "{name}", "{usd}"]) assert.ok(belowOneLot.includes(slot), `${locale}: belowOneLot ${slot}`);
  }
});
