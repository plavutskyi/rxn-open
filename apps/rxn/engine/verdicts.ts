/**
 * Verdicts for agents: a ready answer in one call instead of a dozen raw reads — what holding a position costs
 * for a number of days, what an order will be before anyone signs it, which venue of the same asset is the cheapest to
 * enter, and how far each position of an account stands from its liquidation and how long funding alone takes to bring
 * it there. Every dex at once, HIP-3 included.
 *
 * Composition only — the engine's own modules, so an agent, the ticket and the REST read the same figures:
 *
 * - **A market order's full price** on its book now — Hyperliquid's fee there, RXN's, the book's slippage from the
 *   middle — by the function that counts the ticket's row (`smart-order.ts` `wayPrice("urgent")`), never past the
 *   market order's own 2 % bound; a size the visible book does not hold within it has no figure, never a kinder one.
 * - **The margin and where the position is liquidated** — the ticket's own arithmetic (`ticket.ts` `buildOrderTicket`,
 *   `market.ts`): the order counted as filling at its average price on the book, so the slippage it pays is already
 *   a loss against the mark, as Hyperliquid would mark it.
 * - **Funding** — what holding costs at the rate now and as the past hours ran (`funding.ts` `holdingCost`,
 *   `holdingBand`), paid on the oracle notional; this hour's for one side (`best-venue.ts` `fundingFor`).
 * - **The best venue** — the very comparison the ticket's line stands on (`best-venue.ts` `bestVenue`).
 * - **Funding's pull on a liquidation price** — Hyperliquid's formula (trading/liquidations,
 *   `price − side · margin_available / size / (1 − l · side)`, `l` — half the initial margin at the tier's maximum
 *   leverage) moved by what funding takes from the margin behind the position an hour, the price standing still. An
 *   estimate, said as one: the rate changes every hour and a cross account's other positions move it too.
 *
 * Facts, never advice: a warning is a code with its numbers, a blocking problem is what RXN's own ticket would refuse;
 * the words are the reader's (`lib/reads/verdicts.ts`). The thresholds come in (`VerdictLimits`) — RXN's own, said
 * where they live. The stress test of an account (a move of −5/−10/−20 %) comes with the Risk screen.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { bestVenue, dearer, fundingFor, type VenueInput, type VenueOrder, type VenueVerdict } from "./best-venue.ts";
import { holdingBand, holdingCost, type FundingStats, type HoldingBand } from "./funding.ts";
import { leverageCeiling, maxLeverageAt, type MarginTier } from "./market.ts";
import { smartMid, wayPrice, type SmartBook, type SmartRates, type WayCost, type WayPrice } from "./smart-order.ts";
import { buildOrderTicket, type OrderTicketProblem } from "./ticket.ts";

export type Side = "long" | "short";

/** A market as a verdict counts it: its book now, its prices, Hyperliquid's rates there and RXN's, this hour's funding. */
export type VerdictMarket = Readonly<{
  coin: string;
  szDecimals: number;
  /** Its book now; null — not read. */
  book: SmartBook | null;
  /** The middle a market order's bound is taken from — the market's own middle, or its mark (the ticket's `orderMid`). */
  orderMid: number | null;
  mark: number | null;
  /** Hyperliquid's oracle price: funding is paid on it. */
  oracle: number | null;
  /** Hyperliquid's rates on this market (its deployer's share and growth mode in) and RXN's, fractions. */
  rates: SmartRates;
  /** This hour's funding rate, a fraction: positive — longs pay shorts; null — not known. */
  funding: number | null;
}>;

/** RXN's thresholds a verdict says its warnings by — each from where it lives (`lib/reads/verdicts.ts` names them). */
export type VerdictLimits = Readonly<{
  /** A liquidation nearer than this share of the mark (the account read's alarm, 5 %). */
  liquidationAlarm: number;
  /** A round trip dearer than this share of the margin is not opened by RXN's ticket (the cost guard, a tenth). */
  maxCostShare: number;
  /** The hours of funding the cost guard counts in a round trip (a day). */
  holdHours: number;
  /** Paying at least this rate an hour is high funding (0.01 %). */
  highFundingHourly: number;
  /** A mark this many bps from the oracle is said. */
  markOracleBps: number;
  /** Open interest at this share of its deployer's cap is said. */
  oiCapShare: number;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const finite = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);
