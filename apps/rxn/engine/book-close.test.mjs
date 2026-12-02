import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { BOOK_CLOSE_BAND_BPS, BOOK_TAG, bookAlready, bookCleared, bookCloseId, bookCloseLine, bookCloseNone, bookCloseOf, bookClosePlan, bookClosePrice, bookCloseOrder, bookCloseSplit, bookRetries, heldMark, inBookBand, isBookCloid, isMarketClose, oracleRefused } from "./book-close.ts";
import { REDUCE_ONLY } from "./reduce-only.ts";
import { closeOutcome } from "./pilot.ts";
import { closeOrder } from "./scalp.ts";
import { IntentEngine, intentAction, readAnswer } from "./intent.ts";
import { MARKET_CLOSE_SLIPPAGE } from "./market.ts";

/*
 * A close Hyperliquid refused at the market for its oracle, sent again on the book — on the answers testnet gave
 * on 14.11.2026 with the book 2.6 % under the oracle (`fixtures/oracle-far-2026-11-14.json`).
 */

const REC = JSON.parse(readFileSync(new URL("./fixtures/oracle-far-2026-11-14.json", import.meta.url), "utf8"));
const BTC = { asset: REC.asset, coin: "BTC", szDecimals: REC.szDecimals };
const top = { bid: Number(REC.l2Book.levels[0][0].px), ask: Number(REC.l2Book.levels[1][0].px) };
const MARK = Number(REC.ctx.markPx);

test("oracleRefused: Hyperliquid's words for a fill too far from its oracle, and nothing else", () => {
  assert.equal(oracleRefused(REC.iocRefused.response.data.statuses[0].error), true);
  assert.equal(oracleRefused("Order price cannot be more than 95% away from the reference price"), true);
  for (const other of ["Order could not immediately match against any resting orders. asset=3", "Insufficient margin to place order.", "Reduce only order would increase position. asset=3", "", null, undefined]) assert.equal(oracleRefused(other), false);
});

test("bookClosePrice: a sale one step under the best ask, a purchase one step over the best bid — as the testnet close that went", () => {
  /* The log: ask 65575 → sell 65574, which rested and filled. */
  assert.equal(bookClosePrice(false, top, 5), "65574");
  assert.equal(bookClosePrice(true, top, 5), "65505");
  /* A spread of one step: at the best price itself, never through the other side. */
  assert.equal(bookClosePrice(false, { bid: 100, ask: 100.01 }, 2), "100.01");
  assert.equal(bookClosePrice(true, { bid: 100, ask: 100.01 }, 2), "100");
  /* No book, one side, or a crossed one — no price. */
  assert.equal(bookClosePrice(false, { bid: null, ask: 65575 }, 5), null);
  assert.equal(bookClosePrice(false, { bid: 65600, ask: 65575 }, 5), null);
});

test("bookCloseOrder: the same close, reduce-only, good till cancelled, on its own side — never one that opens", () => {
  const refused = closeOrder(BTC, REC.held, Number(REC.ctx.midPx), MARKET_CLOSE_SLIPPAGE);
  assert.equal(isMarketClose(refused), true);
  const order = bookCloseOrder(refused, top, MARK);
  assert.deepEqual(order, { ...refused, price: "65574", kind: { limit: { tif: "Gtc" } } });
  assert.equal(order.reduceOnly, true);
  assert.equal(order.size, "0.00124");
  /* The wire Hyperliquid reads: `r: true`, a limit that rests. */
  const wire = intentAction({ id: bookCloseId(() => new Uint8Array(7)), spec: { kind: "place", orders: [order], grouping: "na", builder: null } }).orders[0];
  assert.equal(wire.r, true);
  assert.deepEqual(wire.t, { limit: { tif: "Gtc" } });
  assert.equal(bookCloseOrder(refused, { bid: null, ask: null }, MARK), null);
});

