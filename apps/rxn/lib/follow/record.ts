/**
 * A bot's record from Hyperliquid's public answers about its account, from its first fill: every fill on its market —
 * its grid's own orders (one of its keys at the head of the order's id) and every other (a liquidation, a stop, a close
 * at the market or by hand, a grid not listed) — every fill on the account's other markets, the funding of each, the
 * marks now, its market's candles, the positions its account holds now, the leverage it holds on the bot's market, and
 * its grid's orders resting there now. Every number of the record is the engine's (`engine/bot-record.ts`); here the
 * answers are only read, field by field, and a row that is not whole is left out rather than guessed.
 *
 * A spot fill is one more market of the account. Its fee is taken in the coin it received — the coin bought, or the
 * quote sold for — so a fee in the coin bought is counted in dollars at the fill's own price, when its pair is quoted in
 * a dollar token (`spotPairsOf`, from `spotMetaAndAssetCtxs`); what the account holds there is priced at the pair's
 * mark. A fee in any other token, or with the pairs not read, is not counted, and the record says so (`FEE`) until a
 * read prices it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { botRecord, type BotRecord, type ElsewhereFill, type ElsewhereFunding, type ReadGap, type RecordCandle, type RecordFill, type RecordFunding, type RestingOrder } from '../../engine/bot-record.ts';
import type { BotListing } from './bots.ts';

/** «rxngrid» in hex: the first seven bytes of a grid order's id (`lib/trading/algo/grid.ts`), said here so this module stands alone. */
export const GRID_TAG = '72786e67726964';

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** The heads of the bot's order ids: `0x`, the grid's tag and each of its keys. */
export const prefixesOf = (listing: Pick<BotListing, 'keys'>): readonly string[] => listing.keys.map((key) => `0x${GRID_TAG}${key.toLowerCase()}`);

/** Whether an order's id is one of the bot's grids'. */
const isBotCloid = (listing: Pick<BotListing, 'keys'>, cloid: unknown): boolean => {
  if (typeof cloid !== 'string') return false;
  const id = cloid.toLowerCase();
  return /^0x[0-9a-f]{32}$/.test(id) && prefixesOf(listing).some((head) => id.startsWith(head));
};

/** Whether a fill is the bot's own: its market, and its order's id one of its grids'. */
export function isBotFill(listing: Pick<BotListing, 'coin' | 'keys'>, fill: Readonly<{ coin?: unknown; cloid?: unknown }>): boolean {
  return fill.coin === listing.coin && isBotCloid(listing, fill.cloid);
}

/** A fee's token counted as dollars: USDC, and the dollar tokens HIP-3 markets settle in and spot pairs are quoted in. */
const dollarToken = (token: unknown): boolean => token === undefined || token === null || (typeof token === 'string' && /^USD/i.test(token));

/** A spot pair as fills name it (`@107`, `PURR/USDC`): no perp's mark prices it. */
export const isSpot = (coin: string): boolean => coin.startsWith('@') || coin.includes('/');

/** A spot pair: the coin it trades, the token it is quoted in, and its mark (in the quote token; null — not read). */
export type SpotPair = Readonly<{ base: string; quote: string; mark: number | null }>;

/**
 * The spot pairs of Hyperliquid's `spotMetaAndAssetCtxs`, by the name fills give them (`@107`, `PURR/USDC`): each
 * pair's two tokens by name, and its mark. A pair whose tokens are not named is left out.
 */
export function spotPairsOf(answer: unknown): ReadonlyMap<string, SpotPair> {
  const out = new Map<string, SpotPair>();
  if (!Array.isArray(answer) || answer.length < 2) return out;
  const meta = answer[0] as { universe?: unknown; tokens?: unknown } | null;
  if (!meta || !Array.isArray(meta.universe) || !Array.isArray(meta.tokens)) return out;
  const names = new Map<number, string>();
  for (const t of meta.tokens as readonly { name?: unknown; index?: unknown }[]) if (t && typeof t.name === 'string' && typeof t.index === 'number') names.set(t.index, t.name);
  const marks = new Map<string, number>();
  const ctxs = answer[1];
  if (Array.isArray(ctxs))
    (ctxs as readonly { coin?: unknown; markPx?: unknown }[]).forEach((c, i) => {
      const coin = typeof c?.coin === 'string' ? c.coin : (meta.universe as readonly { name?: unknown }[])[i]?.name;
      const mark = num(c?.markPx);
      if (typeof coin === 'string' && mark !== null && mark > 0) marks.set(coin, mark);
    });
  for (const u of meta.universe as readonly { name?: unknown; tokens?: unknown }[]) {
    if (!u || typeof u.name !== 'string' || !Array.isArray(u.tokens) || u.tokens.length !== 2) continue;
    const base = names.get(u.tokens[0] as number);
    const quote = names.get(u.tokens[1] as number);
    if (base && quote) out.set(u.name, { base, quote, mark: marks.get(u.name) ?? null });
  }
  return out;
}