const opposite = (side: Side): Side => (side === "long" ? "short" : "long");

/** The price funding is paid on: the oracle, the book's middle without one, the order's middle without a book. */
function fundingPrice(market: VerdictMarket): number | null {
  if (positive(market.oracle)) return market.oracle;
  return smartMid(market.book) ?? (positive(market.orderMid) ? market.orderMid : null);
}

/** A market order of `coins` on this side, now, on this book: the ticket's own full price. */
export function marketOrderPrice(side: Side, coins: number, market: VerdictMarket): WayPrice {
  return wayPrice("urgent", { side, coins, book: market.book, orderMid: market.orderMid, marketMid: null, szDecimals: market.szDecimals, cap: null, rates: market.rates });
}

/** What a way costs, split: Hyperliquid's fee, RXN's, the book's slippage — the dearer outcome, never the kinder. */
export type TradeCost = Readonly<{ hyperliquidUsd: number; rxnUsd: number; slippageUsd: number; usd: number; price: number }>;

const costOf = (price: WayPrice): TradeCost | null => {
  const cost: WayCost | null = dearer(price);
  return cost ? { hyperliquidUsd: cost.hyperliquidUsd, rxnUsd: cost.rxnUsd, slippageUsd: cost.slippageUsd, usd: cost.allInUsd, price: cost.price } : null;
};

/** Dollars as a percent of `base`; null without both. */
export const pctOf = (usd: number | null, base: number | null): number | null => (finite(usd) && positive(base) ? (usd / base) * 100 : null);

/** Funding settles every hour: a day of it is this many hours. */
export const HOURS_A_DAY = 24;

/** An hour's figure — dollars or a rate of funding — as a day's at the same pace; null stays null. */
export const dailyOf = (hourly: number | null): number | null => (finite(hourly) ? hourly * HOURS_A_DAY : null);

/** The book's best ask over its best bid, in bps of their middle; null without a price on both sides. */
export function spreadBpsOf(book: Readonly<{ bids: readonly Readonly<{ price: number }>[]; asks: readonly Readonly<{ price: number }>[] }> | null): number | null {
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  if (!positive(bid) || !positive(ask)) return null;
  return ((ask - bid) / ((bid + ask) / 2)) * 10_000;
}

/* --------------------------------------------------------------------------------------------- cost to hold -- */

export type HoldInput = Readonly<{
  side: Side;
  coins: number;
  market: VerdictMarket;
  /** How long it is held, in hours. */
  hours: number;
  /** Hyperliquid's predicted rate for the coming hour, a fraction — Hyperliquid's own perps only; null — none said. */
  predicted: number | null;
  /** What the settled hours of the past window say (`funding.ts` `fundingStats`); null — none read. */
  stats: FundingStats | null;
}>;

export type HoldVerdict = Readonly<{
  side: Side;
  coins: number;
  hours: number;
  /** The dollars funding is paid on: the coins at the oracle price. Every percent below is of it. */
  notional: number | null;
  /** In at the market now and out at the market on the same book now: each way's full price. */
  open: WayPrice;
  close: WayPrice;
  /** Both ways together — fees and the book's slippage; null when either has no figure. */
  trade: Readonly<{ hyperliquidUsd: number; rxnUsd: number; slippageUsd: number; usd: number; pct: number | null }> | null;
  funding: Readonly<{
    /** At this hour's rate, held for every hour; above zero — it pays. */
    nowUsd: number | null;
    nowPct: number | null;
    /** At the rate Hyperliquid predicts for the coming hour, held for every hour; null — none said. */
    predictedUsd: number | null;
    predictedPct: number | null;
    /** As the past hours ran: the cheaper tenth, the middle and the dearer tenth for this side; null without history. */
    band: HoldingBand | null;
    /** A day of it at this hour's rate. */
    perDayUsd: number | null;
  }>;
  /** The trade and funding together: at the rate now, at the predicted one, and the band's two ends. */
  total: Readonly<{ nowUsd: number | null; nowPct: number | null; predictedUsd: number | null; predictedPct: number | null; lowUsd: number | null; highUsd: number | null }>;
}>;

