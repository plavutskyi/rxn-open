import { create } from 'zustand';
import { questionKinds } from '../../engine/radar.ts';
import { chartSocket } from '../chart/socket.ts';
import { HL } from '../network.ts';
import { hlFetch } from '../market/info.ts';
import { namedSides, type PredictionEvent, type PredictionMarket } from './hip4.ts';
import { coinOfText } from './radar.ts';

/**
 * Lightweight live perp mids store for standalone `/predictions` (where `/trade`'s `useMarket` is not mounted).
 * Reads Hyperliquid `allMids` per unique dex (`""` for crypto perps, `"xyz"` etc. for HIP-3) every 15 s while
 * Radar or Fast holds it, so perp model probabilities and Fast «Now / Difference» always populate immediately.
 */
type PerpMidsState = {
  mids: Readonly<Record<string, number>>;
  put(batch: Readonly<Record<string, number>>): void;
};

export const usePerpMids = create<PerpMidsState>((set) => ({
  mids: {},
  put: (batch) =>
    set((s) => {
      let changed = false;
      const next: Record<string, number> = { ...s.mids };
      for (const [k, v] of Object.entries(batch)) {
        if (Number.isFinite(v) && v > 0 && next[k] !== v) {
          next[k] = v;
          changed = true;
        }
      }
      return changed ? { mids: next } : s;
    }),
}));

const MIDS_EVERY_MS = 15_000;
const dexOfCoin = (coin: string): string => (/^([a-z0-9]+):/.exec(coin)?.[1] ?? '');

const midsHolders = new Map<string, number>();
let midsTimer: ReturnType<typeof setInterval> | null = null;
let midsInFlight = false;

async function fetchDexMids(dex: string): Promise<void> {
  try {
    const res = await hlFetch(HL.info, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dex ? { type: 'allMids', dex } : { type: 'allMids' }),
      cache: 'no-store',
    });
    if (!res.ok) return;
    const body = (await res.json()) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return;
    const batch: Record<string, number> = {};
    for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) batch[k] = n;
    }
    if (Object.keys(batch).length > 0) usePerpMids.getState().put(batch);
  } catch {
    /* keep last mids; next tick retries */
  }
}

async function refreshHeldMids(): Promise<void> {
  if (midsInFlight || midsHolders.size === 0) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  midsInFlight = true;
  try {
    const dexes = [...midsHolders.keys()];
    await Promise.all(dexes.map((dex) => fetchDexMids(dex)));
  } finally {
    midsInFlight = false;
  }
}

/**
 * Holds live Hyperliquid `allMids` for the dexes of `coins` while mounted; returns its release.
 * Safe to call from both `Radar` and `Fast` — dex subscriptions are ref-counted and deduplicated.
 */
export function startPerpMids(coins: readonly string[]): () => void {
  const dexes = [...new Set(coins.length > 0 ? coins.map(dexOfCoin) : [''])];
  let added = false;
  for (const d of dexes) {
    const prev = midsHolders.get(d) ?? 0;
    midsHolders.set(d, prev + 1);
    if (prev === 0) added = true;
  }
  if (!midsTimer) {
    midsTimer = setInterval(() => void refreshHeldMids(), MIDS_EVERY_MS);
  }
  if (added) void Promise.all(dexes.map((d) => fetchDexMids(d)));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const d of dexes) {
      const left = (midsHolders.get(d) ?? 1) - 1;
      if (left <= 0) midsHolders.delete(d);
      else midsHolders.set(d, left);
    }
    if (midsHolders.size === 0 && midsTimer) {
      clearInterval(midsTimer);
      midsTimer = null;
    }
  };
}

/**
 * A perp's last two hours by the minute, for a Fast strip: the closes of its 1-minute candles — one read, then
 * the running candle on the socket (no weight of the 1200 a minute Hyperliquid allows). Reads only.
 */

export type PerpPoint = Readonly<{ t: number; p: number }>;

const WINDOW_MS = 2 * 3_600_000;
const KEEP = 240;

const point = (raw: unknown): PerpPoint | null => {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const t = Number(r?.t);
  const p = Number(r?.c);
  return Number.isFinite(t) && Number.isFinite(p) && p > 0 ? { t, p } : null;
};

