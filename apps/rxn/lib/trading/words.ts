/**
 * What the page says after a step or an order — a few plain words, Hyperliquid's own detail only where it explains a
 * refusal the page has no words for.
 *
 * The words are the terminal's dictionary (`i18n/messages/<lang>/trade.ts`), said through `say`: the page's own
 * language once a component of the terminal has drawn (`speakTrade`, `components/trading/hooks.ts` `useTradeT`), English
 * before that and in the tests. A component may hand its own `t` instead.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { orderRefusal } from '../../engine/market.ts';
import { isDayLimitProblem } from '../../engine/day-limit.ts';
import { gateWords, isGateProblem } from '../order-gate.ts';
import type { LegOutcome } from '../../engine/intent.ts';
import trade from '../../i18n/messages/en/trade.ts';
import limit from '../../i18n/messages/en/limit.ts';
import venueRules from '../../i18n/messages/en/venueRules.ts';
import { noteWords } from '../venue-rules/words.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import type { Refusal } from './approvals.ts';
import type { ToolOutcome } from './tools/types.ts';
import { BOOK_CLOSE_BAND_BPS, bookCloseSplit, type BookClose } from '../../engine/book-close.ts';

/** The terminal's `t`: a key of `trade`, values in. */
export type TradeT = T<'trade'>;
export type TradeKey = Parameters<TradeT>[0];

const ENGLISH: TradeT = translator('en', { trade } as unknown as Messages, 'trade');
let spoken: TradeT = ENGLISH;

/** The page's language for every line the trading code says from now on (the browser only: one page, one language). */
export function speakTrade(t: TradeT): void {
  spoken = t;
}

/** The terminal's words in the page's language. */
export const say: TradeT = (key, values) => spoken(key, values);

/** The day limit's words (`i18n/messages/<lang>/limit.ts`), said as the terminal's are: the page's language once drawn. */
export type LimitT = T<'limit'>;
const LIMIT_ENGLISH: LimitT = translator('en', { limit } as unknown as Messages, 'limit');
let limitSpoken: LimitT = LIMIT_ENGLISH;

export function speakLimit(t: LimitT): void {
  limitSpoken = t;
}

/** Hyperliquid's own rules on an order (`venueRules`), said as the terminal's words are: the page's language once drawn. */
export type RulesT = T<'venueRules'>;
const RULES_ENGLISH: RulesT = translator('en', { venueRules } as unknown as Messages, 'venueRules');
let rulesSpoken: RulesT = RULES_ENGLISH;

export function speakRules(t: RulesT): void {
  rulesSpoken = t;
}

/**
 * An outcome's line with what Hyperliquid's own rules did to the order: refused by them — their sentence alone;
 * sent carrying reduce-only — the line, then how it went and why the rest does not open; an action that went without one
 * of its orders — the line, then which did not go and why. No rules on it — the line as it is.
 */
export function withRulesWords(outcome: Pick<ToolOutcome, 'state' | 'problems' | 'rules'>, line: string, t: RulesT = rulesSpoken): string {
  const notes = outcome.rules ?? [];
  if (notes.length === 0) return line;
  if (outcome.state === 'refused' && outcome.problems[0] === 'VENUE_RULE') return noteWords(notes[0]!, t);
  const said = [...new Set(notes.filter((n) => n.send === 'reduceOnly' || n.leg !== undefined).map((n) => noteWords(n, t)))];
  return said.length === 0 ? line : `${line} ${said.join(' ')}`;
}

/** The sentences of the orders Hyperliquid's own rules left out of an action that went without them; null — none. */
export function leftOutWords(outcome: Pick<ToolOutcome, 'rules'>, t: RulesT = rulesSpoken): string | null {
  const said = [...new Set((outcome.rules ?? []).filter((n) => n.send === 'refuse' && n.leg !== undefined).map((n) => noteWords(n, t)))];
  return said.length === 0 ? null : said.join(' ');
}

