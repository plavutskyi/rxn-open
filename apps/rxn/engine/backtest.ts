/**
 * The test on history: a bot played over a market's past candles and its hourly
 * funding, paying every fee RXN and Hyperliquid would take and the slippage of every order that takes liquidity — before
 * a person puts money on it. Its answer is a simulation, never a result, and the page says so («Simulation, not results»).
 *
 * How a candle is walked: from its open to the nearer of its high and low, then to the other, then to its close — the
 * usual reading of OHLC when nothing finer is known. Along each leg every resting order the price reaches fills in the
 * order the price reaches it, and a bot may place again at once (a grid's other side). Which way the price went inside a
 * candle is unknown, so the walk is a guess: a candle whose range holds both a stop and a take is counted the walk's way.
 *
 * - **A resting limit** (post-only) fills when the price trades through it — not when it only touches — at its own price,
 *   as a maker: Hyperliquid's maker rate and RXN's algorithm rate (1 bp).
 * - **An order at the market** fills at the candle's open, the slippage against it, as a taker: Hyperliquid's taker rate
 *   and RXN's 2 bps.
 * - **A stop** fires when the price reaches its trigger and fills there, less the slippage — or at the open when the candle
 *   opened past it (a gap). Taker.
 * - **Funding** each hour on the position at that hour's open: a long pays a rate above zero, a short receives it.
 * - **Equity** is marked at every close; the drawdown is the deepest fall of equity from its high. A bot that ends
 *   (a DCA that bought all it was to) leaves its position and its stop: history goes on marking them to its end.
 *
 * What it does not know: a fall inside one candle (on crypto that trades all day a candle opens where the last one
 * closed, so a stop inside a crash fills at its trigger less the slippage — the mandate's worst case reserves a 2 % gap
 * for that), the drawdown inside a candle (equity is marked at closes), the book (a big order moves the price; a thin one does not fill), the queue at a price (a limit
 * at the low may never fill), the latency, an outage, a liquidation (bots here are 1–3× and isolated: their stops come
 * first). The report says each.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type Bar = Readonly<{ t: number; o: number; h: number; l: number; c: number }>;
export type FundingRow = Readonly<{ t: number; rate: number }>;

export type Costs = Readonly<{
  /** Hyperliquid's rates at the first tier and RXN's, as fractions. */
  hyperliquidTaker: number;
  hyperliquidMaker: number;
  rxnTaker: number;
  rxnMaker: number;
  /** What an order at the market or a stop pays past its price, in bps. */
  slippageBps: number;
}>;

/** Hyperliquid 0.045 % / 0.015 %; RXN 2 bps taking and 1 bp on an algorithm's post-only order; 3 bps slippage. */
export const DEFAULT_COSTS: Costs = { hyperliquidTaker: 0.00045, hyperliquidMaker: 0.00015, rxnTaker: 0.0002, rxnMaker: 0.0001, slippageBps: 3 };

export type SimOrder = Readonly<{ id: string; side: "buy" | "sell"; kind: "limit" | "stop"; price: number; size: number; reduceOnly: boolean }>;

export type SimFill = Readonly<{ id: string; side: "buy" | "sell"; price: number; size: number; t: number; maker: boolean; fee: number; slippage: number; reason: string }>;

export type SimContext = {
  readonly t: number;
  /** The price now: the open at the start of a candle, the order's price at a fill. */
  readonly price: number;
  /** Closed candles before this one, oldest first. */
  readonly history: readonly Bar[];
  /** Signed coins; above zero — long. */
  readonly position: number;
  readonly entry: number | null;
  readonly orders: readonly SimOrder[];
  place(order: SimOrder): void;
  cancel(id: string): void;
  /** Buys or sells at the market now, as a taker: at the open of the candle (a bot decides on closed candles). */
  market(side: "buy" | "sell", size: number, reason: string): void;
  /** The bot is over: its resting orders go; the position stays unless it closed it. */
  end(reason: string): void;
};

export interface SimBot {
  /** At each candle's open, with the closed candles before it. */
  onBar(ctx: SimContext): void;
  /** At each of its fills, as it happens. */
  onFill(fill: SimFill, ctx: SimContext): void;
}

export type BacktestReport = Readonly<{
  from: number;
  to: number;
  bars: number;
  /** All of it: price PnL less every fee, with funding and slippage in it. */
  net: number;
  /** What prices made, before fees and funding (slippage in it). */
  gross: number;
  fees: Readonly<{ hyperliquid: number; rxn: number; total: number }>;
  /** Above zero — received. */
  funding: number;
  slippage: number;
  fills: number;
  makerFills: number;
  /** Round trips closed: a position back to zero. */
  roundTrips: number;
  maxDrawdown: number;
  /** Share of candles that ended holding a position. */
  exposure: number;
  /** The most it held, in dollars at the fills' prices. */
  maxNotional: number;
  endCoins: number;
  endPrice: number;
  /** Why the bot ended, or null when history did first. */
  ended: string | null;
  /** When the bot ended — the candle's time it said so — or null while it ran to the end of history. */
  endedAt: number | null;
  /** The market itself over the same span: the close against the first open. */
  marketMove: number;
  equity: readonly (readonly [t: number, equity: number])[];
}>;

