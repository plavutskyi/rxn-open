/**
 * Market maker: it rests a buy under the price and a sell over it, post-only, on Hyperliquid's own price and
 * size steps — volume made as a maker, never by taking. What it costs is counted from its fills alone: Hyperliquid's fee
 * on each (negative where Hyperliquid pays a rebate) and RXN's, apart from what its inventory made or lost as the price
 * moved. Nothing here is a forecast: the volume it makes is whatever the market fills.
 *
 * - **Its inventory sits on one side at a time** (`side`): long, it rests a buy that opens and a sell that only reduces
 *   (reduce-only, never larger than what it holds); short, the other way round. So between two of its steps what it holds
 *   can never cross to the other side — the stop it keeps on the exchange, at its band's edge on that side, always guards
 *   it. Only when it is flat does it turn to the other side (`neutral`; a bias keeps its side), and only once no opening
 *   order of the side it held rests or is still coming off: a late fill of one is never on a side its stop does not
 *   guard. While an opening order of the other side rests, nothing new opens.
 * - **Its band** (`lower`, `upper`): its orders rest strictly inside it; the price outside it ends the bot (`BELOW`,
 *   `ABOVE`) and what it holds is closed. Each edge 0.5–20 % from the price at its start; at 2× isolated at most 15 %
 *   (`mmBandFits`), so its stop always comes before a liquidation.
 * - **Its inventory** at most `maxInventoryUsd` at the middle of its band (`mmMaxCoins`), each order at most `quoteUsd`
 *   at the bottom of its band (`mmLineCoins`) and at least Hyperliquid's $10. The further it holds from flat, the more
 *   both its prices lean toward shedding what it holds.
 * - **Its loss limit** holds at every step, not once: what it may still hold (`mmRoom`) is what is left of the limit after
 *   its result so far — fees included — over what each coin would lose more on the way to its stop line, with the stop's
 *   fee and a gap past it. Its result so low that what it holds could pass the limit before its stop: it ends (`LOSS`).
 *   Its worst case at the start (`mmRisk`): its whole inventory bought at the top of its band and the price then at the
 *   bottom (or sold at the bottom and the price at the top), every fee, a gap and the funding of its horizon.
 * - **A fast market pauses it** (`pauseBps`): the price moving more than that within five minutes takes its orders that
 *   open off for ten; what reduces stays.
 * - **A target of volume** (`volumeUsd`, optional): reached, it ends (`DONE`).
 *
 * Pure: the market, its state and what rests in; its state and its orders out — the same in a test and live.
 * Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from "../market.ts";
import { entriesRisk, fundingAllowance, type LaunchRisk } from "../mandate.ts";
import { coinsFor } from "./dca.ts";

export const MM_VERSION = 1;

export const MM = {
  /** Each edge of its band at least this share of the price away, and at most this. */
  bandMin: 0.005,
  bandMax: 0.2,
  /** How far from the price its orders rest at most, basis points; 0 — at the best bid and ask. */
  offsetBpsMax: 100,
  /** The move in five minutes that pauses it: from 0.1 % to 10 %. */
  pauseBpsMin: 10,
  pauseBpsMax: 1_000,
  /** The window its pause reads the price over, and how long a pause lasts. */
  windowMs: 5 * 60_000,
  pauseMs: 10 * 60_000,
  /** The prices it reads its pause from: one a step, a dozen at most. */
  mids: 12,
  /** At a full inventory both its prices lean this share of their half-spread toward the side that sheds it. */
  lean: 1,
  /** A target of volume at most, dollars. */
  volumeMax: 10_000_000,
} as const;

/** How far from the price its orders rest, as the page offers it: at the best price (the most volume), close, wide. */
export const MM_OFFSETS = [0, 5, 15] as const;

/** What a market maker starts with until the person says otherwise. */
export const MM_START = { quoteUsd: 20, maxInventoryUsd: 200, band: 0.03, offsetBps: 0, pauseBps: 50 } as const;