export function refusalWords(reason: Refusal, detail?: string, t: TradeT = say): string {
  switch (reason) {
    case 'DECLINED':
      return t('refusal.declined');
    case 'ACCOUNT':
      return t('refusal.account');
    case 'CONTRACT_SIGNER':
      return t('refusal.contractSigner');
    case 'VAULT':
      return t('refusal.vault');
    case 'SILENT':
      return t('refusal.silent');
    case 'REFUSED':
      if (detail && /pending agent removal/i.test(detail)) return t('refusal.pendingRemoval');
      return detail ? t('refusal.refusedWith', { detail }) : t('refusal.refused');
    default:
      return t('refusal.noAnswer');
  }
}

/** Codes that say what another code says: one line each in the dictionary. */
const SAME: Readonly<Record<string, string>> = {
  MINIMUM: 'BELOW_MINIMUM',
  MARGIN: 'NOT_ENOUGH',
  PAST_LIQUIDATION: 'SL_PAST_LIQUIDATION',
  VENUE: 'NO_MARKET',
};

/** Every code a quote, the engine's preflight or a tool stops on, in a line the person can act on. */
export function problemWords(code: string, t: TradeT = say): string {
  /* The account's day limit: its own words, whoever stopped on it. */
  if (isDayLimitProblem(code)) return limitSpoken(`refused.${code}`);
  /* A page's own limits (the pro desk's): worded by the page that set them. */
  if (isGateProblem(code)) return gateWords(code) ?? t('problem.fallback');
  const own = SAME[code] ?? code;
  return Object.hasOwn(trade.problem, own) ? t(`problem.${own}` as TradeKey) : t('problem.fallback');
}

/** An outcome trade's own refusals (HIP-4): shares are paid for in full from the spot balance, and sold only when held. */
export function outcomeProblemWords(code: string, t: TradeT = say): string {
  const own = SAME[code] ?? code;
  return Object.hasOwn(trade.outcomeProblem, own) ? t(`outcomeProblem.${own}` as TradeKey) : problemWords(code, t);
}

/** A share's price in cents, as the outcome's words say it: «58.5¢». */
const centsOf = (price: number) => {
  const c = Math.round(price * 1000) / 10;
  return `${Number.isInteger(c) ? String(c) : c.toFixed(1)}¢`;
};

/**
 * An outcome trade in one line (HIP-4): «Bought 84 Yes at 58.5¢», «Sold 30 No at 41.5¢», «Order placed.» —
 * or why not, in the outcome's own words first.
 */
export function outcomeTradeWords(outcome: ToolOutcome, action: 'buy' | 'sell', label: string, t: TradeT = say): string {
  if (outcome.state === 'refused') return outcomeProblemWords(outcome.problems[0] ?? '', t);
  if (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok)) return t('outcome.silent');
  if (outcome.state === 'expired') return t('outcome.expired');
  const first = outcome.legs[0];
  if (!outcome.ok) {
    const error = outcome.legs.find((leg): leg is Extract<LegOutcome, { kind: 'error' }> => leg.kind === 'error');
    const detail = error?.detail ?? outcome.detail;
    if (detail && /insufficient spot balance/i.test(detail)) return outcomeProblemWords(action === 'buy' ? 'NOT_ENOUGH' : 'NO_SHARES', t);
    if (detail && /minimum value/i.test(detail)) return outcomeProblemWords('BELOW_MINIMUM', t);
    return detail ? venueWords(detail, t) : t('refusal.refused');
  }
  if (first?.kind === 'filled') {
    const values = { action, size: String(first.size), label };
    return first.averagePrice > 0 ? t('outcome.tradedAt', { ...values, price: centsOf(first.averagePrice) }) : t('outcome.traded', values);
  }
  if (first?.kind === 'resting') return t('outcome.placed');
  return t('outcome.sent');
}