test("bookRetries: only a close at the market refused for the oracle — not a trigger, not an order that opens, not another refusal", () => {
  const legs = readAnswer(REC.iocRefused).legs;
  const close = closeOrder(BTC, REC.held, 65540.5, MARKET_CLOSE_SLIPPAGE);
  assert.deepEqual(bookRetries([close], legs), [close]);
  assert.deepEqual(bookRetries([{ ...close, reduceOnly: false }], legs), []);
  assert.deepEqual(bookRetries([{ ...close, kind: { trigger: { isMarket: true, triggerPx: "65000", tpsl: "sl" } } }], legs), []);
  assert.deepEqual(bookRetries([{ ...close, kind: { limit: { tif: "Gtc" } } }], legs), []);
  assert.deepEqual(bookRetries([close], [{ kind: "error", detail: "Order could not immediately match against any resting orders. asset=3" }]), []);
  /* Two closes in one action (Panic): only the refused one. */
  const eth = { ...close, asset: 4, coin: "ETH" };
  assert.deepEqual(bookRetries([close, eth], [{ kind: "filled", oid: 1, cloid: null, size: 0.00124, averagePrice: 65500 }, legs[0]]), [eth]);
});

test("bookCloseId: its own tag, the engine's operation id shape", () => {
  const id = bookCloseId(() => new Uint8Array([1, 2, 3, 4, 5, 6, 7]));
  assert.equal(id, `0x${BOOK_TAG}0102030405060700`);
  assert.equal(isBookCloid(id), true);
  assert.equal(isBookCloid(id.toUpperCase().replace("0X", "0x")), true);
  assert.equal(isBookCloid("0x72786e6578697473aaaaaaaaaaaaaa00"), false);
  assert.equal(isBookCloid(null), false);
});

test("bookCloseOf: resting, filled whole, refused, no answer", () => {
  const order = bookCloseOrder(closeOrder(BTC, REC.held, 65540.5, MARKET_CLOSE_SLIPPAGE), top, MARK);
  assert.equal(bookCloseOf(order, readAnswer(REC.bookResting).legs[0], true).state, "resting");
  assert.equal(bookCloseOf(order, { kind: "filled", oid: 1, cloid: null, size: 0.00124, averagePrice: 65574 }, true).state, "filled");
  assert.equal(bookCloseOf(order, { kind: "filled", oid: 1, cloid: null, size: 0.0005, averagePrice: 65574 }, true).state, "resting");
  assert.deepEqual(bookCloseOf(order, { kind: "error", detail: "Price too far from oracle asset=3" }, true), { coin: "BTC", size: "0.00124", price: "65574", filled: 0, state: "refused", detail: "Price too far from oracle asset=3" });
  assert.equal(bookCloseOf(order, undefined, false).state, "unknown");
});

test("the engine runs the close on the book as a way out: through «Panic»'s halt, signed once, its answer read as testnet gave it", async () => {
  const posted = [];
  const answers = [REC.iocRefused, REC.bookResting];
  const io = { user: "0x0000000000000000000000000000000000000001", now: () => 1_763_100_000_000, async sign() { return { nonce: posted.length + 1, signature: { r: "0x1", s: "0x2", v: 27 } }; }, async post(body) { posted.push(body.action); return answers.shift(); }, async info() { return null; } };
  const engine = new IntentEngine(io);
  engine.halted = true;
  const close = closeOrder(BTC, REC.held, 65540.5, MARKET_CLOSE_SLIPPAGE);
  const first = await engine.run({ kind: "place", orders: [close], grouping: "na", builder: null }, {});
  assert.equal(first.state, "rejected");
  const again = bookRetries([close], first.legs).map((o) => bookCloseOrder(o, top, MARK));
  const second = await engine.run({ kind: "place", orders: again, grouping: "na", builder: null }, {}, undefined, bookCloseId());
  assert.equal(second.state, "confirmed");
  assert.equal(second.legs[0].kind, "resting");
  assert.deepEqual(posted.map((a) => a.orders[0].t), [{ limit: { tif: "Ioc" } }, { limit: { tif: "Gtc" } }]);
  assert.ok(posted.every((a) => a.orders[0].r === true));
});

test("closeOutcome (Stop all and close) reads the oracle refusal through the same words", () => {
  assert.equal(closeOutcome({ asked: 0.00124, lot: 0.00001, said: readAnswer(REC.iocRefused) }), "ORACLE");
});

/* ------------------------------------------------------------------ one fallback, the band, a part filled */

