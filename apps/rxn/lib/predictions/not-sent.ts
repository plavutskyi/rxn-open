/**
 * What can come of a buy on AGG's managed balance, in three groups and nothing else:
 *
 * - **sent** — AGG took the order (or says it took it already): how it fills is asked after by the quote's id;
 * - **not sent** — refused before anything reached a venue: nothing was taken, the money is free again, and the
 *   refusal carries a short reason (`NotSentReason`) the page says in the person's own language;
 * - **unknown** — no clear answer (a server error, a gateway, a timeout, a conflict, a body that cannot be read): the
 *   order may be in, so it is never bought again — it is asked after until AGG says how it ended.
 *
 * The route words its own refusals and AGG's with these reasons (`error.reason`, beside `error.nothingSent`); the ticket
 * and the bot read them back (`bots/wire.ts`). Pure, relative imports only: `node --test` imports it directly.
 */

/** Why nothing was sent, as the page says it — never the venue's or the server's own words. */
export const NOT_SENT_REASONS = ['price', 'busy', 'market', 'unfit', 'balance', 'session', 'limit', 'closed', 'refused'] as const;
export type NotSentReason = (typeof NOT_SENT_REASONS)[number];

const REASONS: ReadonlySet<string> = new Set(NOT_SENT_REASONS);
export const isNotSentReason = (v: unknown): v is NotSentReason => typeof v === 'string' && REASONS.has(v);

/**
 * What a bot does after a refusal that sent nothing: ask again after a pause (the price ran on, the route was busy, the
 * market would not take it this moment), wait for money (the balance is short), or stop and say why — among them a
 * market that will not take a buy like this here at all (`unfit`: below its least order, or a venue not open to it),
 * which no new quote of the same sum mends.
 */
export type NotSentNext = 'again' | 'short' | 'stop';

export function nextAfter(reason: NotSentReason): NotSentNext {
  if (reason === 'price' || reason === 'busy' || reason === 'market') return 'again';
  if (reason === 'balance') return 'short';
  return 'stop';
}

/**
 * The reason of a refusal by RXN's own failure code, for an answer that does not carry one (an older route): the price or
 * quote gone; the route or AGG busy; the session; the cap on one order; trading closed; anything else — refused.
 */
export function reasonOfCode(code: unknown): NotSentReason {
  switch (code) {
    case 'QUOTE_EXPIRED':
    case 'QUOTE_UNAVAILABLE':
    case 'NOT_FOUND':
      return 'price';
    case 'RATE_LIMITED':
    case 'PROVIDER_UNAVAILABLE':
    case 'UNAVAILABLE':
      return 'busy';
    case 'UNAUTHORIZED':
    case 'SESSION_EXPIRED':
    case 'WALLET_MISMATCH':
    case 'SIGNATURE_INVALID':
    case 'NOT_LINKED':
      return 'session';
    case 'ORDER_REFUSED':
      return 'limit';
    case 'FUNDING_OFF':
    case 'FORBIDDEN':
    case 'LINK_UNAVAILABLE':
      return 'closed';
    default:
      return 'refused';
  }
}

/** RXN's failure code a refusal of AGG's travels under, by its reason. */
export const CODE_OF_REASON: Readonly<Record<NotSentReason, 'QUOTE_EXPIRED' | 'RATE_LIMITED' | 'QUOTE_UNAVAILABLE' | 'ORDER_REFUSED' | 'SESSION_EXPIRED' | 'FORBIDDEN'>> = {
  price: 'QUOTE_EXPIRED',
  busy: 'RATE_LIMITED',
  market: 'QUOTE_UNAVAILABLE',
  unfit: 'QUOTE_UNAVAILABLE',
  balance: 'ORDER_REFUSED',
  session: 'SESSION_EXPIRED',
  limit: 'ORDER_REFUSED',
  closed: 'FORBIDDEN',
  refused: 'ORDER_REFUSED',
};

/** RXN's own words for each reason, in the route's answer; the page words the reason itself. */
export const WORDS_OF_REASON: Readonly<Record<NotSentReason, string>> = {
  price: 'The price moved on before the order went. Nothing was sent; quote again.',
  busy: 'Prediction trading did not take orders this moment. Nothing was sent; try again shortly.',
  market: 'The market does not take this order right now. Nothing was sent.',
  unfit: 'This market does not take an order like this here. Nothing was sent.',
  balance: 'Your Predictions balance is short for this order. Nothing was sent.',
  session: 'Your predictions session ended. Nothing was sent; sign with your wallet again.',
  limit: 'This order is above what one order may spend here. Nothing was sent.',
  closed: 'Buying is closed for this account here. Nothing was sent.',
  refused: 'The order was refused. Nothing was sent.',
};

/** AGG's own codes on a fill it refused, each with the reason it is said under. */
const AGG_CODES: Readonly<Record<string, NotSentReason>> = {
  quote_not_found: 'price',
  quote_expired: 'price',
  quote_stale_price: 'price',
  quote_stale_status: 'price',
  quote_cancelled: 'price',
  quote_insufficient_balance: 'balance',
  quote_unfillable: 'market',
  quote_min_order_size: 'unfit',
  quote_market_inactive: 'market',
  venue_not_executable: 'unfit',
  quote_user_mismatch: 'session',
  quote_app_blocked: 'closed',
  paper_mode_unsupported: 'closed',
  outcome_ambiguous: 'refused',
};

export type AggFillAnswer = Readonly<{ group: 'sent' }> | Readonly<{ group: 'notSent'; reason: NotSentReason }> | Readonly<{ group: 'unknown' }>;

/**
 * What AGG's answer to a managed fill it did not accept says, by its HTTP status and its own code (`AggApiError`):
 *
 * - `quote_already_executed` — the quote was filled already: sent, and asked after;
 * - a timeout (408) or a conflict (409) says nothing about whether it ran, nor does any 5xx or no status at all: unknown;
 * - 401 — the session (the route refreshes it once before this is read); 403 — closed for this account; 404 — AGG does
 *   not know the quote; 429 — busy; any other 4xx — refused, by AGG's code where it names one: not sent.
 */
export function aggFillAnswer(status: number | null, code: unknown): AggFillAnswer {
  if (code === 'quote_already_executed') return { group: 'sent' };
  if (status === null || status < 400 || status >= 500 || status === 408 || status === 409) return { group: 'unknown' };
  if (status === 401) return { group: 'notSent', reason: 'session' };
  if (status === 403) return { group: 'notSent', reason: 'closed' };
  if (status === 404) return { group: 'notSent', reason: 'price' };
  if (status === 429) return { group: 'notSent', reason: 'busy' };
  const known = typeof code === 'string' ? AGG_CODES[code] : undefined;
  if (known) return { group: 'notSent', reason: known };
  /* AGG's self-custody refusals: a managed fill is never one of those, so it is simply refused. */
  return { group: 'notSent', reason: 'refused' };
}
