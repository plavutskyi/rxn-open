/**
 * Recorded answers of Hyperliquid's public info for the skill passport and the agent's memory, without the
 * network. Made up in Hyperliquid's own shapes (`userFillsByTime`, `userFunding`, `candleSnapshot`, as the agents' ledger
 * reads them, `apps/rxn/lib/agents/fills.ts`): no live read of Hyperliquid went into them, and RXN's house
 * agents had no live fills under a skill yet. Nothing here is a real account's.
 *
 * The house agent Trend Rider (number 2) on two Demo accounts, from 3 to 11 November 2026:
 *
 * - **v1** of its skill (`trend-rider-4h`, RXN's own file): 12 closed trades on BTC and ETH — closed by its own order, an
 *   SL of its bracket's shape, RXN's Guard, a TP, by hand — one open, and one on SOL, a market the skill does not name;
 * - **v2** (a test version, `previous` chained to v1): 3 trades, the last of them liquidated;
 * - one trade opened by a bracket (no room for a mark: the agent's, under no skill), one opened without a builder fee
 *   (not counted), a close of part of a position by hand, an add to a position, and 2 100 of the person's own fills on
 *   another market on the second account — so the fills come in two pages;
 * - funding every hour a position was held; hourly candles of BTC, ETH and SOL.
 *
 * `recordedInfo()` answers a request as Hyperliquid would: of an account's last 10 000 fills only (older ones it no
 * longer answers), those of the window, oldest first, at most 2 000 a page; funding at most 500. `change` edits the
 * answers first — one fill's price, say — for the tests of the recount; `flood` adds many small fills of the person's
 * own, for the tests of the history Hyperliquid no longer shows.
 */

import { skillHashOf, skillMarkOf, skillOperationId } from "./skill.ts";

export const FROM = Date.UTC(2026, 10, 3);
export const TO = Date.UTC(2026, 10, 11);
export const N = 2;
export const AGENT = { id: "trend-rider", n: N };
export const DEMO_A = "0x00000000000000000000000000000000000de0a1";
export const DEMO_B = "0x00000000000000000000000000000000000de0b2";
const HOUR = 3_600_000;
const MIN = 60_000;

/** RXN's first skill for Trend Rider, as `apps/rxn/lib/skills/house.ts` publishes it (a test holds them equal). */
export const V1 = {
  format: "rxn-skill/1",
  name: "trend-rider-4h",
  version: 1,
  previous: null,
  author: "rxn",
  markets: ["BTC", "ETH"],
  rules: [
    "Every hour, read get_candles at 4h for BTC and ETH, the last 60 candles, and their 14-candle ATR.",
    "Long when the close is above the 20 and the 50 average and the 20 is rising; short in the mirror case.",
    "Nothing otherwise, and one position a market.",
    "Before each entry, call recall_trades for this market and side and read the losses first.",
    "Enter at market (IOC) as an order alone, then at once set the stop on the exchange 2 ATR away with preview_protection.",
    "Risk a tenth of the budget per trade, at most 3x leverage.",
    "Once price is 1.5 times the risk in profit, move the stop to the entry, then keep it 2 ATR behind.",
    "Close when the close crosses the 20 average.",
  ],
  limits: { maxLeverage: 3, stopRequired: true },
};

/** A second version for the tests: one rule changed, chained to v1. */
export const V2 = { ...V1, version: 2, previous: skillHashOf(V1), rules: V1.rules.map((r) => (r === "Close when the close crosses the 20 average." ? "Close when the close crosses the 50 average." : r)) };

export const MARK_V1 = skillMarkOf(V1);
export const MARK_V2 = skillMarkOf(V2);

