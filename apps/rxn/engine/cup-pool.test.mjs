import assert from "node:assert/strict";
import test from "node:test";

import { CASHBACK, fillCashbackMicro, fillKey } from "./cashback.ts";
import {
  bandWeight,
  CUP_POOL,
  cupFillOf,
  cupTallyOn,
  dayAllowanceOf,
  dayOf,
  daysOf,
  emptyCupTally,
  fillPartOf,
  isPerpCoin,
  notionalMicroOf,
  payoutsOf,
  perMillionOf,
  phaseOf,
  poolOf,
  qualityOf,
  seasonOf,
  splitMicro,
  standingsOf,
} from "./cup-pool.ts";

const A = "0x5555555555555555555555555555555555555555";
const MICRO = 1_000_000;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const FROM = Date.parse("2026-12-07T00:00:00Z");
/** Every fill with a builder fee proven RXN's (its placing transaction, or RXN's file). */
const RXNS = () => "rxn";

// A taker fill at the first tier through RXN: 2 bps to RXN, 4.5 bps to Hyperliquid (the figures of a real BTC fill).
const fill = (over = {}) => ({ at: FROM + HOUR, coin: "BTC", side: "B", px: "60733.0", sz: "0.03008", tid: 1, feeMicro: 1_187_450, builderFeeMicro: 365_369, feeToken: "USDC", pnlMicro: 0, ...over });
const TERMS = { shareBps: 3_000, partnerBps: 0 };

test("the rules: 28 days, the pool in whole steps, the split and the bands each summing to the whole", () => {
  assert.equal(CUP_POOL.days, 28);
  const { placeBps, rootBps, qualityBps } = CUP_POOL.split;
  assert.equal(placeBps + rootBps + qualityBps, 10_000);
  assert.equal(CUP_POOL.placeBands.reduce((s, b) => s + b.bps, 0), 10_000);
  assert.equal(CUP_POOL.quality.bands.reduce((s, b) => s + b.bps, 0), 10_000);
  for (const bands of [CUP_POOL.placeBands, CUP_POOL.quality.bands]) bands.forEach((b, i) => assert.equal(b.from, i === 0 ? 1 : bands[i - 1].to + 1));
  assert.deepEqual(seasonOf("2026-12-07"), { start: FROM, end: FROM + 28 * DAY, last: "2027-01-03" });
});

test("the season's phases: soon, live, settling while its last days' files are not final, then review", () => {
  const settle = CASHBACK.settleMs;
  assert.equal(phaseOf("2026-12-07", FROM - 1, settle), "soon");
  assert.equal(phaseOf("2026-12-07", FROM, settle), "live");
  assert.equal(phaseOf("2026-12-07", FROM + 28 * DAY - 1, settle), "live");
  assert.equal(phaseOf("2026-12-07", FROM + 28 * DAY, settle), "settling");
  assert.equal(phaseOf("2026-12-07", FROM + 30 * DAY, settle), "review");
});

test("perps only — the main dex's and a HIP-3 dex's —, never spot or an outcome", () => {
  for (const coin of ["BTC", "kPEPE", "xyz:NVDA", "flx:GOLD"]) assert.equal(isPerpCoin(coin), true, coin);
  for (const coin of ["@107", "PURR/USDC", "#12", "", "a b"]) assert.equal(isPerpCoin(coin), false, coin);
});

test("volume exactly from the decimals as written, never through a float; a fill's closed result read signed", () => {
  assert.equal(notionalMicroOf("60733.0", "0.03008"), 1_826_848_640);
  assert.equal(notionalMicroOf("0.1", "0.2"), 20_000);
  assert.equal(notionalMicroOf("0.000001", "0.5"), 0, "under a micro: rounded down");
  assert.equal(notionalMicroOf("1e3", "1"), null);
  assert.equal(notionalMicroOf("-1", "1"), null);
  const raw = { coin: "BTC", px: "60733.0", sz: "0.03008", side: "A", time: FROM + 1, fee: "1.18745", builderFee: "0.365369", tid: 7, feeToken: "USDC", closedPnl: "-12.5" };
  assert.equal(cupFillOf(raw).pnlMicro, -12_500_000);
  assert.equal(cupFillOf({ ...raw, closedPnl: undefined }).pnlMicro, 0);
  assert.equal(cupFillOf({ ...raw, closedPnl: "x" }), null);
});