export type MmBias = "neutral" | "long" | "short";
export type MmSide = "long" | "short";

export type MmParams = Readonly<{
  coin: string;
  szDecimals: number;
  /** Dollars each order is worth, at least $10. */
  quoteUsd: number;
  /** The most its inventory may be worth, dollars, at the middle of its band. */
  maxInventoryUsd: number;
  /** Its band: a long is closed at `lower`, a short at `upper`; its orders rest strictly between. */
  lower: number;
  upper: number;
  /** How far from the price its orders rest, basis points; 0 — at the best bid and ask. */
  offsetBps: number;
  bias: MmBias;
  /** The move in five minutes, basis points, that pauses its orders that open for ten minutes. */
  pauseBps: number;
  /** It ends once it traded this much, dollars; 0 — no target. */
  volumeUsd: number;
}>;

export type MmProblem = "AMOUNT" | "BELOW_MINIMUM" | "INVENTORY" | "BAND" | "OFFSET" | "BIAS" | "PAUSE" | "VOLUME" | "NO_PRICE";

const positive = (v: number) => Number.isFinite(v) && v > 0;

/** The most it may hold, coins: its inventory's dollars at the middle of its band, cut to the lot. */
export function mmMaxCoins(p: MmParams): number {
  if (!positive(p.maxInventoryUsd) || !positive(p.lower) || !positive(p.upper)) return 0;
  return Number(wireSize(p.maxInventoryUsd / ((p.lower + p.upper) / 2), p.szDecimals));
}

/** Its largest order, coins: its order's dollars at the bottom of its band, raised to the lot — no order of it is larger. */
export function mmLineCoins(p: MmParams): number {
  if (!positive(p.quoteUsd) || !positive(p.lower)) return 0;
  return coinsFor(p.quoteUsd, p.lower, p.szDecimals);
}

/** Why a market maker cannot run as typed, or null. `price` — the price now. */
export function mmProblem(p: MmParams, price: number | null): MmProblem | null {
  if (!positive(p.quoteUsd) || !positive(p.maxInventoryUsd) || !(Number.isInteger(p.szDecimals) && p.szDecimals >= 0 && p.szDecimals <= 8)) return "AMOUNT";
  if (p.quoteUsd < MIN_ORDER_USD) return "BELOW_MINIMUM";
  if (!positive(p.lower) || !positive(p.upper) || p.upper <= p.lower) return "BAND";
  if (mmMaxCoins(p) < mmLineCoins(p)) return "INVENTORY";
  if (!(Number.isFinite(p.offsetBps) && p.offsetBps >= 0 && p.offsetBps <= MM.offsetBpsMax)) return "OFFSET";
  if (p.bias !== "neutral" && p.bias !== "long" && p.bias !== "short") return "BIAS";
  if (!(Number.isFinite(p.pauseBps) && p.pauseBps >= MM.pauseBpsMin && p.pauseBps <= MM.pauseBpsMax)) return "PAUSE";
  if (!(Number.isFinite(p.volumeUsd) && p.volumeUsd >= 0 && p.volumeUsd <= MM.volumeMax)) return "VOLUME";
  if (price === null || !positive(price)) return "NO_PRICE";
  const below = 1 - p.lower / price;
  const above = p.upper / price - 1;
  const ok = (share: number) => share >= MM.bandMin - 1e-9 && share <= MM.bandMax + 1e-9;
  return ok(below) && ok(above) ? null : "BAND";
}

/** At 2× isolated a position is liquidated a little under half way: each side of its band at most this far, so its stop always comes first. */
export const MM_BAND_AT_2X = 0.15;

/**
 * Whether its band leaves its stop before a liquidation at this leverage: at 1×, any band it may have (20 % at most a side);
 * at 2×, each side at most 15 % of the price — a short opened at the bottom of a wider band would be liquidated before its
 * stop at the top.
 */
