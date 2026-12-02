/**
 * RXN's verdicts for agents and developers: a ready answer in one call instead of a dozen raw reads, over every
 * dex at once, HIP-3 included. One implementation, two doors, as RXN's reads (`read.ts`): the MCP server's tools
 * (`apps/rxn-mcp/src/tools/verdicts.ts`) and the public REST at rxn.gg/v1 (`lib/v1`), each while `RXN_VERDICTS` is on.
 *
 * - `cost_to_hold` — what holding a position costs for a number of days: a market order in and out on the book now
 *   (Hyperliquid's fee there, RXN's, the slippage) and funding at the rate now, at the rate Hyperliquid predicts, and as
 *   the past week ran, in dollars and as a percent of the position's value.
 * - `pretrade_check` — an order before anyone signs it: its full price with Hyperliquid's fee and RXN's builder fee,
 *   the margin, where it would be liquidated and how far that is, the round trip RXN's ticket guards, the oracle and who
 *   sets it, the HIP-3 deployer and its cap, the calendar — and what RXN's ticket would refuse, as facts with numbers.
 * - `best_venue` — the cheapest dex to enter the same asset on, for the same dollars: the ticket's own comparison
 *   (`engine/best-venue.ts`, the line «Cheaper to enter on … by 8.5 bps»), every venue's entry and why.
 * - `position_risk` — every position of a public account: how far its liquidation stands, what funding takes from the
 *   money behind it, how long funding alone takes to bring its liquidation to the mark, and the account together.
 *
 * Every figure is the engine's (`engine/verdicts.ts`, composing the ticket's own modules); this module reads Hyperliquid
 * and says the answer. Each answer carries `asOf` — when the data it stands on was read — and `source`: Hyperliquid's
 * public API, the network, the reads it took. Nothing signs, nothing sends, no key is read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { BEST_VENUE_MAX, bpsDown, usdDown, type VenueInput, type VenueRow } from '../../engine/best-venue.ts';
import { dexOfCoin, type PerpDex } from '../../engine/dexes.ts';
import { fundingStats, parseFundingHistory, parsePredicted, HOUR_MS } from '../../engine/funding.ts';
import { defaultLeverage, leverageCeiling, wireSize } from '../../engine/market.ts';
import { bestVenueOf, costToHold, dailyOf, HOURS_A_DAY, positionRisk, pretradeCheck, spreadBpsOf, type EventFact, type PretradeBlock, type PretradeWarning, type VerdictLimits, type VerdictMarket } from '../../engine/verdicts.ts';
import { parseBook } from '../book/book.ts';
import { adviceFor, eventsFor, warningsOf, type CalendarClass } from '../calendar/events.ts';
import { SOURCES } from '../calendar/schedule.ts';
import { titleOf } from '../market/names.ts';
import { DEFAULT_HOLD_HOURS, DEFAULT_MAX_COST_SHARE } from '../trading/cost-guard.ts';
import { venueInput, venuesToRead, type VenueSide } from '../trading/best-venue.ts';
import { LIQUIDATION_ALARM, readAccount } from './account.ts';
import { ReadError } from './error.ts';
import { WeightSpentError, type HlReader } from './hl.ts';
import { findMarket, lineKeyIn, pct, round, usd, type DexMarket, type MarketData } from './market.ts';
import { marketOf, type ReadDeps, type ReadResult } from './read.ts';
import { address, coin, int, num, obj, oneOf, str, type JsonSchema } from './schema.ts';

/** The verdicts, by the name RXN's MCP server gives each tool. */
export const VERDICT_NAMES = ['cost_to_hold', 'pretrade_check', 'best_venue', 'position_risk'] as const;
export type VerdictName = (typeof VERDICT_NAMES)[number];
export const isVerdict = (name: string): name is VerdictName => (VERDICT_NAMES as readonly string[]).includes(name);

/**
 * RXN's thresholds a verdict says its warnings by, each from where it lives: the account read's alarm, the ticket's cost
 * guard (a tenth of the margin over a round trip with a day of funding), the account read's «paying high funding»
 * (0.01 % an hour); and two the verdicts add — a mark half a percent off its oracle, open interest at nine tenths of its
 * deployer's cap.
 */
export const VERDICT_LIMITS: VerdictLimits = {
  liquidationAlarm: LIQUIDATION_ALARM,
  maxCostShare: DEFAULT_MAX_COST_SHARE,
  holdHours: DEFAULT_HOLD_HOURS,
  highFundingHourly: 0.0001,
  markOracleBps: 50,
  oiCapShare: 0.9,
};