test("one fill: the cashback and the partner's most come off RXN's fee first; the pool takes its share of the rest, never more", () => {
  const f = fill();
  assert.equal(fillCashbackMicro(f), 164_416, "0.9 bp of 2: the cashback of this fill");
  assert.deepEqual(fillPartOf(f, TERMS), { volumeMicro: 1_826_848_640, rxnMicro: 365_369, cashbackMicro: 164_416, partnerMicro: 0, poolMicro: 109_610 });
  const referred = fillPartOf(f, { shareBps: 3_000, partnerBps: 4_000 });
  assert.equal(referred.partnerMicro, 146_147);
  assert.equal(referred.poolMicro, 365_369 - 164_416 - 146_147);
  assert.equal(fillPartOf(f, { shareBps: 10_000, partnerBps: 0 }).poolMicro, 200_953);
  assert.equal(fillPartOf(f, { shareBps: 0, partnerBps: 0 }).poolMicro, 0);
  assert.equal(fillPartOf(f, { shareBps: 50_000, partnerBps: 0 }).poolMicro, 200_953);
  assert.equal(fillPartOf(f, { shareBps: -5, partnerBps: 0 }).poolMicro, 0);
});

test("what opens nothing: spot, a fee not in a dollar coin, a fill that paid RXN nothing", () => {
  assert.equal(fillPartOf(fill({ coin: "@107" }), TERMS), null);
  assert.equal(fillPartOf(fill({ feeToken: "HYPE" }), TERMS), null);
  assert.equal(fillPartOf(fill({ builderFeeMicro: 0 }), TERMS), null);
  assert.ok(fillPartOf(fill({ feeToken: "USDH", coin: "xyz:NVDA" }), TERMS));
});

test("the ceiling on every fill: the pool never takes past what the cashback and the partner leave of RXN's fee — random fills, every share", () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  for (let i = 0; i < 5_000; i += 1) {
    const rxn = Math.floor(rand() * 2_000_000);
    const exchange = Math.floor(rand() * 8_000_000) - 500_000;
    const f = fill({ builderFeeMicro: rxn, feeMicro: rxn + exchange, px: String(1 + Math.floor(rand() * 90_000)), sz: (rand() * 3).toFixed(5) });
    const terms = { shareBps: Math.floor(rand() * 12_000), partnerBps: Math.floor(rand() * 2) * [2_500, 4_000][Math.floor(rand() * 2)] };
    const part = fillPartOf(f, terms);
    if (!part) continue;
    assert.ok(part.poolMicro >= 0);
    assert.ok(part.poolMicro <= Math.max(0, part.rxnMicro - part.cashbackMicro - part.partnerMicro), `fill ${i}: the pool past what is left`);
    if (terms.partnerBps <= 10_000 - CASHBACK.rxnCapBps) assert.ok(part.cashbackMicro + part.partnerMicro + part.poolMicro <= part.rxnMicro, `fill ${i}: more out than RXN took`);
    if (part.cashbackMicro + part.partnerMicro >= part.rxnMicro) assert.equal(part.poolMicro, 0);
  }
});

test("an ambassador's 40 % on a fill whose cashback is at its ceiling: more than RXN took before any pool, and the pool takes nothing", () => {
  const part = fillPartOf(fill({ feeMicro: 1_300_000, builderFeeMicro: 200_000 }), { shareBps: 3_000, partnerBps: 4_000 });
  assert.deepEqual([part.cashbackMicro, part.partnerMicro, part.poolMicro], [150_000, 80_000, 0]);
});

test("whose a fill is: its verdict — RXN's counts, another builder's adds nothing, a preliminary one is listed", () => {
  const f = fill({ at: Date.parse("2026-12-07T11:56:51.300Z"), px: "60392.0", sz: "0.0003", builderFeeMicro: 3_623 });
  assert.equal(cupTallyOn(emptyCupTally(A, FROM), [f], FROM + DAY, RXNS, TERMS).fills, 1);
  const not = cupTallyOn(emptyCupTally(A, FROM), [f], FROM + DAY, () => "not", TERMS);
  assert.deepEqual([not.fills, not.unprovenMicro, not.volumeMicro], [0, 0, 0], "another builder's order: not RXN's, nothing listed");
  const prelim = cupTallyOn(emptyCupTally(A, FROM), [f], FROM + DAY, () => "preliminary", TERMS);
  assert.equal(prelim.fills, 0);
  assert.equal(prelim.unprovenMicro, notionalMicroOf("60392.0", "0.0003"), "preliminary: listed apart, never counted");
  assert.equal(prelim.through, FROM + DAY - 1, "the reading moves on past it");
  // A fill with no builder fee is never asked about.
  let asked = 0;
  cupTallyOn(emptyCupTally(A, FROM), [fill({ builderFeeMicro: 0 })], FROM + DAY, () => (asked++, "rxn"), TERMS);
  assert.equal(asked, 0);
});

