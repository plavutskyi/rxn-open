// A made-up account on Hyperliquid for the replay's tests and eyes, in the venue's own shapes: its fills
// (`userFills`, `userFillsByTime`), its funding (`userFunding`), its orders (`historicalOrders`) and the candles of its
// markets (`candleSnapshot`) — never a request to the venue, nothing in it a real trade. Every price walks one path of
// time (`priceAt`), so a fill stands on its candle: the eyes pass hl-recorded.mjs's own path, and the page and the
// portfolio then read one market.
//
//
// And an active account (`recordedActiveAccount`): an hour of market orders that each take several makers in one
// millisecond, `tid`s that are hashes and not counts — the shape of a real active account's `userFillsByTime` that made
// an early replay drop half its trades.
//
// And a heavy trade (`recordedHeavyAccount`): one long of thousands of fills, each at its own second, that
// `userFillsByTime` answers in pages of 2 000 — what one replay's own reads weigh against the budget of Hyperliquid's
// weight.
//
// The account's wallet is a key made from words (`RECORDED_KEY_WORDS`: its key is their keccak-256), never a key of
// anyone's: the tests and the eyes make it from them and sign a replay's words with it as the person's wallet would. This
// file holds no key and imports nothing; a test holds the address to the words.
//
//   import { recordedAccount, replayInfo } from "./recorded.mjs";
//   const account = recordedAccount({ now, priceAt });   // its trades, relative to `now`
//   replayInfo(account, body)                             // an answer of /info, or undefined for any other read

/** The words the made-up account's key is the keccak-256 of: the tests and the eyes sign as its wallet. Nothing's money. */
export const RECORDED_KEY_WORDS = "rxn-157 · the made-up account of the replay's tests and eyes";
/** That key's address (`privateKeyToAccount(keccak256(stringToHex(RECORDED_KEY_WORDS)))`, held so by `replay.test.mjs`). */
export const RECORDED_ADDRESS = "0x0b2aeb0fc5ca60d1eb95c99001445f388d053c37";

const MIN = 60_000;
const HOUR = 60 * MIN;
const INTERVALS = { "1m": MIN, "3m": 3 * MIN, "5m": 5 * MIN, "15m": 15 * MIN, "30m": 30 * MIN, "1h": HOUR, "2h": 2 * HOUR, "4h": 4 * HOUR, "8h": 8 * HOUR, "12h": 12 * HOUR, "1d": 24 * HOUR };
const BASE = { BTC: 96_400, ETH: 3_412, SOL: 182.4 };

/** A slow, deterministic path of each market: a few waves around its listed price. */
export function wavePrice(coin, t) {
  const base = BASE[coin] ?? 100;
  const m = t / MIN;
  const seed = [...coin].reduce((s, c) => s + c.charCodeAt(0), 0);
  return base * (1 + 0.012 * Math.sin((2 * Math.PI * m) / 1_440 + seed) + 0.006 * Math.sin((2 * Math.PI * m) / 211) + 0.0025 * Math.sin((2 * Math.PI * m) / 29));
}

const hex = (n) => `0x${n.toString(16).padStart(64, "0")}`;
const round = (px) => Number(px.toPrecision(6));

/**
 * The account: a BTC long (an add, half closed, the rest at its take-profit above the entry — or by its stop, where the
 * market fell under it — the first stop moved on the way), an
 * ETH short closed by its stop, and a SOL long still open — each with Hyperliquid's and the builder's fee and funding
 * every hour it was held.
 */
