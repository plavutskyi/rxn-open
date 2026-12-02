/**
 * What RXN tells a person outside the page: four kinds of notification — the Guard fired, a position near its
 * liquidation, a price alert the person set, funding running against a position — each a title, one line, the tag
 * that keeps one notification per event and the market it opens. The open tab says them itself (`lib/pwa/notify.ts`);
 * RXN's server, once the operator gives it keys and a store, sends the same notes by push (`lib/push/`), in the language of
 * the page that asked (`lib/push/words.ts` — these English words are its English, letter for letter).
 *
 * Plain functions over plain numbers: the tab, the server and `node --test` agree on when and what. When funding runs
 * against a position, and how a level is said once per crossing, is the engine's (`engine/alerts-monitor.ts`) — the
 * Telegram bot's Monitor says it at the same numbers. Relative imports only: `node --test` imports this module
 * directly.
 */

import { FUNDING as MONITOR_FUNDING, crossing, fundingCost } from '../../engine/alerts-monitor.ts';
import { actorOf, type Actor } from '../../engine/alerts-routes.ts';
import { formatFunding, fundingYear, marketName } from '../market/hyperliquid.ts';
import { START_URL } from './app.ts';

export type NoteKind = 'guard' | 'liquidation' | 'price' | 'funding' | 'fill' | 'divergence' | 'event';

export type Note = Readonly<{
  kind: NoteKind;
  title: string;
  body: string;
  /** One notification per event: a second with the same tag replaces the first on the device. */
  tag: string;
  /** The market it is about, on this site. */
  url: string;
  /** Said at once even on a phone asleep: the Guard and the liquidation. */
  urgent: boolean;
  /** Who placed the order a fill belongs to, when not the person: a bot's or an agent's fill is the bots' row. */
  actor?: Exclude<Actor, 'own'>;
}>;

export type Side = 'long' | 'short';

/** The terminal on a market: a tap on a notification opens it there. */
export function marketPath(coin: string): string {
  return `${START_URL}?market=${encodeURIComponent(coin)}`;
}

/** The market as a person reads it: «BTC», «TSLA» (a HIP-3 market without its dex). */
export function coinWords(coin: string): string {
  return marketName(coin).replace(/-USD$/, '');
}

/** A price in a line: six significant figures at most, grouped — «61,240.5», «0.00012345». */
export function priceWords(price: number): string {
  return price.toLocaleString('en-US', { maximumSignificantDigits: 6 });
}

// ---------- The words ----------

/**
 * The Guard fired. Said from the order gone (`price` its trigger, «near») or, while the page reads the fills, from the
 * fills themselves (`filled`: the size, the average price and the result) — the same tag either way, so it is said once.
 */