export function mmBandFits(p: Pick<MmParams, "lower" | "upper">, price: number, leverage: number): boolean {
  if (leverage <= 1) return true;
  return 1 - p.lower / price <= MM_BAND_AT_2X + 1e-9 && p.upper / price - 1 <= MM_BAND_AT_2X + 1e-9;
}

/** Its band around a price: each edge `share` away, on Hyperliquid's price steps (the lower edge up, the upper down — never wider). */
export function mmBand(price: number, share: number, szDecimals: number): Readonly<{ lower: number; upper: number }> {
  return { lower: ceilPrice(price * (1 - share), szDecimals), upper: floorPrice(price * (1 + share), szDecimals) };
}

/**
 * Its worst case at the start: its whole inventory bought at the top of its band and the price then at the bottom — or
 * sold at the bottom and the price at the top, whichever loses more — with the fee of each order and of its stop, a gap
 * past the stop and the funding of `hours` against it at the rate given (either way: it may hold either side).
 */
export function mmRisk(p: MmParams, rates: Readonly<{ entryRate: number; exitRate: number; fundingPerHour: number; hours: number }>): LaunchRisk | null {
  const coins = mmMaxCoins(p);
  if (!(coins > 0) || !(p.upper > p.lower)) return null;
  const notional = coins * p.upper;
  const fundingUsd = fundingAllowance({ side: "long", ratePerHour: Math.abs(rates.fundingPerHour), hours: Math.max(0, rates.hours), notional });
  const at = { entryRate: rates.entryRate, exitRate: rates.exitRate, fundingUsd };
  const long = entriesRisk({ side: "long", entries: [{ price: p.upper, size: coins }], stopLine: p.lower, ...at });
  const short = entriesRisk({ side: "short", entries: [{ price: p.lower, size: coins }], stopLine: p.upper, ...at });
  if (!long || !short) return null;
  const worst = long.usd >= short.usd ? long : short;
  return { ...worst, notional };
}

/* ------------------------------------------------------------ prices -- */

/** Hyperliquid's price step at this price: five significant figures, at most `6 − szDecimals` decimals; whole numbers always. */
export function priceTick(price: number, szDecimals: number): number {
  const decimals = Math.max(0, 6 - szDecimals);
  if (!positive(price)) return 10 ** -decimals;
  const significant = 10 ** (Math.floor(Math.log10(price)) - 4);
  return Math.min(1, Math.max(10 ** -decimals, significant));
}

const snap = (x: number, tick: number) => Number(x.toFixed(Math.max(0, Math.ceil(-Math.log10(tick)) + 1)));

/** The highest price Hyperliquid takes at or under `x`. */
export function floorPrice(x: number, szDecimals: number): number {
  const tick = priceTick(x, szDecimals);
  const out = snap(Math.floor(x / tick + 1e-9) * tick, tick);
  return out > 0 ? Number(wirePrice(out, szDecimals)) : 0;
}

/** The lowest price Hyperliquid takes at or over `x`. */
export function ceilPrice(x: number, szDecimals: number): number {
  const tick = priceTick(x, szDecimals);
  return Number(wirePrice(snap(Math.ceil(x / tick - 1e-9) * tick, tick), szDecimals));
}

/* ------------------------------------------------------------- state -- */

export type MmEnd = "BELOW" | "ABOVE" | "LOSS" | "DONE";

export type MmState = Readonly<{
  startedAt: number;
  /** The side its inventory is on — or, flat, the side it opens on. */
  side: MmSide;
  /**
   * Flat after holding, either side allowed: it turns to the other side at its next step — once no opening order of the
   * side it held still rests or is still coming off. Until then its stop stays on that side.
   */
  turn: boolean;
  /** What it holds, coins: plus long, minus short. */
  pos: number;
  /** What its inventory cost: what it holds times its average entry. */
  cost: number;
  /** What its fills that reduced realised against that average. */
  realised: number;
  /** All it traded, dollars. */
  volume: number;
  /** Hyperliquid's fees on its fills (negative — a rebate) and RXN's, dollars, apart. */
  exchangeFees: number;
  builderFees: number;
  fills: number;
  /** The price at its last steps within the window: what its pause reads. */
  mids: readonly (readonly [number, number])[];
  /** Its orders that open rest again after this; null — not paused. */
  pausedUntil: number | null;
  ended: MmEnd | null;
}>;

