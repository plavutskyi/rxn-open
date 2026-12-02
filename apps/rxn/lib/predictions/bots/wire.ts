/**
 * RXN's AGG routes as a live run reads them — the same routes and answers the ticket reads, parsed defensively:
 * an answer of any other shape is no answer, and the run treats it so (a look that read nothing stops the run; a quote
 * that came back wrong is not sent; an order whose answer cannot be read is asked after, never counted as not bought).
 *
 * - `GET /api/predictions/agg/status` — the wallet signed in, whether trading is open, and AGG's own mode (`appMode`):
 *   `live` is real money; `paper` is AGG's paper trading; no word is `unknown`. Only `live` lets a live run move.
 * - `GET /api/predictions/agg/account?wallet=` — the Predictions balance free to spend (`balance.availableUsd`).
 * - `GET /api/predictions/agg/events/<event>` — the event read whole (`aggEventItem`): the outcome's ask (`price.buy`), its
 *   market's state, and when the prices were read (`readAt`).
 * - `POST /api/predictions/agg/quote` — the ticket's figures for the wallet signed in (`ticket.ts`): only a live quote
 *   (`mode: 'live'`) for the outcome asked, with no error and not short of balance, can become an order; a short one or
 *   an error is said as such, with the route's words.
 * - `POST /api/predictions/agg/orders` — accepted; sent nothing (the route's own refusals and AGG's plain ones, each
 *   marked `nothingSent` with a short reason: the money is free again); or unknown — a server error, a timeout, an answer
 *   that cannot be read: the order may have been taken, and is asked after.
 * - `GET /api/predictions/agg/orders/<quoteId>` — how the fill stands, and what the venues filled: the sum, the shares.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { LiveExecution } from './live-loop.ts';
import type { LiveLook, LivePick, LiveQuote } from './live.ts';
import { isNotSentReason, nextAfter, reasonOfCode, type NotSentNext, type NotSentReason } from '../not-sent.ts';

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const object = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** AGG's own mode, as `status` says it: real money, paper trading, or not said. */
export type AggAppMode = 'live' | 'paper' | 'unknown';

export function appModeOf(body: unknown): AggAppMode {
  const mode = object(body)?.appMode;
  return mode === 'live' || mode === 'paper' ? mode : 'unknown';
}

/** What `status` says a live run needs: the wallet signed in (lower case) while trading is open, and AGG's mode. */
export type LiveAccount = Readonly<{ wallet: string | null; mode: AggAppMode }>;

export function accountOf(body: unknown): LiveAccount {
  const b = object(body);
  const wallet = b?.trading === true && typeof b.wallet === 'string' && /^0x[0-9a-fA-F]{40}$/.test(b.wallet) ? b.wallet.toLowerCase() : null;
  return { wallet, mode: appModeOf(b) };
}

/** The Predictions balance free to spend; null where the answer does not say it. */
export function balanceOf(body: unknown): number | null {
  const free = object(object(body)?.balance)?.availableUsd;
  return finite(free) && free >= 0 ? free : null;
}

/**
 * The outcome's ask and its market's state from the event read whole. The outcome must stand on the side picked — the
 * first of its market's two for Yes, the second for No — or the answer is an error: the run never buys on a guess.
 */
export function lookOf(body: unknown, outcome: string, pick: LivePick): LiveLook {
  const b = object(body);
  const event = object(object(b?.item)?.event);
  const readAt = Date.parse(typeof b?.readAt === 'string' ? b.readAt : '');
  if (!event || !Array.isArray(event.markets) || !Number.isFinite(readAt)) return { kind: 'error' };
  for (const raw of event.markets) {
    const m = object(raw);
    const outcomes = Array.isArray(m?.outcomes) ? m.outcomes : [];
    const at = outcomes.map(object).findIndex((x) => x?.id === outcome);
    if (!m || at < 0) continue;
    if (outcomes.length !== 2 || at !== (pick === 'yes' ? 0 : 1)) return { kind: 'error' };
    const o = object(outcomes[at])!;
    const buy = object(o.price)?.buy;
    /* A market whose winner is named is decided, whatever its state says. */
    const decided = outcomes.some((x) => object(x)?.winner === true);
    const status = decided ? 'resolved' : typeof m.status === 'string' ? m.status : 'unknown';
    return { kind: 'read', ask: finite(buy) && buy > 0 && buy < 1 ? buy : null, status, readAt };
  }
  return { kind: 'error' };
}

/**
 * What a quote answer comes to: a quote the run may weigh, short of balance, or no quote — with the route's words, and a
 * short reason the page says in the person's language (`../not-sent.ts`).
 */
export type QuoteAnswer = Readonly<{ kind: 'quote'; quote: LiveQuote }> | Readonly<{ kind: 'short'; words: string | null }> | Readonly<{ kind: 'none'; words: string | null; reason: NotSentReason }>;

/**
 * Why no quote came: the route's refusal by its code — no route for the outcome is the market's, not the price's; AGG's
 * own error on the ticket — the market; no answer at all — busy.
 */
function noQuoteReason(b: Record<string, unknown> | null, t: Record<string, unknown> | null): NotSentReason {
  const code = object(b?.error)?.code;
  if (code === 'QUOTE_UNAVAILABLE' || code === 'VALIDATION_ERROR' || code === 'NOT_FOUND') return 'market';
  if (typeof code === 'string') return reasonOfCode(code);
  if (b?.mode === 'sign-in') return 'session';
  if (b?.mode === 'soon') return 'closed';
  return t ? 'market' : 'busy';
}