/**
 * What holding `coins` on this side for `hours` costs: a market order in and one out on the book now (both fees and the
 * slippage, each way), and funding at the rate now, at the rate predicted and as the past hours ran — every dollar
 * also as a percent of the position's value at the oracle. Above zero it costs; below zero funding pays more than that.
 */
export function costToHold(input: HoldInput): HoldVerdict {
  const { side, coins, market } = input;
  const hours = positive(input.hours) ? input.hours : 0;
  const price = fundingPrice(market);
  const notional = positive(coins) && price !== null ? coins * price : null;
  const open = marketOrderPrice(side, coins, market);
  const close = marketOrderPrice(opposite(side), coins, market);
  const a = costOf(open);
  const b = costOf(close);
  const trade = a && b ? { hyperliquidUsd: a.hyperliquidUsd + b.hyperliquidUsd, rxnUsd: a.rxnUsd + b.rxnUsd, slippageUsd: a.slippageUsd + b.slippageUsd, usd: a.usd + b.usd, pct: pctOf(a.usd + b.usd, notional) } : null;
  const at = (rate: number | null) => (notional !== null && finite(rate) && hours > 0 ? holdingCost(side, notional, rate, hours) : null);
  const nowUsd = at(market.funding);
  const predictedUsd = at(input.predicted);
  const band = notional !== null && hours > 0 ? holdingBand(side, notional, hours, input.stats, finite(market.funding) ? market.funding : null) : null;
  const plus = (x: number | null) => (trade && x !== null ? trade.usd + x : null);
  return {
    side,
    coins,
    hours,
    notional,
    open,
    close,
    trade,
    funding: { nowUsd, nowPct: pctOf(nowUsd, notional), predictedUsd, predictedPct: pctOf(predictedUsd, notional), band, perDayUsd: notional !== null && finite(market.funding) ? holdingCost(side, notional, market.funding, 24) : null },
    total: { nowUsd: plus(nowUsd), nowPct: pctOf(plus(nowUsd), notional), predictedUsd: plus(predictedUsd), predictedPct: pctOf(plus(predictedUsd), notional), lowUsd: plus(band?.low ?? null), highUsd: plus(band?.high ?? null) },
  };
}

/* ------------------------------------------------------------------------------------------- pretrade check -- */

/** A market's terms beyond its book: what the ticket checks an order against, and what its HIP-3 deployer set. */
export type PretradeMarket = VerdictMarket &
  Readonly<{
    maxLeverage: number;
    tiers: readonly MarginTier[] | null;
    /** Open interest now, in dollars; null — not said. */
    openInterestUsd: number | null;
    /** The open interest its deployer caps it at, in dollars (HIP-3); null — none set or not said. */
    oiCapUsd: number | null;
  }>;

/** An event of the calendar near the order (`lib/calendar/events.ts`): what it is, when, and RXN's leverage through it. */
export type EventFact = Readonly<{ kind: string; title: string; at: number; until: number | null; soon: boolean; cap: number }>;

export type PretradeInput = Readonly<{
  side: Side;
  coins: number;
  /** The leverage asked: whole, at least 1 — above the market's own maximum it is a blocking problem, as in the ticket. */
  leverage: number;
  market: PretradeMarket;
  events: readonly EventFact[];
  limits: VerdictLimits;
}>;

/** What RXN's ticket would refuse, and why: no price, a book too thin for the size, the ticket's own problems, the cost guard. */
export type PretradeBlock = "NO_BOOK" | "BOOK_THIN" | "NO_PRICE" | Extract<OrderTicketProblem, "NO_AMOUNT" | "BELOW_MINIMUM" | "ABOVE_CEILING"> | "COST_TOO_HIGH";
/** Facts worth saying before a signature — each with its numbers. */
export type PretradeWarning = "LIQUIDATION_NEAR" | "FUNDING_HIGH" | "MARK_ORACLE_GAP" | "OI_CAP" | "EVENT_LEVERAGE";