export function guardNote(input: Readonly<{ coin: string; side: Side; price: number | null; oid: number; filled?: Readonly<{ size: number; price: number; pnl: number }> | null }>): Note {
  const near = input.price !== null && input.price > 0 ? ` near ${priceWords(input.price)}` : '';
  const filled = input.filled;
  const result = filled ? `${filled.pnl < 0 ? '−' : '+'}$${Math.abs(filled.pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';
  return {
    kind: 'guard',
    title: `Guard fired · ${coinWords(input.coin)}`,
    body: filled
      ? `Your ${input.side} closed at ${priceWords(filled.price)} — ${Number(filled.size.toFixed(8))} ${coinWords(input.coin)}, ${result}, before liquidation.`
      : `Your ${input.side} closed${near}, before liquidation.`,
    tag: `guard:${input.oid}`,
    url: marketPath(input.coin),
    urgent: true,
  };
}

/**
 * An order filled while the page was out of sight (the gear's «Fill notifications»): the side, the size, the price.
 * Its order's id (`cloid`) says who placed it: a bot's or an agent's fill is chosen with the bots on the notifications screen.
 */
export function fillNote(input: Readonly<{ coin: string; side: 'buy' | 'sell'; size: number; price: number; time: number; cloid?: string | null }>): Note {
  const actor = actorOf(input.cloid);
  return {
    ...(actor === 'own' ? {} : { actor }),
    kind: 'fill',
    title: `Filled · ${coinWords(input.coin)}`,
    body: `${input.side === 'buy' ? 'Bought' : 'Sold'} ${Number(input.size.toFixed(8))} ${coinWords(input.coin)} at ${priceWords(input.price)}.`,
    tag: `fill:${input.coin}:${input.time}`,
    url: marketPath(input.coin),
    urgent: false,
  };
}

export function liquidationNote(input: Readonly<{ coin: string; side: Side; mark: number; liquidation: number }>): Note {
  return {
    kind: 'liquidation',
    title: `Liquidation risk · ${coinWords(input.coin)}`,
    body: `Your ${input.side}: mark ${priceWords(input.mark)}, liquidation ${priceWords(input.liquidation)}.`,
    tag: `liquidation:${input.coin}`,
    url: marketPath(input.coin),
    urgent: true,
  };
}

export function priceNote(input: Readonly<{ id: string; coin: string; op: PriceOp; level: number; price: number }>): Note {
  return {
    kind: 'price',
    title: `${coinWords(input.coin)} ${input.op} ${priceWords(input.level)}`,
    body: `Now ${priceWords(input.price)}.`,
    tag: `price:${input.id}`,
    url: marketPath(input.coin),
    urgent: false,
  };
}

export function fundingNote(input: Readonly<{ coin: string; side: Side; rate: number }>): Note {
  const cost = Math.abs(input.rate);
  return {
    kind: 'funding',
    title: `Funding against you · ${coinWords(input.coin)}`,
    body: `Your ${input.side} pays ${formatFunding(cost)} an hour, ${formatFunding(fundingYear(cost), 1)} a year.`,
    tag: `funding:${input.coin}`,
    url: marketPath(input.coin),
    urgent: false,
  };
}

/**
 * A gap between two venues of one event, or between an event and its perp, over the person's line: the words
 * are the radar's own, in the page's language; a tap opens the radar.
 */
export function divergenceNote(input: Readonly<{ key: string; title: string; body: string }>): Note {
  return { kind: 'divergence', title: input.title, body: input.body, tag: `divergence:${input.key}`, url: `${START_URL}?tab=predictions&board=radar`, urgent: false };
}

/**
 * An event of the calendar on a market the person holds (the Monitor): its words are the Monitor's own, written
 * by the server (`lib/push/watch.ts`), which alone pushes it; a tap opens the first market it touches.
 */
export function eventNote(input: Readonly<{ key: string; title: string; body: string; coin: string }>): Note {
  return { kind: 'event', title: input.title, body: input.body, tag: `event:${input.key}`, url: marketPath(input.coin), urgent: false };
}

/**
 * A note as RXN's server pushes it (`public/sw.js` reads the same fields). `silent` — the Monitor's quiet hours:
 * shown without a sound or a buzz, nothing lost; never for the Guard or a liquidation.
 */
export function pushPayload(note: Note, options: Readonly<{ silent?: boolean }> = {}): string {
  return JSON.stringify({ title: note.title, body: note.body, tag: note.tag, url: note.url, urgent: note.urgent, ...(options.silent && !note.urgent ? { silent: true } : {}) });
}

// ---------- When ----------

/** Near liquidation: the mark has gone `warn` of the way from the entry to the liquidation price — before the Guard
 * (80 % of the way, `lib/trading/tools/guard.ts`) — and is said again only after it came back under `rearm`. */
export const RISK = { warn: 0.6, rearm: 0.45 } as const;

/**
 * Funding against a position: it pays `high` an hour or more (0.01 % — about 88 % a year), again after under `rearm` —
 * the engine's line, written out for the docs (`lib/docs.ts`); the compiler holds it to the engine's.
 */
export const FUNDING = { high: 0.0001, rearm: 0.00005 } as const satisfies typeof MONITOR_FUNDING;

/** The same event is not said twice within this, even across a reload or another tab. */
export const QUIET_MS: Readonly<Record<NoteKind, number>> = {
  guard: 24 * 3_600_000,
  liquidation: 30 * 60_000,
  price: 24 * 3_600_000,
  funding: 4 * 3_600_000,
  // Each fill is its own event (its tag names its time): nothing to keep quiet.
  fill: 0,
  // A gap between venues: the watch says it once a crossing; a gap that swings across its line is said at most every two hours.
  divergence: 2 * 3_600_000,
  // An event of the calendar: each is its own tag, said once by the server.
  event: 24 * 3_600_000,
};

/** How far the mark has gone from the entry towards the liquidation price: 0 at the entry, 1 at the liquidation; null when not known. */
export function riskWay(input: Readonly<{ side: Side; entry: number | null; liquidation: number | null; mark: number | null }>): number | null {
  const { side, entry, liquidation, mark } = input;
  if (entry === null || liquidation === null || mark === null || !(entry > 0) || !(liquidation > 0) || !(mark > 0)) return null;
  const room = side === 'long' ? entry - liquidation : liquidation - entry;
  if (!(room > 0)) return null;
  const gone = side === 'long' ? entry - mark : mark - entry;
  return Math.max(0, gone / room);
}

export { crossing, fundingCost };

// ---------- Price alerts ----------

export type PriceOp = 'above' | 'below';

export type PriceAlert = Readonly<{ id: string; coin: string; op: PriceOp; level: number; at: number }>;

/** At most this many price alerts on a device. */
export const PRICE_LIMIT = 20;

/** A new alert: «above» when the level is over the price now, «below» when under it; none at the price itself. */
export function newPriceAlert(input: Readonly<{ coin: string; level: number; price: number; now: number; id: string }>): PriceAlert | null {
  const { coin, level, price, now, id } = input;
  if (!coin || !(level > 0) || !Number.isFinite(level) || !(price > 0) || level === price) return null;
  return { id, coin, op: level > price ? 'above' : 'below', level, at: now };
}

/**
 * The price a price alert reads, for setting it and for watching it alike: the live mid, else the market's mark — one
 * source, so an alert set beside the price never fires the moment it is added.
 */
export function alertPrice(market: Readonly<{ mids: Readonly<Record<string, number>>; ctx: Readonly<Record<string, { markPx: number } | undefined>> }>, coin: string): number | null {
  const mid = market.mids[coin];
  if (mid !== undefined && mid > 0) return mid;
  const mark = market.ctx[coin]?.markPx;
  return mark !== undefined && mark > 0 ? mark : null;
}

/**
 * What the person typed, as a price — «61240.5», «61,240.5», «61 240,5», «0,45» alike; null when it is not one. Of a
 * comma and a point the last is the decimal mark; a lone comma is one too, unless three figures follow it — then the
 * device's own language decides (`decimal`: «,» in Ukrainian, German, French).
 */
export function levelOf(text: string, decimal: '.' | ',' = '.'): number | null {
  let t = text.trim().replace(/[\s\u00a0\u202f'’_]/g, '');
  if (!/^[0-9.,]+$/.test(t)) return null;
  const comma = t.lastIndexOf(',');
  const point = t.lastIndexOf('.');
  if (comma >= 0 && point >= 0) {
    t = comma > point ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (comma >= 0) {
    const lone = t.indexOf(',') === comma;
    if (!lone && !/^\d{1,3}(?:,\d{3})+$/.test(t)) return null;
    const grouped = /,\d{3}$/.test(t) && !(lone && decimal === ',');
    t = lone && !grouped ? t.replace(',', '.') : t.replace(/,/g, '');
  } else if (t.indexOf('.') !== point) {
    // Points between thousands: «1.234.567».
    if (!/^\d{1,3}(?:\.\d{3})+$/.test(t)) return null;
    t = t.replace(/\./g, '');
  }
  if (t.split('.').length > 2) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** The decimal mark of the device's language. */
export function deviceDecimal(locale?: string): '.' | ',' {
  try {
    return (1.5).toLocaleString(locale).includes(',') ? ',' : '.';
  } catch {
    return '.';
  }
}

/** Whether a price has reached the alert's level. */
export function priceReached(alert: Pick<PriceAlert, 'op' | 'level'>, price: number | null): boolean {
  if (price === null || !(price > 0)) return false;
  return alert.op === 'above' ? price >= alert.level : price <= alert.level;
}

const COIN = /^(?:[a-z0-9]{1,12}:)?[A-Za-z0-9]{1,16}$/;
const ID = /^[a-z0-9]{4,24}$/;

/** Price alerts as data from anywhere — this device's storage, a request — checked; anything else is dropped. */
export function sanitizePriceAlerts(raw: unknown): readonly PriceAlert[] {
  if (!Array.isArray(raw)) return [];
  const out: PriceAlert[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const { id, coin, op, level, at } = item as Record<string, unknown>;
    if (typeof id !== 'string' || !ID.test(id) || ids.has(id)) continue;
    if (typeof coin !== 'string' || !COIN.test(coin)) continue;
    if (op !== 'above' && op !== 'below') continue;
    if (typeof level !== 'number' || !Number.isFinite(level) || !(level > 0)) continue;
    if (typeof at !== 'number' || !Number.isFinite(at)) continue;
    ids.add(id);
    out.push({ id, coin, op, level, at });
    if (out.length === PRICE_LIMIT) break;
  }
  return out;
}

// ---------- The Guard ----------

/**
 * Whether an order Hyperliquid no longer lists as open fired: its status by id (`orderStatus`) says «triggered» or
 * «filled». Taken off by the keeper, cancelled with a position closed by hand — any other word — it did not.
 */
export function firedStatus(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const outer = body as Record<string, unknown>;
  const order = outer.order && typeof outer.order === 'object' ? (outer.order as Record<string, unknown>) : null;
  return outer.status === 'order' && (order?.status === 'triggered' || order?.status === 'filled');
}