const REFUSED = closeOrder(BTC, REC.held, Number(REC.ctx.midPx), MARKET_CLOSE_SLIPPAGE);
const resting = (over) => ({ oid: 7, cloid: bookCloseId(() => new Uint8Array(7).fill(9)), side: "sell", size: 0.00124, reduceOnly: true, trigger: false, ...over });

test("the band is one number: the watch's (MCP) and every fallback of the page's, 1 % of the mark", () => {
  assert.equal(BOOK_CLOSE_BAND_BPS, 100);
  assert.equal(REDUCE_ONLY.closeRestBandBps, BOOK_CLOSE_BAND_BPS);
  assert.equal(inBookBand(101, 100), true);
  assert.equal(inBookBand(99, 100), true);
  assert.equal(inBookBand(101.01, 100), false);
  assert.equal(inBookBand(98.99, 100), false);
  assert.equal(inBookBand(100, null), false, "an unread mark holds nothing to the band");
});

test("bookClosePlan: a book further than the band from the mark — nothing to send, and where it stood", () => {
  /* The testnet book (65 504 / 65 575) against a mark 2 % above it: the sale would rest 2 % under the mark. */
  const far = bookClosePlan({ refused: REFUSED, top, mark: 66_950, held: REC.held, resting: [] });
  assert.deepEqual(far, { kind: "none", why: "band", price: "65574", mark: 66_950 });
  assert.equal(bookCloseOrder(REFUSED, top, 66_950), null, "the order is never drawn up outside the band");
  assert.deepEqual(bookClosePlan({ refused: REFUSED, top, mark: null }), { kind: "none", why: "unread", price: "65574", mark: null });
  assert.deepEqual(bookClosePlan({ refused: REFUSED, top: null, mark: MARK }), { kind: "none", why: "unread", price: null, mark: MARK });
  assert.equal(bookCloseNone(REFUSED, far).state, "band");
  /* As testnet stood on 14.11 — the mark 65 615, the book's own price 65 574: 0.06 % off, inside. */
  assert.equal(bookClosePlan({ refused: REFUSED, top, mark: MARK, held: REC.held }).kind, "order");
});

test("bookClosePlan: a close sent again replaces the fallback it left before — one on a position, never larger than it", () => {
  const before = resting();
  const theirs = resting({ oid: 8, cloid: "0x1234567890abcdef1234567890abcdef" });
  const stop = resting({ oid: 9, trigger: true });
  const buy = resting({ oid: 10, side: "buy" });
  const plan = bookClosePlan({ refused: REFUSED, top, mark: MARK, held: REC.held, resting: [before, theirs, stop, buy] });
  assert.equal(plan.kind, "order");
  assert.deepEqual(plan.replaces, [before], "only its own fallback on the closing side comes off — never the person's limit, a stop, the other side");
  assert.equal(plan.order.size, "0.00124");
  /* Part of the position went meanwhile (the fallback before filled in part): the new one is cut to what is held. */
  const less = bookClosePlan({ refused: REFUSED, top, mark: MARK, held: 0.0005, resting: [before] });
  assert.equal(less.order.size, "0.0005");
  assert.ok(Number(less.order.size) <= 0.0005);
  /* A short's close buys: its held is negative. */
  const short = bookClosePlan({ refused: { ...REFUSED, isBuy: true }, top, mark: MARK, held: -0.001, resting: [buy] });
  assert.equal(short.order.size, "0.001");
  assert.deepEqual(short.replaces, [buy]);
  /* Nothing held on that side: nothing goes. */
  assert.deepEqual(bookClosePlan({ refused: REFUSED, top, mark: MARK, held: 0 }), { kind: "none", why: "held", price: "65574", mark: MARK });
  assert.deepEqual(bookClosePlan({ refused: REFUSED, top, mark: MARK, held: -0.001 }).kind, "none");
  /* A caller's own kind of id (a copy's, a grid's): its own predicate. */
  const copy = resting({ cloid: "0x72786e61c0aaaaaaaaaaaaaaaaaaaa00" });
  assert.deepEqual(bookClosePlan({ refused: REFUSED, top, mark: MARK, held: REC.held, resting: [copy, before], own: (c) => c?.startsWith("0x72786e61c0") === true }).replaces, [copy]);
});