/** The days a hold is counted for at most, and by default; the past window funding's band comes from (a week). */
export const HOLD = { maxDays: 90, days: 7, pastHours: 168 } as const;
/** The horizons a position's liquidation is said after, in hours of funding: a day and a week. */
export const RISK_HORIZONS = [24, 168] as const;

/** Hyperliquid's base rates (no account read) and RXN's builder counted — as `quote_order` and `size_for_risk` count. */
const BASE_RATES = { taker: null, maker: null } as const;

const SIDE = oneOf('"long" (buy) or "short" (sell).', ['long', 'short']);
const SIZE_USD = num('The size in dollars (the position’s value). Give one of sizeUsd or coins.', { exclusiveMinimum: 0, maximum: 1e9 });
const COINS = num('The size in coins.', { exclusiveMinimum: 0, maximum: 1e12 });

/** Each verdict's arguments, as JSON Schema — the MCP server's `inputSchema` and the REST's parameters alike. */
export function verdictInputs(): Readonly<Record<VerdictName, JsonSchema>> {
  return {
    cost_to_hold: obj({ coin: coin(), side: SIDE, sizeUsd: SIZE_USD, coins: COINS, days: num(`Days held (default ${HOLD.days}, at most ${HOLD.maxDays}).`, { exclusiveMinimum: 0, maximum: HOLD.maxDays }) }, ['coin', 'side']),
    pretrade_check: obj({ coin: coin(), side: SIDE, sizeUsd: SIZE_USD, coins: COINS, leverage: int('Leverage; RXN’s default for the market when not said. Isolated margin, as RXN opens a position.', { minimum: 1, maximum: 100 }) }, ['coin', 'side']),
    best_venue: obj({ asset: str('The asset: a market as Hyperliquid names it ("xyz:TSLA" — compared from that venue) or its symbol or name ("TSLA", "Tesla" — from its busiest venue).', { minLength: 1, maxLength: 40 }), side: SIDE, sizeUsd: SIZE_USD, coins: COINS }, ['asset', 'side']),
    position_risk: obj({ address: address() }, ['address']),
  };
}

type Args = Readonly<Record<string, unknown>>;
const ok = (data: unknown): ReadResult => ({ data });

/* ------------------------------------------------------------------------------------------------- shared -- */

/** Where the answer comes from: Hyperliquid's public API on this network, and the reads it took. */
const sourceOf = (hl: HlReader, reads: readonly string[]) => ({ name: 'Hyperliquid public API', network: hl.network, url: `${hl.api}/info`, reads: [...new Set(reads)], computedBy: 'RXN’s engine — the same figures as the ticket at rxn.gg' });

/** When the data the answer stands on was read: the oldest of the market lists and the books. */
const asOfOf = (times: readonly (number | null | undefined)[]): string => new Date(Math.min(...times.filter((t): t is number => typeof t === 'number' && t > 0))).toISOString();

type BookRead = Readonly<{ bids: readonly { price: number; size: number }[]; asks: readonly { price: number; size: number }[]; time: number }>;

/** A market's live book, or null when Hyperliquid did not answer with one — a spent budget is said as it is. */
async function bookOf(hl: HlReader, name: string): Promise<BookRead | null> {
  const body = await hl.info({ type: 'l2Book', coin: name }).catch((error: unknown) => {
    if (error instanceof WeightSpentError) throw error;
    return null;
  });
  const book = parseBook(body);
  return book ? { bids: book.bids, asks: book.asks, time: book.time } : null;
}

/** A venue as the ticket's comparison takes it (`lib/trading/best-venue.ts`): the market's terms, its dex's margin token, its book. */
const sideOf = (m: DexMarket, data: MarketData, book: BookRead | null): VenueSide => ({
  coin: m.coin,
  szDecimals: m.szDecimals,
  growth: m.growth,
  feeScale: m.feeScale,
  mid: m.mid,
  mark: m.mark,
  oracle: m.oracle,
  funding: m.fundingHourly,
  collateral: data.collateral.get(m.dex) ?? null,
  book: book ? { bids: book.bids, asks: book.asks } : null,
});

/** The venue's input for the engine, at Hyperliquid's base rates with RXN's builder counted — the ticket's own adapter. */
const inputOf = (m: DexMarket, data: MarketData, book: BookRead | null, side: 'long' | 'short'): VenueInput => venueInput(sideOf(m, data, book), side, BASE_RATES, true);

/** A market as a verdict counts it: its venue's input and its mark. */
const verdictMarketOf = (m: DexMarket, input: VenueInput): VerdictMarket => ({ coin: m.coin, szDecimals: m.szDecimals, book: input.book, orderMid: input.orderMid, mark: m.mark, oracle: m.oracle, rates: input.rates, funding: m.fundingHourly });