/** What a fee in `token` on a fill of `coin` at `price` is in dollars a token: 1 for a dollar token; the fill's price for the coin a dollar-quoted spot pair bought; null — not known. */
function dollarsOf(token: unknown, coin: string, price: number, spot: ReadonlyMap<string, SpotPair>): number | null {
  if (dollarToken(token)) return 1;
  const pair = isSpot(coin) ? spot.get(coin) : undefined;
  return pair && token === pair.base && dollarToken(pair.quote) ? price : null;
}

/**
 * Every fill of the account among `userFillsByTime` rows, read whole: the bot's market — its grid's own, every other —
 * every other market's (`elsewhere`, with its market), and how many paid a fee not counted in dollars. A spot fill's
 * fee in the coin it bought is counted at the fill's price (`spot`: the pairs read).
 */
export function accountFillsOf(listing: Pick<BotListing, 'coin' | 'keys'>, rows: readonly unknown[], spot: ReadonlyMap<string, SpotPair> = new Map()): Readonly<{ own: RecordFill[]; outside: RecordFill[]; elsewhere: ElsewhereFill[]; unpriced: number }> {
  const own: RecordFill[] = [];
  const outside: RecordFill[] = [];
  const elsewhere: ElsewhereFill[] = [];
  let unpriced = 0;
  for (const raw of rows) {
    const f = raw as { coin?: unknown; cloid?: unknown; time?: unknown; side?: unknown; px?: unknown; sz?: unknown; fee?: unknown; builderFee?: unknown; feeToken?: unknown; oid?: unknown; liquidation?: unknown } | null;
    if (!f || typeof f.coin !== 'string' || f.coin === '') continue;
    const time = num(f.time);
    const price = num(f.px);
    const size = num(f.sz);
    const rate = price === null ? null : dollarsOf(f.feeToken, f.coin, price, spot);
    /* A fee in a token not known in dollars: the fill still moves the position, its fee is not counted, and the record says so. */
    const feeRaw = rate === null ? 0 : num(f.fee);
    const builderRaw = rate === null || f.builderFee === undefined || f.builderFee === null ? 0 : num(f.builderFee);
    const fee = feeRaw === null ? null : feeRaw * (rate ?? 0);
    const builderFee = builderRaw === null ? null : builderRaw * (rate ?? 0);
    if (time === null || price === null || size === null || fee === null || builderFee === null || (f.side !== 'B' && f.side !== 'A')) continue;
    if (rate === null) unpriced += 1;
    const fill: RecordFill = { time, isBuy: f.side === 'B', price, size, fee, builderFee, order: typeof f.oid === 'number' ? f.oid : null, ...(f.liquidation ? { liquidation: true } : {}) };
    if (f.coin !== listing.coin) elsewhere.push({ ...fill, coin: f.coin });
    else (isBotCloid(listing, f.cloid) ? own : outside).push(fill);
  }
  return { own, outside, elsewhere, unpriced };
}

/** Every fill on the bot's market among `userFillsByTime` rows, read whole: its grid's own, every other, and fees not in dollars. */
export function marketFillsOf(listing: Pick<BotListing, 'coin' | 'keys'>, rows: readonly unknown[]): Readonly<{ own: RecordFill[]; outside: RecordFill[]; unpriced: number }> {
  const { own, outside, unpriced } = accountFillsOf(listing, rows.filter((r) => (r as { coin?: unknown } | null)?.coin === listing.coin));
  return { own, outside, unpriced };
}

/** The bot's own fills among Hyperliquid's `userFillsByTime` rows, each read whole. */
export const recordFillsOf = (listing: Pick<BotListing, 'coin' | 'keys'>, rows: readonly unknown[]): RecordFill[] => marketFillsOf(listing, rows).own;

/** The funding of every market among Hyperliquid's `userFunding` rows, with its market: received above zero, paid below. */
export function accountFundingOf(rows: readonly unknown[]): ElsewhereFunding[] {
  const out: ElsewhereFunding[] = [];
  for (const raw of rows) {
    const r = raw as { time?: unknown; delta?: { type?: unknown; coin?: unknown; usdc?: unknown } } | null;
    if (!r || r.delta?.type !== 'funding' || typeof r.delta.coin !== 'string') continue;
    const time = num(r.time);
    const usdc = num(r.delta.usdc);
    if (time !== null && usdc !== null) out.push({ time, usdc, coin: r.delta.coin });
  }
  return out;
}

