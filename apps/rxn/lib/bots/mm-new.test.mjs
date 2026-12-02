import assert from "node:assert/strict";
import test from "node:test";

import { gapReserveUsd, serverBotRefusal } from "../../engine/server-bots.ts";
import { serverMmCheck } from "../../engine/server-mm.ts";
import { MM_BUDGETS, MM_RATES, NEW_MM, newMmOf, quoteOf } from "./mm-new.ts";
import { MM_PAGE_SWITCH, mmPageOn } from "./switch.ts";
import { mmOf, serverMmPart, serverReadOf } from "./server.ts";

const NOW = 1_800_000_000_000;
const input = (over = {}) => ({ coin: "ETH", price: 3000, szDecimals: 4, fundingPerHour: 0.0000125, keyUntil: NOW + 7 * 86_400_000, now: NOW, ...over });

test("new market maker: each ready budget stands as the server takes it — its loss limit to the cent over its worst case and the server's reserve", () => {
  for (const budget of MM_BUDGETS) {
    const mm = newMmOf({ ...NEW_MM, budget: String(budget) }, input());
    assert.equal(mm.problem, null, `$${budget}`);
    const t = mm.terms;
    assert.equal(t.maxInventoryUsd, budget);
    assert.equal(Math.round(t.maxLossUsd * 100), t.maxLossUsd * 100, "to the cent");
    const checked = serverMmCheck(t, { price: 3000, szDecimals: 4, rates: { entryRate: MM_RATES.makerRate + MM_RATES.rxnRate, exitRate: MM_RATES.exitRate, fundingPerHour: 0.0000125 }, keyUntil: NOW + 7 * 86_400_000, now: NOW });
    assert.equal(checked.ok, true);
    assert.ok(t.maxLossUsd >= checked.worstUsd + gapReserveUsd(checked.notionalUsd), "worst case and the server's reserve under its limit");
    const refusal = serverBotRefusal({ coin: "ETH", network: "testnet", facts: null, leverage: t.leverage, maxLossUsd: t.maxLossUsd, worstUsd: checked.worstUsd, notionalUsd: checked.notionalUsd, othersNotionalUsd: 0, totalCapUsd: 25_000, accountBots: 0, serverBots: 0 });
    assert.equal(refusal, null, `the server takes $${budget}`);
    assert.equal(mm.marginUsd, checked.notionalUsd);
  }
});

test("new market maker: its band ±3 % on the price's steps, each order a fifth of what it holds ($11–$500), fees per $100k at the base rate", () => {
  const mm = newMmOf(NEW_MM, input());
  assert.deepEqual([mm.lower, mm.upper], [2910, 3090]);
  assert.equal(mm.quoteUsd, 50);
  assert.equal(quoteOf(20), 11);
  assert.equal(quoteOf(10_000), 500);
  assert.equal(Math.round(mm.feesPer100k * 100) / 100, Math.round((MM_RATES.makerRate + MM_RATES.rxnRate) * 100_000 * 100) / 100);
  assert.equal(newMmOf({ ...NEW_MM, leverage: 2 }, input()).marginUsd, mm.marginUsd / 2);
});

test("new market maker: what it refuses before a signature — no price, an amount, the beta's $100, a band out of range, a key ending", () => {
  assert.equal(newMmOf(NEW_MM, input({ price: null })).problem, "NO_PRICE");
  assert.equal(newMmOf({ ...NEW_MM, budget: "" }, input()).problem, "AMOUNT");
  assert.equal(newMmOf({ ...NEW_MM, budget: "5000" }, input()).problem, "LOSS");
  assert.equal(newMmOf({ ...NEW_MM, widthPct: "25" }, input()).problem, "BAND");
  assert.equal(newMmOf({ ...NEW_MM, quote: "5" }, input()).problem, "BELOW_MINIMUM");
  assert.equal(newMmOf(NEW_MM, input({ keyUntil: NOW + 30 * 60_000 })).problem, "KEY");
});

test("the bots page reads a market maker of the server apart from grids and DCAs, and lines it with its band, volume and cost of $1M", () => {
  const view = { kind: "mm", id: "a1b2c3", coin: "ETH", side: "long", state: "running", paused: null, end: null, words: null, mm: { coin: "ETH", quoteUsd: 20, maxInventoryUsd: 200, lower: 2910, upper: 3090, offsetBps: 0, bias: "neutral", pauseBps: 50, volumeUsd: 0, leverage: 1, maxLossUsd: 25 }, stopLine: 2910, maxLossUsd: 25, leverage: 1, notionalUsd: 206, worstUsd: 17, startedAt: 1, endedAt: null, stepAt: 2, resting: 2, stopResting: true, fills: 4, realised: 0.4, fees: 0.1, funding: 0, run: { pos: 0.01, cost: 30, volume: 400, exchangeFees: 0.06, builderFees: 0.04, costPerMillion: 250, pausedUntil: null } };
  const read = serverReadOf({ open: true, beta: true, network: "testnet", key: null, bots: [view, { ...view, kind: "dca" }], limits: {} });
  assert.equal(read.mms.length, 1);
  assert.equal(read.bots.length, 0, "never read as a grid");
  const part = serverMmPart(read.mms[0], { marks: { ETH: 3010 } });
  assert.equal(part.line.type, "mm");
  assert.equal(part.line.where, "server");
  assert.deepEqual(part.line.rule, { kind: "mm", quoteUsd: 20, lower: 2910, upper: 3090, volumeUsd: 400, costPerMillion: 250 });
  assert.equal(Math.round(part.line.unrealised * 100) / 100, 0.1, "0.01 held from 3000 at 3010");
  assert.equal(Math.round(part.line.net * 100) / 100, 0.4);
  assert.equal(part.line.inUsd, 200);
  assert.equal(mmOf({ ...view, mm: { ...view.mm, bias: "up" } }), null, "not whole: not read");
});

test("the market maker's page: behind its own switch and the bots page's", () => {
  assert.equal(MM_PAGE_SWITCH, "RXN_MM");
  assert.equal(mmPageOn({}), false);
  assert.equal(mmPageOn({ RXN_MM: "on" }), false, "the bots page off");
  assert.equal(mmPageOn({ RXN_BOTS_PAGE: "on" }), false);
  assert.equal(mmPageOn({ RXN_BOTS_PAGE: "on", RXN_MM: "on" }), true);
  assert.equal(mmPageOn({ RXN_BOTS_PAGE: "on", RXN_MM: "maybe" }), false);
});