/** The coins of an order from its arguments — exactly one of `sizeUsd` and `coins` — cut to the market's lot. */
function coinsOf(args: Args, m: DexMarket, book: BookRead | null): number {
  const sizes = [args.sizeUsd, args.coins].filter((v) => typeof v === 'number');
  if (sizes.length !== 1) throw new ReadError('Give exactly one size: sizeUsd or coins.');
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  const price = bid && ask ? (bid + ask) / 2 : (m.mid ?? m.mark);
  if (typeof args.coins !== 'number' && !(price && price > 0)) throw new ReadError(`No price for ${m.coin} now; give the size in coins.`, undefined, 502);
  const wanted = typeof args.coins === 'number' ? args.coins : Number(args.sizeUsd) / price!;
  const coins = Number(wireSize(wanted, m.szDecimals));
  if (!(coins > 0)) throw new ReadError(`The size is under one lot of ${m.coin} (${10 ** -m.szDecimals} coins).`);
  return coins;
}

const dexName = (m: DexMarket) => m.dex || 'hyperliquid';
const dexOf = (data: MarketData, dex: string): PerpDex | null => data.dexes.find((d) => d.name === dex) ?? null;

/** Dollars as a person reads them in a sentence: «$1,234.56», «−$4.20». */
function money(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'n/a';
  const abs = Math.abs(value);
  return `${value < 0 ? '−' : ''}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
const percent = (value: number | null, digits = 2) => (value === null || !Number.isFinite(value) ? 'n/a' : `${value.toFixed(digits)}%`);
const hoursSaid = (hours: number) => (hours >= 72 ? `${(hours / 24).toFixed(1)} days` : `${hours.toFixed(1)} hours`);

/** The way a market order could not be priced, in words a model can act on. */
const WAY_WORDS: Readonly<Record<string, string>> = {
  THIN: 'The visible book does not hold this size within a market order’s 2% bound.',
  NO_BOOK: 'Hyperliquid did not answer with this market’s book; ask again.',
  NO_SIZE: 'No size.',
  NO_RATE: 'A fee rate is not known for this market.',
  PAST_CAP: 'The spread is wider than the order’s worst price.',
};

/* ------------------------------------------------------------------------------------------- cost to hold -- */

/** What holding a position costs for `days`: the trade in and out now, and funding now, predicted and as the past week ran. */
export async function getCostToHold(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const { market: m, data } = await marketOf(deps, String(args.coin));
  const side = args.side as 'long' | 'short';
  const days = typeof args.days === 'number' ? args.days : HOLD.days;
  const now = deps.now();
  const own = m.dex === '';
  const [book, history, predictedBody] = await Promise.all([
    bookOf(hl, m.coin),
    hl.info({ type: 'fundingHistory', coin: m.coin, startTime: now - HOLD.pastHours * HOUR_MS, endTime: now }).then((body) => parseFundingHistory(body, m.coin)).catch((error: unknown) => {
      if (error instanceof WeightSpentError) throw error;
      return null;
    }),
    own ? hl.info({ type: 'predictedFundings' }).catch(() => null) : Promise.resolve(null),
  ]);
  const coins = coinsOf(args, m, book);
  const predicted = predictedBody ? (parsePredicted(predictedBody, new Set(data.markets.filter((x) => x.dex === '').map((x) => x.coin)), now)?.get(m.coin)?.venues.hyperliquid?.hourly ?? null) : null;
  const stats = history ? fundingStats(history, HOLD.pastHours, now) : null;
  const input = inputOf(m, data, book, side);
  const v = costToHold({ side, coins, market: verdictMarketOf(m, input), hours: days * HOURS_A_DAY, predicted, stats });
  const asPct = (x: number | null | undefined, digits = 5) => pct(typeof x === 'number' ? x * 100 : null, digits);
  const entry = v.open.ok ? v.open.high.price : null;
  const exit = v.close.ok ? v.close.high.price : null;
  const problem = !v.open.ok ? WAY_WORDS[v.open.why] : !v.close.ok ? WAY_WORDS[v.close.why] : null;
  const band = v.funding.band && !v.funding.band.thin ? { hours: v.funding.band.hours, lowUsd: usd(v.funding.band.low), middleUsd: usd(v.funding.band.mid), highUsd: usd(v.funding.band.high) } : null;
  const verdict =
    v.total.nowUsd !== null
      ? `Holding a ${money(v.notional)} ${side} on ${m.coin} for ${days} day${days === 1 ? '' : 's'} ${v.total.nowUsd >= 0 ? 'costs' : 'pays'} ${money(Math.abs(v.total.nowUsd))} (${percent(v.total.nowPct === null ? null : Math.abs(v.total.nowPct), 3)}) at this hour’s funding: ${money(v.trade!.usd)} to enter and exit at the market now, ${money(v.funding.nowUsd)} of funding${band ? ` (${money(band.lowUsd)} to ${money(band.highUsd)} as the past week ran)` : ''}.`
      : `Funding for ${days} day${days === 1 ? '' : 's'} on a ${money(v.notional)} ${side}: ${money(v.funding.nowUsd)} at this hour’s rate. ${problem ?? ''}`.trim();
  return ok({
    coin: m.coin,
    dex: dexName(m),
    side,
    coins,
    days,
    valueUsd: usd(v.notional),
    verdict,
    trade: v.trade
      ? { inAndOutUsd: usd(v.trade.usd), pct: pct(v.trade.pct, 4), hyperliquidFeesUsd: usd(v.trade.hyperliquidUsd), rxnFeesUsd: usd(v.trade.rxnUsd), slippageUsd: usd(v.trade.slippageUsd), entryPrice: round(entry, 8), exitPrice: round(exit, 8), rxnFeeBps: round(input.rates.rxnTake * 10_000, 3) }
      : null,
    funding: {
      nowHourlyPct: asPct(m.fundingHourly),
      nowUsd: usd(v.funding.nowUsd),
      nowPct: pct(v.funding.nowPct, 4),
      perDayUsd: usd(v.funding.perDayUsd),
      predictedHourlyPct: asPct(predicted),
      predictedUsd: usd(v.funding.predictedUsd),
      predictedPct: pct(v.funding.predictedPct, 4),
      pastWeek: band,
      settledHours: stats?.hours ?? 0,
    },
    totalUsd: { atNow: usd(v.total.nowUsd), atPredicted: usd(v.total.predictedUsd), low: usd(v.total.lowUsd), high: usd(v.total.highUsd) },
    totalPct: { atNow: pct(v.total.nowPct, 4), atPredicted: pct(v.total.predictedPct, 4) },
    problem,
    notes: [
      'Positive — it costs; negative — funding pays more than the fees. Percents are of the position’s value at the oracle price, which funding is paid on.',
      'An estimate, not a forecast: funding changes every hour, and the way out is priced on today’s book.',
      ...(own ? [] : ['Hyperliquid predicts funding for its own perps only: a HIP-3 market has the rate now and its past week.']),
      'Fees: Hyperliquid’s base rate on this market (an account with volume pays less) and RXN’s builder fee on an order that takes.',
    ],
    asOf: asOfOf([data.at, book?.time]),
    source: sourceOf(hl, ['metaAndAssetCtxs', 'l2Book', 'fundingHistory', ...(own ? ['predictedFundings'] : [])]),
  });
}

/* ----------------------------------------------------------------------------------------- pretrade check -- */

const BLOCK_WORDS: Readonly<Record<PretradeBlock, (value: number | null) => string>> = {
  NO_BOOK: () => 'Hyperliquid did not answer with this market’s book; ask again.',
  BOOK_THIN: () => WAY_WORDS.THIN!,
  NO_PRICE: () => 'No price for this market now.',
  NO_AMOUNT: () => 'The size is zero after rounding to the market’s lot.',
  BELOW_MINIMUM: (v) => `The order is ${money(v)}: under Hyperliquid’s $10 minimum.`,
  ABOVE_CEILING: (v) => `Above the leverage this market takes at this size: at most ${v}×.`,
  COST_TOO_HIGH: (v) => `Entering and leaving at the market with a day of funding would cost ${percent(v === null ? null : v * 100, 1)} of the margin — more than a tenth: RXN does not open it.`,
};

/** A warning said with its numbers. */
function warningWords(w: { code: PretradeWarning; value: number | null; at?: number; title?: string; cap?: number }, now: number): string {
  switch (w.code) {
    case 'LIQUIDATION_NEAR':
      return `Liquidation ${percent(w.value === null ? null : w.value * 100)} from the mark — under ${percent(VERDICT_LIMITS.liquidationAlarm * 100, 0)}.`;
    case 'FUNDING_HIGH':
      return `This side pays ${percent(w.value === null ? null : w.value * 100, 4)} an hour of funding — ${percent(w.value === null ? null : dailyOf(w.value)! * 100, 3)} a day.`;
    case 'MARK_ORACLE_GAP':
      return `The mark stands ${round(Math.abs(w.value ?? 0), 3)} bps ${(w.value ?? 0) > 0 ? 'above' : 'below'} the oracle.`;
    case 'OI_CAP':
      return `Open interest would stand at ${percent(w.value === null ? null : w.value * 100, 1)} of the cap its deployer set; past the cap Hyperliquid takes no order that adds to it.`;
    case 'EVENT_LEVERAGE':
      return `${w.title} ${w.at !== undefined && w.at > now ? `in ${hoursSaid((w.at - now) / HOUR_MS)}` : 'now'}: RXN suggests at most ${w.cap}× through it; this order is ${w.value}×.`;
  }
}

/** An order before anyone signs it: full price, margin, liquidation, round trip, funding, oracle, deployer, calendar. */
export async function getPretradeCheck(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const { market: m, data } = await marketOf(deps, String(args.coin));
  const side = args.side as 'long' | 'short';
  const now = deps.now();
  const book = await bookOf(hl, m.coin);
  const coins = coinsOf(args, m, book);
  const ceiling = leverageCeiling(m.coin, m.maxLeverage);
  const leverage = typeof args.leverage === 'number' ? args.leverage : defaultLeverage(ceiling);
  const cls: CalendarClass = data.classOf(m.coin);
  const calendar = cls && cls !== 'crypto' ? eventsFor({ coin: m.coin, cls, now, days: 7 }) : [];
  const soon = new Set(warningsOf(calendar, now));
  const shown = calendar.slice(0, 5);
  const events: EventFact[] = shown.map((e) => ({ kind: e.kind, title: e.title, at: e.at, until: e.until, soon: soon.has(e), cap: adviceFor(e, leverage).cap }));
  const dex = dexOf(data, m.dex);
  const input = inputOf(m, data, book, side);
  const v = pretradeCheck({ side, coins, leverage, market: { ...verdictMarketOf(m, input), maxLeverage: m.maxLeverage, tiers: m.tiers, openInterestUsd: m.openInterestUsd, oiCapUsd: dex?.oiCaps[m.coin] ?? null }, events, limits: VERDICT_LIMITS });
  const mid = book && book.bids[0] && book.asks[0] ? (book.bids[0].price + book.asks[0].price) / 2 : null;
  const valueUsd = v.fill?.usd ?? (mid !== null ? coins * mid : null);
  const blocking = v.blocking.map((b) => ({ code: b.code, words: BLOCK_WORDS[b.code](b.value) }));
  const warnings = v.warnings.map((w) => ({ code: w.code, words: warningWords(w, now), value: w.value === null ? null : round(w.value, 6) }));
  const moveSaid = v.liquidationDistance === null ? 'no liquidation price at this margin' : `liquidated if the mark moves ${percent(v.liquidationDistance * 100)} ${side === 'long' ? 'down' : 'up'}`;
  const verdict = v.ok
    ? `RXN’s ticket takes this ${side} of ${money(valueUsd)} on ${m.coin} at ${v.leverage}×: ${money(v.fill!.allInUsd)} all in to enter (${round(v.fill!.allInBps, 3)} bps), ${moveSaid}.${warnings.length ? ` ${warnings.length} warning${warnings.length === 1 ? '' : 's'}: ${warnings.map((w) => w.words).join(' ')}` : ''}`
    : `RXN’s ticket would not place this order: ${blocking.map((b) => b.words).join(' ')}`;
  return ok({
    coin: m.coin,
    dex: dexName(m),
    side,
    coins,
    valueUsd: usd(valueUsd),
    leverage: v.leverage,
    rxnMaxLeverage: v.ceiling,
    margin: 'isolated',
    ok: v.ok,
    verdict,
    blocking,
    warnings,
    price: v.fill
      ? {
          fill: round(v.fill.price, 8),
          mid: round(mid, 8),
          spreadBps: round(spreadBpsOf(book), 3),
          slippageUsd: usd(v.fill.slippageUsd),
          hyperliquidFeeUsd: round(v.fill.hyperliquidUsd, 4),
          rxnFeeUsd: round(v.fill.rxnUsd, 4),
          rxnFeeBps: round(input.rates.rxnTake * 10_000, 3),
          allInUsd: round(v.fill.allInUsd, 4),
          allInBps: round(v.fill.allInBps, 3),
        }
      : null,
    marginUsd: usd(v.marginUsd),
    liquidation: v.liquidation !== null ? { price: round(v.liquidation, 8), distancePct: pct(v.liquidationDistance === null ? null : v.liquidationDistance * 100, 2) } : null,
    roundTrip: v.roundTrip ? { usd: usd(v.roundTrip.usd), shareOfMarginPct: pct(v.roundTrip.share === null ? null : v.roundTrip.share * 100, 2), rxnLimitPct: VERDICT_LIMITS.maxCostShare * 100 } : null,
    funding: { hourlyPct: pct(m.fundingHourly === null ? null : m.fundingHourly * 100, 5), usdPerHour: round(v.fundingHourlyUsd, 4), usdPerDay: usd(dailyOf(v.fundingHourlyUsd)) },
    oracle: {
      price: round(m.oracle, 8),
      mark: round(m.mark, 8),
      markVsOracleBps: round(v.markOracleBps, 3),
      setBy: m.dex === '' ? 'Hyperliquid’s validators' : 'the dex’s deployer',
      updater: m.dex === '' ? null : (dex?.oracleUpdater ?? dex?.deployer ?? null),
    },
    market: {
      dex: dexName(m),
      dexName: m.dex === '' ? 'Hyperliquid' : (dex?.fullName ?? m.dex),
      deployer: m.dex === '' ? null : (dex?.deployer ?? null),
      growthMode: m.growth,
      deployerFeeShare: m.dex === '' ? null : m.feeScale,
      isolatedOnly: m.isolatedOnly,
      maxLeverage: m.maxLeverage,
      openInterestUsd: usd(m.openInterestUsd),
      oiCapUsd: v.oiCap ? usd(v.oiCap.capUsd) : null,
      oiCapSharePct: v.oiCap ? pct(v.oiCap.share === null ? null : v.oiCap.share * 100, 2) : null,
    },
    events: events.map((e, i) => ({ kind: e.kind, title: e.title, at: new Date(e.at).toISOString(), until: e.until ? new Date(e.until).toISOString() : null, soon: e.soon, suggestedMaxLeverage: e.cap, source: SOURCES[shown[i]!.source].name })),
    notes: [
      'A market order now, on isolated margin. Fees: Hyperliquid’s base rate on this market (an account with volume pays less) and RXN’s builder fee, which rides only once the account has approved it.',
      'The liquidation is the ticket’s own arithmetic, with what the fill pays past the mark already a loss; Hyperliquid liquidates on its mark price.',
      'Not checked here: an account’s free margin and what it already holds — quote_order with its address checks those.',
      'Facts, not advice: nothing here says whether to trade.',
    ],
    asOf: asOfOf([data.at, book?.time]),
    source: sourceOf(hl, ['perpDexs', 'metaAndAssetCtxs', 'l2Book']),
  });
}

/* --------------------------------------------------------------------------------------------- best venue -- */

const WHY_WORDS = { price: 'its price', book: 'its book (spread and depth)', fees: 'its fees', growth: 'its fees in growth mode' } as const;
const STATE_WORDS = { ok: null, reading: 'its book was not read', stale: 'its book is not live', apart: 'another contract: its price stands more than 2% apart', margin: 'its margin is held in another token' } as const;

/**
 * The venues of an asset: a market as Hyperliquid names it — compared from that venue — or its symbol or name, compared
 * from its busiest venue; the rest the same group the terminal lists under one name (`lib/market/names.ts`), the
 * busiest first, at most `BEST_VENUE_MAX` with the first.
 */
function venuesOf(data: MarketData, asset: string): readonly DexMarket[] {
  const exact = asset.includes(':') || data.markets.some((x) => x.coin === asset) ? findMarket(data, asset) : null;
  const groupOf = (m: DexMarket) => lineKeyIn(data, m.coin);
  const volume = (c: string) => findMarket(data, c)?.volume24h ?? 0;
  let first = exact;
  if (!first) {
    const word = asset.trim().toLowerCase();
    const named = data.markets.filter((x) => x.symbol.toLowerCase() === word || titleOf(x.coin, data.classOf(x.coin)).name.toLowerCase() === word);
    first = [...named].sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0))[0] ?? null;
  }
  if (!first) throw new ReadError(`No market "${asset}" on Hyperliquid. Use list_markets to find its name (HIP-3 markets carry their dex: "xyz:TSLA").`, undefined, 404);
  const group = groupOf(first);
  if (!group) return [first];
  const same = data.markets.filter((x) => groupOf(x) === group).map((x) => x.coin);
  return [first, ...venuesToRead(first.coin, same, volume).map((c) => findMarket(data, c)!)].slice(0, BEST_VENUE_MAX);
}

/** The cheapest venue to enter the same asset on, for the same dollars — the ticket's own comparison. */
export async function getBestVenue(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const data = await deps.markets.read([String(args.asset)]);
  const side = args.side as 'long' | 'short';
  const venues = venuesOf(data, String(args.asset));
  const books = await Promise.all(venues.map((m) => bookOf(hl, m.coin)));
  const first = venues[0]!;
  const coins = coinsOf(args, first, books[0] ?? null);
  const v = bestVenueOf({ side, coins, way: 'urgent' }, venues.map((m, i) => inputOf(m, data, books[i] ?? null, side)));
  const name = titleOf(first.coin, data.classOf(first.coin)).name;
  const dexLabel = (coin: string) => {
    const dex = dexOfCoin(coin);
    return dex === '' ? 'Hyperliquid' : (dexOf(data, dex)?.fullName ?? dex);
  };
  const row = (r: VenueRow, i: number) => {
    const m = venues[i]!;
    const cost = r.market.ok ? r.market.high : null;
    return {
      coin: r.coin,
      dex: dexName(m),
      dexName: dexLabel(r.coin),
      state: r.state,
      why: STATE_WORDS[r.state],
      price: round(r.mid, 8),
      entryBps: round(r.entryBps, 3),
      entryUsd: round(r.entryUsd, 4),
      feesBps: round(r.feesBps, 3),
      feesUsd: round(r.feesUsd, 4),
      slippageBps: round(cost?.slippageBps, 3),
      gapBps: round(r.gapBps, 3),
      fundingBpsPerHour: round(r.fundingBps, 4),
      fundingUsdPerHour: round(r.fundingUsd, 4),
      depthUsd: usd(r.depthUsd),
      growthMode: m.growth,
      problem: r.market.ok ? null : (WAY_WORDS[r.market.why] ?? r.market.why),
    };
  };
  const saving = v.saving ? { bps: Number(bpsDown(v.saving.bps)), usd: Number(usdDown(v.saving.usd).replace(/[$,]/g, '')), why: v.saving.why } : null;
  const next = v.next ? { coin: v.next.coin, dearerBps: Number(bpsDown(v.next.bps)), dearerUsd: v.next.usd === null ? null : Number(usdDown(v.next.usd).replace(/[$,]/g, '')) } : null;
  const verdict =
    v.best === null
      ? `No venue of ${name} has a figure for ${money(v.usd)} now: ${venues.length === 1 ? 'it trades on one venue, and ' : ''}${WAY_WORDS[v.rows[0]?.market.ok === false ? v.rows[0].market.why : 'NO_BOOK']}`
      : venues.length === 1
        ? `${name} trades on one venue here: ${first.coin}.`
        : v.compared === 0
          ? `${name}: no other venue of the same contract and margin to compare with ${first.coin}.`
          : saving && v.best !== first.coin
            ? `Cheaper to enter on ${dexLabel(v.best)} (${v.best}) by ${bpsDown(v.saving!.bps)} bps (${usdDown(v.saving!.usd)}) than on ${first.coin}, by ${WHY_WORDS[saving.why]}.`
            : `Cheapest to enter on ${dexLabel(v.best)} (${v.best})${next ? `; ${next.coin} is ${bpsDown(v.next!.bps)} bps dearer` : ''}.`;
  return ok({
    asset: String(args.asset),
    name,
    side,
    comparedFrom: first.coin,
    coins,
    sizeUsd: usd(v.usd),
    referencePrice: round(v.ref, 8),
    best: v.best,
    verdict,
    saving,
    next,
    ranked: v.ranked,
    venues: v.rows.map(row),
    unread: v.unread,
    notes: [
      `Every venue for the same dollars, entering at the market now, counted from one price: the oracle of ${first.coin}. The entry is the fees, the book’s slippage and how far the venue’s middle stands from that price.`,
      'Another contract (a price more than 2% apart) or a margin in another token is said, never compared. A saving is said rounded down.',
      'Fees: Hyperliquid’s base rate on each venue (its deployer’s share and growth mode in) and RXN’s builder fee. Funding is this hour’s, for this side.',
    ],
    asOf: asOfOf([data.at, ...books.map((b) => b?.time)]),
    source: sourceOf(hl, ['perpDexs', 'metaAndAssetCtxs', 'l2Book']),
  });
}

/* ------------------------------------------------------------------------------------------ position risk -- */

/** Every position of a public account: distance and time to liquidation with funding's pull, and the account together. */
export async function getPositionRisk(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const data = await deps.markets.read();
  const read = await readAccount(hl, data, String(args.address));
  const inputs = read.merged.positions.map((p) => {
    const m = findMarket(data, p.coin);
    const dex = dexOfCoin(p.coin);
    const cross = p.leverage?.type === 'cross';
    /* A unified account's cross positions share one balance of their margin token; a standard one's, its dex's cross account. */
    const pool = read.mode === 'unified' ? `token:${data.collateral.get(dex) ?? (dex === '' ? 0 : `?${dex}`)}` : `dex:${dex}`;
    return { coin: p.coin, size: p.size, mark: m?.mark ?? null, oracle: m?.oracle ?? null, liquidation: p.liquidation, marginMode: cross ? ('cross' as const) : ('isolated' as const), pool, maxLeverage: m?.maxLeverage ?? 1, tiers: m?.tiers ?? null, funding: m?.fundingHourly ?? null, leverage: p.leverage?.value ?? null };
  });
  const v = positionRisk(inputs, RISK_HORIZONS, VERDICT_LIMITS.liquidationAlarm);
  const positions = v.positions.map((p, i) => {
    const after = (hours: number) => {
      const a = p.after.find((x) => x.hours === hours);
      return a && a.distance !== null ? { liquidation: round(a.liquidation, 8), distancePct: pct(a.distance * 100, 2), reached: a.reached } : null;
    };
    return {
      coin: p.coin,
      dex: dexOfCoin(p.coin) || 'hyperliquid',
      side: p.side,
      size: p.coins,
      valueUsd: usd(p.notional),
      mark: round(p.mark, 8),
      liquidation: round(p.liquidation, 8),
      distancePct: pct(p.distance === null ? null : p.distance * 100, 2),
      marginMode: p.marginMode,
      leverage: inputs[i]!.leverage,
      fundingHourlyPct: pct(inputs[i]!.funding === null ? null : inputs[i]!.funding! * 100, 5),
      fundingUsdPerHour: round(p.fundingHourlyUsd, 4),
      fundingUsdPerDay: usd(dailyOf(p.fundingHourlyUsd)),
      drainUsdPerHour: round(p.drainHourlyUsd, 4),
      hoursToLiquidationByFunding: round(p.hoursToLiquidation, 4),
      liquidationAfterDay: after(24),
      liquidationAfterWeek: after(168),
      near: p.near,
    };
  });
  const t = v.total;
  const parts = [`${t.positions} position${t.positions === 1 ? '' : 's'} worth ${money(t.notional)}`];
  if (t.nearest) parts.push(`nearest to liquidation: ${t.nearest.coin}, ${percent(t.nearest.distance * 100)} away`);
  if (t.positions > 0) parts.push(`funding ${t.fundingDailyUsd >= 0 ? 'costs' : 'pays'} ${money(Math.abs(t.fundingDailyUsd))} a day at this hour’s rates`);
  if (t.soonest) parts.push(`funding alone would bring ${t.soonest.coin}’s liquidation to the mark in ${hoursSaid(t.soonest.hours)} if the price stood still`);
  return ok({
    address: read.address,
    network: hl.network,
    marginMode: read.mode,
    accountValueUsd: usd(read.merged.accountValue),
    freeMarginUsd: usd(read.merged.withdrawable),
    verdict: t.positions === 0 ? 'No open positions on any dex.' : `${parts.join('; ')}.`,
    positions,
    total: {
      positions: t.positions,
      valueUsd: usd(t.notional),
      fundingUsdPerHour: round(t.fundingHourlyUsd, 4),
      fundingUsdPerDay: usd(t.fundingDailyUsd),
      fundingUnknown: t.fundingUnknown,
      withinAlarm: t.near,
      alarmPct: VERDICT_LIMITS.liquidationAlarm * 100,
      nearest: t.nearest ? { coin: t.nearest.coin, distancePct: pct(t.nearest.distance * 100, 2) } : null,
      soonestByFunding: t.soonest ? { coin: t.soonest.coin, hours: round(t.soonest.hours, 4) } : null,
    },
    unanswered: read.unanswered.map((dex) => dex || 'hyperliquid'),
    notes: [
      'Liquidation prices are Hyperliquid’s own. Time to liquidation by funding is an estimate: the price standing still and this hour’s rate held — the rate changes every hour.',
      'Funding is taken from the money behind a position — an isolated position’s own margin; for cross positions the balance they share, by what all of them pay together — and moves its liquidation toward the mark while it pays.',
      'Positive funding — the position pays; negative — it is paid. The stress test of a price move comes with RXN’s Risk screen.',
    ],
    asOf: asOfOf([data.at, deps.now()]),
    source: sourceOf(hl, ['perpDexs', 'metaAndAssetCtxs', 'userAbstraction', 'clearinghouseState', 'frontendOpenOrders', ...(read.mode === 'unified' ? ['spotClearinghouseState'] : [])]),
  });
}

/** Each verdict by its name: a server runs `VERDICTS[name](deps, args)` on arguments its schema let through. */
export const VERDICTS: Readonly<Record<VerdictName, (deps: ReadDeps, args: Args) => Promise<ReadResult>>> = {
  cost_to_hold: getCostToHold,
  pretrade_check: getPretradeCheck,
  best_venue: getBestVenue,
  position_risk: getPositionRisk,
};