test("a smaller close after a larger one keeps the larger on the book — never more than held — and says both sizes; long and short", () => {
  /* A long of 0.00124: Close 100 % left 0.00124 on the book; now Close 25 % (0.00031) is refused too. */
  const whole = resting({ size: 0.00124 });
  const quarter = { ...REFUSED, size: "0.00031" };
  const plan = bookClosePlan({ refused: quarter, top, mark: MARK, held: REC.held, resting: [whole] });
  assert.equal(plan.order.size, "0.00124", "the whole stays: a quarter never cuts it short");
  assert.equal(plan.kept, "0.00124");
  assert.deepEqual(plan.replaces, [whole]);
  /* Never more than the position held now: part of it went meanwhile. */
  const less = bookClosePlan({ refused: quarter, top, mark: MARK, held: 0.0008, resting: [whole] });
  assert.equal(less.order.size, "0.0008");
  assert.equal(less.kept, "0.0008");
  /* The larger asked now: the one asked, nothing kept. */
  const more = bookClosePlan({ refused: REFUSED, top, mark: MARK, held: REC.held, resting: [resting({ size: 0.0003 })] });
  assert.equal(more.order.size, REFUSED.size);
  assert.equal(more.kept, null);
  /* Nothing before: as asked. */
  assert.equal(bookClosePlan({ refused: quarter, top, mark: MARK, held: REC.held }).kept, null);
  /* A short of 0.002: its close buys; the whole on the book stays at the whole. */
  const shortWhole = resting({ side: "buy", size: 0.002 });
  const short = bookClosePlan({ refused: { ...REFUSED, isBuy: true, size: "0.0005" }, top, mark: MARK, held: -0.002, resting: [shortWhole, whole] });
  assert.equal(short.order.size, "0.002");
  assert.equal(short.kept, "0.002");
  assert.deepEqual(short.replaces, [shortWhole], "the sale on the other side is not its own");
  /* The line says both sizes. */
  const said = bookCloseLine({ coin: "BTC", size: "0.00124", price: "65574", filled: 0, state: "resting", replaced: 1, asked: "0.00031" });
  assert.match(said, /came off first\. The limit left on the book before asked more, so it stays at 0\.00124 BTC, not the 0\.00031 BTC asked now\./);
});

test("a close of the rest beside a close of a part (`adds`) — the new one stands for both, never more than held; long and short", () => {
  /* A long of 1: a close of 0.5 already waits on the book; «Stop all and close» asked the other 0.5 and was refused too. */
  const half = resting({ size: 0.5 });
  const rest = { ...REFUSED, size: "0.5" };
  const plan = bookClosePlan({ refused: rest, top, mark: MARK, held: 1, resting: [half], adds: true });
  assert.equal(plan.order.size, "1", "the 0.5 waiting plus the 0.5 asked: the whole position — none of it left without a way out");
  assert.deepEqual(plan.replaces, [half], "the one waiting comes off first");
  assert.equal(plan.order.reduceOnly, true);
  /* Without `adds` the larger of the two — the 0.5 left without a close: the case `adds` is for. */
  assert.equal(bookClosePlan({ refused: rest, top, mark: MARK, held: 1, resting: [half] }).order.size, "0.5");
  /* Never more than held: the position bought less, or a part already went. */
  assert.equal(bookClosePlan({ refused: rest, top, mark: MARK, held: 0.8, resting: [half], adds: true }).order.size, "0.8");
  /* It bought more while the close waited: 1.5 held, 1 on the book, the 0.5 rest asked — 1.5 together. */
  assert.equal(bookClosePlan({ refused: rest, top, mark: MARK, held: 1.5, resting: [resting({ size: 1 })], adds: true }).order.size, "1.5");
  /* Nothing waiting: the rest is all of it — as asked. */
  const alone = bookClosePlan({ refused: { ...REFUSED, size: "1" }, top, mark: MARK, held: 1, adds: true });
  assert.equal(alone.order.size, "1");
  assert.equal(alone.kept, null);
  /* A short of 1: its closes buy; the sale on the other side is not its own and is not added. */
  const shortHalf = resting({ side: "buy", size: 0.5 });
  const short = bookClosePlan({ refused: { ...REFUSED, isBuy: true, size: "0.5" }, top, mark: MARK, held: -1, resting: [shortHalf, half], adds: true });
  assert.equal(short.order.size, "1");
  assert.equal(short.order.isBuy, true);
  assert.deepEqual(short.replaces, [shortHalf]);
});

