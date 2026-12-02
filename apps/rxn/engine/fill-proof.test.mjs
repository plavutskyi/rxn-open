import assert from "node:assert/strict";
import test from "node:test";

import { assetIdOf, assetTablesOf, noHash, placedOrderOf, placedTxOf, placingOf, rxnPlacement, verdictOf } from "./fill-proof.ts";

const RXN = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";
const MINE = "0x7777777777777777777777777777777777777777";
const W = "0x5555555555555555555555555555555555555555";
const OTHER = "0x6666666666666666666666666666666666666666";
const T = 1_796_000_000_000;
const ZERO = "0x" + "0".repeat(64);

/** BTC is 0 on Hyperliquid's own list, ETH 1; «xyz:BTC» the first market of the first HIP-3 dex. */
const TABLES = assetTablesOf({ universe: [{ name: "BTC" }, { name: "ETH" }] }, [{ name: "xyz", index: 1, meta: { universe: [{ name: "xyz:BTC" }] } }]);

const order = (over = {}) => ({ a: 0, b: true, p: "60000", s: "0.5", r: false, t: { limit: { tif: "Gtc" } }, ...over });
const tx = (over = {}, action = {}) => ({ hash: "0xaa", time: T, user: W, error: null, action: { type: "order", orders: [order()], grouping: "na", builder: { b: RXN, f: 20 }, ...action }, ...over });
const placed = (over = {}) => ({ oid: 42, coin: "BTC", timestamp: T, side: "B", limitPx: "60000.0", origSz: "0.50", cloid: null, ...over });
const win = (txs, full = false) => ({ txs, full });

test("RXN's order: the wallet's own, an order that did not fail, RXN's builder at its own rate, no sub-builders", () => {
  assert.equal(rxnPlacement(tx(), W, RXN, 2), "rxn");
  assert.equal(rxnPlacement(tx({ user: W.toUpperCase().replace("0X", "0x") }), W, RXN, 2), "rxn", "the address in any case");
});

test("attack: a builder of the wallet's own, approved and taken back between two reads — its orders carry it, never RXN", () => {
  assert.equal(rxnPlacement(tx({}, { builder: { b: MINE, f: 20 } }), W, RXN, 2), "builder");
  assert.equal(rxnPlacement(tx({}, { builder: undefined }), W, RXN, 2), "builder", "an order with no builder");
  assert.equal(verdictOf(tx({}, { builder: { b: MINE, f: 20 } }), W, RXN, 2), "not");
});

test("attack: RXN's builder above RXN's own rate, or with sub-builders taking a part — not RXN's", () => {
  assert.equal(rxnPlacement(tx({}, { builder: { b: RXN, f: 21 } }), W, RXN, 2), "fee");
  assert.equal(rxnPlacement(tx({}, { builder: { b: RXN, f: 2.5 } }), W, RXN, 2), "fee");
  assert.equal(rxnPlacement(tx({}, { builder: { b: RXN, f: 20, s: [{ b: MINE }] } }), W, RXN, 2), "subBuilders");
  assert.equal(rxnPlacement(tx({}, { builder: { b: RXN, f: 20, s: [] } }), W, RXN, 2), "rxn");
});

test("attack: a transaction not of this wallet — another account's RXN order proves nothing; an agent key acts for the account it serves", () => {
  // The explorer names the account an agent key acted for (mainnet, 01.12: a wallet with an approved agent — every one of
  // its transactions under its own address): an agent's order is the account's.
  assert.equal(rxnPlacement(tx({ user: OTHER }), W, RXN, 2), "user");
  // A maker fill's hash is the other side's transaction — an RXN order of the counterparty: never the maker's proof.
  const counterparty = tx({ user: OTHER, hash: "0xbb" });
  assert.equal(placingOf({ oid: 42, hash: "0xbb", crossed: false }, win([counterparty]), null, TABLES), null, "a maker is never proven by its hash");
  assert.equal(verdictOf(placingOf({ oid: 42, hash: "0xbb", crossed: false }, win([counterparty]), null, TABLES), W, RXN, 2), "preliminary");
  // A taker's hash found, but the transaction is another account's: not RXN's for this wallet.
  assert.equal(verdictOf(placingOf({ oid: 42, hash: "0xbb", crossed: true }, win([counterparty]), null, TABLES), W, RXN, 2), "not");
});