/** A live quote the run may weigh: priced, for shares, of the outcome named, not short of balance, with no error of AGG's. */
export function quoteOf(body: unknown): QuoteAnswer {
  const b = object(body);
  const t = object(b?.ticket);
  const words = wordsOf(body) ?? (t && typeof t.error === 'string' && t.error.trim() ? t.error.trim().slice(0, 200) : null);
  const none = (): QuoteAnswer => ({ kind: 'none', words, reason: noQuoteReason(b, t) });
  if (!t || b?.mode !== 'live' || t.side !== 'buy' || typeof t.quoteId !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(t.quoteId)) return none();
  if (t.short === true) return { kind: 'short', words };
  if (t.error || !finite(t.shares) || !finite(t.totalUsd) || typeof t.outcomeId !== 'string') return none();
  const price = finite(t.price) ? t.price : null;
  /* The fees are what the total holds past the shares' own cost: the contracts line where the quote gives it. */
  const details = Array.isArray(t.details) ? t.details.map(object) : [];
  const contracts = details.find((d) => d?.id === 'contracts')?.usd;
  const contractsUsd = finite(contracts) ? contracts : price !== null ? price * t.shares : t.totalUsd;
  const feesUsd = Math.max(0, Math.round((t.totalUsd - contractsUsd) * 1e6) / 1e6);
  return { kind: 'quote', quote: { quoteId: t.quoteId, outcomeId: t.outcomeId, price, totalUsd: t.totalUsd, shares: t.shares, feesUsd } };
}

/** The route's own words on a refusal, cut short; null where it gave none. */
export function wordsOf(body: unknown): string | null {
  const message = object(object(body)?.error)?.message;
  return typeof message === 'string' && message.trim() ? message.trim().slice(0, 200) : null;
}

/**
 * What an answer to an order says, in the three groups of `../not-sent.ts`:
 *
 * - `accepted` — taken (a 2xx carrying `accepted`): how it fills is asked after;
 * - `notSent` — the route marks it as sent nothing (`error.nothingSent`, on a refusal status — a 503 included), with its
 *   reason (`error.reason`; by the code where an older route gives none) and what a bot does next: ask again after a
 *   pause, wait for money, or stop;
 * - `unknown` — everything else: a server error, a gateway, a timeout, a body that cannot be read, a refusal not marked
 *   as sent nothing. The order may be in: asked after, never sent again.
 */
export type OrderAnswer =
  | Readonly<{ kind: 'accepted' }>
  | Readonly<{ kind: 'notSent'; code: string; reason: NotSentReason; next: NotSentNext; words: string | null }>
  | Readonly<{ kind: 'unknown'; words: string | null }>;

export function orderAnswerOf(status: number, body: unknown): OrderAnswer {
  if (status >= 200 && status < 300 && object(object(body)?.accepted)) return { kind: 'accepted' };
  const error = object(object(body)?.error);
  const code = error?.code;
  if (status >= 400 && error?.nothingSent === true && typeof code === 'string') {
    const reason = isNotSentReason(error.reason) ? error.reason : reasonOfCode(code);
    return { kind: 'notSent', code, reason, next: nextAfter(reason), words: wordsOf(body) };
  }
  return { kind: 'unknown', words: wordsOf(body) };
}

/** An order's own words that it filled, whole or in part: its fill event, or its status. */
const FILL_WORDS: ReadonlySet<string> = new Set(['filled', 'partial_fill', 'partially_filled', 'partially_filled_open']);

/**
 * How a fill stands, with what the venues filled where they say it: the shares and the sum — and whether any venue says
 * it filled anything at all (`someFilled`: an order's fill event or status, or a sum or shares above nothing), whatever
 * word the run as a whole ended on.
 */
export function executionOf(body: unknown): LiveExecution | null {
  const e = object(object(body)?.execution);
  if (!e || typeof e.state !== 'string') return null;
  const orders = Array.isArray(e.orders) ? e.orders.map(object) : [];
  const sum = (key: string) => {
    const said = orders.map((o) => o?.[key]).filter(finite);
    return said.length > 0 ? Math.round(said.reduce((s, v) => s + v, 0) * 1e6) / 1e6 : null;
  };
  const shares = sum('actualShares');
  const filledUsd = sum('filledUsd');
  const worded = orders.some((o) => FILL_WORDS.has(String(o?.event)) || FILL_WORDS.has(String(o?.status)));
  const partial = orders.some((o) => o?.event === 'partial_fill' || o?.status === 'partial_fill' || o?.status === 'partially_filled' || o?.status === 'partially_filled_open');
  return { terminal: e.terminal === true, state: e.state, error: typeof e.error === 'string' ? e.error.slice(0, 200) : null, shares, filledUsd, someFilled: worded || (shares ?? 0) > 0 || (filledUsd ?? 0) > 0, partial };
}

/** How long a call to the routes may take before it is given up: an answer that never comes is no answer. */
export const LIVE_FETCH_MS = 10_000;

/**
 * A call to RXN's routes that gives up after `ms`: the request is aborted and the call fails, as a lost answer does —
 * the run then treats it as it treats any answer it could not read. The body is read within the same time. `fetchFn` —
 * the browser's `fetch` unless a test gives its own.
 */
export async function timedCall(url: string, init: RequestInit = {}, ms: number = LIVE_FETCH_MS, fetchFn: typeof fetch = (input, options) => fetch(input, options)): Promise<Readonly<{ status: number; body: unknown; date: string | null; age: string | null; at: number }>> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      stop.abort();
      reject(new Error('timeout'));
    }, ms);
  });
  const read = (async () => {
    const res = await fetchFn(url, { ...init, signal: stop.signal });
    const body: unknown = await res.json().catch(() => null);
    return { status: res.status, body, date: res.headers.get('date'), age: res.headers.get('age'), at: Date.now() };
  })();
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}
