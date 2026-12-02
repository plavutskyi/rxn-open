/**
 * Hyperliquid's public market data as RXN reads it: the perps and their day (price, change, volume, open interest,
 * funding), parsed from the info API and the socket, and the figures written the way the terminal shows them. Read
 * only — nothing here signs or sends an order. Pure: tested by `hyperliquid.test.mjs`. The network is the build's
 * (`../network.ts`): mainnet, or testnet for a testnet build.
 */

import { displayNow, figure } from '../bar/display.ts';
import { HL } from '../network.ts';
import { marginRuleOf, type MarginRule } from '../../engine/margin-rule.ts';

export const INFO_URL = HL.info;
export const SOCKET_URL = HL.ws;

/** A perp of the main market. */
/**
 * A perp as the venue lists it. `growth` and `feeScale` only where its meta says them: a HIP-3 market in growth
 * mode (`growthMode: "enabled"`) and its deployer's share of Hyperliquid's fee (`deployerFeeScale`) — what a venue's fee
 * is counted from (`lib/trading/tools/quote.ts` `hyperliquidRateOn`), read with the list the page reads anyway.
 */
/**
 * A market of a dex's `meta`. `marginRule` — the venue's margin mode (`marginMode`, read by `engine/margin-rule.ts`), set
 * only where it is not «normal»: the older `onlyIsolated` flag alone cannot tell «no cross» from «strictly isolated».
 */
export type Asset = Readonly<{ coin: string; szDecimals: number; maxLeverage: number; onlyIsolated: boolean; marginRule?: Exclude<MarginRule, 'normal'>; growth?: true; feeScale?: number }>;

/** A perp's day, as the venue reports it. */
export type Ctx = Readonly<{
  markPx: number;
  midPx: number | null;
  prevDayPx: number;
  /** The day's volume, in dollars. */
  dayNtlVlm: number;
  /** Open contracts, in coins. */
  openInterest: number;
  /** This hour's funding rate, as a fraction (0.0000125 = 0.00125 %). */
  funding: number;
  oraclePx: number;
  /**
   * The venue gave no oracle price: `oraclePx` then stands at the mark for those who need a number, and
   * a screen that names the oracle says «—» rather than the mark under the oracle's name.
   */
  oracleMissing?: true;
}>;

/**
 * A dex's markets and their day; `collateralToken` — the spot token its margin is held in, as its meta says;
 * `at` — when the venue gave this answer, ms, where the reader of it says (`lib/market/feed.ts`): none — as it is read.
 */
/**
 * A dex's markets with their day, as one answer gave them. `delisted` — the markets the same answer names as delisted
 * (`isDelisted`): gone from `assets`, and known to be gone, not merely unread. An answer whose every market is delisted
 * is a snapshot with no assets (`parseDexAnswer`).
 */
export type Snapshot = Readonly<{ assets: readonly Asset[]; ctx: Readonly<Record<string, Ctx>>; collateralToken?: number | null; at?: number; delisted?: readonly string[] }>;

/** A coin's name as the venue writes it: letters, digits, a few joints; never a path or markup. */
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;

export const isCoin = (value: unknown): value is string => typeof value === 'string' && COIN.test(value);

const num = (value: unknown): number | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * A day's oracle price as a screen or a text may name it: the venue's own, or null where the venue gave none — never the
 * mark the day keeps in its place (`oracleMissing`). Every place that says «oracle» reads it through here.
 */
export function oracleOf(ctx: Readonly<{ oraclePx: number; oracleMissing?: true }> | null | undefined): number | null {
  return ctx && !ctx.oracleMissing && ctx.oraclePx > 0 ? ctx.oraclePx : null;
}

/** One day from the venue's fields, or null when the fields are not a day. */
export function parseCtx(raw: unknown): Ctx | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const markPx = num(r.markPx);
  const prevDayPx = num(r.prevDayPx);
  const dayNtlVlm = num(r.dayNtlVlm);
  const openInterest = num(r.openInterest);
  const funding = num(r.funding);
  const oraclePx = num(r.oraclePx);
  if (markPx === null || markPx <= 0 || prevDayPx === null || dayNtlVlm === null || openInterest === null || funding === null) return null;
  const midPx = num(r.midPx);
  return { markPx, midPx: midPx !== null && midPx > 0 ? midPx : null, prevDayPx, dayNtlVlm, openInterest, funding, oraclePx: oraclePx ?? markPx, ...(oraclePx === null ? { oracleMissing: true as const } : {}) };
}