export function recordedAccount({ now = Date.now(), priceAt = wavePrice, address = RECORDED_ADDRESS } = {}) {
  const at = (h) => Math.floor((now - h * HOUR) / MIN) * MIN + 17_000;
  let tid = 1_000;
  const fills = [];
  // What each market holds, and at what average entry: a closing fill's `closedPnl`, as the venue writes it.
  const held = new Map();
  const fill = (coin, side, sz, time, start, { oid, dir } = {}) => {
    const px = round(priceAt(coin, time));
    const value = px * sz;
    tid += 1;
    const builder = value * 0.0001;
    const h = held.get(coin) ?? { size: 0, entry: 0 };
    const d = side === "B" ? sz : -sz;
    let closedPnl = 0;
    if (h.size === 0 || Math.sign(h.size) === Math.sign(d)) h.entry = (h.entry * Math.abs(h.size) + px * sz) / (Math.abs(h.size) + sz);
    else closedPnl = (px - h.entry) * Math.min(sz, Math.abs(h.size)) * Math.sign(h.size);
    h.size += d;
    held.set(coin, h);
    fills.push({ coin, px: String(px), sz: String(sz), side, time, startPosition: String(start), dir: dir ?? (side === "B" ? (start >= 0 ? "Open Long" : "Close Short") : start <= 0 ? "Open Short" : "Close Long"), closedPnl: closedPnl.toFixed(6), hash: hex(tid * 7919), oid: oid ?? 50_000 + tid, crossed: true, fee: (value * 0.00045 + builder).toFixed(6), builderFee: builder.toFixed(6), tid, feeToken: "USDC" });
    return { px, time, oid: oid ?? 50_000 + tid };
  };
  const orders = [];
  const order = (coin, side, oid, type, triggerPx, placed, status, statusAt, sz) =>
    orders.push({ order: { coin, side, limitPx: String(triggerPx), sz: String(sz), oid, timestamp: placed, triggerCondition: `Price ${side === "A" ? "below" : "above"} ${triggerPx}`, isTrigger: true, triggerPx: String(triggerPx), children: [], isPositionTpsl: true, reduceOnly: true, orderType: type, origSz: String(sz), tif: null, cloid: null }, status, statusTimestamp: statusAt });
  const funding = [];
  const fund = (coin, from, to, szi) => {
    for (let t = Math.ceil(from / HOUR) * HOUR; t <= to; t += HOUR) {
      const rate = 0.0000125 * (1 + Math.sin(t / 7_200_000));
      funding.push({ time: t, hash: hex(0), delta: { type: "funding", coin, usdc: (-szi * priceAt(coin, t) * rate).toFixed(6), szi: String(szi), fundingRate: rate.toFixed(8), nSamples: null } });
    }
  };

  // BTC long: 0.6 at the open, 0.4 more two hours on, half closed; the rest by its take-profit when the market is above
  // the entry by then, else by its stop — a take-profit is never under the entry.
  const b0 = fill("BTC", "B", 0.6, at(30), 0);
  order("BTC", "A", 61_001, "Stop Market", round(b0.px * 0.985), b0.time + 2 * MIN, "canceled", at(26.5));
  fill("BTC", "B", 0.4, at(28), 0.6);
  fill("BTC", "A", 0.5, at(26.5), 1);
  const entry = held.get("BTC").entry;
  const last = priceAt("BTC", at(24.6));
  if (last > entry) {
    const tp = round(last * 0.9998);
    order("BTC", "A", 61_002, "Stop Market", round(entry), at(26.5) + MIN, "canceled", at(24.6));
    order("BTC", "A", 61_003, "Take Profit Market", tp, at(26.5) + MIN, "triggered", at(24.6));
    order("BTC", "A", 61_003, "Take Profit Market", tp, at(26.5) + MIN, "filled", at(24.6));
    fill("BTC", "A", 0.5, at(24.6), 0.5, { oid: 61_003 });
  } else {
    const stop = round(last * 1.0002);
    order("BTC", "A", 61_002, "Stop Market", stop, at(26.5) + MIN, "triggered", at(24.6));
    order("BTC", "A", 61_002, "Stop Market", stop, at(26.5) + MIN, "filled", at(24.6));
    order("BTC", "A", 61_003, "Take Profit Market", round(entry * 1.012), at(26.5) + MIN, "canceled", at(24.6));
    fill("BTC", "A", 0.5, at(24.6), 0.5, { oid: 61_002 });
  }
  fund("BTC", at(30), at(28), 0.6);
  fund("BTC", at(28) + 1, at(26.5), 1);
  fund("BTC", at(26.5) + 1, at(24.6), 0.5);

  // ETH short; its stop takes it.
  fill("ETH", "A", 3, at(20), 0);
  const eStop = round(priceAt("ETH", at(17.2)) * 0.9998);
  order("ETH", "B", 62_001, "Stop Market", eStop, at(20) + MIN, "triggered", at(17.2));
  order("ETH", "B", 62_001, "Stop Market", eStop, at(20) + MIN, "filled", at(17.2));
  fill("ETH", "B", 3, at(17.2), -3, { oid: 62_001 });
  fund("ETH", at(20), at(17.2), -3);

  // SOL long, still held.
  fill("SOL", "B", 40, at(6), 0);
  fund("SOL", at(6), now, 40);

  return { address, fills, funding, orders, priceAt, now };
}