/** The perp's minutes while held, to `listener` each time a minute moves; the release lets it go. */
export function holdPerpLine(coin: string, listener: (points: readonly PerpPoint[]) => void): () => void {
  let points: PerpPoint[] = [];
  let stopped = false;
  const put = (pt: PerpPoint) => {
    const last = points.at(-1);
    if (last && last.t === pt.t) points = [...points.slice(0, -1), pt];
    else if (!last || pt.t > last.t) points = [...points, pt].slice(-KEEP);
    else return;
    listener(points);
  };
  const now = Date.now();
  void hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: now - WINDOW_MS, endTime: now } }), cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : []))
    .then((body: unknown) => {
      if (stopped || !Array.isArray(body)) return;
      const read = body.map(point).filter((p): p is PerpPoint => p !== null);
      /* The socket may have spoken first: its minutes stay after the read's. */
      const after = points.filter((p) => p.t > (read.at(-1)?.t ?? 0));
      points = [...read, ...after].slice(-KEEP);
      listener(points);
    })
    .catch(() => undefined);
  const release = chartSocket().hold({ type: 'candle', coin, interval: '1m' }, (data) => {
    const pt = point(data);
    if (pt && !stopped) put(pt);
  });
  return () => {
    stopped = true;
    release();
  };
}

/* ------------------------------------------------------------- hedge */

/**
 * What a bet on an event can be hedged with: the perp of Hyperliquid it follows, the level, whether Yes is above or below
 * it, and when it is decided.
 */
export type HedgeSubject = Readonly<{ coin: string; level: number; kind: 'above' | 'below'; closesAt: number }>;

/** The dollar levels a question writes: «$110,000», «$105k», «$3.5K» — each once. */
export function dollarLevels(text: string): readonly number[] {
  const out = new Set<number>();
  for (const m of text.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)\s?([kKmM])?(?![a-zA-Z])/g)) {
    const n = Number(m[1]!.replace(/,/g, '')) * (m[2]?.toLowerCase() === 'k' ? 1e3 : m[2]?.toLowerCase() === 'm' ? 1e6 : 1);
    if (Number.isFinite(n) && n > 0) out.add(n);
  }
  return [...out];
}

/** Words that make a dollar figure something other than the coin's price: an amount of it, its market's size, its flows. */
const NOT_PRICE = /\$\s?\d[\d,]*(?:\.\d+)?\s?[kKmMbB]?\s+(?:of|worth)\b|\b(?:worth|market\s*cap(?:itali[sz]ation)?|cap|etfs?|inflows?|outflows?|flows?|reserves?|treasur(?:y|ies)|holdings?|holds?|buys?|bought|purchases?|sells?|sold|mints?|supply|dominance|volume|fees?|revenue|tvl|funding|open\s+interest|liquidations?|raises?|valuation)\b/i;

/**
 * A question shaped as the coin's own price against one level: the coin first, as its subject — «Bitcoin above $110,000
 * tomorrow?», «Will Ethereum close below $3.5k on Friday?», «Will the price of Bitcoin be above $100k…», «BTC price over
 * $95,000…» — the comparison right before the level, or before a blank a question of several outcomes fills from each
 * outcome's own name («Bitcoin above ___ on November 30?»). Its groups: the coin's word, the comparison, the level or blank.
 */