/**
 * The answer to `{ type: 'metaAndAssetCtxs' }`: every live perp with its day, delisted ones left out (and named in
 * `delisted`). Anything that is not that answer — or one with no live market — gives null.
 */
export function parseMetaAndCtxs(raw: unknown): Snapshot | null {
  const read = readMetaAnswer(raw);
  return read && read.snap.assets.length ? read.snap : null;
}

/**
 * A dex's answer to `metaAndAssetCtxs` as a list to show: its live markets — or none, where the venue answered and every
 * market it names is delisted (a deployer that delisted its whole list, as Ventuals did), so a page never
 * keeps that list's last figures as if they still traded. Null when it is no such answer, or its live markets could not
 * be read.
 */
export function parseDexAnswer(raw: unknown): Snapshot | null {
  const read = readMetaAnswer(raw);
  if (!read) return null;
  if (read.snap.assets.length) return read.snap;
  return read.live === 0 ? { assets: [], ctx: {}, collateralToken: read.snap.collateralToken ?? null, ...(read.snap.delisted ? { delisted: read.snap.delisted } : {}) } : null;
}

/** The answer read whole: its live markets, the ones it names delisted, and how many it names as live at all. */
function readMetaAnswer(raw: unknown): Readonly<{ snap: Snapshot; live: number }> | null {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const [meta, ctxs] = raw as [unknown, unknown];
  if (!meta || typeof meta !== 'object' || !Array.isArray(ctxs)) return null;
  const universe = (meta as Record<string, unknown>).universe;
  if (!Array.isArray(universe)) return null;
  const assets: Asset[] = [];
  const ctx: Record<string, Ctx> = {};
  const delisted: string[] = [];
  let live = 0;
  universe.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') return;
    const u = entry as Record<string, unknown>;
    if (!isCoin(u.name)) return;
    if (u.isDelisted === true) return void delisted.push(u.name);
    live += 1;
    const szDecimals = num(u.szDecimals);
    const maxLeverage = num(u.maxLeverage);
    const day = parseCtx(ctxs[i]);
    if (szDecimals === null || szDecimals < 0 || maxLeverage === null || maxLeverage <= 0 || !day) return;
    const feeScale = num(u.deployerFeeScale);
    /* Only where the venue says a margin mode: the older flag alone stays what `onlyIsolated` says. */
    const marginRule = typeof u.marginMode === 'string' ? marginRuleOf(u) : 'normal';
    assets.push({ coin: u.name, szDecimals, maxLeverage, onlyIsolated: u.onlyIsolated === true, ...(marginRule !== 'normal' ? { marginRule } : {}), ...(u.growthMode === 'enabled' ? { growth: true as const } : {}), ...(feeScale !== null && feeScale >= 0 ? { feeScale } : {}) });
    ctx[u.name] = day;
  });
  const token = num((meta as Record<string, unknown>).collateralToken);
  const snap: Snapshot = { assets, ctx, collateralToken: token !== null && Number.isSafeInteger(token) && token >= 0 ? token : null, ...(delisted.length ? { delisted } : {}) };
  return { snap, live };
}

/** A spot pair's coin as the venue names it: «@142», or the first pair by its tokens' names («PURR/USDC»). */
const SPOT_COIN = /^(?:@\d{1,6}|[A-Za-z0-9]{1,16}\/[A-Za-z0-9]{1,16})$/;

export const isSpotCoin = (coin: string): boolean => SPOT_COIN.test(coin);

/**
 * A message of the socket that RXN listens to; anything else gives null. `allMids` brings the spot pairs' middles too,
 * under their own coins: they come apart (`spot`), never among the perps'.
 */
export type SocketMessage =
  | Readonly<{ t: 'ctx'; coin: string; ctx: Ctx }>
  | Readonly<{ t: 'mids'; mids: Readonly<Record<string, number>>; spot?: Readonly<Record<string, number>> }>
  | Readonly<{ t: 'pong' }>;