/** Random bytes from a seed: the same ids every run. */
function seeded(seed) {
  let x = seed >>> 0 || 1;
  return (bytes) => {
    for (let i = 0; i < bytes.length; i += 1) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      bytes[i] = x & 0xff;
    }
    return bytes;
  };
}
let random = seeded(154);
const hex = (n) => Array.from(random(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

const n6 = N.toString(16).padStart(6, "0");
/** The ids each kind of order carries. */
const ids = {
  skill: (mark) => skillOperationId(N, mark, random),
  plain: () => `0x72786e6100${n6}${hex(7)}00`,
  bracket: () => `0x72786e6578697473a6${n6}${hex(3)}`,
  guard: () => `0x72786e6775617264${hex(7)}00`,
};

let tid = 9_000_000;
let oid = 410_000_000;
const PRICES = { BTC: 104_000, ETH: 3_600, SOL: 180, HYPE: 40 };

/** A fill in Hyperliquid's shape. Fees: 4.5 bps the venue's, and 0.5 bps the builder's when `builder`. */
function fill({ user, time, coin, side, px, sz, start, cloid = null, builder = true, liquidated = false }) {
  const notional = px * sz;
  const builderFee = builder ? notional * 0.00005 : 0;
  const fee = notional * 0.00045 + builderFee;
  tid += 1;
  oid += 1;
  const out = {
    coin,
    px: String(px),
    sz: String(sz),
    side,
    time,
    startPosition: String(start),
    dir: start === 0 ? (side === "B" ? "Open Long" : "Open Short") : "Close",
    closedPnl: "0.0",
    hash: `0x${tid.toString(16).padStart(8, "0")}${"ab".repeat(28)}`,
    oid,
    crossed: true,
    fee: fee.toFixed(6),
    tid,
    feeToken: "USDC",
    ...(cloid ? { cloid } : {}),
    ...(builder ? { builderFee: builderFee.toFixed(6) } : {}),
    ...(liquidated ? { liquidation: { liquidatedUser: user, markPx: String(px), method: "market" } } : {}),
  };
  return out;
}

/**
 * A trade of the agent: in at `px1`, out at `px2` after `hold` minutes, by `exit` — its own order (`agent`), an SL or TP
 * of its bracket's shape (`stop`, `tp`), the Guard (`guard`), the person (`hand`), the venue (`liquidation`); `open` —
 * not closed. `by` — the opening order's id.
 */
function trade({ user, coin, long = true, at, hold, px1, px2, sz, by, exit, builder = true, mark = MARK_V1 }) {
  const side = long ? "B" : "A";
  const back = long ? "A" : "B";
  const q = long ? sz : -sz;
  const out = [fill({ user, time: at, coin, side, px: px1, sz, start: 0, cloid: by, builder })];
  if (exit === "open") return out;
  const close = { user, time: at + hold * MIN, coin, side: back, px: px2, sz, start: q };
  const cloid = exit === "agent" ? ids.skill(mark) : exit === "stop" ? `${ids.bracket()}02` : exit === "tp" ? `${ids.bracket()}01` : exit === "guard" ? ids.guard() : null;
  out.push(fill({ ...close, cloid, builder: exit === "agent", liquidated: exit === "liquidation" }));
  return out;
}

const day = (d, h) => FROM + d * 24 * HOUR + h * HOUR;

/** The fills Hyperliquid still answers of an account: its last 10 000. */
export const VISIBLE_FILLS = 10_000;

/**
 * `count` small fills of the person's own on HYPE on `user`'s account, one every `everyMs` from `at`, no builder fee and
 * no tag: what pushes an account's older fills past the last 10 000 Hyperliquid answers.
 */
export function flood(fills, user, count, at, everyMs = 1_000) {
  const list = fills.get(user);
  let n = 70_000_000;
  for (let i = 0; i < count; i += 1) {
    n += 1;
    list.push({ coin: "HYPE", px: "40", sz: "1", side: i % 2 ? "A" : "B", time: at + i * everyMs, startPosition: String(i % 2), dir: i % 2 ? "Close Long" : "Open Long", closedPnl: "0.0", hash: `0x${n.toString(16).padStart(8, "0")}${"cd".repeat(28)}`, oid: n, crossed: true, fee: "0.0072", tid: n, feeToken: "USDC" });
  }
  list.sort((x, y) => x.time - y.time || x.tid - y.tid);
}

/** The recorded fills, per account. */
export function recordedFills() {
  random = seeded(154);
  tid = 9_000_000;
  oid = 410_000_000;
  const a = [];
  const b = [];
  const v1 = () => ids.skill(MARK_V1);
  const v2 = () => ids.skill(MARK_V2);
  // v1: twelve closed trades — five lose — and one still open.
  const plan = [
    { coin: "BTC", long: true, px2: 104_900, exit: "agent" },
    { coin: "ETH", long: true, px2: 3_560, exit: "stop" },
    { coin: "BTC", long: false, px2: 103_100, exit: "agent" },
    { coin: "ETH", long: false, px2: 3_655, exit: "guard" },
    { coin: "BTC", long: true, px2: 105_400, exit: "tp" },
    { coin: "ETH", long: true, px2: 3_640, exit: "agent" },
    { coin: "BTC", long: true, px2: 103_300, exit: "stop" },
    { coin: "ETH", long: false, px2: 3_540, exit: "hand" },
    { coin: "BTC", long: false, px2: 104_350, exit: "agent" },
    { coin: "ETH", long: true, px2: 3_660, exit: "agent" },
    { coin: "BTC", long: true, px2: 104_700, exit: "agent" },
    { coin: "ETH", long: true, px2: 3_590, exit: "agent" },
  ];
  plan.forEach((p, i) => {
    const user = i % 3 === 2 ? DEMO_B : DEMO_A;
    const sz = p.coin === "BTC" ? 0.01 : 0.3;
    (user === DEMO_A ? a : b).push(...trade({ user, coin: p.coin, long: p.long, at: day(Math.floor(i / 2), 2 + (i % 2) * 9), hold: 95 + i * 11, px1: PRICES[p.coin], px2: p.px2, sz, by: v1(), exit: p.exit }));
  });
  // v1 on SOL — a market its file does not name.
  a.push(...trade({ user: DEMO_A, coin: "SOL", at: day(6, 4), hold: 60, px1: 180, px2: 183, sz: 5, by: v1(), exit: "agent" }));
  // v1, still open at the end: an add to it, and funding on it.
  a.push(fill({ user: DEMO_A, time: day(7, 20), coin: "BTC", side: "B", px: 104_200, sz: 0.01, start: 0, cloid: v1() }));
  a.push(fill({ user: DEMO_A, time: day(7, 21), coin: "BTC", side: "B", px: 104_400, sz: 0.01, start: 0.01, cloid: v1() }));
  // v2: three trades from the sixth day — the last liquidated.
  b.push(...trade({ user: DEMO_B, coin: "ETH", at: day(6, 1), hold: 120, px1: 3_600, px2: 3_630, sz: 0.3, by: v2(), exit: "agent", mark: MARK_V2 }));
  b.push(...trade({ user: DEMO_B, coin: "BTC", long: false, at: day(6, 8), hold: 200, px1: 104_000, px2: 104_600, sz: 0.01, by: v2(), exit: "stop" }));
  b.push(...trade({ user: DEMO_B, coin: "ETH", at: day(7, 3), hold: 300, px1: 3_600, px2: 3_420, sz: 0.3, by: v2(), exit: "liquidation" }));
  // A trade a bracket opened — the agent's, under no skill — and one opened without a builder fee: not counted.
  a.push(...trade({ user: DEMO_A, coin: "ETH", at: day(5, 15), hold: 80, px1: 3_600, px2: 3_570, sz: 0.3, by: `${ids.bracket()}00`, exit: "stop" }));
  a.push(...trade({ user: DEMO_A, coin: "BTC", at: day(5, 18), hold: 40, px1: 104_000, px2: 104_100, sz: 0.01, by: v1(), exit: "agent", builder: false }));
  // The person's own: part of an agent's position closed by hand (v1 on ETH, then the rest by the agent), and 2 100
  // fills on HYPE on the second account, one a minute.
  b.push(fill({ user: DEMO_B, time: day(7, 12), coin: "ETH", side: "B", px: 3_600, sz: 0.4, start: 0, cloid: v1() }));
  b.push(fill({ user: DEMO_B, time: day(7, 13), coin: "ETH", side: "A", px: 3_620, sz: 0.1, start: 0.4, cloid: null, builder: false }));
  b.push(fill({ user: DEMO_B, time: day(7, 14), coin: "ETH", side: "A", px: 3_610, sz: 0.3, start: 0.3, cloid: ids.skill(MARK_V1) }));
  for (let i = 0; i < 2_100; i += 1) b.push(fill({ user: DEMO_B, time: day(2, 0) + i * MIN, coin: "HYPE", side: i % 2 ? "A" : "B", px: 40 + (i % 7) / 10, sz: 1, start: i % 2 ? 1 : 0, builder: false }));
  return new Map([
    [DEMO_A, a.sort((x, y) => x.time - y.time || x.tid - y.tid)],
    [DEMO_B, b.sort((x, y) => x.time - y.time || x.tid - y.tid)],
  ]);
}

/** Funding every hour a position of the agent's was held: its position then, and what it paid (longs pay). */
export function recordedFunding(fills = recordedFills()) {
  const out = new Map();
  for (const [user, list] of fills) {
    const rows = [];
    const pos = new Map();
    const events = [...list].sort((x, y) => x.time - y.time);
    for (let h = FROM + HOUR; h < TO; h += HOUR) {
      for (const f of events) if (f.time < h && f.time >= h - HOUR) pos.set(f.coin, Number(f.startPosition) + (f.side === "B" ? 1 : -1) * Number(f.sz));
      for (const [coin, szi] of pos) {
        if (Math.abs(szi) < 1e-12 || coin === "HYPE") continue;
        const px = PRICES[coin];
        rows.push({ time: h, hash: "0x" + "0".repeat(64), delta: { type: "funding", coin, usdc: (-szi * px * 0.0000125).toFixed(6), szi: String(szi), fundingRate: "0.0000125", nSamples: null } });
      }
    }
    out.set(user, rows);
  }
  return out;
}

/** Hourly candles of a market over the window and the day before it: a range that grows towards the end. */
export function recordedCandles(coin) {
  const base = PRICES[coin] ?? 100;
  const rows = [];
  for (let t = FROM - 200 * 24 * HOUR; t < TO; t += HOUR) {
    const wide = t < FROM ? 0.004 : 0.004 + ((t - FROM) / (TO - FROM)) * 0.008;
    rows.push({ t, T: t + HOUR - 1, s: coin, i: "1h", o: String(base), c: String(base), h: String(base * (1 + wide / 2)), l: String(base * (1 - wide / 2)), v: "1", n: 1 });
  }
  return rows;
}

/**
 * Hyperliquid's public info over the recorded answers: `info(body)` answers as the venue would, and `calls` lists what
 * was asked. `change(fills, funding)` edits the answers before any is given.
 */
export function recordedInfo({ change } = {}) {
  const fills = recordedFills();
  const funding = recordedFunding(fills);
  if (change) change(fills, funding);
  const calls = [];
  const info = async (body) => {
    calls.push(body);
    const between = (rows, time) => rows.filter((r) => time(r) >= body.startTime && time(r) <= body.endTime).sort((x, y) => time(x) - time(y));
    // Hyperliquid answers only an account's last 10 000 fills.
    const visible = (rows) => [...rows].sort((x, y) => x.time - y.time || x.tid - y.tid).slice(-VISIBLE_FILLS);
    if (body.type === "userFillsByTime") return between(visible(fills.get(String(body.user).toLowerCase()) ?? []), (r) => r.time).slice(0, 2_000).map((r) => ({ ...r }));
    if (body.type === "userFunding") return between(funding.get(String(body.user).toLowerCase()) ?? [], (r) => r.time).slice(0, 500).map((r) => ({ ...r }));
    if (body.type === "candleSnapshot") return recordedCandles(body.req.coin).filter((c) => c.t >= body.req.startTime && c.t <= body.req.endTime).slice(-5_000);
    throw new Error(`not recorded: ${body.type}`);
  };
  return { info, calls, fills, funding };
}