/** The funding of the bot's market among Hyperliquid's `userFunding` rows: received above zero, paid below. */
export const recordFundingOf = (coin: string, rows: readonly unknown[]): RecordFunding[] => accountFundingOf(rows).filter((r) => r.coin === coin).map(({ time, usdc }) => ({ time, usdc }));

/**
 * The mark of a market from Hyperliquid's `metaAndAssetCtxs`: its own perps by their name, a HIP-3 market's under its
 * dex (`xyz:TSLA` in the list of dex `xyz`). Null — not there, or not a price.
 */
export function markOf(answer: unknown, coin: string): number | null {
  if (!Array.isArray(answer) || answer.length < 2) return null;
  const meta = answer[0] as { universe?: readonly { name?: unknown }[] } | null;
  const ctxs = answer[1] as readonly { markPx?: unknown }[] | null;
  const at = meta?.universe?.findIndex((u) => u?.name === coin) ?? -1;
  if (at < 0 || !Array.isArray(ctxs)) return null;
  const mark = num(ctxs[at]?.markPx);
  return mark !== null && mark > 0 ? mark : null;
}

/** Every mark of a `metaAndAssetCtxs` answer, by market name. */
export function marksOf(answer: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(answer) || answer.length < 2) return out;
  const meta = answer[0] as { universe?: readonly { name?: unknown }[] } | null;
  const ctxs = answer[1] as readonly { markPx?: unknown }[] | null;
  if (!Array.isArray(meta?.universe) || !Array.isArray(ctxs)) return out;
  meta.universe.forEach((u, i) => {
    const mark = num(ctxs[i]?.markPx);
    if (typeof u?.name === 'string' && mark !== null && mark > 0) out[u.name] = mark;
  });
  return out;
}

/** Every position an account holds from `clearinghouseState`, by market: signed coins; null — not an answer. */
export function positionsOf(state: unknown): Record<string, number> | null {
  const s = state as { assetPositions?: unknown } | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.assetPositions)) return null;
  const out: Record<string, number> = {};
  for (const p of s.assetPositions as readonly { position?: { coin?: unknown; szi?: unknown } }[]) {
    const coin = p?.position?.coin;
    if (typeof coin !== 'string') continue;
    const szi = num(p.position?.szi);
    if (szi === null) return null;
    out[coin] = (out[coin] ?? 0) + szi;
  }
  return out;
}

/**
 * The leverage the account holds on a market: from its position in `clearinghouseState` while it holds one, else from
 * `activeAssetData` (`leverage.value`). Null — neither answers it.
 */
export function leverageOf(state: unknown, active: unknown, coin: string): number | null {
  const s = state as { assetPositions?: readonly { position?: { coin?: unknown; leverage?: { value?: unknown } } }[] } | null;
  const held = Array.isArray(s?.assetPositions) ? s.assetPositions.find((p) => p?.position?.coin === coin) : undefined;
  const fromState = num(held?.position?.leverage?.value);
  if (fromState !== null && fromState > 0) return fromState;
  const a = active as { coin?: unknown; leverage?: { value?: unknown } } | null;
  const fromActive = a && (a.coin === undefined || a.coin === coin) ? num(a.leverage?.value) : null;
  return fromActive !== null && fromActive > 0 ? fromActive : null;
}

/** The position an account holds on a market from `clearinghouseState`: signed coins, 0 — none there; null — not an answer. */
export function heldOf(state: unknown, coin: string): number | null {
  const s = state as { assetPositions?: unknown } | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.assetPositions)) return null;
  let held = 0;
  for (const p of s.assetPositions as readonly { position?: { coin?: unknown; szi?: unknown } }[]) {
    if (p?.position?.coin !== coin) continue;
    const szi = num(p.position.szi);
    if (szi === null) return null;
    held += szi;
  }
  return held;
}

/** Orders of the bot's grids resting on its market from `frontendOpenOrders` (or `openOrders`); null — not an answer. */
export function restingOf(listing: Pick<BotListing, 'coin' | 'keys'>, orders: unknown): number | null {
  if (!Array.isArray(orders)) return null;
  return orders.filter((o) => o && typeof o === 'object' && (o as { coin?: unknown }).coin === listing.coin && isBotCloid(listing, (o as { cloid?: unknown }).cloid)).length;
}