/** Hyperliquid's refusal in the page's words where it has some; its own words otherwise. */
function venueWords(detail: string, t: TradeT): string {
  switch (orderRefusal(detail)) {
    case 'MINIMUM':
      return problemWords('BELOW_MINIMUM', t);
    case 'MARGIN':
      return problemWords('NOT_ENOUGH', t);
    case 'PRICE_MOVED':
      return t('outcome.priceMoved');
    case 'LEVERAGE':
      return problemWords('LEVERAGE', t);
    case 'NOT_ALLOWED':
      return t('outcome.keyRefused');
    case 'BUILDER':
      return t('outcome.feeRefused');
    default:
      return /post only|would have immediately matched/i.test(detail) ? t('outcome.postOnlyFilled') : t('refusal.refusedWith', { detail });
  }
}

/** Nothing reached Hyperliquid: a read or the signature failed on this side. */
export function notSentWords(t: TradeT = say): string {
  return problemWords('NOT_SENT', t);
}

/** A filled leg in a line: size, coin and price. */
function filledWords(leg: Extract<LegOutcome, { kind: 'filled' }>, coin: string, price: (value: number) => string, closing: boolean, t: TradeT): string {
  const values = { size: String(leg.size), coin: coinWord(coin) };
  if (Number.isFinite(leg.averagePrice) && leg.averagePrice > 0) return t(closing ? 'outcome.closedAt' : 'outcome.filledAt', { ...values, price: price(leg.averagePrice) });
  return t(closing ? 'outcome.closed' : 'outcome.filled', values);
}

export type ToolAct = 'order' | 'close' | 'cancel' | 'modify' | 'tpsl' | 'twap' | 'twapCancel' | 'leverage' | 'guardOn' | 'guardOff' | 'margin' | 'scale' | 'trailing' | 'ladder' | 'breakeven' | 'cancelMarket';

/** A coin as a person reads it in a line: its symbol — a HIP-3 market without its dex («JPY» of «xyz:JPY»). */
export function coinWord(coin: string): string {
  const at = coin.indexOf(':');
  return at > 0 ? coin.slice(at + 1) : coin;
}

/** A market in a list of several: its symbol, and a HIP-3 market's dex beside it («TSLA (xyz)») — two dexes may list one symbol. */
export function marketWord(coin: string): string {
  const at = coin.indexOf(':');
  return at > 0 ? `${coin.slice(at + 1)} (${coin.slice(0, at)})` : coin;
}

/**
 * Closes sent on the book after a refusal at the market, in one sentence each: what closed at once, what waits
 * on the book, and what stays open (`bookCloseSplit`) — or why nothing was left there: a book further than the band from
 * the mark. A fallback left before that came off first is said too, and its size when it was larger than the close asked
 * now and stayed so (`asked`); a close another tab or window already left there, beside which none went (`waiting`); the
 * orders not read again right before it went (`unchecked`).
 */
export function bookWords(closes: readonly BookClose[], coin: string, price: (value: number) => string = String, t: TradeT = say): string {
  return closes
    .map((b) => {
      const values = { coin: coinWord(b.coin || coin) };
      const { now, left } = bookCloseSplit(b);
      const kept = b.asked !== undefined ? ` ${t('outcome.onBookKept', { ...values, size: b.size, asked: b.asked })}` : '';
      const unchecked = b.unchecked ? ` ${t('outcome.onBookUnchecked', values)}` : '';
      const replaced = ((b.replaced ?? 0) > 0 ? ` ${t('outcome.onBookReplaced')}` : '') + kept + unchecked;
      if (b.state === 'waiting') return t('outcome.onBookWaiting', values);
      if (b.state === 'filled' && b.price !== null) return t('outcome.onBookFilled', { ...values, size: String(b.filled), price: price(Number(b.price)) }) + replaced;
      if (b.state === 'resting' && b.price !== null && now > 0) return t('outcome.onBookPartial', { ...values, price: price(Number(b.price)), now: String(now), left: String(left) }) + replaced;
      if (b.state === 'resting' && b.price !== null) return t('outcome.onBook', { ...values, price: price(Number(b.price)), left: String(left) }) + replaced;
      if (b.state === 'band' && b.price !== null && typeof b.mark === 'number') return t('outcome.onBookBand', { ...values, price: price(Number(b.price)), mark: price(b.mark), band: String(BOOK_CLOSE_BAND_BPS / 100) });
      return t('outcome.onBookFailed', values);
    })
    .join(' ');
}