const PRICE_QUESTION = /^\s*(?:will\s+)?(?:the\s+)?(?:price\s+of\s+)?(?<name>[a-z][a-z0-9]*)(?:['’]s)?(?:\s+price)?\s+(?:(?:be|is|close|closes|end|ends|settle|settles|trade|trades|finish|finishes)\s+)?(?<cmp>above|below|over|under|higher\s+than|lower\s+than|greater\s+than|less\s+than)\s+(?<level>\$\s?\d[\d,]*(?:\.\d+)?\s?[kKmM]?(?![a-zA-Z])|_{2,})/i;

/**
 * The perp an outcome follows, where a perp can hedge it: Hyperliquid's own «above a level at a time» — its words name the
 * perp and the level; an event read through AGG on crypto or markets whose title is the coin's price against one dollar
 * level at its close (`PRICE_QUESTION`), the coin one people write by name and the only one the words name. Never a
 * question decided by touching a level, by a deadline or within a period; never one where a dollar figure is an amount of
 * the coin, its market's size or its flows («Will Strategy buy more than $100,000 of Bitcoin on Friday?», «Bitcoin ETF
 * inflows above $500M…»); never sides named other than Yes and No, never without a close: the bet's sensitivity to the
 * price is the model's only for a price at a time.
 */
export function hedgeSubjectOf(event: PredictionEvent, market: PredictionMarket): HedgeSubject | null {
  if (event.closesAt === null || namedSides(market)) return null;
  if (!event.agg) {
    const { underlying, target, price } = event.subject;
    if (event.kind !== 'binary' || price !== 'above' || !underlying || target === null || !(target > 0)) return null;
    return { coin: underlying, level: target, kind: 'above', closesAt: event.closesAt };
  }
  if (event.cls !== 'crypto' && event.cls !== 'markets') return null;
  const shape = PRICE_QUESTION.exec(event.title);
  if (!shape?.groups || NOT_PRICE.test(event.title)) return null;
  const text = event.kind === 'multi' ? `${event.title} ${market.label}` : event.title;
  const kinds = questionKinds(text);
  if (kinds.length !== 1 || (kinds[0] !== 'above' && kinds[0] !== 'below')) return null;
  const coin = coinOfText(text);
  /* The subject's word is the coin the whole question names — not a word before it («Will Saylor…»). */
  if (!coin || coinOfText(shape.groups.name!) !== coin) return null;
  const cmp = shape.groups.cmp!.toLowerCase();
  if ((kinds[0] === 'above') !== /^(?:above|over|higher|greater)/.test(cmp)) return null;
  const blank = shape.groups.level!.startsWith('_');
  /* A blank takes the outcome's own level; a level written in the title is the only one it writes. */
  const levels = blank ? (event.kind === 'multi' ? dollarLevels(market.label) : []) : dollarLevels(event.kind === 'multi' ? text : event.title);
  if (levels.length !== 1) return null;
  if (!blank && event.kind === 'multi' && dollarLevels(event.title).length !== 1) return null;
  return { coin, level: levels[0]!, kind: kinds[0], closesAt: event.closesAt };
}

/**
 * The terminal's ticket on a perp from a link: the market, the side, the margin in dollars, the leverage and isolated
 * margin — the words the ticket already takes from the Telegram bot's links (`lib/trading/link.ts`, `LINK_PARAMS`; a test
 * holds the two together). Isolated, because the hedge's worst case is its margin only on isolated margin: on cross the
 * whole account stands behind it. The ticket fills, says it was filled from a link and asks the person to review its
 * first order; nothing is placed from here. Written out rather than imported: the tab reaches no trading code.
 */
export function hedgeLink(input: Readonly<{ coin: string; side: 'long' | 'short'; margin: number; leverage: number }>): string {
  const params = new URLSearchParams();
  params.set('market', input.coin);
  params.set('side', input.side);
  /* Cents, never more than the hedge put up: the ticket takes at most two places. */
  params.set('margin', (Math.floor(input.margin * 100 + 1e-9) / 100).toFixed(2).replace(/\.00$/, ''));
  params.set('lev', String(Math.max(1, Math.floor(input.leverage))));
  params.set('mode', 'isolated');
  return `/trade?${params.toString()}`;
}

/** How often the person's position in the hedge's perp is read again while the card is on screen. */
export const PERP_HELD_EVERY_MS = 30_000;

/**
 * The person's own account on the dex of `coin` (`clearinghouseState`, weight 2), handed to `perpHeld`: whether they
 * already hold that perp. Null when it could not be read — the card then promises nothing.
 */
export async function readPerpAccount(address: string, coin: string): Promise<unknown> {
  const dex = coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '';
  try {
    const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dex ? { type: 'clearinghouseState', user: address.toLowerCase(), dex } : { type: 'clearinghouseState', user: address.toLowerCase() }), cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