export function parseSocketMessage(data: unknown): SocketMessage | null {
  let value: unknown = data;
  if (typeof data === 'string') {
    if (data.length > 2_000_000) return null;
    try {
      value = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const { channel, data: body } = value as Record<string, unknown>;
  if (channel === 'pong') return { t: 'pong' };
  if (!body || typeof body !== 'object') return null;
  if (channel === 'activeAssetCtx') {
    const { coin, ctx } = body as Record<string, unknown>;
    const day = parseCtx(ctx);
    return isCoin(coin) && day ? { t: 'ctx', coin, ctx: day } : null;
  }
  if (channel === 'allMids') {
    const raw = (body as Record<string, unknown>).mids;
    if (!raw || typeof raw !== 'object') return null;
    const mids: Record<string, number> = {};
    let spot: Record<string, number> | null = null;
    for (const [coin, px] of Object.entries(raw as Record<string, unknown>)) {
      const n = num(px);
      if (n === null || !(n > 0)) continue;
      // Outcome and spot books ride along under `#…` and `@…`: perps' names among the mids, spot pairs apart, outcomes dropped.
      if (isCoin(coin)) mids[coin] = n;
      else if (SPOT_COIN.test(coin)) (spot ??= {})[coin] = n;
    }
    return spot ? { t: 'mids', mids, spot } : { t: 'mids', mids };
  }
  return null;
}

/** What the socket is asked: the chosen perp's day, and every mid. */
export const subscribeCtx = (coin: string) => JSON.stringify({ method: 'subscribe', subscription: { type: 'activeAssetCtx', coin } });
export const unsubscribeCtx = (coin: string) => JSON.stringify({ method: 'unsubscribe', subscription: { type: 'activeAssetCtx', coin } });
export const SUBSCRIBE_MIDS = JSON.stringify({ method: 'subscribe', subscription: { type: 'allMids' } });
export const PING = JSON.stringify({ method: 'ping' });

/** Every mid of a HIP-3 dex: the socket's `allMids` names Hyperliquid's own perps only, unless a dex is asked. */
export const subscribeDexMids = (dex: string) => JSON.stringify({ method: 'subscribe', subscription: { type: 'allMids', dex } });

/** A HIP-3 dex as `perpDexs` lists it: its short name — the prefix of its coins — and its full name. */
export type Dex = Readonly<{ name: string; fullName: string }>;

const DEX_NAME = /^[a-z0-9]{1,16}$/;

/**
 * The answer to `{ type: 'perpDexs' }`: its first entry is Hyperliquid's own perps (null), every other one a HIP-3 dex.
 * A dex without a plain name is skipped; a name listed twice is dropped both times. Null when the answer is not a list.
 */
export function parseDexes(raw: unknown): Dex[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const named = raw.slice(1).map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null));
  const names = named.map((entry) => (typeof entry?.name === 'string' && DEX_NAME.test(entry.name) ? entry.name : null));
  const out: Dex[] = [];
  names.forEach((name, i) => {
    if (!name || names.indexOf(name) !== names.lastIndexOf(name)) return;
    const full = named[i]?.fullName;
    out.push({ name, fullName: typeof full === 'string' && full.trim() && full.length <= 40 ? full.trim() : name });
  });
  return out;
}

/** The dexes of the venue's list a page has not read yet (`lists` — the lists it holds, by dex): a dex started since. */
export const newDexesOf = (dexes: readonly Dex[], lists: Readonly<Record<string, unknown>>): string[] =>
  dexes.map((d) => d.name).filter((name) => !Object.prototype.hasOwnProperty.call(lists, name));

// ---------- Figures ----------

const MINUS = '−';

/**
 * The market's name on screen: `BTC` is `BTC-USD`; a HIP-3 market without its dex — `xyz:TSLA` is `TSLA-USD`. The
 * desk's coin badge and the lists of markets show the dex (`xyz`).
 */
export const marketName = (coin: string) => `${coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin}-USD`;

/**
 * How many decimals a price of this perp shows: five significant figures, never more than the venue's own limit
 * (six less the size decimals), and one more for a mid, which may stand half a tick between two prices.
 */
export function priceDecimals(px: number, szDecimals: number): number {
  const limit = Math.max(0, 6 - szDecimals);
  if (!(px > 0)) return Math.min(limit, 2);
  const whole = Math.floor(Math.log10(px)) + 1;
  const significant = Math.max(0, 5 - whole);
  return Math.min(limit, significant + 1);
}