/**
 * An active account: `trades` trades back to back on BTC, ETH and SOL over the hour before `now`, each opened, added to,
 * partly closed and closed by market orders that take one to `makers` makers in one millisecond — every fill of one
 * order at one moment, its `startPosition` the chain, its `tid` a number that says nothing of the order (as
 * Hyperliquid's: a hash). The fills come in the venue's own order. `trades` of the answer — what a replay must find.
 */
export function recordedActiveAccount({ now = Date.now(), priceAt = wavePrice, address = RECORDED_ADDRESS, trades = 39, makers = 14 } = {}) {
  let seed = 157;
  const rand = () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const tidOf = () => int(1, 2 ** 26) * 2 ** 24 + int(0, 2 ** 24 - 1);
  const LOT = { BTC: 0.001, ETH: 0.01, SOL: 0.1 };
  const fills = [];
  const made = [];
  const held = { BTC: 0, ETH: 0, SOL: 0 };
  let oid = 900_000;
  const decimals = (coin) => (coin === "BTC" ? 3 : coin === "ETH" ? 2 : 1);
  const lots = (coin, n) => Number((LOT[coin] * n).toFixed(decimals(coin)));
  /** One market order of `n` lots on `side` at `time`: its fills, one a maker, the position's chain from each to the next. */
  const order = (coin, side, n, time) => {
    oid += 1;
    const parts = Math.min(n, int(1, makers));
    let left = n;
    const base = priceAt(coin, time);
    for (let i = 0; i < parts; i += 1) {
      const take = i === parts - 1 ? left : int(1, left - (parts - 1 - i));
      left -= take;
      const sz = lots(coin, take);
      const px = round(base * (1 + (side === "B" ? 1 : -1) * 0.00002 * i));
      const start = held[coin];
      const d = side === "B" ? sz : -sz;
      const after = Number((start + d).toFixed(decimals(coin)));
      const dir = side === "B" ? (start >= 0 ? "Open Long" : "Close Short") : start <= 0 ? "Open Short" : "Close Long";
      const fee = px * sz * 0.00045;
      fills.push({ coin, px: String(px), sz: String(sz), side, time, startPosition: String(start), dir, closedPnl: "0.0", hash: hex(oid * 104_729), oid, crossed: true, fee: fee.toFixed(6), builderFee: "0.0", tid: tidOf(), feeToken: "USDC" });
      held[coin] = after;
    }
  };
  const coins = ["BTC", "ETH", "SOL"];
  // The hour before `now`, the last close a few minutes before it.
  const from = now - HOUR - 5 * MIN;
  const each = HOUR / trades;
  for (let k = 0; k < trades; k += 1) {
    const coin = coins[k % coins.length];
    const long = rand() < 0.55;
    const open = long ? "B" : "A";
    const shut = long ? "A" : "B";
    const t0 = Math.floor(from + k * each) + int(0, 999);
    // Trades of one market never overlap: three markets in turn, each trade over before its market's next.
    const step = Math.floor((each * coins.length * 0.8) / 12);
    let at = t0;
    let size = int(4, 12);
    order(coin, open, size, at);
    for (let a = int(2, 5); a > 0; a -= 1) {
      at += step;
      const add = int(2, 8);
      size += add;
      order(coin, open, add, at);
    }
    for (let r = int(1, 3); r > 0; r -= 1) {
      at += step;
      const cut = int(1, Math.max(1, Math.floor(size / 3)));
      size -= cut;
      order(coin, shut, cut, at);
    }
    at += step;
    order(coin, shut, size, at);
    made.push({ coin, side: long ? "long" : "short", openedAt: t0, closedAt: at });
  }
  return { address, fills, funding: [], orders: [], priceAt, now, trades: made };
}