/** The bot's grids' orders resting on its market from `frontendOpenOrders`, each read whole: its side, price and coins; null — not an answer. */
export function restingOrdersOf(listing: Pick<BotListing, 'coin' | 'keys'>, orders: unknown): RestingOrder[] | null {
  if (!Array.isArray(orders)) return null;
  const out: RestingOrder[] = [];
  for (const o of orders as readonly { coin?: unknown; cloid?: unknown; side?: unknown; limitPx?: unknown; sz?: unknown }[]) {
    if (!o || o.coin !== listing.coin || !isBotCloid(listing, o.cloid) || (o.side !== 'B' && o.side !== 'A')) continue;
    const price = num(o.limitPx);
    const size = num(o.sz);
    if (price !== null && size !== null && price > 0 && size > 0) out.push({ isBuy: o.side === 'B', price, size });
  }
  return out;
}

/** Candles from `candleSnapshot` rows (`t` open, `T` its last millisecond, `l`, `h`, `c`); a row that is not whole is left out. */
export function candlesOf(rows: unknown): RecordCandle[] | null {
  if (!Array.isArray(rows)) return null;
  const out: RecordCandle[] = [];
  for (const raw of rows) {
    const c = raw as { t?: unknown; T?: unknown; l?: unknown; h?: unknown; c?: unknown } | null;
    const time = num(c?.t);
    const last = num(c?.T);
    const low = num(c?.l);
    const high = num(c?.h);
    const close = num(c?.c);
    if (time === null || last === null || low === null || high === null || close === null || last < time || low <= 0 || high < low || close <= 0) continue;
    out.push({ time, end: last + 1, low, high, close });
  }
  return out.sort((a, b) => a.time - b.time);
}

/**
 * What one read of the bot's account gives: every fill on the account from its first, the funding of every market, the
 * marks of its markets, its account's positions on each dex read, the leverage it holds on the bot's market, its resting
 * orders now, its market's candles — each null where not read — and what the read itself knows it read only in part.
 */
export type BotRead = Readonly<{
  fills: readonly unknown[];
  funding: readonly unknown[];
  /** The bot's market's mark now; null — not read. */
  mark: number | null;
  /** Every other mark read, by market. */
  marks?: Readonly<Record<string, number>>;
  /** `clearinghouseState` of the bot's dex. */
  state?: unknown;
  /** `clearinghouseState` of the account's other dexes read, by dex. */
  states?: readonly unknown[];
  /** `activeAssetData` of the bot's market: its leverage while nothing is held. */
  active?: unknown;
  orders?: unknown;
  candles?: unknown;
  /** `spotMetaAndAssetCtxs`, read when the account has a spot fill; absent — none. */
  spot?: unknown;
  gaps?: readonly ReadGap[];
}>;

/** The marks of the spot pairs quoted in a dollar token, by pair: what the account holds there, priced in dollars. */
function spotMarksOf(spot: ReadonlyMap<string, SpotPair>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [coin, pair] of spot) if (pair.mark !== null && dollarToken(pair.quote)) out[coin] = pair.mark;
  return out;
}

/** The bot's record from one read of its account, now. */
export function recordOf(listing: BotListing, read: BotRead, now: number): BotRecord {
  const spot = spotPairsOf(read.spot);
  const { own, outside, elsewhere, unpriced } = accountFillsOf(listing, read.fills, spot);
  const gaps = new Set<ReadGap>(read.gaps ?? []);
  if (unpriced > 0) gaps.add('FEE');
  const funding = accountFundingOf(read.funding);
  /* What the account holds elsewhere, from every dex read: a market of a dex not read is not checked. */
  const accountElsewhere: Record<string, number> = {};
  for (const state of [read.state, ...(read.states ?? [])]) {
    const held = positionsOf(state);
    if (!held) continue;
    for (const [coin, szi] of Object.entries(held)) if (coin !== listing.coin) accountElsewhere[coin] = (accountElsewhere[coin] ?? 0) + szi;
  }
  return botRecord({
    fills: own,
    outside,
    funding: funding.filter((r) => r.coin === listing.coin).map(({ time, usdc }) => ({ time, usdc })),
    mark: read.mark,
    elsewhere,
    elsewhereFunding: funding.filter((r) => r.coin !== listing.coin),
    elsewhereMarks: { ...(read.marks ?? {}), ...spotMarksOf(spot) },
    candles: candlesOf(read.candles),
    account: heldOf(read.state, listing.coin),
    accountElsewhere,
    orders: restingOf(listing, read.orders),
    resting: restingOrdersOf(listing, read.orders),
    side: listing.rule.side,
    readGaps: [...gaps],
    leverage: listing.rule.leverage,
    accountLeverage: leverageOf(read.state, read.active, listing.coin),
    since: listing.since,
    now,
  });
}
