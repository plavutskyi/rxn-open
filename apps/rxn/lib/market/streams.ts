/**
 * Hyperliquid's streams for every dex at once, as the page asks for them and reads them — the one-feed path of
 * the market's socket (`one-feed.ts`), behind its own flag. Read only: nothing here signs or sends an order.
 *
 * As Hyperliquid's docs describe them (for-developers/api/websocket/subscriptions, read 2026-11-13) and as its mainnet
 * socket answered that day:
 *
 * - `allDexsAssetCtxs` — every market's day on every dex in one message: `ctxs` is a list of `[dex, days]`, the days in
 *   the order of that dex's own list of markets (`''` — Hyperliquid's own), with no names. Some 125 kB, sent at once on
 *   subscribing and then every 15–30 s. The names come from one read of `/info` (`allPerpMetas`): every dex's markets
 *   in the venue's order, Hyperliquid's own first.
 * - `fastAssetCtxs` — every market's mark and mid: everything at once on subscribing, then about once a second only the
 *   markets that moved, and of those only the fields that did. Packed: base64 of a raw DEFLATE stream of JSON
 *   (`inflate.ts`). It names perps of every dex, spot pairs (`@142`) and outcome markets (`#…`); a market whose book has
 *   no mid says `midPx: null`.
 * - `allDexsClearinghouseState` — an account's margin and positions on every dex in one message, `[dex, state]` each with
 *   the fields of `/info`'s `clearinghouseState`; about every 5 s while the account holds anything.
 * - `twapStates` — an account's running TWAPs on one dex, `[twapId, state]` each.
 *
 * The old path they replace asks `allMids` once for Hyperliquid's own perps and once more for each HIP-3 dex — each sent
 * about every 12 s, the first one up to 12 s after subscribing — and reads each dex's list over `/info` once a minute.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isCoin, isSpotCoin, parseDexAnswer, parseMetaAndCtxs, parseSocketMessage, type Asset, type Snapshot, type SocketMessage } from './hyperliquid.ts';
import { unpackText } from './inflate.ts';

const subscription = (method: 'subscribe' | 'unsubscribe', body: Readonly<Record<string, unknown>>) => JSON.stringify({ method, subscription: body });

/** Every market's day on every dex. */
export const SUBSCRIBE_DAYS = subscription('subscribe', { type: 'allDexsAssetCtxs' });
export const UNSUBSCRIBE_DAYS = subscription('unsubscribe', { type: 'allDexsAssetCtxs' });
/** Every market's mark and mid as they move. */
export const SUBSCRIBE_FAST = subscription('subscribe', { type: 'fastAssetCtxs' });
/** An account on every dex. */
export const subscribeAccounts = (user: string) => subscription('subscribe', { type: 'allDexsClearinghouseState', user: user.toLowerCase() });
export const unsubscribeAccounts = (user: string) => subscription('unsubscribe', { type: 'allDexsClearinghouseState', user: user.toLowerCase() });
/** An account's running TWAPs on one dex (`''` — Hyperliquid's own). */
export const subscribeTwaps = (user: string, dex: string) => subscription('subscribe', { type: 'twapStates', user: user.toLowerCase(), dex });
export const unsubscribeTwaps = (user: string, dex: string) => subscription('unsubscribe', { type: 'twapStates', user: user.toLowerCase(), dex });

/** The body of the one read the path makes of `/info`: every dex's markets, without their day. */
export const ALL_METAS_BODY = { type: 'allPerpMetas' } as const;

/** Hyperliquid's limits for one address of the internet (docs, «Rate limits and user limits»): the path stays far under each. */
export const SOCKET_LIMITS = { subscriptions: 1_000, users: 10, messagesPerMinute: 2_000 } as const;

const DEX_NAME = /^[a-z0-9]{1,16}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** A dex's list of markets as `allPerpMetas` gives it: the meta itself, and how many markets it names — delisted ones too. */
export type DexMeta = Readonly<{ dex: string; meta: Readonly<Record<string, unknown>>; size: number }>;

/**
 * The answer to `{ type: 'allPerpMetas' }`: one meta per dex, Hyperliquid's own first. The answer does not name its
 * dexes — a HIP-3 dex is named by the prefix of its markets (`xyz` of `xyz:TSLA`), so a dex with no market has no name
 * here and is left out; so is one whose markets do not agree on the prefix. Null when the answer is not that list.
 */
