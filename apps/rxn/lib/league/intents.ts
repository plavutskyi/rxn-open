/**
 * What the page of a Practice league player may say: only what the player wants — place an order, cancel one,
 * start the account again. Anything it says of a fill — a price it filled at, a position, a moment — is not read at all:
 * the server stamps each with when it came and fills it from the market itself (`engine/league-exec.ts`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
import { INTENT_KINDS, type IntentKind, type ServerOrder } from '../../engine/league-exec.ts';

export type NewOrder = Omit<ServerOrder, 'placedAt'>;
export type Intent = Readonly<{ act: 'place'; order: NewOrder }> | Readonly<{ act: 'cancel'; cid: string }> | Readonly<{ act: 'reset'; cid: string }>;

export const INTENTS = {
  /** At most this many a sync. */
  perSync: 20,
  /** At most this many a minute, a player. */
  perMinute: 60,
  /** Orders resting at once: of a market, and in all. */
  perCoin: 8,
  resting: 24,
} as const;

const CID = /^[A-Za-z0-9._:-]{1,64}$/;
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;
const DECIMAL = /^\d{1,12}(\.\d{1,12})?$/;
const positive = (v: unknown): number | null => (typeof v === 'string' && DECIMAL.test(v) && Number(v) > 0 ? Number(v) : null);

/** One thing the page said, checked for shape; anything else is null. */
export function intentOf(raw: unknown): Intent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  // A Reset names itself, so one said twice — a sync sent again — starts the account once.
  if (r.act === 'reset') return typeof r.cid === 'string' && CID.test(r.cid) ? { act: 'reset', cid: r.cid } : null;
  if (r.act === 'cancel') return typeof r.cid === 'string' && CID.test(r.cid) ? { act: 'cancel', cid: r.cid } : null;
  if (r.act !== 'place') return null;
  if (typeof r.cid !== 'string' || !CID.test(r.cid) || typeof r.coin !== 'string' || !COIN.test(r.coin)) return null;
  if (!INTENT_KINDS.includes(r.kind as IntentKind) || (r.side !== 'buy' && r.side !== 'sell')) return null;
  const kind = r.kind as IntentKind;
  const exit = kind === 'take_profit' || kind === 'stop_loss';
  // A size always — but a take profit or stop loss of the whole position, which says none.
  const size = r.size === null && exit ? null : positive(r.size);
  if (size === null && !(r.size === null && exit)) return null;
  const px = kind === 'limit' || kind === 'stop_limit' ? positive(r.px) : null;
  const trigger = kind === 'stop' || kind === 'stop_limit' || exit ? positive(r.trigger) : null;
  if ((kind === 'limit' || kind === 'stop_limit') && px === null) return null;
  if ((kind === 'stop' || kind === 'stop_limit' || exit) && trigger === null) return null;
  const on = r.on === undefined || r.on === null ? null : typeof r.on === 'string' && CID.test(r.on) ? r.on : undefined;
  if (on === undefined || (on !== null && !exit)) return null;
  // A change of an order: the one it moves, cancelled with it — the two never both fill.
  const replaces = r.replaces === undefined || r.replaces === null ? null : typeof r.replaces === 'string' && CID.test(r.replaces) && r.replaces !== r.cid ? r.replaces : undefined;
  if (replaces === undefined || (replaces !== null && kind === 'market')) return null;
  return { act: 'place', order: { cid: r.cid, coin: r.coin, kind, side: r.side, size, px, trigger, reduceOnly: exit || r.reduceOnly === true, on, replaces } };
}

/** What a sync says: each thing checked, at most `INTENTS.perSync`; the rest refused. */
export function intentsOf(raw: unknown): Readonly<{ intents: Intent[]; refused: number }> {
  if (!Array.isArray(raw)) return { intents: [], refused: 0 };
  const intents: Intent[] = [];
  let refused = Math.max(0, raw.length - INTENTS.perSync);
  for (const r of raw.slice(0, INTENTS.perSync)) {
    const i = intentOf(r);
    if (i) intents.push(i);
    else refused += 1;
  }
  return { intents, refused };
}