test("a wallet's season, fill by fill: proven fills only, each counted once; days count from $1,000 traded", () => {
  const day2 = FROM + DAY + 60_000;
  const fills = [
    fill({ tid: 1 }),
    fill({ tid: 2, at: day2, px: "60000", sz: "0.5" }),
    fill({ tid: 3, at: day2, coin: "@107" }),
    fill({ tid: 4, at: day2 + 1, builderFeeMicro: 0, feeMicro: 900_000 }),
    fill({ tid: 5, at: FROM - 1 }),
    fill({ tid: 6, at: FROM + 28 * DAY }),
  ];
  const until = FROM + 28 * DAY;
  const t = cupTallyOn(emptyCupTally(A, FROM), fills, until, RXNS, TERMS);
  assert.equal(t.fills, 2);
  assert.equal(t.volumeMicro, 1_826_848_640 + 30_000 * MICRO);
  assert.deepEqual(t.dayVolume, { "2026-12-07": 1_826_848_640, "2026-12-08": 30_000 * MICRO });
  assert.equal(daysOf(t), 2);
  assert.equal(daysOf({ dayVolume: { "2026-12-07": 999 * MICRO, "2026-12-08": 1_000 * MICRO } }), 1, "a dust trade is no trading day");
  assert.equal(t.firstAt, FROM + HOUR);
  assert.equal(t.through, until - 1);
  assert.deepEqual(cupTallyOn(t, fills, until, RXNS, TERMS), t, "nothing counted twice");
});

test("the result of the fills through RXN: closed PnL less each fill's whole fee, its high and its deepest fall", () => {
  const fills = [fill({ tid: 1, pnlMicro: 0 }), fill({ tid: 2, at: FROM + 2 * HOUR, pnlMicro: 100 * MICRO }), fill({ tid: 3, at: FROM + 3 * HOUR, pnlMicro: -40 * MICRO }), fill({ tid: 4, at: FROM + 4 * HOUR, pnlMicro: 10 * MICRO })];
  const t = cupTallyOn(emptyCupTally(A, FROM), fills, FROM + DAY, RXNS, TERMS);
  const fee = 1_187_450;
  assert.equal(t.pnlMicro, 70 * MICRO - 4 * fee);
  assert.equal(t.peakMicro, 100 * MICRO - 2 * fee);
  assert.equal(t.drawdownMicro, 40 * MICRO + fee);
  const q = qualityOf(t);
  // The fall ($41.19) is under the floor ($50): the result is set against $50.
  assert.equal(q.scoreMilli, Math.floor(((70 * MICRO - 4 * fee) * 1000) / (50 * MICRO)));
  assert.equal(qualityOf({ pnlMicro: 300 * MICRO, drawdownMicro: 120 * MICRO }).scoreMilli, 2_500);
  assert.equal(qualityOf({ pnlMicro: 10 * MICRO, drawdownMicro: 0 }).scoreMilli, 200, "a fall is at least $50: a tiny clean gain does not top the table");
});

test("the result takes every perp fill of the wallet: a loss closed on another page, with no builder, still counts; volume only what is proven", () => {
  // Wins closed through RXN, the loss closed elsewhere with no builder fee, and a spot fill that moves nothing.
  const fills = [
    fill({ tid: 1, pnlMicro: 300 * MICRO }),
    fill({ tid: 2, at: FROM + 2 * HOUR, pnlMicro: -500 * MICRO, builderFeeMicro: 0, feeMicro: 2 * MICRO }),
    fill({ tid: 3, at: FROM + 3 * HOUR, coin: "@107", pnlMicro: 0, feeMicro: 0 }),
  ];
  const t = cupTallyOn(emptyCupTally(A, FROM), fills, FROM + DAY, RXNS, TERMS);
  assert.equal(t.pnlMicro, 300 * MICRO - 1_187_450 - 500 * MICRO - 2 * MICRO);
  assert.equal(t.drawdownMicro, 502 * MICRO);
  assert.equal(t.fills, 1, "only the proven fill opens volume");
  assert.equal(t.volumeMicro, notionalMicroOf("60733.0", "0.03008"));
  assert.ok(qualityOf(t).pnlMicro < 0, "the hidden loss sinks the result");
});