test("an action that is not an order (a modify, a TWAP) or one that failed proves neither way — preliminary", () => {
  assert.equal(rxnPlacement(tx({ error: "Insufficient margin" }), W, RXN, 2), "action");
  assert.equal(rxnPlacement(tx({}, { type: "batchModify", orders: undefined }), W, RXN, 2), "action");
  assert.equal(verdictOf(tx({}, { type: "batchModify", orders: undefined }), W, RXN, 2), "preliminary", "never «not», never counted: a moved order proves neither way");
});

test("a taker fill: its own hash is the placing transaction; not among the transactions read — preliminary", () => {
  const fill = { oid: 42, hash: "0xaa", crossed: true };
  assert.equal(placingOf(fill, win([tx(), tx({ hash: "0xcc" })]), null, TABLES)?.hash, "0xaa");
  assert.equal(verdictOf(placingOf(fill, win([tx()]), null, TABLES), W, RXN, 2), "rxn");
  assert.equal(placingOf(fill, win([tx({ hash: "0xcc" })]), null, TABLES), null);
  assert.equal(verdictOf(null, W, RXN, 2), "preliminary", "out of the explorer's window: preliminary, never guessed");
});

test("a fill with no hash (a take profit or stop that fired) is found by its order, as a maker's", () => {
  assert.equal(noHash(ZERO), true);
  assert.equal(noHash(""), true);
  assert.equal(noHash("0xaa"), false);
  const fired = { oid: 42, hash: ZERO, crossed: true };
  assert.equal(placingOf(fired, win([tx({ hash: ZERO }), tx({ hash: "0xdd" })]), null, TABLES), null, "never by the zero hash");
  assert.equal(placingOf(fired, win([tx({ hash: "0xdd" })]), placed(), TABLES)?.hash, "0xdd");
});

test("a maker fill: its order's moment, market, side, price, size and client id match exactly one transaction", () => {
  const fill = { oid: 42, hash: "0xother", crossed: false };
  assert.equal(placingOf(fill, win([tx(), tx({ hash: "0xdd", time: T + 1 })]), placed(), TABLES)?.hash, "0xaa", "the price and size as numbers");
  assert.equal(placingOf(fill, win([tx()]), placed({ side: "A" })), null, "no tables: nothing matched");
  assert.equal(placingOf(fill, win([tx()]), placed({ side: "A" }), TABLES), null, "another side");
  assert.equal(placingOf(fill, win([tx()]), placed({ limitPx: "60001" }), TABLES), null, "another price");
  assert.equal(placingOf(fill, win([tx()]), placed({ timestamp: T + 5 }), TABLES), null, "another moment");
  assert.equal(placingOf(fill, win([tx()]), placed({ oid: 43 }), TABLES), null, "an order that is not the fill's");
  assert.equal(placingOf(fill, win([tx()]), null, TABLES), null, "no order read");
  // Another market at the same moment, side, price and size: BTC is not ETH, nor a HIP-3 dex's BTC.
  assert.equal(placingOf(fill, win([tx()]), placed({ coin: "ETH" }), TABLES), null);
  assert.equal(placingOf(fill, win([tx()]), placed({ coin: "xyz:BTC" }), TABLES), null);
  assert.equal(placingOf(fill, win([tx({}, { orders: [order({ a: 110000 })] })]), placed({ coin: "xyz:BTC" }), TABLES)?.hash, "0xaa");
  assert.equal(placingOf(fill, win([tx()]), placed({ coin: "SOL" }), TABLES), null, "a market not in the tables");
  // A client id in any case; one side with it and the other without is not the order.
  const rxng = "0x72786E67" + "0".repeat(24);
  assert.equal(placingOf(fill, win([tx({}, { orders: [order({ c: rxng })] })]), placed({ cloid: rxng.toLowerCase() }), TABLES)?.hash, "0xaa");
  assert.equal(placedOrderOf({ coin: "BTC", side: "B", limitPx: "1", origSz: "1", oid: 1, timestamp: T, cloid: rxng }).cloid, rxng.toLowerCase());
  assert.equal(placingOf(fill, win([tx({}, { orders: [order({ c: "0x01" + "0".repeat(30) })] })]), placed({ cloid: rxng.toLowerCase() }), TABLES), null);
  assert.equal(placingOf(fill, win([tx({}, { orders: [order({ c: rxng })] })]), placed(), TABLES), null, "the wire has a client id, the order none");
  assert.equal(placingOf(fill, win([tx()]), placed({ cloid: rxng.toLowerCase() }), TABLES), null, "the order has a client id, the wire none");
});