export type PretradeVerdict = Readonly<{
  side: Side;
  coins: number;
  leverage: number;
  /** The most leverage this market takes (Hyperliquid's maximum), and at this size's tier. */
  ceiling: number;
  tierMax: number;
  /** The market order's full price on the book now. */
  open: WayPrice;
  /** Its average price, the dollars at it, both fees, the slippage and all of it together; null without a figure. */
  fill: Readonly<{ price: number; usd: number; hyperliquidUsd: number; rxnUsd: number; slippageUsd: number; allInUsd: number; allInBps: number }> | null;
  /** The isolated margin it puts up at the leverage. */
  marginUsd: number | null;
  /** Where it would be liquidated (isolated margin, the slippage already a loss against the mark); null — never, or no figure. */
  liquidation: number | null;
  /** How far the mark may move against it before that, a fraction of the mark. */
  liquidationDistance: number | null;
  /** In and straight out again on this book, with the cost guard's hours of funding, over the margin. */
  roundTrip: Readonly<{ usd: number; share: number | null }> | null;
  /** This hour's funding on the position for this side: above zero — it pays. */
  fundingHourlyUsd: number | null;
  /** The mark against the oracle, bps of the oracle: above zero — the mark stands above it. */
  markOracleBps: number | null;
  /** Open interest against its deployer's cap, now and with this order in; null without a cap. */
  oiCap: Readonly<{ capUsd: number; share: number | null; shareAfter: number | null }> | null;
  events: readonly EventFact[];
  /** No blocking problem: RXN's ticket would place it at these figures. */
  ok: boolean;
  blocking: readonly Readonly<{ code: PretradeBlock; value: number | null }>[];
  warnings: readonly Readonly<{ code: PretradeWarning; value: number | null; at?: number; title?: string; cap?: number }>[];
}>;

/**
 * An order checked before anyone signs it: a market order of `coins` on this side at `leverage`, isolated — how RXN
 * opens a position — its full price on the book now with Hyperliquid's fee and RXN's, the margin it puts up, where it
 * would be liquidated and how far that is, the round trip over the margin, this hour's funding, the mark against the
 * oracle, the deployer's cap of open interest, and the calendar's events with RXN's leverage through them.
 */