export function formatPrice(px: number, szDecimals: number): string {
  const d = priceDecimals(px, szDecimals);
  return figure(px.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
}

/**
 * A size in coins as the book and the tape show it: about four figures, never more decimals than the venue trades in;
 * ten thousand and more in K, a million and more in M.
 */
export function formatSize(size: number, szDecimals: number): string {
  if (!Number.isFinite(size) || size < 0) return '—';
  if (size >= 999_500 && displayNow().compact) return figure(`${(size / 1e6).toFixed(2)}M`);
  if (size >= 9_999.5 && displayNow().compact) return figure(`${(size / 1e3).toFixed(size >= 99_950 ? 0 : 1)}K`);
  if (size >= 9_999.5) return figure(Math.round(size).toLocaleString('en-US'));
  // Under one coin, three decimals or as many as its first figures need (0.00012), never past the venue's own.
  const d = Math.min(Math.max(0, szDecimals), size >= 1 ? Math.max(0, 3 - Math.floor(Math.log10(size))) : Math.max(3, Math.ceil(-Math.log10(size)) + 1));
  return figure(size.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
}

/** The day's move, in percent; null when there is no day to compare with. */
export function changePct(px: number, prevDayPx: number): number | null {
  if (!(prevDayPx > 0) || !Number.isFinite(px)) return null;
  return ((px - prevDayPx) / prevDayPx) * 100;
}

export function formatPct(pct: number, digits = 2): string {
  const fixed = Math.abs(pct).toFixed(digits);
  if (Number(fixed) === 0) return figure(`${(0).toFixed(digits)}%`);
  return figure(`${pct < 0 ? MINUS : '+'}${fixed}%`);
}

/** Dollars in three figures: $6.26B, $812M, $45.1K, $930 — or every digit, where the person turned «Compact numbers» off. */
export function formatUsdCompact(usd: number): string {
  if (!Number.isFinite(usd)) return '—';
  const sign = usd < 0 ? MINUS : '';
  const n = Math.abs(usd);
  if (!displayNow().compact) return figure(`${sign}$${Math.round(n).toLocaleString('en-US')}`);
  const units: readonly [number, string][] = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, unit] of units) {
    if (n >= size * 0.9995) {
      const v = n / size;
      const digits = v >= 99.95 ? 0 : v >= 9.995 ? 1 : 2;
      return figure(`${sign}$${v.toFixed(digits)}${unit}`);
    }
  }
  return `${sign}$${n.toFixed(0)}`;
}

/** Open interest in dollars: the venue counts it in coins. */
export const openInterestUsd = (ctx: Ctx) => ctx.openInterest * ctx.markPx;

/** A funding rate (a fraction) as a percent: `0.0000125` is `0.0013%`. */
export function formatFunding(rate: number, digits = 4): string {
  const fixed = Math.abs(rate * 100).toFixed(digits);
  if (Number(fixed) === 0) return figure(`${(0).toFixed(digits)}%`);
  return figure(`${rate < 0 ? MINUS : ''}${fixed}%`);
}

/** Funding over a span of hours, and over a year, from this hour's rate. */
export const fundingOver = (rate: number, hours: number) => rate * hours;
export const fundingYear = (rate: number) => rate * 24 * 365;

/** Hyperliquid pays funding every hour, on the hour. */
export function nextFundingAt(now: number): number {
  const hour = 3_600_000;
  return Math.floor(now / hour) * hour + hour;
}

/** A countdown as `mm:ss`. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** A HIP-3 market's dex — the prefix of its coin (`xyz` of `xyz:TSLA`); empty for Hyperliquid's own perps. */
export const dexOf = (coin: string): string => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');

/** A coin as the venue writes it, when the case says so: `BTC`, `kPEPE` as listed; a HIP-3 dex in small letters (`xyz:TSLA`). */
const asWritten = (coin: string): boolean => {
  const dex = dexOf(coin);
  return dex ? dex === dex.toLowerCase() && coin.slice(dex.length + 1).toUpperCase() === coin.slice(dex.length + 1) : coin.toUpperCase() === coin;
};

/** The coin a link names (`?market=ETH`, `?market=eth-usd`, `?market=xyz:TSLA`), when it is a live perp; otherwise null. */
export function coinFromQuery(value: string | null | undefined, assets: readonly Asset[] | null): string | null {
  if (!value) return null;
  const wanted = value.trim().replace(/-USD$/i, '');
  if (!isCoin(wanted)) return null;
  if (!assets) return asWritten(wanted) ? wanted : null;
  return assets.find((a) => a.coin === wanted)?.coin ?? assets.find((a) => a.coin.toUpperCase() === wanted.toUpperCase())?.coin ?? null;
}