export function parseAllMetas(raw: unknown): readonly DexMeta[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const out: DexMeta[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const meta = record(raw[i]);
    const universe = meta?.universe;
    if (!meta || !Array.isArray(universe)) return null;
    let dex: string | null = '';
    if (i > 0) {
      const names = universe.map((entry) => record(entry)?.name);
      const prefixes = new Set(names.map((name) => (typeof name === 'string' && name.includes(':') ? name.slice(0, name.indexOf(':')) : null)));
      const only = prefixes.size === 1 ? [...prefixes][0] : null;
      dex = typeof only === 'string' && DEX_NAME.test(only) ? only : null;
    }
    if (dex === null || seen.has(dex)) continue;
    seen.add(dex);
    out.push({ dex, meta, size: universe.length });
  }
  return out.length && out[0]!.dex === '' ? out : null;
}

/** A day that stands for none: the lists alone name the markets, and `parseMetaAndCtxs` reads a market only with a day. */
const NO_DAY = { markPx: '1', prevDayPx: '1', dayNtlVlm: '0', openInterest: '0', funding: '0', oraclePx: '1' };

/**
 * Every live market the lists name, by the rules a dex's own read names them (`parseMetaAndCtxs`: delisted ones left out)
 * — before any day has come: enough to know a market's lot and its leverage, so the chosen market's price can be written
 * the moment its own day arrives, without waiting for the days of every dex.
 */
export function assetsOf(metas: readonly DexMeta[]): readonly Asset[] {
  return metas.flatMap(({ meta, size }) => parseMetaAndCtxs([meta, Array.from({ length: size }, () => NO_DAY)])?.assets ?? []);
}

/** What the one-feed socket says: the old path's messages (`SocketMessage`) and the streams of every dex. */
export type StreamMessage =
  | SocketMessage
  /** Every dex's days, each in its own list's order. */
  | Readonly<{ t: 'days'; dexes: readonly Readonly<{ dex: string; ctxs: readonly unknown[] }>[] }>
  /** A packed message of marks and mids (`readFast`). */
  | Readonly<{ t: 'fast'; payload: string }>
  /** An account's state on every dex, each as `/info`'s `clearinghouseState` gives it. */
  | Readonly<{ t: 'accounts'; user: string; states: readonly Readonly<{ dex: string; state: unknown }>[] }>
  | Readonly<{ t: 'twaps'; user: string; dex: string; states: readonly unknown[] }>
  /** The venue refused something it was sent: its own words. */
  | Readonly<{ t: 'error'; text: string }>;

/** A message of the one-feed socket; anything else gives null. One `JSON.parse` for a message of any stream. */
export function parseStreamMessage(data: unknown): StreamMessage | null {
  let value: unknown = data;
  if (typeof data === 'string') {
    if (data.length > 2_000_000) return null;
    try {
      value = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const message = record(value);
  if (!message) return null;
  const { channel, data: body } = message;
  if (channel === 'fastAssetCtxs') return typeof body === 'string' && body.length > 0 ? { t: 'fast', payload: body } : null;
  if (channel === 'error') return { t: 'error', text: typeof body === 'string' ? body.slice(0, 400) : '' };
  if (channel === 'allDexsAssetCtxs') {
    const list = record(body)?.ctxs;
    if (!Array.isArray(list)) return null;
    const dexes: { dex: string; ctxs: readonly unknown[] }[] = [];
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [dex, ctxs] = entry as [unknown, unknown];
      if (typeof dex === 'string' && (dex === '' || DEX_NAME.test(dex)) && Array.isArray(ctxs)) dexes.push({ dex, ctxs });
    }
    return dexes.length ? { t: 'days', dexes } : null;
  }
  if (channel === 'allDexsClearinghouseState') {
    const b = record(body);
    const user = typeof b?.user === 'string' ? b.user.toLowerCase() : '';
    const list = b?.clearinghouseStates;
    if (!ADDRESS.test(user) || !Array.isArray(list)) return null;
    const states: { dex: string; state: unknown }[] = [];
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [dex, state] = entry as [unknown, unknown];
      if (typeof dex === 'string' && (dex === '' || DEX_NAME.test(dex)) && record(state)) states.push({ dex, state });
    }
    return { t: 'accounts', user, states };
  }
  if (channel === 'twapStates') {
    const b = record(body);
    const user = typeof b?.user === 'string' ? b.user.toLowerCase() : '';
    const dex = typeof b?.dex === 'string' ? b.dex : null;
    if (!ADDRESS.test(user) || dex === null || !(dex === '' || DEX_NAME.test(dex)) || !Array.isArray(b?.states)) return null;
    return { t: 'twaps', user, dex, states: b.states as readonly unknown[] };
  }
  return parseSocketMessage(message);
}