export function pretradeCheck(input: PretradeInput): PretradeVerdict {
  const { side, coins, market, limits } = input;
  const asked = Math.max(1, Math.floor(finite(input.leverage) ? input.leverage : 1));
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  const leverage = Math.min(asked, ceiling);
  const open = marketOrderPrice(side, coins, market);
  const cost = dearer(open);
  const mid = smartMid(market.book) ?? (positive(market.orderMid) ? market.orderMid : null);
  const mark = positive(market.mark) ? market.mark : mid;
  const fill = cost && mid !== null ? { price: cost.price, usd: coins * cost.price, hyperliquidUsd: cost.hyperliquidUsd, rxnUsd: cost.rxnUsd, slippageUsd: cost.slippageUsd, allInUsd: cost.allInUsd, allInBps: cost.allInBps } : null;
  /* The ticket's own arithmetic, the order as filling at its average on the book: what it pays past the mark is a loss from the start. */
  const ticket =
    fill && mark !== null
      ? buildOrderTicket({
          coin: market.coin,
          side,
          type: "limit",
          tif: "Ioc",
          stopMarket: true,
          sizeMode: "size",
          amount: coins,
          limitPrice: fill.price,
          triggerPrice: null,
          trailPercent: null,
          tp: null,
          sl: null,
          reduceOnly: false,
          leverage: asked,
          marginMode: "isolated",
          mid: mark,
          szDecimals: market.szDecimals,
          marketMax: market.maxLeverage,
          tiers: market.tiers,
          takerRate: market.rates.takerRate,
          makerRate: market.rates.makerRate,
          ryntraTenths: Math.round(market.rates.rxnTake * 100_000),
          available: null,
          cross: null,
          holding: null,
        })
      : null;
  const notionalAtMark = mark !== null && positive(coins) ? coins * mark : null;
  const tierMax = maxLeverageAt(notionalAtMark ?? 0, market.maxLeverage, market.tiers);
  const liquidation = ticket?.liquidationPrice ?? null;
  const liquidationDistance = liquidation !== null && mark !== null ? Math.abs(mark - liquidation) / mark : null;
  const marginUsd = ticket && ticket.sizeNumber > 0 ? ticket.margin : null;
  const hourly = fundingFor(side, coins, market.funding, fundingPrice(market));
  const close = costOf(marketOrderPrice(opposite(side), coins, market));
  /* The cost guard's count: both ways' fees and slippage and its hours of funding, paid or received — the dearer reading. */
  const tripUsd = fill && close ? fill.allInUsd + close.usd + (hourly ? Math.abs(hourly.usd) * limits.holdHours : 0) : null;
  const trip = tripUsd !== null ? { usd: tripUsd, share: marginUsd !== null && marginUsd > 0 ? tripUsd / marginUsd : null } : null;
  const markOracleBps = mark !== null && positive(market.oracle) ? ((mark - market.oracle) / market.oracle) * 10_000 : null;
  const oiCap =
    positive(market.oiCapUsd) ? { capUsd: market.oiCapUsd, share: finite(market.openInterestUsd) ? market.openInterestUsd / market.oiCapUsd : null, shareAfter: finite(market.openInterestUsd) && notionalAtMark !== null ? (market.openInterestUsd + notionalAtMark) / market.oiCapUsd : null } : null;

  const blocking: { code: PretradeBlock; value: number | null }[] = [];
  if (!open.ok) blocking.push({ code: open.why === "THIN" ? "BOOK_THIN" : open.why === "NO_BOOK" ? "NO_BOOK" : open.why === "NO_SIZE" ? "NO_AMOUNT" : "NO_PRICE", value: null });
  else if (mark === null) blocking.push({ code: "NO_PRICE", value: null });
  const problem = ticket?.problem ?? null;
  if (problem === "NO_AMOUNT" || problem === "BELOW_MINIMUM" || problem === "ABOVE_CEILING") blocking.push({ code: problem, value: problem === "ABOVE_CEILING" ? Math.min(ceiling, tierMax) : problem === "BELOW_MINIMUM" ? (fill?.usd ?? null) : null });
  if (trip?.share != null && trip.share > limits.maxCostShare) blocking.push({ code: "COST_TOO_HIGH", value: trip.share });

  const warnings: PretradeVerdict["warnings"][number][] = [];
  if (liquidationDistance !== null && liquidationDistance < limits.liquidationAlarm) warnings.push({ code: "LIQUIDATION_NEAR", value: liquidationDistance });
  if (hourly && hourly.usd > 0 && finite(market.funding) && Math.abs(market.funding) >= limits.highFundingHourly) warnings.push({ code: "FUNDING_HIGH", value: Math.abs(market.funding) });
  if (markOracleBps !== null && Math.abs(markOracleBps) >= limits.markOracleBps) warnings.push({ code: "MARK_ORACLE_GAP", value: markOracleBps });
  if (oiCap && (oiCap.shareAfter ?? oiCap.share ?? 0) >= limits.oiCapShare) warnings.push({ code: "OI_CAP", value: oiCap.shareAfter ?? oiCap.share });
  for (const event of input.events) if (event.soon && leverage > event.cap) warnings.push({ code: "EVENT_LEVERAGE", value: leverage, at: event.at, title: event.title, cap: event.cap });

  return {
    side,
    coins,
    leverage,
    ceiling,
    tierMax,
    open,
    fill,
    marginUsd,
    liquidation,
    liquidationDistance,
    roundTrip: trip,
    fundingHourlyUsd: hourly?.usd ?? null,
    markOracleBps,
    oiCap,
    events: input.events,
    ok: blocking.length === 0,
    blocking,
    warnings,
  };
}

/* ----------------------------------------------------------------------------------------------- best venue -- */