const EPS = 1e-12;

/** A bot over candles and funding — the whole report. `step` — the candle's length in ms. */
export function backtest(input: Readonly<{ bars: readonly Bar[]; funding: readonly FundingRow[]; costs?: Costs; bot: SimBot; step: number; from?: number }>): BacktestReport {
  const costs = input.costs ?? DEFAULT_COSTS;
  const bars = [...input.bars].sort((a, b) => a.t - b.t);
  const funding = [...input.funding].sort((a, b) => a.t - b.t);
  let fi = 0;
  let position = 0;
  let entry: number | null = null;
  let realised = 0;
  let feeHl = 0;
  let feeRxn = 0;
  let fundingSum = 0;
  let slippage = 0;
  let fills = 0;
  let makerFills = 0;
  let roundTrips = 0;
  let peak = 0;
  let maxDrawdown = 0;
  let held = 0;
  let maxNotional = 0;
  let ended: string | null = null;
  let endedAt: number | null = null;
  let orders: SimOrder[] = [];
  const equity: (readonly [number, number])[] = [];
  let now = bars[0]?.t ?? 0;
  let price = bars[0]?.o ?? 0;
  let history: Bar[] = [];

  const trade = (side: "buy" | "sell", size: number, at: number, maker: boolean) => {
    const signed = side === "buy" ? size : -size;
    if (position !== 0 && Math.sign(signed) !== Math.sign(position)) {
      const closing = Math.min(Math.abs(signed), Math.abs(position));
      realised += (at - entry!) * closing * Math.sign(position);
      const after = position + signed;
      if (Math.abs(after) <= EPS) {
        position = 0;
        entry = null;
        roundTrips += 1;
      } else if (Math.sign(after) !== Math.sign(position)) {
        position = after;
        entry = at;
      } else position = after;
    } else {
      entry = entry === null ? at : (entry * Math.abs(position) + at * size) / (Math.abs(position) + size);
      position += signed;
    }
    maxNotional = Math.max(maxNotional, Math.abs(position) * at);
    const hl = at * size * (maker ? costs.hyperliquidMaker : costs.hyperliquidTaker);
    const rxn = at * size * (maker ? costs.rxnMaker : costs.rxnTaker);
    feeHl += hl;
    feeRxn += rxn;
    fills += 1;
    if (maker) makerFills += 1;
    return hl + rxn;
  };

  const ctx: SimContext = {
    get t() {
      return now;
    },
    get price() {
      return price;
    },
    get history() {
      return history;
    },
    get position() {
      return position;
    },
    get entry() {
      return entry;
    },
    get orders() {
      return orders;
    },
    place(order) {
      if (ended || !(order.size > 0 && order.price > 0)) return;
      orders = [...orders.filter((o) => o.id !== order.id), order];
    },
    cancel(id) {
      orders = orders.filter((o) => o.id !== id);
    },
    market(side, size, reason) {
      if (!(size > 0)) return;
      const slip = (price * costs.slippageBps) / 10_000;
      const at = side === "buy" ? price + slip : price - slip;
      slippage += slip * size;
      const fee = trade(side, size, at, false);
      input.bot.onFill({ id: `m:${now}:${fills}`, side, price: at, size, t: now, maker: false, fee, slippage: slip * size, reason }, ctx);
    },
    end(reason) {
      if (ended === null) endedAt = now;
      ended ??= reason;
      /* Its entries go; a stop that only reduces stays with the position, as on the exchange. */
      orders = orders.filter((o) => o.reduceOnly);
    },
  };

  /** The orders the price reaches going from `a` to `b`, nearest first. */
  const reached = (a: number, b: number): SimOrder | null => {
    const up = b > a;
    let best: SimOrder | null = null;
    for (const o of orders) {
      const hit =
        o.kind === "limit"
          ? o.side === "buy"
            ? !up && o.price > b && o.price <= a
            : up && o.price < b && o.price >= a
          : o.side === "sell"
            ? !up && o.price >= b && o.price <= a
            : up && o.price <= b && o.price >= a;
      if (!hit) continue;
      if (o.reduceOnly && (position === 0 || (o.side === "buy") === position > 0)) continue;
      if (!best || (up ? o.price < best.price : o.price > best.price)) best = o;
    }
    return best;
  };

  const walk = (a: number, b: number) => {
    let at = a;
    for (let guard = 0; guard < 10_000; guard += 1) {
      const o = reached(at, b);
      if (!o) break;
      orders = orders.filter((x) => x.id !== o.id);
      const size = o.reduceOnly ? Math.min(o.size, Math.abs(position)) : o.size;
      price = o.price;
      at = o.price;
      if (o.kind === "limit") {
        const fee = trade(o.side, size, o.price, true);
        input.bot.onFill({ id: o.id, side: o.side, price: o.price, size, t: now, maker: true, fee, slippage: 0, reason: "limit" }, ctx);
      } else {
        const slip = (o.price * costs.slippageBps) / 10_000;
        const fill = o.side === "sell" ? o.price - slip : o.price + slip;
        slippage += slip * size;
        const fee = trade(o.side, size, fill, false);
        input.bot.onFill({ id: o.id, side: o.side, price: fill, size, t: now, maker: false, fee, slippage: slip * size, reason: "stop" }, ctx);
      }
    }
  };

  for (const bar of bars) {
    now = bar.t;
    price = bar.o;
    /* The funding of every hour that began before this candle's end, on the position at its open. */
    while (fi < funding.length && funding[fi]!.t < bar.t + input.step) {
      const row = funding[fi]!;
      if (row.t >= bar.t - input.step && position !== 0) fundingSum -= position * bar.o * row.rate;
      fi += 1;
    }
    /* A stop the candle opened past fills at the open: a gap. */
    for (const o of [...orders]) {
      if (o.kind !== "stop" || position === 0) continue;
      const gapped = o.side === "sell" ? bar.o < o.price && position > 0 : bar.o > o.price && position < 0;
      if (!gapped) continue;
      orders = orders.filter((x) => x.id !== o.id);
      const size = Math.min(o.size, Math.abs(position));
      const slip = (bar.o * costs.slippageBps) / 10_000;
      const fill = o.side === "sell" ? bar.o - slip : bar.o + slip;
      slippage += slip * size;
      const fee = trade(o.side, size, fill, false);
      input.bot.onFill({ id: o.id, side: o.side, price: fill, size, t: now, maker: false, fee, slippage: slip * size, reason: "gap" }, ctx);
    }
    if (!ended) input.bot.onBar(ctx);
    const lowFirst = Math.abs(bar.o - bar.l) <= Math.abs(bar.h - bar.o);
    const path = lowFirst ? [bar.o, bar.l, bar.h, bar.c] : [bar.o, bar.h, bar.l, bar.c];
    for (let i = 0; i < 3; i += 1) walk(path[i]!, path[i + 1]!);
    price = bar.c;
    history = [...history, bar];
    if (position !== 0) held += 1;
    const value = realised + (position !== 0 ? (bar.c - entry!) * position : 0) - feeHl - feeRxn + fundingSum;
    peak = Math.max(peak, value);
    maxDrawdown = Math.max(maxDrawdown, peak - value);
    equity.push([bar.t + input.step, value]);
  }
  const last = bars.at(-1);
  const endPrice = last?.c ?? 0;
  const gross = realised + (position !== 0 ? (endPrice - entry!) * position : 0);
  const fees = feeHl + feeRxn;
  return {
    from: input.from ?? bars[0]?.t ?? 0,
    to: last ? last.t + input.step : 0,
    bars: bars.length,
    net: gross - fees + fundingSum,
    gross,
    fees: { hyperliquid: feeHl, rxn: feeRxn, total: fees },
    funding: fundingSum,
    slippage,
    fills,
    makerFills,
    roundTrips,
    maxDrawdown,
    exposure: bars.length ? held / bars.length : 0,
    maxNotional,
    endCoins: position,
    endPrice,
    ended,
    endedAt,
    /* The market over the span the bot traded: candles before `from` only warmed its averages. */
    marketMove: bars.length ? endPrice / (bars.find((b) => b.t >= (input.from ?? 0)) ?? bars[0]!).o - 1 : 0,
    equity,
  };
}