export function mmStart(p: MmParams, now: number): MmState {
  return { startedAt: now, side: p.bias === "short" ? "short" : "long", turn: false, pos: 0, cost: 0, realised: 0, volume: 0, exchangeFees: 0, builderFees: 0, fills: 0, mids: [], pausedUntil: null, ended: null };
}

const lotOf = (p: MmParams) => 10 ** -p.szDecimals;
const coinsKept = (x: number, p: MmParams) => Number(x.toFixed(p.szDecimals + 4));

/** What it holds, coins, whatever the side. */
export const mmHeld = (s: Pick<MmState, "pos">): number => Math.abs(s.pos);

/**
 * A fill of its own — an order of its band, its stop or a close: what it holds and what it cost follow it, a fill that
 * reduces realises against the average entry, and both fees are counted apart. Back to flat with either side allowed, it is
 * set to turn (`turn`): its step turns it once nothing of the old side's opening rests.
 */
export function mmFill(p: MmParams, s: MmState, f: Readonly<{ side: "buy" | "sell"; price: number; size: number; fee: number; builderFee: number }>): MmState {
  if (!positive(f.size) || !positive(f.price)) return s;
  const lot = lotOf(p);
  const signed = f.side === "buy" ? f.size : -f.size;
  const held = Math.abs(s.pos) >= lot / 2;
  let pos: number;
  let cost: number;
  let realised = s.realised;
  if (!held || Math.sign(signed) === Math.sign(s.pos)) {
    pos = (held ? s.pos : 0) + signed;
    cost = (held ? s.cost : 0) + f.price * f.size;
  } else {
    const avg = s.cost / Math.abs(s.pos);
    const take = Math.min(f.size, Math.abs(s.pos));
    realised += (f.price - avg) * take * Math.sign(s.pos);
    const over = f.size - take;
    const left = Math.abs(s.pos) - take;
    if (over >= lot / 2) {
      pos = Math.sign(signed) * over;
      cost = f.price * over;
    } else if (left < lot / 2) {
      pos = 0;
      cost = 0;
    } else {
      pos = Math.sign(s.pos) * left;
      cost = avg * left;
    }
  }
  pos = coinsKept(pos, p);
  const flat = Math.abs(pos) < lot / 2;
  let side: MmSide = s.side;
  let turn = s.turn;
  if (!flat) {
    side = pos > 0 ? "long" : "short";
    turn = false;
  } else if (held) {
    /* Back to flat: a bias keeps its side; either side turns — but only once nothing of the old side's opening rests
       (`mmStep`), so a late fill of it is never left without the stop of its own side. */
    side = p.bias === "neutral" ? side : p.bias;
    turn = p.bias === "neutral";
  }
  return {
    ...s,
    side,
    turn,
    pos: flat ? 0 : pos,
    cost: flat ? 0 : cost,
    realised,
    volume: s.volume + f.price * f.size,
    exchangeFees: s.exchangeFees + (Number.isFinite(f.fee) ? f.fee : 0),
    builderFees: s.builderFees + (Number.isFinite(f.builderFee) ? f.builderFee : 0),
    fills: s.fills + 1,
  };
}

/** What its inventory makes or loses at the mark against its average entry. */
export function mmUnrealised(s: Pick<MmState, "pos" | "cost">, mark: number | null): number {
  if (mark === null || !positive(mark) || s.pos === 0) return 0;
  return (mark - s.cost / Math.abs(s.pos)) * s.pos;
}