test("a page that ends inside a millisecond: the fills at its edge are counted once", () => {
  const at = FROM + 10_000;
  const page1 = [fill({ tid: 1, at }), fill({ tid: 2, at })];
  const t1 = cupTallyOn(emptyCupTally(A, FROM), page1, at + 1, RXNS, TERMS);
  assert.equal(t1.fills, 2);
  assert.equal(t1.through, at);
  assert.equal(cupTallyOn(t1, [...page1, fill({ tid: 3, at })], at + 1, RXNS, TERMS).fills, 3);
});

test("the pool: whole steps of what accrued, the next step's volume read back from the rate counted", () => {
  const tally = (poolMicro, volumeMicro, day = "2026-12-07") => ({ ...emptyCupTally(A, FROM), poolMicro, volumeMicro, rxnMicro: poolMicro * 4, cashbackMicro: poolMicro, dayPool: { [day]: poolMicro } });
  const p = poolOf([tally(150 * MICRO, 2_000_000 * MICRO), tally(100 * MICRO, 1_000_000 * MICRO)]);
  assert.equal(p.accruedMicro, 250 * MICRO);
  assert.equal(p.poolMicro, 200 * MICRO);
  assert.equal(p.toNextMicro, 50 * MICRO);
  assert.equal(p.stepVolumeMicro, 1_200_000 * MICRO);
  assert.equal(p.toNextVolumeMicro, 600_000 * MICRO);
  assert.equal(p.heldMicro, 0);
  assert.equal(poolOf([]).stepVolumeMicro, null);
  const capped = poolOf([tally(950 * MICRO, 1_000_000 * MICRO)], { ...CUP_POOL, capMicro: 500 * MICRO });
  assert.equal(capped.poolMicro, 500 * MICRO);
  assert.equal(capped.toNextMicro, null);
});

test("never past RXN's own income: each day RXN's fee on the fills counted is held to what RXN's builder earned that day — the share each fill was counted at stands", () => {
  const tally = (dayPool, dayRxn) => ({ ...emptyCupTally(A, FROM), dayPool, dayRxn, poolMicro: Object.values(dayPool).reduce((s, v) => s + v, 0) });
  // Counted at 30 % and 10 %: the 7th's fills say $2,000 of RXN's fee, the 8th's $100, the 9th's $140.
  const main = tally({ "2026-12-07": 300 * MICRO, "2026-12-08": 50 * MICRO, "2026-12-09": 70 * MICRO }, { "2026-12-07": 1_000 * MICRO, "2026-12-08": 100 * MICRO, "2026-12-09": 140 * MICRO });
  const community = tally({ "2026-12-07": 100 * MICRO }, { "2026-12-07": 1_000 * MICRO });
  // RXN earned $1,500 on the 7th — three quarters of the $2,000 the fills say: the 7th's pool cut by a quarter; $1,000 on
  // the 8th, past its $100; the 9th not reported yet.
  const allowance = dayAllowanceOf([main, community], { "2026-12-07": 1_500 * MICRO, "2026-12-08": 1_000 * MICRO });
  assert.deepEqual(allowance["2026-12-07"], { total: 400 * MICRO, allowed: 300 * MICRO, reported: true });
  assert.deepEqual(allowance["2026-12-08"], { total: 50 * MICRO, allowed: 50 * MICRO, reported: true });
  assert.deepEqual(allowance["2026-12-09"], { total: 70 * MICRO, allowed: 0, reported: false });
  const a = poolOf([main], CUP_POOL, allowance);
  const b = poolOf([community], CUP_POOL, allowance);
  assert.equal(a.accruedMicro, 225 * MICRO + 50 * MICRO, "the 7th cut by a quarter, the 8th whole, the 9th waits");
  assert.equal(b.accruedMicro, 75 * MICRO);
  // The 9th may still come in; the 7th's quarter is cut for good — the page says the two apart.
  assert.equal(a.heldMicro, 70 * MICRO);
  assert.equal(a.cutMicro, 75 * MICRO);
  // No share in it: a share lowered or taken away later never reaches back into a day already counted.
  assert.equal(dayAllowanceOf.length, 2);
});

