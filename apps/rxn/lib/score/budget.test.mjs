/**
 * The trader score's and the honest feed's own budget of Hyperliquid's weight: its ceiling, its own
 * window in Redis apart from the REST's, each read's own weight before it goes and its rows after, and what happens
 * while Redis fails.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { V1_LIMITS } from "../v1/limits.ts";
import { memoryWindow, redisWindow } from "../v1/window.ts";
import { weightPrefixOf } from "../replay/serve.ts";
import { actualWeightOf, budgetedInfo, mostWeightOf, SCORE_WEIGHT, scoreBudget, scorePrefixOf } from "./budget.ts";
import { readScore } from "./read.ts";
import { RECORDED_AT, recordedInfo, STEADY } from "./recorded.ts";

const rows = (n) => Array.from({ length: n }, (_, i) => ({ time: i }));

test("the score's minute is its own, smaller than the REST's, and both fit Hyperliquid's 1 200 together", () => {
  assert.equal(SCORE_WEIGHT.perMinute, 300);
  assert.ok(SCORE_WEIGHT.perMinute < V1_LIMITS.weightPerMinute);
  assert.ok(SCORE_WEIGHT.perMinute + V1_LIMITS.weightPerMinute <= 1_200);
  assert.equal(SCORE_WEIGHT.alonePerMinute * 2, SCORE_WEIGHT.perMinute, "two instances alone stay inside the whole");
});

test("a read's most: a full page of fills or orders 120, history 20, funding 45, candles by what is asked", () => {
  assert.equal(mostWeightOf({ type: "userFills", user: STEADY }), 120);
  assert.equal(mostWeightOf({ type: "userFillsByTime", user: STEADY, startTime: 0 }), 120);
  assert.equal(mostWeightOf({ type: "historicalOrders", user: STEADY }), 120);
  assert.equal(mostWeightOf({ type: "portfolio", user: STEADY }), 20);
  assert.equal(mostWeightOf({ type: "userFunding", user: STEADY, startTime: 0 }), 45);
  assert.equal(mostWeightOf({ type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: 0, endTime: 3_600_000 * 120 } }), 22);
  assert.equal(actualWeightOf({ type: "userFills" }, rows(39)), 21);
  assert.equal(actualWeightOf({ type: "userFills" }, rows(2_000)), 120);
});

test("one active account's page — 2,000 fills, 2,000 orders, its history — weighs 260; the read after it waits for the minute", async () => {
  const window = memoryWindow();
  let t = 1_000_000;
  const budget = scoreBudget(window, memoryWindow(), () => t);
  const full = async (body) => (body.type === "portfolio" ? [] : rows(2_000));
  const info = budgetedInfo(full, budget);
  const page = () => Promise.all([info({ type: "userFills", user: STEADY }), info({ type: "historicalOrders", user: STEADY }), info({ type: "portfolio", user: STEADY })]);
  await page();
  assert.equal((await window.take("hl-weight", 0, 1e9, 60_000, t)).used, 260);
  // A second full page: its first read still fits its own 20, its rows are counted after — then the minute is spent.
  await info({ type: "userFills", user: STEADY });
  assert.equal((await window.take("hl-weight", 0, 1e9, 60_000, t)).used, 380);
  await assert.rejects(info({ type: "historicalOrders", user: STEADY }), (e) => e.code === "WEIGHT_SPENT" && e.retryInMs >= 1_000);
  t += 60_001;
  await page();
});

test("small pages fill the minute, not the most a page could weigh: many quiet accounts a minute, a month past 2,000 fills fits", async () => {
  const t = 5_000_000;
  // Quiet accounts: 30 fills, a few orders, history — 22 + 21 + 20 a page. Holding each read at its most allowed one
  // uncached page a minute; now four go.
  const quiet = memoryWindow();
  const small = budgetedInfo(async (body) => (body.type === "portfolio" ? [] : rows(30)), scoreBudget(quiet, memoryWindow(), () => t));
  for (let i = 0; i < 4; i += 1) await Promise.all([small({ type: "userFills", user: STEADY }), small({ type: "historicalOrders", user: STEADY }), small({ type: "portfolio", user: STEADY })]);
  assert.equal((await quiet.take("hl-weight", 0, 1e9, 60_000, t)).used, 4 * (21 + 21 + 20));

  // A month of more than 2,000 fills: orders, history and two pages of fills — 380, past the 300 only by its last rows.
  const busy = memoryWindow();
  const month = budgetedInfo(async (body) => (body.type === "portfolio" ? [] : rows(2_000)), scoreBudget(busy, memoryWindow(), () => t));
  await Promise.all([month({ type: "historicalOrders", user: STEADY }), month({ type: "portfolio", user: STEADY }), month({ type: "userFillsByTime", user: STEADY, startTime: 0 })]);
  await month({ type: "userFillsByTime", user: STEADY, startTime: 1 });
  assert.equal((await busy.take("hl-weight", 0, 1e9, 60_000, t)).used, 380);

  // Ten reads at once: each takes its own 20 first, so the ceiling holds what starts; their rows come after.
  const burst = memoryWindow();
  let went = 0;
  const slow = budgetedInfo(async () => {
    went += 1;
    await new Promise((r) => setTimeout(r, 5));
    return rows(2_000);
  }, scoreBudget(burst, memoryWindow(), () => t));
  await Promise.allSettled(Array.from({ length: 10 }, () => slow({ type: "userFills", user: STEADY })));
  assert.equal(went, 10, "ten × 20 fit the 300 when they start");
  await assert.rejects(slow({ type: "userFills", user: STEADY }), (e) => e.code === "WEIGHT_SPENT", "then the minute is spent");
});

test("a read that fails still counts its own weight, never its rows", async () => {
  const window = memoryWindow();
  const info = budgetedInfo(async () => {
    throw new Error("Hyperliquid did not answer");
  }, scoreBudget(window, memoryWindow(), () => 1));
  await assert.rejects(info({ type: "historicalOrders", user: STEADY }), /did not answer/);
  assert.equal((await window.take("hl-weight", 0, 1e9, 60_000, 1)).used, 20);
});

test("its own window in Redis: `hl-weight` under `score:`, never the REST's `rxn:v1:` that push and the webhooks spend", async () => {
  const keys = [];
  const call = async (command) => {
    if (command[0] === "EVAL") keys.push(command[3]);
    if (command[0] === "EVAL") return [1, Number(command[7]), 0, 60_000, 1];
    return 1;
  };
  const info = budgetedInfo(async () => rows(10), scoreBudget(redisWindow(call, scorePrefixOf({ VERCEL_ENV: "production" })), memoryWindow(), () => 1));
  await info({ type: "userFills", user: STEADY });
  assert.ok(keys.length >= 1);
  assert.ok(keys.every((k) => k === "score:hl-weight"), keys.join());
  assert.notEqual(scorePrefixOf({ VERCEL_ENV: "production" }), weightPrefixOf({ VERCEL_ENV: "production" }));
  assert.equal(scorePrefixOf({ VERCEL_ENV: "preview" }), "score:preview:");
  assert.equal(scorePrefixOf({}), "score:local:");
});

test("a spent score minute leaves the REST's window untouched: the REST still reads its whole 600", async () => {
  // One Redis for both, as on rxn.gg: each reads its own key.
  const sets = new Map();
  const call = async (command) => {
    if (command[0] !== "EVAL") return 1;
    const [, , , key, now, , limit, cost, member, force] = command;
    const list = (sets.get(key) ?? []).filter(([at]) => at > now - 60_000);
    const used = list.reduce((s, [, c]) => s + c, 0);
    if (force !== 1 && used + cost > limit) return [0, used, 1_000, 60_000, 1];
    if (cost > 0) list.push([now, cost, member]);
    sets.set(key, list);
    return [1, used + cost, 0, 60_000, 1];
  };
  const score = budgetedInfo(async () => rows(2_000), scoreBudget(redisWindow(call, "score:"), memoryWindow(), () => 10));
  await score({ type: "userFills", user: STEADY });
  await score({ type: "historicalOrders", user: STEADY });
  await score({ type: "userFills", user: STEADY });
  await assert.rejects(score({ type: "userFills", user: STEADY }), (e) => e.code === "WEIGHT_SPENT", "360 spent: past the 300");
  const rest = redisWindow(call, "rxn:v1:");
  const taken = await rest.take("hl-weight", V1_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute, 60_000, 10);
  assert.equal(taken.ok, true, "the REST's minute is whole");
});

test("while Redis fails: this instance counts alone to half; without Redis at all, the whole", async () => {
  const broken = { take: async () => { throw new Error("redis down"); }, give: async () => { throw new Error("redis down"); } };
  const alone = memoryWindow();
  const info = budgetedInfo(async () => rows(2_000), scoreBudget(broken, alone, () => 7));
  await info({ type: "userFills", user: STEADY });
  await info({ type: "userFills", user: STEADY });
  await assert.rejects(info({ type: "userFills", user: STEADY }), (e) => e.code === "WEIGHT_SPENT", "240 + 20 > 150");
  assert.equal((await alone.take("hl-weight", 0, 1e9, 60_000, 7)).used, 240);

  const mine = memoryWindow();
  const solo = budgetedInfo(async () => rows(2_000), scoreBudget(null, mine, () => 7));
  await solo({ type: "userFills", user: STEADY });
  await solo({ type: "historicalOrders", user: STEADY });
  await solo({ type: "userFills", user: STEADY });
  await assert.rejects(solo({ type: "userFills", user: STEADY }), (e) => e.code === "WEIGHT_SPENT");
});

test("the score's own reads go through it: a whole page of a recorded account, and the next one waits for the minute", async () => {
  const window = memoryWindow();
  const info = budgetedInfo(recordedInfo, scoreBudget(window, memoryWindow(), () => 42, { perMinute: 30, alonePerMinute: 15 }));
  // A minute of 30 fits one read's own 20, never the page's three: the score says busy.
  await assert.rejects(readScore(info, STEADY, null, RECORDED_AT), (e) => e.code === "WEIGHT_SPENT");
  const roomy = budgetedInfo(recordedInfo, scoreBudget(memoryWindow(), memoryWindow(), () => 42));
  const d = await readScore(roomy, STEADY, null, RECORDED_AT);
  assert.ok(d.trades >= 20);
});