/**
 * A heavy trade: one BTC long of `fills` fills, each at its own second — opened with 0.01, then added to and cut by 0.001
 * in turn, then closed — with its funding every hour; no orders. `trade` — what a replay must find.
 */
export function recordedHeavyAccount({ now = Date.now(), priceAt = wavePrice, address = RECORDED_ADDRESS, fills: count = 5_000 } = {}) {
  const from = Math.floor((now - count * 1_000 - 10 * MIN) / MIN) * MIN;
  const fills = [];
  let held = 0;
  for (let i = 0; i < count; i += 1) {
    const time = from + i * 1_000;
    const last = i === count - 1;
    const side = i === 0 || (!last && i % 2 === 1) ? "B" : "A";
    const sz = i === 0 ? 0.01 : last ? held : 0.001;
    const px = round(priceAt("BTC", time));
    const start = held;
    held = Number((held + (side === "B" ? sz : -sz)).toFixed(3));
    const dir = side === "B" ? "Open Long" : "Close Long";
    fills.push({ coin: "BTC", px: String(px), sz: String(sz), side, time, startPosition: String(start), dir, closedPnl: "0.0", hash: hex(70_000_000 + i), oid: 3_000_000 + i, crossed: true, fee: (px * sz * 0.00045).toFixed(6), builderFee: "0.0", tid: 5_000_000_000 + ((i * 7_919) % 1_000_003), feeToken: "USDC" });
  }
  const closedAt = fills[fills.length - 1].time;
  const funding = [];
  for (let t = Math.ceil(from / HOUR) * HOUR; t <= closedAt; t += HOUR) funding.push({ time: t, hash: hex(0), delta: { type: "funding", coin: "BTC", usdc: (-0.01 * priceAt("BTC", t) * 0.0000125).toFixed(6), szi: "0.01", fundingRate: "0.0000125", nSamples: null } });
  return { address, fills, funding, orders: [], priceAt, now, trade: { coin: "BTC", side: "long", openedAt: from, closedAt } };
}

function candle(priceAt, coin, interval, t) {
  const period = INTERVALS[interval];
  const samples = 12;
  let h = -Infinity;
  let l = Infinity;
  for (let i = 0; i <= samples; i += 1) {
    const p = priceAt(coin, t + (period * i) / samples - (i === samples ? 1 : 0));
    h = Math.max(h, p);
    l = Math.min(l, p);
  }
  const o = priceAt(coin, t);
  const c = priceAt(coin, t + period - 1);
  const f = (p) => String(round(p));
  return { t, T: t + period - 1, s: coin, i: interval, o: f(o), h: f(Math.max(h, o, c)), l: f(Math.min(l, o, c)), c: f(c), v: "120.5", n: 300 };
}

/** The answer of `/info` for the account and its markets, or undefined for a read it does not know. */
export function replayInfo(account, body) {
  const user = String(body?.user ?? "").toLowerCase();
  const own = user === account.address.toLowerCase();
  switch (body?.type) {
    case "userFills":
      return own ? [...account.fills].sort((a, b) => b.time - a.time).slice(0, 2_000) : [];
    case "userFillsByTime": {
      if (!own) return [];
      const to = body.endTime ?? Number.POSITIVE_INFINITY;
      return account.fills.filter((f) => f.time >= body.startTime && f.time <= to).slice(0, 2_000);
    }
    case "userFunding": {
      if (!own) return [];
      const to = body.endTime ?? Number.POSITIVE_INFINITY;
      return account.funding.filter((f) => f.time >= body.startTime && f.time <= to).slice(0, 500);
    }
    case "historicalOrders":
      return own ? account.orders : [];
    case "candleSnapshot": {
      const { coin, interval, startTime, endTime } = body.req ?? {};
      const period = INTERVALS[interval];
      if (!period || !(coin in BASE || account.priceAt !== wavePrice)) return [];
      const out = [];
      for (let t = Math.floor(startTime / period) * period; t <= Math.min(endTime ?? account.now, account.now) && out.length < 5_000; t += period) out.push(candle(account.priceAt, coin, interval, t));
      return out;
    }
    default:
      return undefined;
  }
}
