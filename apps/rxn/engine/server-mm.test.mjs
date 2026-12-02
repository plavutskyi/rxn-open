import assert from "node:assert/strict";
import test from "node:test";

import { SERVER_AGENT_END_MARGIN_MS, mmTermsOf, serverActionProblem, serverBotRefusal, serverMmWords, serverRequestTerms } from "./server-bots.ts";
import { serverMmCheck, serverMmHeldCoins, serverMmLineCoins, serverMmLoss, serverMmParams } from "./server-mm.ts";

const H = 3_600_000;
const RATES = { entryRate: 0.00025, exitRate: 0.00065, fundingPerHour: 0.0000125 };
const terms = (over = {}) => ({ coin: "ETH", quoteUsd: 20, maxInventoryUsd: 200, lower: 2910, upper: 3090, offsetBps: 0, bias: "neutral", pauseBps: 50, volumeUsd: 0, leverage: 1, maxLossUsd: 30, ...over });
const check = (t, over = {}) => serverMmCheck(t, { price: 3000, szDecimals: 4, rates: RATES, keyUntil: 7 * 24 * H, now: 0, ...over });

test("server MM: the words a wallet signs — every number of it, under the server's 400 characters", () => {
  const words = serverMmWords(terms({ volumeUsd: 50_000, bias: "long", offsetBps: 5 }));
  assert.equal(words, "Start a market maker on ETH: $20 an order, at most $200 held, band 2910–3090, 5 bps from the middle, long side only, pause on a 0.5% move in 5 minutes, until $50000 traded, 1× isolated, loss limit $30.");
  assert.equal(serverRequestTerms("start", { mm: terms() }), serverMmWords(terms()));
  assert.equal(serverRequestTerms("change", { mm: terms() }), "", "a market maker is never changed in place");
  assert.ok(serverMmWords(terms({ coin: "HYPE", quoteUsd: 1e9, maxInventoryUsd: 1e9, lower: 0.000123, upper: 999_999, volumeUsd: 10_000_000 })).length < 400);
});

test("server MM: its terms read whole or not at all", () => {
  assert.deepEqual(mmTermsOf(terms()), terms());
  assert.equal(mmTermsOf({ ...terms(), bias: "up" }), null);
  assert.equal(mmTermsOf({ ...terms(), lower: "2910" }), null);
  assert.equal(mmTermsOf({ ...terms(), maxLossUsd: Number.NaN }), null);
  assert.equal(mmTermsOf([terms()]), null);
});

test("server MM: what the server refuses before a start — leverage, a loss limit under its worst case, a key ending within the hour", () => {
  const ok = check(terms());
  assert.equal(ok.ok, true);
  assert.ok(ok.worstUsd < 30 && ok.worstUsd > 12, `worst ${ok.worstUsd}`);
  close(ok.hours, 7 * 24 - SERVER_AGENT_END_MARGIN_MS / H);
  assert.deepEqual(check(terms({ leverage: 3 })), { ok: false, problem: "LEVERAGE" });
  assert.deepEqual(check(terms({ maxLossUsd: 10 })), { ok: false, problem: "LOSS" });
  assert.deepEqual(check(terms(), { keyUntil: null }), { ok: false, problem: "KEY" });
  assert.deepEqual(check(terms(), { keyUntil: H }), { ok: false, problem: "KEY" });
  assert.deepEqual(check(terms({ quoteUsd: 5 })), { ok: false, problem: "BELOW_MINIMUM" });
  assert.deepEqual(check(terms(), { price: 3200 }), { ok: false, problem: "BAND" });
  assert.deepEqual(check(terms({ leverage: 2, lower: 2460, upper: 3540, maxLossUsd: 100 })), { ok: false, problem: "BAND_LEVERAGE" });
  assert.equal(check(terms({ leverage: 2, maxLossUsd: 30 })).ok, true, "±3 % at 2×");
  /* With no loss limit typed, the page offers its worst case and a tenth over it, to the cent. */
  assert.equal(serverMmLoss(ok.worstUsd), Math.ceil(ok.worstUsd * 110 - 1e-6) / 100);
});

test("server MM: the server's own ceilings on top — its gap reserve, 20 × its loss limit held at most", () => {
  const t = terms();
  const ok = check(t);
  const ask = { coin: "ETH", network: "testnet", facts: null, leverage: 1, maxLossUsd: t.maxLossUsd, worstUsd: ok.worstUsd, notionalUsd: ok.notionalUsd, othersNotionalUsd: 0, totalCapUsd: 25_000, accountBots: 0, serverBots: 0 };
  assert.equal(serverBotRefusal(ask), null);
  /* Its own worst case alone is not enough: the server's reserve of 1 % of what it holds goes on top. */
  assert.equal(serverBotRefusal({ ...ask, maxLossUsd: ok.worstUsd })?.code, "WORST");
  assert.equal(serverBotRefusal({ ...ask, maxLossUsd: ok.worstUsd + ok.notionalUsd * 0.01 + 0.01 }), null);
  assert.equal(serverBotRefusal({ ...ask, notionalUsd: t.maxLossUsd * 20 + 1, worstUsd: 1 })?.code, "NOTIONAL");
});

test("server MM: the signer holds its orders to its band, its side, its sizes and its prefix", () => {
  const p = serverMmParams(terms(), 4);
  const gate = { coin: "ETH", asset: 1, prefix: "0x72786e6d6dabcdef", side: "long", lower: 2910, upper: 3090, stopLine: 2910, lineSize: serverMmLineCoins(p), heldSize: serverMmHeldCoins(p), openRoom: serverMmHeldCoins(p), opens: true, builder: "0x1111111111111111111111111111111111111111", kind: "mm", leverage: 1 };
  const order = (o) => ({ type: "order", grouping: "na", builder: { b: gate.builder, f: 10 }, orders: [{ a: 1, b: true, p: "3000", s: "0.0067", r: false, t: { limit: { tif: "Alo" } }, c: "0x72786e6d6dabcdef0011223344556600", ...o }] });
  assert.equal(serverActionProblem(order({}), gate), null);
  assert.equal(serverActionProblem(order({ b: false, r: true, p: "3001" }), gate), null, "a sell that only reduces");
  assert.match(serverActionProblem(order({ b: false }), gate), /own side/);
  assert.match(serverActionProblem(order({ p: "3100" }), gate), /range/);
  assert.match(serverActionProblem(order({ s: "0.01" }), gate), /own size/);
  assert.match(serverActionProblem(order({ c: "0x72786e6772696400112233445566770000" }), gate), /own id/);
  assert.match(serverActionProblem(order({ t: { limit: { tif: "Gtc" } } }), gate), /post-only/);
  assert.match(serverActionProblem({ type: "updateLeverage", asset: 1, isCross: false, leverage: 2 }, gate), /1× only/);
  /* Its stop at its side's edge, a sell, reduce-only, of all it may hold. */
  const stop = order({ b: false, r: true, s: String(gate.heldSize), p: "2700", t: { trigger: { isMarket: true, triggerPx: "2910", tpsl: "sl" } } });
  assert.equal(serverActionProblem(stop, gate), null);
  assert.match(serverActionProblem(order({ b: false, r: true, p: "2700", t: { trigger: { isMarket: true, triggerPx: "3090", tpsl: "sl" } } }), gate), /stop line/);
});

function close(a, b, eps = 1e-6) {
  assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
}