export type BestVenueOf = VenueVerdict &
  Readonly<{
    /** The venues compared (`ok`, with a figure), the cheapest entry first. */
    ranked: readonly string[];
    /** The next cheapest of them and how much dearer its entry is than the cheapest's; null with fewer than two. */
    next: Readonly<{ coin: string; bps: number; usd: number | null }> | null;
  }>;

/**
 * The cheapest venue to enter for the same asset: `venues[0]` is the one compared against (its oracle the reference
 * price), the rest the same asset on other dexes — the ticket's own comparison (`best-venue.ts`), every venue for the
 * same dollars, with the venues it compared ranked by their entry, and the next cheapest after the first.
 */
export function bestVenueOf(order: VenueOrder, venues: readonly VenueInput[]): BestVenueOf {
  const verdict = bestVenue(order, venues);
  const compared = verdict.rows
    .filter((row) => row.state === "ok" && row.entryBps !== null)
    .map((row, i) => ({ row, i }))
    .sort((a, b) => a.row.entryBps! - b.row.entryBps! || a.i - b.i)
    .map(({ row }) => row);
  const [first, second] = compared;
  const next = first && second ? { coin: second.coin, bps: second.entryBps! - first.entryBps!, usd: second.entryUsd !== null && first.entryUsd !== null ? second.entryUsd - first.entryUsd : null } : null;
  return { ...verdict, ranked: compared.map((row) => row.coin), next };
}

/* -------------------------------------------------------------------------------------------- position risk -- */

/** A position as Hyperliquid's account read gives it, with its market's terms now. */
export type RiskPositionInput = Readonly<{
  coin: string;
  /** Signed coins: above zero long, below zero short. */
  size: number;
  mark: number | null;
  oracle: number | null;
  /** Hyperliquid's own liquidation price for it; null — none (never liquidated on this margin) or not said. */
  liquidation: number | null;
  marginMode: "isolated" | "cross";
  /** The money a cross position shares with the others: its dex's cross account, or a unified account's one balance. */
  pool: string;
  maxLeverage: number;
  tiers: readonly MarginTier[] | null;
  /** This hour's funding rate, a fraction; null — not known. */
  funding: number | null;
}>;

export type RiskPosition = Readonly<{
  coin: string;
  side: Side;
  coins: number;
  marginMode: "isolated" | "cross";
  pool: string;
  /** Its value at the mark. */
  notional: number | null;
  mark: number | null;
  liquidation: number | null;
  /** How far the mark may move against it before its liquidation, a fraction of the mark; null without a liquidation. */
  distance: number | null;
  /** This hour's funding on it: above zero — it pays. */
  fundingHourlyUsd: number | null;
  /** What funding takes an hour from the money behind it: its own for isolated, the whole pool's for cross. */
  drainHourlyUsd: number | null;
  /** How its liquidation price moves an hour from that, toward the mark while it pays; null without a figure. */
  driftPerHour: number | null;
  /** Hours until funding alone brings its liquidation to the mark, the price standing still; null — funding does not (it receives, or none). */
  hoursToLiquidation: number | null;
  /** Its liquidation price and distance after each horizon of funding at this hour's rate; `reached` — funding alone gets there first. */
  after: readonly Readonly<{ hours: number; liquidation: number | null; distance: number | null; reached: boolean }>[];
  /** Nearer its liquidation than the alarm. */
  near: boolean;
}>;

export type RiskVerdict = Readonly<{
  positions: readonly RiskPosition[];
  /** The account together: its positions' value, funding an hour and a day (above zero — paid), the nearest, the soonest. */
  total: Readonly<{
    positions: number;
    notional: number;
    fundingHourlyUsd: number;
    fundingDailyUsd: number;
    /** Positions whose funding is not known: left out of the sums, never taken for zero. */
    fundingUnknown: number;
    near: number;
    nearest: Readonly<{ coin: string; distance: number }> | null;
    soonest: Readonly<{ coin: string; hours: number }> | null;
  }>;
}>;

/**
 * Every position of an account: how far its liquidation stands, what funding takes from the money behind it, and how
 * long funding alone takes to bring its liquidation to the mark if the price stood still — an isolated position by its
 * own funding, the cross positions of one pool by what all of them pay together (Hyperliquid's formula, `l` at the
 * tier of the position's value); then the account together.
 */