test("attack: a maker with two identical orders placed at the same moment, one through RXN and one through its own builder — two match: preliminary, never guessed", () => {
  const fill = { oid: 42, hash: "0xother", crossed: false };
  const twins = [tx({ hash: "0x01" }), tx({ hash: "0x02" }, { builder: { b: MINE, f: 20 } })];
  assert.equal(placingOf(fill, win(twins), placed(), TABLES), "ambiguous");
  assert.equal(verdictOf(placingOf(fill, win(twins), placed(), TABLES), W, RXN, 2), "preliminary");
  assert.equal(placingOf(fill, win([tx({ hash: "0x01" }), tx({ hash: "0x02" })]), placed(), TABLES), "ambiguous", "both RXN's: still two");
  assert.equal(placingOf(fill, win([tx({}, { orders: [order(), order()] })]), placed(), TABLES)?.hash, "0xaa", "two such orders in one transaction: one placing");
});

test("attack: a maker's order on a full window's edge — its twin may lie just past the window: preliminary; past the edge — not seen", () => {
  const fill = { oid: 42, hash: "0xother", crossed: false };
  const edge = [tx(), tx({ hash: "0xnew", time: T + 10 })];
  assert.equal(placingOf(fill, win(edge, true), placed(), TABLES), "ambiguous");
  assert.equal(placingOf(fill, win(edge, false), placed(), TABLES)?.hash, "0xaa", "a window not full holds every transaction");
  assert.equal(placingOf(fill, win([tx({ hash: "0xnew", time: T + 10 })], true), placed(), TABLES), null);
});

test("the tables, the explorer's and the venue's rows read back whole, or not at all", () => {
  assert.equal(assetIdOf("BTC", TABLES), 0);
  assert.equal(assetIdOf("ETH", TABLES), 1);
  assert.equal(assetIdOf("xyz:BTC", TABLES), 110000);
  assert.equal(assetIdOf("abc:BTC", TABLES), null);
  assert.equal(assetTablesOf({}, []), null);
  assert.deepEqual(placedTxOf({ hash: "0xaa", time: T, user: W, action: { type: "order" }, error: null, block: 1 }), { hash: "0xaa", time: T, user: W, action: { type: "order" }, error: null });
  assert.equal(placedTxOf({ hash: "0xaa", time: "x", user: W }), null);
  assert.deepEqual(placedOrderOf({ coin: "BTC", side: "B", limitPx: "60000.0", sz: "0.0", oid: 42, timestamp: T, origSz: "0.5", cloid: null }), { oid: 42, coin: "BTC", timestamp: T, side: "B", limitPx: "60000.0", origSz: "0.5", cloid: null });
  assert.equal(placedOrderOf({ side: "X", oid: 42, timestamp: T, limitPx: "1", origSz: "1", coin: "BTC" }), null);
});

test("attack: a maker's order made by a modify, an RXN decoy of the same shape placed at the same moment — moved: preliminary, never the decoy", () => {
  const fill = { oid: 301, hash: "0xc0ffee", crossed: false };
  const at = placed({ oid: 301 });
  const decoy = tx({ hash: "0xdecoy" });
  const batch = tx({ hash: "0xmod" }, { type: "batchModify", orders: undefined, builder: undefined, modifies: [{ oid: 300, order: order() }] });
  assert.equal(placingOf(fill, win([decoy, batch]), at, TABLES), "moved", "a modify of its very shape at its moment");
  assert.equal(verdictOf(placingOf(fill, win([decoy, batch]), at, TABLES), W, RXN, 2), "preliminary");
  // A modify naming the order itself, at any moment: moved.
  const named = tx({ hash: "0xmod2", time: T + 50 }, { type: "modify", orders: undefined, builder: undefined, oid: 301, order: order({ p: "61000" }) });
  assert.equal(placingOf(fill, win([decoy, named]), at, TABLES), "moved");
  // A TWAP of its market, side and size at its moment: moved.
  const twap = tx({ hash: "0xtwap" }, { type: "twapOrder", orders: undefined, builder: undefined, twap: { a: 0, b: true, s: "0.5", r: false, m: 30, t: false } });
  assert.equal(placingOf(fill, win([decoy, twap]), at, TABLES), "moved");
  // Neither: the decoy-free order alone is the placing.
  assert.equal(placingOf(fill, win([decoy]), at, TABLES)?.hash, "0xdecoy");
});