/** Its inventory's result: what it realised, what it holds at the mark, its funding — before fees. */
export function mmInventoryResult(s: Pick<MmState, "pos" | "cost" | "realised">, mark: number | null, funding: number): number {
  return s.realised + mmUnrealised(s, mark) + funding;
}

/** Its fees, dollars: Hyperliquid's (less its rebates) and RXN's. */
export const mmFees = (s: Pick<MmState, "exchangeFees" | "builderFees">): number => s.exchangeFees + s.builderFees;

/** Its result: its inventory's, less every fee. */
export function mmNet(s: Pick<MmState, "pos" | "cost" | "realised" | "exchangeFees" | "builderFees">, mark: number | null, funding: number): number {
  return mmInventoryResult(s, mark, funding) - mmFees(s);
}

/** What $1 million of its volume cost in fees, counted from its fills: Hyperliquid's, less rebates, and RXN's — null before a fill. */
export function mmCostPerMillion(s: Pick<MmState, "volume" | "exchangeFees" | "builderFees">): Readonly<{ total: number; exchange: number; builder: number }> | null {
  if (!positive(s.volume)) return null;
  const per = 1_000_000 / s.volume;
  return { total: (s.exchangeFees + s.builderFees) * per, exchange: s.exchangeFees * per, builder: s.builderFees * per };
}

/**
 * What $1 million of maker volume costs at these rates, before a fill: arithmetic on the account's own fee and RXN's, not
 * a forecast — what its inventory makes or loses is apart, and only its fills say it.
 */
export const mmFeePerMillion = (makerRate: number, builderRate: number): number => (makerRate + builderRate) * 1_000_000;

export type MmRiskNow = Readonly<{
  /** Its result so far by its own count, fees included. */
  net: number;
  maxLossUsd: number;
  /** The fee of the stop that closes it, as a fraction. */
  exitRate: number;
  /** The fee of the fill that opens it, as a fraction: reserved too, so a fill up to its room never pays past its limit. */
  entryRate?: number;
  /** A gap past the stop, as a share of its price. */
  gapShare: number;
}>;

/**
 * Coins it may hold now within its loss limit: what is left of the limit after its result so far, over what one coin
 * would lose more from the mark to its stop line on its side, with the fee of the fill that opens it, the stop's fee and
 * a gap there.
 */
export function mmRoom(p: MmParams, s: Pick<MmState, "side">, mark: number, risk: MmRiskNow): number {
  const line = s.side === "long" ? p.lower : p.upper;
  const perCoin = Math.abs(mark - line) + mark * Math.max(0, risk.entryRate ?? 0) + line * (Math.max(0, risk.exitRate) + Math.max(0, risk.gapShare));
  const left = risk.maxLossUsd + risk.net;
  if (!positive(perCoin) || !(left > 0)) return 0;
  return left / perCoin;
}

/* -------------------------------------------------------------- step -- */

/**
 * An order of its band by its place: 0 — a buy that opens, 1 — a sell that opens, 2 — a buy that only reduces, 3 — a sell
 * that only reduces.
 */
export type MmSlot = 0 | 1 | 2 | 3;
export const mmSlotOf = (side: "buy" | "sell", reduceOnly: boolean): MmSlot => ((side === "buy" ? 0 : 1) + (reduceOnly ? 2 : 0)) as MmSlot;

/**
 * An order of its own as its record says it: what is left of it, and — `leaving` — asked off and not gone from the book
 * yet: it may still fill, so it counts against its room and holds its place until it is gone; never asked off twice here.
 */
export type MmResting = Readonly<{ key: string; slot: number; side: "buy" | "sell"; price: number; size: number; leaving?: boolean }>;
export type MmPlace = Readonly<{ slot: MmSlot; side: "buy" | "sell"; price: number; size: number; reduceOnly: boolean }>;
export type MmMarket = Readonly<{ now: number; bid: number; ask: number; mark: number }>;