test("bookAlready — a close-on-book of another tab or window read right before the new one goes: none beside it", () => {
  const mine = resting({ oid: 7 });
  const other = resting({ oid: 70, cloid: bookCloseId(() => new Uint8Array(7).fill(3)) });
  /* The one just taken off may still show in a list read late: not another. */
  assert.equal(bookAlready({ isBuy: false, resting: [mine], gone: [7] }), null);
  assert.deepEqual(bookAlready({ isBuy: false, resting: [mine, other], gone: [7] }), other);
  /* The other side, a stop, the person's limit, an order that may open: none of them is a close-on-book. */
  assert.equal(bookAlready({ isBuy: true, resting: [other] }), null);
  assert.equal(bookAlready({ isBuy: false, resting: [{ ...other, trigger: true }] }), null);
  assert.equal(bookAlready({ isBuy: false, resting: [{ ...other, cloid: "0x1234567890abcdef1234567890abcdef" }] }), null);
  assert.equal(bookAlready({ isBuy: false, resting: [{ ...other, reduceOnly: false }] }), null);
  /* A short's close buys: another buy close there. */
  assert.deepEqual(bookAlready({ isBuy: true, resting: [{ ...other, side: "buy" }] }), { ...other, side: "buy" });
  assert.match(bookCloseLine({ coin: "BTC", size: "0.00124", price: "65574", filled: 0, state: "waiting" }), /already waits on the book, so no second one went/);
});

test("bookCloseSplit and bookCloseLine: what closed at once and what waits on the book, said apart", () => {
  const order = bookCloseOrder(REFUSED, top, MARK);
  const part = bookCloseOf(order, { kind: "filled", oid: 1, cloid: null, size: 0.0005, averagePrice: 65574 }, true);
  assert.deepEqual(bookCloseSplit(part), { now: 0.0005, left: 0.00074 });
  const line = bookCloseLine(part);
  assert.match(line, /closed 0\.0005 BTC now/);
  assert.match(line, /0\.00074 BTC, waits on the book/);
  assert.doesNotMatch(bookCloseLine({ ...part, filled: 0 }), /now,/);
  assert.match(bookCloseLine({ ...part, filled: 0 }), /0\.00124 BTC stays open until it fills/);
  assert.match(bookCloseLine({ ...part, replaced: 1 }), /left on the book before came off first/);
  assert.match(bookCloseLine({ coin: "BTC", size: "0.00124", price: "65574", filled: 0, state: "band", mark: 66950 }), /more than 1 % from the mark \(66950\): no limit was left on the book/);
});

test("bookCleared: the fallback before is off the book only by Hyperliquid's word on each cancel", () => {
  assert.equal(bookCleared({ state: "confirmed", legs: [{ kind: "success" }] }), true);
  /* Every cancel refused by name: already cancelled or filled — nothing rests. */
  assert.equal(bookCleared({ state: "rejected", legs: [{ kind: "error", detail: "Order was never placed, already canceled, or filled." }] }), true);
  /* The action refused whole, an empty answer, one never signed: no order of its own answered — the old one may rest. */
  assert.equal(bookCleared({ state: "rejected", legs: [] }), false);
  assert.equal(bookCleared({ state: "unknown", legs: [] }), false);
  assert.equal(bookCleared({ state: "expired", legs: [] }), false);
  assert.equal(bookCleared(null), false);
});

test("heldMark: the mark a position is valued at — its value over its size, long or short", () => {
  assert.equal(heldMark({ size: 2, value: 200 }), 100);
  assert.equal(heldMark({ size: -0.5, value: 50 }), 100);
  for (const p of [null, undefined, { size: 0, value: 10 }, { size: 1, value: null }, { size: 1, value: 0 }, { size: Number.NaN, value: 10 }]) assert.equal(heldMark(p), null);
});
