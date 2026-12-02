/**
 * Where Daily Call's question comes from, and how its reference and its settle are read — only Hyperliquid's
 * public info API, the venue the terminal's chart and prices come from; nothing signed.
 *
 * - **price** (the default) — «Will BTC be higher or lower at 00:00 UTC than now?»: an answer's reference is the BTC mid
 *   (`allMids`) as the server reads it then; the settle is the close of the BTC one-minute candle that ends at 00:00 UTC
 *   (`candleSnapshot`, `engine/daily-call.ts` `settlePriceOf`).
 * - **hip4** — a live HIP-4 outcome market (`lib/predictions/hip4.ts`): the yes-or-no market due soonest after the day's
 *   window shuts and within `HIP4_HORIZON_MS`, with a chance between `HIP4_MIN` and `1 − HIP4_MIN` (a question already
 *   decided asks nothing). Its reference is its first side's mid; it settles at or past `OUTCOME_YES` / `OUTCOME_NO`
 *   once due (its last one-minute candle), void when it never does. No such market — the day asks BTC.
 *
 * Each reader takes `read` (one ask of the info API), so the tests run it on recorded answers (`fixtures/`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { DAILY_COIN, OUTCOME_OPEN, candlesOf, outcomeResultOf, priceQuestion, settlePriceOf, settlesAt, windowOf, type Day, type Question, type Settle } from '../../engine/daily-call.ts';
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from '../predictions/hip4.ts';
import type { SourceKind } from './flag.ts';

/** One ask of Hyperliquid's info API: its JSON, or a throw. */
export type Read = (body: unknown) => Promise<unknown>;

export type Source = Readonly<{
  /** The question a day asks, chosen once — the store keeps the first one written. */
  question(day: Day, now: number): Promise<Question>;
  /** The reference an answer is stamped with now; throws when the venue cannot be read. */
  ref(q: Question): Promise<number>;
  /** How the question settled, or null while it cannot be told yet; throws when the venue cannot be read. */
  settle(q: Question, now: number): Promise<Settle | null>;
}>;

export const HIP4_HORIZON_MS = 36 * 60 * 60_000;
export const HIP4_MIN = OUTCOME_OPEN;

const midOf = (body: unknown, coin: string): number => {
  const v = Number(body && typeof body === 'object' ? (body as Record<string, unknown>)[coin] : Number.NaN);
  if (!(Number.isFinite(v) && v > 0)) throw new Error(`no mid for ${coin}`);
  return v;
};

/** The mid of a coin now. */
export const midNow = async (read: Read, coin: string): Promise<number> => midOf(await read({ type: 'allMids' }), coin);

/** The one-minute candles of a coin from `from` to `to`. */
export const minutes = async (read: Read, coin: string, from: number, to: number) => candlesOf(await read({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: from, endTime: to } }));

async function settleOf(read: Read, q: Question, now: number): Promise<Settle | null> {
  const at = settlesAt(q);
  if (now < at) return null;
  if (q.kind === 'price') {
    // The candle that ends at the settle, and a minute on either side of it.
    const price = settlePriceOf(await minutes(read, q.coin, at - 2 * 60_000, at + 60_000), at);
    return price === null ? null : { kind: 'price', price };
  }
  // The outcome's last minute read now: settled at the top or the bottom, or void once it is long past due.
  const list = await minutes(read, q.coin, now - 30 * 60_000, now);
  const won = outcomeResultOf(list.at(-1)?.c ?? null, q.due, now);
  return won === null ? null : { kind: 'outcome', won };
}

/** BTC every day. */
export function priceSource(read: Read, coin: string = DAILY_COIN): Source {
  return {
    async question(day) {
      return priceQuestion(day, coin);
    },
    ref: (q) => midNow(read, q.coin),
    settle: (q, now) => settleOf(read, q, now),
  };
}

/** The HIP-4 question of a day from the venue's list as it reads now, or null when no market fits. */
export async function hip4QuestionOf(read: Read, day: Day): Promise<Question | null> {
  const [list, ctxs, templates, mids] = await Promise.all([read({ type: 'outcomeMeta' }), read({ type: 'spotMetaAndAssetCtxs' }).catch(() => null), read({ type: 'outcomeTemplates' }).catch(() => null), read({ type: 'allMids' }).catch(() => ({}))]);
  const meta = parseOutcomeMeta(list);
  if (!meta) return null;
  const { closes } = windowOf(day);
  const events = eventsOf(meta, parseOutcomeCtxs(ctxs), (mids ?? {}) as Record<string, number>, templatesOf(templates));
  const fits = events
    .filter((e) => e.kind === 'binary' && e.markets.length === 1 && e.closesAt !== null && e.closesAt > closes && e.closesAt <= closes + HIP4_HORIZON_MS)
    .filter((e) => {
      const p = e.markets[0].mid;
      return p !== null && p >= HIP4_MIN && p <= 1 - HIP4_MIN;
    })
    .sort((a, b) => a.closesAt! - b.closesAt! || (b.volume ?? 0) - (a.volume ?? 0));
  const e = fits[0];
  if (!e) return null;
  const m = e.markets[0];
  return { kind: 'outcome', day, outcome: m.outcome, coin: m.yes.coin, title: e.title, sides: [m.yes.label, m.no.label], due: e.closesAt! };
}

/** A HIP-4 outcome market when one fits the day, else BTC. */
export function hip4Source(read: Read): Source {
  const price = priceSource(read);
  return {
    async question(day, now) {
      return (await hip4QuestionOf(read, day).catch(() => null)) ?? price.question(day, now);
    },
    ref: (q) => midNow(read, q.coin),
    settle: (q, now) => settleOf(read, q, now),
  };
}

export const sourceOf = (kind: SourceKind, read: Read): Source => (kind === 'hip4' ? hip4Source(read) : priceSource(read));