test("the season's sum: the pool is never more than RXN's fee less the cashback and the partners — whole wallets, random seasons", () => {
  let seed = 11;
  const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  for (let season = 0; season < 40; season += 1) {
    const terms = { shareBps: Math.floor(rand() * 10_001), partnerBps: rand() < 0.5 ? 0 : 2_500 };
    const tallies = [];
    for (let w = 0; w < 12; w += 1) {
      const fills = Array.from({ length: 30 }, (_, i) => {
        const rxn = Math.floor(rand() * 900_000);
        return fill({ tid: i, at: FROM + Math.floor(rand() * 27 * DAY), builderFeeMicro: rxn, feeMicro: rxn + Math.floor(rand() * 3_000_000), px: String(100 + Math.floor(rand() * 50_000)), sz: (rand() * 2).toFixed(4), pnlMicro: Math.floor((rand() - 0.5) * 200 * MICRO) });
      });
      tallies.push(cupTallyOn(emptyCupTally(`0x${String(w).padStart(40, "0")}`, FROM), fills, FROM + 28 * DAY, RXNS, terms));
    }
    const pool = poolOf(tallies);
    assert.ok(pool.poolMicro + pool.cashbackMicro + pool.partnerMicro <= pool.earnedMicro, `season ${season}: past what RXN earned`);
    const standings = standingsOf(tallies.map((t) => ({ address: t.user, tally: t, complete: true })));
    const paid = payoutsOf(pool.poolMicro, standings);
    assert.equal(paid.paidMicro + paid.leftMicro, pool.poolMicro, "every micro of the pool accounted for");
  }
});

test("in the cup, the pool instead of cashback: half of RXN's fee — $100 a million, as a large exchange's cup — and RXN keeps the rest", () => {
  const f = fill();
  assert.equal(fillPartOf(f, { shareBps: 5_000, partnerBps: 0, cashback: false }).cashbackMicro, 0);
  const cup = perMillionOf(5_000, 0, CUP_POOL, false);
  assert.deepEqual([cup.rxnMicro, cup.cashbackMicro, cup.poolMicro, cup.keptMicro, cup.stepVolumeMicro], [200 * MICRO, 0, 100 * MICRO, 100 * MICRO, 1_000_000 * MICRO]);
  // A partner's trader: the partners' most kept back first — $100 still to the pool.
  const partner = perMillionOf(5_000, 4_000, CUP_POOL, false);
  assert.deepEqual([partner.partnerMicro, partner.poolMicro, partner.keptMicro], [80 * MICRO, 100 * MICRO, 20 * MICRO]);
});

test("a million dollars of taker volume at the first tier: RXN's $200, the cashback's $90, the partner's part and the pool's", () => {
  const off = perMillionOf(0, 0);
  assert.deepEqual([off.rxnMicro, off.cashbackMicro, off.poolMicro, off.keptMicro], [200 * MICRO, 90 * MICRO, 0, 110 * MICRO]);
  const own = perMillionOf(2_500, 0);
  assert.deepEqual([own.poolMicro, own.keptMicro, own.stepVolumeMicro], [50 * MICRO, 60 * MICRO, 2_000_000 * MICRO]);
  const partner25 = perMillionOf(2_500, 2_500);
  assert.deepEqual([partner25.partnerMicro, partner25.poolMicro, partner25.keptMicro], [50 * MICRO, 50 * MICRO, 10 * MICRO]);
  assert.equal(perMillionOf(2_500, 4_000).poolMicro, 30 * MICRO);
});