/** Hyperliquid's `candleSnapshot` rows as candles. */
export function candlesOf(body: unknown): Bar[] | null {
  if (!Array.isArray(body)) return null;
  const out: Bar[] = [];
  for (const raw of body) {
    const r = raw as Record<string, unknown>;
    const [t, o, h, l, c] = [Number(r?.t), Number(r?.o), Number(r?.h), Number(r?.l), Number(r?.c)];
    if ([t, o, h, l, c].every(Number.isFinite) && o > 0 && h >= Math.max(o, c, l) && l <= Math.min(o, c) && l > 0) out.push({ t, o, h, l, c });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Hyperliquid's `fundingHistory` rows as hourly rates. */
export function fundingOf(body: unknown): FundingRow[] | null {
  if (!Array.isArray(body)) return null;
  const out: FundingRow[] = [];
  for (const raw of body) {
    const r = raw as Record<string, unknown>;
    const t = Number(r?.time);
    const rate = Number(r?.fundingRate);
    if (Number.isFinite(t) && Number.isFinite(rate)) out.push({ t, rate });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The average hourly funding rate of rows (above zero — longs pay); 0 with none. */
export function averageFunding(rows: readonly FundingRow[]): number {
  return rows.length ? rows.reduce((s, r) => s + r.rate, 0) / rows.length : 0;
}

/** The candle lengths a bot reads, in ms. */
export const FRAME_MS = { "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000 } as const;
export type BotFrame = keyof typeof FRAME_MS;