export function positionRisk(positions: readonly RiskPositionInput[], horizons: readonly number[], alarm: number): RiskVerdict {
  const hourlyOf = (p: RiskPositionInput) => fundingFor(p.size > 0 ? "long" : "short", Math.abs(p.size), p.funding, positive(p.oracle) ? p.oracle : p.mark)?.usd ?? null;
  /* A pool's cross positions pay from one balance: what they pay together, and whether every one of them is known. */
  const pools = new Map<string, { usd: number; known: boolean }>();
  for (const p of positions) {
    if (p.marginMode !== "cross" || p.size === 0) continue;
    const pool = pools.get(p.pool) ?? { usd: 0, known: true };
    const usd = hourlyOf(p);
    pools.set(p.pool, usd === null ? { ...pool, known: false } : { ...pool, usd: pool.usd + usd });
  }
  const out: RiskPosition[] = [];
  for (const p of positions) {
    if (p.size === 0) continue;
    const side: Side = p.size > 0 ? "long" : "short";
    const coins = Math.abs(p.size);
    const s = side === "long" ? 1 : -1;
    const mark = positive(p.mark) ? p.mark : null;
    const liquidation = positive(p.liquidation) ? p.liquidation : null;
    const notional = mark !== null ? coins * mark : null;
    const distance = liquidation !== null && mark !== null ? Math.max(0, (s * (mark - liquidation)) / mark) : null;
    const fundingHourlyUsd = hourlyOf(p);
    const pool = p.marginMode === "cross" ? pools.get(p.pool) : null;
    const drainHourlyUsd = p.marginMode === "cross" ? (pool?.known ? pool.usd : null) : fundingHourlyUsd;
    const l = 1 / (2 * maxLeverageAt(notional ?? 0, p.maxLeverage, p.tiers));
    const driftPerHour = drainHourlyUsd !== null && liquidation !== null ? (s * drainHourlyUsd) / (coins * (1 - l * s)) : null;
    const gap = liquidation !== null && mark !== null ? Math.abs(mark - liquidation) : null;
    const hoursToLiquidation = driftPerHour !== null && gap !== null && drainHourlyUsd! > 0 && driftPerHour !== 0 ? gap / Math.abs(driftPerHour) : null;
    const after = horizons.map((hours) => {
      if (driftPerHour === null || liquidation === null || mark === null) return { hours, liquidation: null, distance: null, reached: false };
      const moved = liquidation + driftPerHour * hours;
      const left = (s * (mark - moved)) / mark;
      return { hours, liquidation: moved > 0 ? moved : null, distance: Math.max(0, left), reached: left <= 0 };
    });
    out.push({ coin: p.coin, side, coins, marginMode: p.marginMode, pool: p.pool, notional, mark, liquidation, distance, fundingHourlyUsd, drainHourlyUsd, driftPerHour, hoursToLiquidation, after, near: distance !== null && distance < alarm });
  }
  const known = out.filter((p) => p.fundingHourlyUsd !== null);
  const fundingHourlyUsd = known.reduce((sum, p) => sum + p.fundingHourlyUsd!, 0);
  const nearest = out.filter((p) => p.distance !== null).reduce<RiskPosition | null>((best, p) => (best === null || p.distance! < best.distance! ? p : best), null);
  const soonest = out.filter((p) => p.hoursToLiquidation !== null).reduce<RiskPosition | null>((best, p) => (best === null || p.hoursToLiquidation! < best.hoursToLiquidation! ? p : best), null);
  return {
    positions: out,
    total: {
      positions: out.length,
      notional: out.reduce((sum, p) => sum + (p.notional ?? 0), 0),
      fundingHourlyUsd,
      fundingDailyUsd: fundingHourlyUsd * HOURS_A_DAY,
      fundingUnknown: out.length - known.length,
      near: out.filter((p) => p.near).length,
      nearest: nearest ? { coin: nearest.coin, distance: nearest.distance! } : null,
      soonest: soonest ? { coin: soonest.coin, hours: soonest.hoursToLiquidation! } : null,
    },
  };
}