test("the tables: the gate (volume, $1,000 days, a whole history), places by volume with ties shared, quality from RXN's fills", () => {
  const t = (user, volumeUsd, days, pnlUsd = 0, ddUsd = 0) => ({ ...emptyCupTally(user, FROM), volumeMicro: volumeUsd * MICRO, dayVolume: Object.fromEntries(Array.from({ length: days }, (_, i) => [dayOf(FROM + i * DAY), (volumeUsd / Math.max(1, days)) * MICRO])), pnlMicro: pnlUsd * MICRO, drawdownMicro: ddUsd * MICRO });
  const entries = [
    { address: "0xa", tally: t("0xa", 50_000, 5, 500, 100), complete: true },
    { address: "0xb", tally: t("0xb", 80_000, 5, -200, 300), complete: true },
    { address: "0xc", tally: t("0xc", 50_000, 2, 900, 50), complete: true },
    { address: "0xd", tally: t("0xd", 9_000, 9), complete: true },
    { address: "0xe", tally: t("0xe", 99_000, 9, 100, 10), complete: false },
    { address: "0x1", tally: t("0x1", 99_000, 9), complete: true },
    { address: "0xf", tally: t("0xf", 0, 0), complete: true },
  ];
  const rows = standingsOf(entries, CUP_POOL, new Set(["0x1"]));
  assert.deepEqual(
    rows.map((r) => [r.address, r.place, r.miss, r.qualityPlace, r.qualityMiss]),
    [
      ["0xb", 1, null, null, "loss"],
      ["0xa", 2, null, 1, null],
      ["0xc", 2, null, null, "days"],
      ["0x1", null, "excluded", null, null],
      ["0xe", null, "incomplete", null, null],
      ["0xd", null, "volume", null, null],
    ],
  );
});

test("weights of the bands; a split in whole micro with an exact sum", () => {
  assert.equal(bandWeight(1, CUP_POOL.placeBands), 2_000);
  assert.equal(bandWeight(4, CUP_POOL.placeBands), 2_500 / 7);
  assert.equal(bandWeight(201, CUP_POOL.placeBands), 0);
  assert.deepEqual(splitMicro(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(splitMicro(100, [0, 0]), [0, 0]);
  assert.equal(splitMicro(1_000_003, [Math.sqrt(2), Math.sqrt(3), Math.PI]).reduce((s, v) => s + v, 0), 1_000_003);
});

const row = (address, place, volumeUsd, over = {}) => ({ address, volumeMicro: volumeUsd * MICRO, days: 3, miss: null, place, quality: { pnlMicro: 0, drawdownMicro: 0, scoreMilli: 0 }, qualityMiss: "loss", qualityPlace: null, ...over });

test("prizes: the place part by bands — places no one holds give theirs to the places held —, √volume, quality; never more than the pool", () => {
  const out = payoutsOf(1_000 * MICRO, [row("0xa", 1, 400_000), row("0xb", 2, 100_000, { qualityMiss: null, qualityPlace: 1 }), row("0xc", null, 5_000, { miss: "volume" })]);
  assert.equal(out.payouts.length, 2);
  const [a, b] = out.payouts;
  assert.equal(a.placeMicro, 375 * MICRO);
  assert.equal(b.placeMicro, 225 * MICRO);
  assert.equal(a.rootMicro + b.rootMicro, 100 * MICRO);
  assert.equal(b.qualityMicro, 300 * MICRO);
  assert.equal(out.paidMicro, 1_000 * MICRO);
});

test("no one in the quality table: its part goes to the places; no one past the gate: nothing paid, all left", () => {
  const out = payoutsOf(500 * MICRO, [row("0xa", 1, 50_000)]);
  assert.equal(out.payouts[0].micro, 500 * MICRO);
  const none = payoutsOf(500 * MICRO, [row("0xa", null, 50_000, { miss: "days" })]);
  assert.deepEqual([none.paidMicro, none.leftMicro], [0, 500 * MICRO]);
});

test("tied places share; a share under a dollar goes to the shares above it — the whole pool is paid", () => {
  const out = payoutsOf(100 * MICRO, [row("0xa", 1, 50_000), row("0xb", 1, 50_000)]);
  assert.equal(out.payouts[0].placeMicro, out.payouts[1].placeMicro);
  const many = Array.from({ length: 300 }, (_, i) => row(`0x${i}`, i + 1, 100_000 - i));
  const big = payoutsOf(100 * MICRO, many);
  assert.equal(big.payouts.filter((p) => p.micro > 0 && p.micro < MICRO).length, 0, "nothing under a dollar is sent");
  assert.equal(big.paidMicro, 100 * MICRO, "and nothing is held back");
});