export type MmStep = Readonly<{
  state: MmState;
  /** Its orders to take off, by their keys. */
  cancel: readonly string[];
  /** Its orders to place. */
  place: readonly MmPlace[];
  end: MmEnd | null;
  /** Coins it may hold now within its loss limit. */
  room: number;
  paused: boolean;
}>;

/**
 * What the market maker does now. At its band's edge, at its target or at its loss limit it ends, every order of it off
 * (what it holds is closed by whoever runs it). Otherwise: its two prices from the book (at the best bid and ask, or
 * `offsetBps` from the middle), leaned by what it holds, on Hyperliquid's steps and never across the book; an order that
 * opens on its side (none while paused, none past its inventory or its room, none under $10, none when `opens` is false),
 * and one that reduces on the other while it holds something. What rests at the price and no larger stays — within
 * `keepTicks` steps of it when the account's requests are to be spared; the rest is taken off and placed again.
 */
export function mmStep(p: MmParams, s: MmState, q: MmMarket, resting: readonly MmResting[], risk: MmRiskNow, opens: boolean, keepTicks = 0): MmStep {
  const live = resting.filter((r) => !r.leaving);
  const all = live.map((r) => r.key);
  if (s.ended) return { state: s, cancel: all, place: [], end: s.ended, room: 0, paused: false };
  const lot = lotOf(p);
  const book = positive(q.bid) && positive(q.ask) && q.ask > q.bid;
  const mid = book ? (q.bid + q.ask) / 2 : q.mark;
  const mids = [...s.mids.filter(([t]) => q.now - t < MM.windowMs && t <= q.now), [q.now, mid] as const].slice(-MM.mids);
  const prices = mids.map(([, m]) => m);
  const moved = ((Math.max(...prices) - Math.min(...prices)) / mid) * 10_000;
  let pausedUntil = s.pausedUntil !== null && q.now < s.pausedUntil ? s.pausedUntil : null;
  if (moved > p.pauseBps) pausedUntil = q.now + MM.pauseMs;
  const state: MmState = { ...s, mids, pausedUntil };
  const over = (end: MmEnd): MmStep => ({ state: { ...state, ended: end }, cancel: all, place: [], end, room: 0, paused: false });

  if (q.mark <= p.lower || (book && q.bid <= p.lower)) return over("BELOW");
  if (q.mark >= p.upper || (book && q.ask >= p.upper)) return over("ABOVE");
  if (p.volumeUsd > 0 && s.volume >= p.volumeUsd) return over("DONE");
  const held = mmHeld(s);
  const room = mmRoom(p, s, q.mark, risk);
  if (risk.maxLossUsd + risk.net <= 0 || (held >= lot / 2 && room + lot / 2 < held)) return over("LOSS");
  if (!book) return { state, cancel: [], place: [], end: null, room, paused: pausedUntil !== null };

  /* Its side. Flat and turning: to the other side only once no opening order of the side it held rests or is coming off —
     a late fill of one is then never on a side its stop does not guard. Until then that order comes off and nothing opens. */
  const isOpening = (r: MmResting) => r.slot === 0 || r.slot === 1;
  const openingOf = (side: MmSide) => resting.filter((r) => isOpening(r) && r.side === (side === "long" ? "buy" : "sell"));
  let side = s.side;
  let turn = s.turn;
  if (turn && held < lot / 2 && openingOf(side).length === 0) {
    side = side === "long" ? "short" : "long";
    turn = false;
  }
  const turned: MmState = { ...state, side, turn };
  /* Its room on the side it opens on now. */
  const roomNow = side === s.side ? room : mmRoom(p, turned, q.mark, risk);
  const other = openingOf(side === "long" ? "short" : "long");
  if ((turn && held < lot / 2) || other.length > 0) {
    const stale = [...openingOf(s.side), ...other].filter((r) => !r.leaving).map((r) => r.key);
    return { state: turned, cancel: [...new Set(stale)], place: [], end: null, room: roomNow, paused: pausedUntil !== null };
  }

  const long = side === "long";
  const maxCoins = mmMaxCoins(p);
  /* What still may fill of its own orders that open, coming off or resting: counted against its room. */
  const leavingOpen = openingOf(side)
    .filter((r) => r.leaving)
    .reduce((n, r) => n + r.size, 0);
  const off = p.offsetBps / 10_000;
  let bidAt = off > 0 ? mid * (1 - off) : q.bid;
  let askAt = off > 0 ? mid * (1 + off) : q.ask;
  const lean = MM.lean * Math.min(1, maxCoins > 0 ? held / maxCoins : 0) * ((askAt - bidAt) / 2);
  bidAt += long ? -lean : lean;
  askAt += long ? -lean : lean;
  /* Post-only: a buy strictly under the best ask, a sell strictly over the best bid. */
  const bidPx = floorPrice(Math.min(bidAt, q.ask - priceTick(q.ask, p.szDecimals) / 2), p.szDecimals);
  const askPx = ceilPrice(Math.max(askAt, q.bid + priceTick(q.bid, p.szDecimals) / 2), p.szDecimals);
  const inside = (px: number) => px > p.lower && px < p.upper;

  const want: MmPlace[] = [];
  const paused = pausedUntil !== null;
  const openPx = long ? bidPx : askPx;
  /* An order that opens still coming off holds its place: a new one goes once it is gone. */
  if (opens && !paused && inside(openPx) && leavingOpen === 0) {
    const cap = Math.min(maxCoins - held, roomNow - held);
    const size = Number(wireSize(Math.min(coinsFor(p.quoteUsd, openPx, p.szDecimals), Math.max(0, cap)), p.szDecimals));
    if (size >= lot - 1e-12 && size * openPx >= MIN_ORDER_USD - 1e-9) want.push({ slot: mmSlotOf(long ? "buy" : "sell", false), side: long ? "buy" : "sell", price: openPx, size, reduceOnly: false });
  }
  const shedPx = long ? askPx : bidPx;
  const leavingShed = resting.some((r) => r.leaving && r.slot === mmSlotOf(long ? "sell" : "buy", true));
  if (held >= lot - 1e-12 && inside(shedPx) && !leavingShed) {
    const size = Number(wireSize(Math.min(held, mmLineCoins(p)), p.szDecimals));
    if (size >= lot - 1e-12) want.push({ slot: mmSlotOf(long ? "sell" : "buy", true), side: long ? "sell" : "buy", price: shedPx, size, reduceOnly: true });
  }

  /* What rests at its price, its kind and no larger stays (a part-filled order too); anything else comes off. With `opens`
     false an order that opens stays as it rests — unless paused, or larger than its room now. */
  const cancel: string[] = [];
  const place: MmPlace[] = [];
  const kept = new Set<number>();
  for (const r of live) {
    const w = want.find((x) => x.slot === r.slot);
    const tick = priceTick(r.price, p.szDecimals);
    /* At its price — or, sparing the account's requests (`keepTicks`), within that many steps of it and inside its band: a
       post-only order that still rests stands on its own side of the book. */
    const tolerance = keepTicks > 0 ? tick * (keepTicks + 0.5) : tick / 2;
    const same = w && !kept.has(r.slot) && w.side === r.side && Math.abs(w.price - r.price) < tolerance && inside(r.price) && r.size <= w.size + lot / 2;
    const opening = r.slot === 0 || r.slot === 1;
    const onSide = opening && r.slot === mmSlotOf(long ? "buy" : "sell", false);
    const standing = !w && !opens && opening && onSide && !paused && inside(r.price) && r.size <= Math.max(0, Math.min(maxCoins, roomNow) - held) + lot / 2;
    if (same || standing) kept.add(r.slot);
    else cancel.push(r.key);
  }
  for (const w of want) if (!kept.has(w.slot)) place.push(w);
  return { state: turned, cancel, place, end: null, room: roomNow, paused };
}
