/**
 * Elysium's arithmetic — facts about a token with their numbers and no verdict, the gap of HYPE's pool price
 * against HyperCore's mark, the way out said without a figure RXN cannot stand behind, what is too old to
 * stand for «now», the bridge's net flows day by day, and the transactions' estimate from sampled blocks.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { ageMsOf, blockTimeOf, bridgeFlows, canonicalAt, dayChangePct, ELYSIUM_FACTS, ELYSIUM_STALE, poolTotals, priceGap, sampleBlocks, spanWords, staleBy, tokenFacts, txPerDayEstimate, TX_SAMPLE_BLOCKS, TX_SAMPLE_BLOCKS_PUBLIC, wayOutWords as wayOutWordsOf } from "./elysium.ts";

const NOW = Date.UTC(2026, 10, 10, 12, 0, 0);
const CANONICAL = [
  { symbol: "WHYPE", address: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81" },
  { symbol: "USDC", address: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65" },
];
const facts = (over) => tokenFacts({ address: "0x1111111111111111111111111111111111111111", symbol: "PEPE", liquidityUsd: 50_000, createdAt: NOW - 86_400_000, top10Pct: null, now: NOW, canonical: CANONICAL, ...over });

test("facts: each with its number, in a fixed order, and none without a reading", () => {
  assert.deepEqual(facts({}), [], "a pool of $50 000 a day old has no fact");
  const all = facts({ liquidityUsd: 640, createdAt: NOW - 23 * 60_000, top10Pct: 82.345, symbol: "usdc" });
  assert.deepEqual(all.map((f) => f.code), ["liquidity-under-1k", "created-under-1h", "top10-holders", "symbol-of-canonical"]);
  assert.deepEqual(all.map((f) => f.value), [640, 23, 82.3, CANONICAL[1].address]);
  assert.equal(all[0].fact, "Liquidity $640, under $1,000.");
  assert.equal(all[1].fact, "Created 23 min ago, under 1 hour.");
  assert.equal(all[2].fact, "The 10 largest holders hold 82.3% of the supply.");
  assert.match(all[3].fact, /Symbol USDC, at another address than Elysium’s canonical USDC \(0xb47c/);
  // The thresholds are the boundaries: $1 000 and one hour are not «under».
  assert.deepEqual(facts({ liquidityUsd: ELYSIUM_FACTS.thinLiquidityUsd, createdAt: NOW - ELYSIUM_FACTS.youngMs }), []);
  // An unknown is never a fact: no liquidity read, no time, a share out of range.
  assert.deepEqual(facts({ liquidityUsd: null, createdAt: null, top10Pct: 140 }), []);
  assert.deepEqual(facts({ createdAt: NOW + 3_600_000 }), [], "a time from the future is no age");
  // The canonical token itself carries no copy fact, whatever case its address is written in.
  assert.deepEqual(facts({ symbol: "WHYPE", address: CANONICAL[0].address.toLowerCase() }), []);
  // No word of a verdict, ever.
  for (const f of all) assert.doesNotMatch(f.fact, /safe|danger|scam|rug|risky|avoid/i);
});

test("age and the canonical list", () => {
  assert.equal(ageMsOf(NOW - 5_000, NOW), 5_000);
  assert.equal(ageMsOf(NOW + 30_000, NOW), 0, "clock drift within a minute is now");
  assert.equal(ageMsOf(null, NOW), null);
  assert.equal(canonicalAt(CANONICAL[1].address.toUpperCase().replace("0X", "0x"), CANONICAL)?.symbol, "USDC");
  assert.equal(canonicalAt("0x0000000000000000000000000000000000000000", CANONICAL), null);
});

test("the gap: percent and bps of the reference; nothing without both prices", () => {
  assert.deepEqual(priceGap(47.5, 47.311), { pct: 0.399, bps: 39.9 });
  assert.deepEqual(priceGap(47, 47.311), { pct: -0.657, bps: -65.7 });
  assert.equal(priceGap(null, 47), null);
  assert.equal(priceGap(47, 0), null);
  assert.equal(priceGap(Number.NaN, 47), null);
});

test("the way out without a figure of RXN's own: a Relay quote of the amount at the moment, Elysium's own bridge's days as the bridge declares them", async () => {
  const engine = await import("node:fs").then((fs) => fs.readFileSync(new URL("./elysium.ts", import.meta.url), "utf8"));
  assert.doesNotMatch(engine.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), /relayCost|\b5\.5\b|\b[5-9]\s*%/, "no Relay percent and no days of its own in the engine's code");
  const wayOutWords = (gap) => wayOutWordsOf(5.5, gap);
  const way = "Leaving Elysium has two ways. Through Relay it costs what a quote of the amount says at that moment — a price that moves with the amount, the hour and the direction, so RXN gives no figure of its own for it. Through Elysium’s own bridge it takes about 5.5 days, with no fee for speed.";
  assert.equal(wayOutWords(), way);
  assert.equal(wayOutWords(null), way);
  assert.equal(wayOutWords(Number.NaN), way);
  assert.equal(wayOutWords(-0.657), `${way} This gap of 0.66% is not profit: what is left of it, if anything, is what such a quote and the pool’s depth leave.`);
  // Relay quoted leaving Elysium at −8.3 % on 11 November 2026. A gap of 7.5 % weighed against a written «5–7 %» was said
  // to be «larger than Relay's cost» — while that day's quote left −0.8 %. No gap is weighed against a written cost now.
  for (const gap of [7.5, -7.5, 9.14, 0.4, 5, 7, 12, -12]) {
    const words = wayOutWords(gap);
    assert.doesNotMatch(words, /larger than|smaller than|within|exceeds|covers|pays for|Relay’s cost/i, `${gap}: no comparison with a cost RXN does not hold`);
    assert.deepEqual(words.match(/-?\d+(?:\.\d+)?\s?%/g), [`${Number(Math.abs(gap).toFixed(2))}%`], `${gap}: the gap's own size is the only percent said`);
    // No gap is ever called a profit, and no way out fast or cheap.
    assert.doesNotMatch(words.replace("is not profit", ""), /profit|earn|fast|cheap|instant|free|risk-free|arbitrage/i);
  }
});

test("old is said as old: a head past a minute, a day's figure past two days, holders past a day — and nothing without a time", () => {
  assert.deepEqual(ELYSIUM_STALE, { headMs: 60_000, dayFigureMs: 2 * 86_400_000, holdersMs: 86_400_000 });
  assert.deepEqual(staleBy(NOW - 400, NOW, ELYSIUM_STALE.headMs), { ageMs: 400, stale: false });
  assert.deepEqual(staleBy(NOW - 60_000, NOW, ELYSIUM_STALE.headMs), { ageMs: 60_000, stale: false }, "a minute is the boundary, not past it");
  assert.deepEqual(staleBy(NOW - 600_000, NOW, ELYSIUM_STALE.headMs), { ageMs: 600_000, stale: true });
  assert.equal(staleBy(null, NOW, ELYSIUM_STALE.headMs), null, "no time is no age — never «fresh»");
  assert.equal(staleBy(NOW + 3_600_000, NOW, ELYSIUM_STALE.headMs), null, "a time from the future is no age");
  assert.deepEqual([45_000, 600_000, 5 * 3_600_000, 3 * 86_400_000].map(spanWords), ["45 s", "10 min", "5 h", "3 days"]);
});

test("the bridge's flows: the net of each day from what it held, sums of the days that rose and fell", () => {
  const day = (d) => Date.UTC(2026, 10, d) / 1000;
  const held = [
    { date: day(6), hype: 1_000, usd: 47_000 },
    { date: day(7), hype: 1_500, usd: 72_000 },
    { date: day(8), hype: 1_200, usd: 57_600 },
    { date: day(8) + 3_600, hype: 1_300, usd: 62_400 }, // the last answer of a day stands for it
    { date: day(9), hype: 1_300, usd: 61_100 },
    { date: day(10), hype: null, usd: 65_000 },
  ];
  const flows = bridgeFlows(held, 3);
  assert.deepEqual(flows.days.map((d) => [d.date, d.netHype, d.direction]), [
    ["2026-11-08", -200, "out"],
    ["2026-11-09", 0, "flat"],
    ["2026-11-10", null, "in"],
  ]);
  assert.equal(flows.days[0].netUsd, -9_600, "at the day's own price: 62 400 / 1 300 = 48");
  assert.equal(flows.days[2].netUsd, 3_900, "HYPE not counted: the change in dollars");
  assert.equal(flows.inHype, null, "a day without HYPE: the window's HYPE is not whole");
  assert.equal(flows.netUsd, -5_700);
  const whole = bridgeFlows(held.slice(0, 5), 7);
  assert.deepEqual([whole.inHype, whole.outHype, whole.netHype], [500, 200, 300]);
  assert.equal(whole.days.length, 3, "four days held: three changes");
  assert.deepEqual(bridgeFlows([], 7), { days: [], inHype: null, outHype: null, netHype: null, netUsd: null });
});

test("blocks: the time a block, the sample over 24 hours, and the estimate said as one", () => {
  assert.equal(blockTimeOf({ number: 200_000, timestamp: 1_000_000 }, { number: 190_000, timestamp: 990_000 }), 1);
  assert.equal(blockTimeOf({ number: 5, timestamp: 10 }, { number: 5, timestamp: 9 }), null);
  const sample = sampleBlocks(200_000, 1);
  assert.equal(sample.length, TX_SAMPLE_BLOCKS);
  assert.equal(sample[0], 200_000);
  assert.equal(sample.at(-1), 200_000 - 86_400);
  // Elysium's own pace — a block every 100 ms, 864 000 a day — and the smaller sample asked of the public RPC, over the same day.
  const fast = sampleBlocks(4_753_336, 0.1, TX_SAMPLE_BLOCKS_PUBLIC);
  assert.equal(fast.length, 8);
  assert.deepEqual([fast[0], fast.at(-1)], [4_753_336, 4_753_336 - 864_000]);
  // A chain younger than a day: from block 1.
  const young = sampleBlocks(1_000, 1);
  assert.equal(young.at(-1), 1);
  assert.ok(young.every((n) => n >= 1 && n <= 1_000));
  assert.deepEqual(sampleBlocks(0, 1), []);
  assert.deepEqual(txPerDayEstimate([3, 5, 4], 0.5, 1_000_000), { estimate: 691_200, meanPerBlock: 4, blocksIn24h: 172_800, sampled: 3 });
  assert.deepEqual(txPerDayEstimate([2, 2], 1, 1_000), { estimate: 2_000, meanPerBlock: 2, blocksIn24h: 1_000, sampled: 2 }, "a young chain: its blocks so far");
  assert.equal(txPerDayEstimate([], 1, 100), null);
  assert.equal(txPerDayEstimate([1], null, 100), null);
});

test("a day's change of TVL: the last point against the nearest a day before it", () => {
  const d = (h) => (NOW + h * 3_600_000) / 1000;
  assert.equal(dayChangePct([{ date: d(-48), value: 80 }, { date: d(-24), value: 100 }, { date: d(0), value: 125 }]), 25);
  assert.equal(dayChangePct([{ date: d(0), value: 125 }]), null);
  assert.equal(dayChangePct([{ date: d(-24), value: 0 }, { date: d(0), value: 5 }]), null);
});

test("a token's totals over its pools: sums of what the pools give, never a zero for what none gives", () => {
  const pools = [
    { liquidityUsd: 100, volume24hUsd: 10, buys24h: 3, sells24h: 2, createdAt: NOW - 5_000 },
    { liquidityUsd: null, volume24hUsd: 5, buys24h: null, sells24h: 1, createdAt: NOW - 9_000 },
  ];
  assert.deepEqual(poolTotals(pools), { liquidityUsd: 100, volume24hUsd: 15, buys24h: 3, sells24h: 3, trades24h: 6, firstAt: NOW - 9_000 });
  assert.deepEqual(poolTotals([]), { liquidityUsd: null, volume24hUsd: null, buys24h: null, sells24h: null, trades24h: null, firstAt: null });
});

test("the sample's earlier blocks from the head rounded to a stride — readings within ten minutes of blocks ask the same blocks", async () => {
  const { sampleAnchor, SAMPLE_STRIDE_BLOCKS } = await import("./elysium.ts");
  assert.equal(SAMPLE_STRIDE_BLOCKS, 6_000, "ten minutes of 100 ms blocks");
  assert.equal(sampleAnchor(4_753_336), 4_752_000);
  assert.equal(sampleAnchor(4_757_999), 4_752_000, "the same stride: the same blocks");
  assert.equal(sampleAnchor(4_758_000), 4_758_000);
  assert.equal(sampleAnchor(5_000), 5_000, "a chain younger than a stride: the head itself");
  assert.deepEqual(sampleBlocks(sampleAnchor(4_753_336), 0.1), sampleBlocks(sampleAnchor(4_757_000), 0.1));
});