/**
 * Every dex's markets with their day, from the dexes' lists (`allPerpMetas`) and one message of days: each dex read as
 * `metaAndAssetCtxs` of that dex is read (`parseDexAnswer` — the same rules: delisted markets left out and named, a
 * market with no day left out), a dex whose markets are all delisted as read with none (an empty list). `stale` — the lists must be read again: a
 * dex of the message has no list, or its list names another number of markets than the message has days for (a market
 * listed since). A list only grows at its end, so the days it does name are still each market's own.
 */
export function snapshotsOf(metas: readonly DexMeta[], days: readonly Readonly<{ dex: string; ctxs: readonly unknown[] }>[]): Readonly<{ dexes: readonly Readonly<{ dex: string; snapshot: Snapshot | null }>[]; stale: boolean }> {
  const byDex = new Map(metas.map((m) => [m.dex, m]));
  const dexes: { dex: string; snapshot: Snapshot | null }[] = [];
  let stale = false;
  for (const { dex, ctxs } of days) {
    const meta = byDex.get(dex);
    if (!meta) {
      /* A dex with no market has no name among the lists and no day here: nothing is missing. */
      if (ctxs.length > 0) stale = true;
      continue;
    }
    if (meta.size !== ctxs.length) stale = true;
    dexes.push({ dex, snapshot: parseDexAnswer([meta.meta, ctxs]) });
  }
  return { dexes, stale };
}

/** A market's mark and mid as a fast message tells them: a field left out did not move; `mid: null` — the book has no mid now. */
export type FastMove = Readonly<{ mark?: number; mid?: number | null }>;

/** What a fast message carries: the perps of every dex, and the spot pairs apart (outcome markets are dropped). */
export type Fast = Readonly<{ perps: Readonly<Record<string, FastMove>>; spot: Readonly<Record<string, FastMove>> }>;

const positive = (value: unknown): number | undefined => {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** The marks and mids of a fast message, already unpacked and parsed; null when it is not such a message. */
export function parseFast(value: unknown): Fast | null {
  const body = record(value);
  if (!body) return null;
  const perps: Record<string, FastMove> = {};
  const spot: Record<string, FastMove> = {};
  for (const [coin, raw] of Object.entries(body)) {
    const fields = record(raw);
    if (!fields) continue;
    const into = isCoin(coin) ? perps : isSpotCoin(coin) ? spot : null;
    if (!into) continue;
    const mark = positive(fields.markPx);
    const mid = fields.midPx === null ? null : positive(fields.midPx);
    if (mark === undefined && mid === undefined) continue;
    into[coin] = { ...(mark !== undefined ? { mark } : {}), ...(mid !== undefined ? { mid } : {}) };
  }
  return { perps, spot };
}

/** A packed fast message read whole: unpacked (`inflate.ts`), parsed. Null for anything that is not one — never a throw. */
export function readFast(payload: string): Fast | null {
  /* A message is a few kilobytes of base64; the first, every market at once, some twenty-five. */
  if (payload.length > 2_000_000) return null;
  try {
    return parseFast(JSON.parse(unpackText(payload)));
  } catch {
    return null;
  }
}

/**
 * A spot pair's middle from a fast message, as `allMids` gave it: its mid, or its mark while the book has none. A message
 * that moves only the mark of a pair with a mid says nothing of its middle.
 */
export function spotMids(spot: Readonly<Record<string, FastMove>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [coin, move] of Object.entries(spot)) {
    if (typeof move.mid === 'number') out[coin] = move.mid;
    else if (move.mid === null && move.mark !== undefined) out[coin] = move.mark;
  }
  return out;
}

/** How many subscriptions each path holds for a page with `dexes` HIP-3 dexes and `followed` markets followed live — the figures the docs and the evidence quote. */
export function subscriptionsOf(dexes: number, followed: number): Readonly<{ before: number; after: number }> {
  /* Before: `allMids` for Hyperliquid's own perps and for each dex, and each followed market's day. After: the fast
     stream and each followed market's day; the days of every dex are asked for a moment once a minute, not held. */
  return { before: 1 + dexes + followed, after: 1 + followed };
}