/** A tool's outcome in one line: what it became, or why not. */
export function outcomeWords(outcome: ToolOutcome, act: ToolAct, coin: string, price: (value: number) => string = String, t: TradeT = say): string {
  if (outcome.state === 'refused') return problemWords(outcome.problems[0] ?? '', t);
  if (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok)) return t('outcome.silent');
  if (outcome.state === 'expired') return t('outcome.expired');
  const errors = outcome.legs.filter((leg): leg is Extract<LegOutcome, { kind: 'error' }> => leg.kind === 'error');
  /* TP and SL went in one action: each part is said — an exit not set never reads as set. */
  const left = outcome.problems.includes('OLD_EXIT_LEFT');
  if (outcome.problems.includes('NEW_EXIT_UNSEEN')) return t('outcome.exitUnseen', { left: left ? 'yes' : 'no' });
  if (left) return errors.length > 0 ? t('outcome.exitPartOldLeft', { detail: errors[0]!.detail }) : t('outcome.exitOldLeft');
  if ((act === 'tpsl' || act === 'ladder' || act === 'breakeven') && outcome.state === 'confirmed' && errors.length > 0 && errors.length < outcome.legs.length) return t('outcome.exitPart', { detail: errors[0]!.detail });
  /* A scale is many orders: the ones that rest are said, and the first refusal. */
  if (act === 'scale' && outcome.state === 'confirmed' && errors.length > 0 && errors.length < outcome.legs.length) return t('outcome.scalePart', { placed: String(outcome.legs.length - errors.length), total: String(outcome.legs.length), why: venueWords(errors[0]!.detail, t) });
  /* A close Hyperliquid refused at the market for its oracle, sent again on the book: what it did, and what is open. */
  if (outcome.onBook && outcome.onBook.length > 0) return bookWords(outcome.onBook, coin, price, t);
  const head = outcome.legs[0];
  /* The order went, a TP or SL of it did not: said as it is — the position stands without that protection. */
  if (!outcome.ok && outcome.state === 'confirmed' && head && (head.kind === 'filled' || head.kind === 'resting') && errors.length > 0) {
    const went = head.kind === 'filled' ? filledWords(head, coin, price, act === 'close', t) : t('outcome.placedClause');
    return t('outcome.exitsRefused', { went, detail: errors[0]!.detail });
  }
  if (!outcome.ok) {
    const detail = errors[0]?.detail ?? outcome.detail;
    return detail ? venueWords(detail, t) : t('refusal.refused');
  }
  const first = outcome.legs[0];
  switch (act) {
    case 'cancel':
      return t('outcome.cancelled');
    case 'modify':
      return t('outcome.moved');
    case 'tpsl':
      return t('outcome.tpsl');
    case 'twap':
      return t('outcome.twap');
    case 'twapCancel':
      return t('outcome.twapStopped');
    case 'leverage':
      return t('outcome.leverage');
    case 'guardOn':
      return t('outcome.guardOn', { coin });
    case 'guardOff':
      return t('outcome.guardOff', { coin });
    case 'margin':
      return t('outcome.margin');
    case 'scale':
      return t('outcome.scale', { count: outcome.legs.length });
    case 'trailing':
      return t('outcome.trailing');
    case 'ladder':
      return t('outcome.ladder');
    case 'breakeven':
      return t('outcome.breakeven');
    case 'cancelMarket':
      return t('outcome.cancelledMarket');
    case 'close':
      return first?.kind === 'filled' ? filledWords(first, coin, price, true, t) : t('outcome.closeNotFilled');
    default:
      if (first?.kind === 'filled') return filledWords(first, coin, price, false, t);
      if (first?.kind === 'resting') return t('outcome.placed');
      if (first?.kind === 'waiting') return t('outcome.stopPlaced');
      return t('outcome.sent');
  }
}
