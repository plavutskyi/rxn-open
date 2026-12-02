/**
 * What a PnL card says, from one trade of the person's own fills: the market, the side, the leverage, the result in
 * percent, about how far the price moved and about how long it was held. Dollars and the exact entry and exit come only
 * when the person turns them on: the venue's trades are public with their addresses, so two exact prices of one day — or a
 * size worked out from dollars — lead a reader to the person's trade and their whole account. So every number is rounded
 * to what a result needs and no finer: a precise percent and a held-time to the minute are a fingerprint too. A practice
 * trade says so on its face. The words of the post that goes with it, and the link with its `ref` mark.
 *
 * The result is after the trade's fees where every fill of the trade was read; funding is not a fill and is not in it,
 * and the card says so. The percent is on the most margin the trade's leverage put up (ROE) where the leverage is known,
 * else on its size — and the card says which. Nothing on the card is guessed: what the fills do not hold, the card does not say.
 *
 * Pure; tested by `card.test.mjs`. Relative imports only: `node --test` imports this module directly.
 */

import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import share from '../../i18n/messages/en/share.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import type { ShareTrade } from './trades.ts';

/**
 * The card's words in a language: the share dictionary's `t` and the language itself (for the day). Without one
 * the card speaks English, the dictionary's source — as the tests, X's preview and every caller with no page read it.
 */
export type CardLang = Readonly<{ t: T<'share'>; locale: Locale }>;
/** English: only the share namespace is read, so the card's module carries no other page's words. */
export const ENGLISH: CardLang = { t: translator('en', { share } as unknown as Messages, 'share'), locale: 'en' };

export const SITE_WORD = 'rxn.gg';
export const SITE_URL = 'https://rxn.gg';
export const TAGLINE = ENGLISH.t('card.tagline');
export const PRACTICE_SIGN = ENGLISH.t('card.practice');
/** X takes a picture up to 5 MB: a PNG past this goes as a JPEG of the highest quality instead. */
export const IMAGE_MOST_BYTES = 4.5 * 1024 * 1024;

/**
 * The `ref` mark of a link from a card: where a visit came from, so the week's report can count the cards'
 * visits. It names the card, never the person.
 */
export const SHARE_REF = { live: 'pnl', practice: 'practice' } as const;

/** One trade as the card shows it. */
export type ShareView = Readonly<{
  coin: string;
  side: 'long' | 'short';
  state: 'closed' | 'open';
  /** The leverage the trade was held at; null when the record does not say. */
  leverage: number | null;
  entry: number;
  /** The exit's average price, or the mark while open. */
  exit: number;
  /** Dollars: realised (and, while open, at the mark). */
  pnl: number;
  /** Every fee of the trade's fills is in `pnl`. */
  afterFees: boolean;
  /** `pnl` over the margin (`basis: 'margin'`) or over the most it held (`'size'`). */
  pct: number;
  basis: 'margin' | 'size';
  /** The first fill's time; null when the fills read do not reach back to it (an open position opened long ago). */
  openedAt: number | null;
  /** When it closed, or when the mark was read. */
  at: number;
  practice: boolean;
  liquidated: boolean;
}>;

/** A closed trade's card: what its fills say, at the leverage noted for it (or the one its fills name), on the margin it held. */
export function closedView(trade: ShareTrade, { leverage = null, margin: added = null, practice = false }: { leverage?: number | null; margin?: number | null; practice?: boolean } = {}): ShareView | null {
  if (trade.open || trade.exit === null || !(trade.openedValue > 0)) return null;
  const lev = leverage ?? trade.leverage;
  const pnl = trade.realised - trade.fees;
  const margin = lev ? Math.max(trade.peakValue / lev, added ?? 0) : trade.peakValue;
  return {
    coin: trade.coin,
    side: trade.side,
    state: 'closed',
    leverage: lev,
    entry: trade.entry,
    exit: trade.exit,
    pnl,
    afterFees: true,
    pct: (pnl / margin) * 100,
    basis: lev ? 'margin' : 'size',
    openedAt: trade.openedAt,
    at: trade.lastAt,
    practice,
    liquidated: trade.liquidated,
  };
}

/** An open position as the venue (or the practice book) holds it now. */
export type HeldNow = Readonly<{
  coin: string;
  /** Signed. */
  size: number;
  entry: number;
  leverage: number | null;
  /** The margin the book holds for it, where it says (more than the leverage asks, once margin was added to it). */
  margin?: number | null;
  mark: number;
  /** ms: when the mark was read. */
  at: number;
  /** P/L at the mark as the book counts it; when absent, (mark − entry) × size. */
  unrealised?: number;
}>;

/**
 * An open position's card. With its trade rebuilt from fills (`openTradeOf`), what it already realised and every fee
 * paid are in the result; without, the result is the position at the mark alone, and the card says it is before fees.
 */
export function openView(held: HeldNow, trade: ShareTrade | null, { practice = false }: { practice?: boolean } = {}): ShareView | null {
  if (held.size === 0 || !(held.entry > 0) || !(held.mark > 0)) return null;
  const side = held.size > 0 ? 'long' : 'short';
  const unrealised = held.unrealised ?? (held.mark - held.entry) * held.size;
  const whole = trade && trade.open && trade.coin === held.coin && trade.side === side ? trade : null;
  const pnl = whole ? whole.realised + unrealised - whole.fees : unrealised;
  const opened = whole ? whole.peakValue : held.entry * Math.abs(held.size);
  const lev = held.leverage && held.leverage > 0 ? held.leverage : null;
  const margin = lev ? Math.max(opened / lev, held.margin ?? 0) : opened;
  return {
    coin: held.coin,
    side,
    state: 'open',
    leverage: lev,
    entry: held.entry,
    exit: held.mark,
    pnl,
    afterFees: whole !== null,
    pct: (pnl / margin) * 100,
    basis: lev ? 'margin' : 'size',
    openedAt: whole ? whole.openedAt : null,
    at: held.at,
    practice,
    liquidated: false,
  };
}

/* -------------------------------------------------------------- words -- */

const MINUS = '−';

/** The market's symbol: a HIP-3 market without its dex («xyz:TSLA» → «TSLA»). */
export function symbolOf(coin: string): string {
  const at = coin.indexOf(':');
  return at > 0 ? coin.slice(at + 1) : coin;
}

/** A HIP-3 market's dex («xyz»), or null for Hyperliquid's own. */
export function dexOf(coin: string): string | null {
  const at = coin.indexOf(':');
  return at > 0 ? coin.slice(0, at) : null;
}

/** «−0.34%», «+24.4%», «+197%»: two decimals under ten, one under a hundred, none above — no finer than a result needs. */
export function pctWord(pct: number, minus = MINUS): string {
  const abs = Math.abs(pct);
  const digits = abs < 10 ? 2 : abs < 100 ? 1 : 0;
  const text = abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const zero = Number(text.replace(/,/g, '')) === 0;
  return `${zero ? '' : pct < 0 ? minus : '+'}${text}%`;
}

/** «+8.3%», «−0.04%»: how far a price went, two figures and never finer than 0.01 %, which would say the prices' difference. */
export function moveWord(pct: number, minus = MINUS): string {
  const abs = Math.abs(pct);
  const rounded = abs < 0.1 ? Math.round(abs * 100) / 100 : Number(abs.toPrecision(2));
  if (rounded === 0) return '0%';
  return `${pct < 0 ? minus : '+'}${rounded.toLocaleString('en-US', { maximumFractionDigits: 6 })}%`;
}

/** «+$124.03», «−$0.0049», «+$12,403»: cents from a dollar, four places under it, none from ten thousand. */
export function usdWord(value: number, minus = MINUS): string {
  const abs = Math.abs(value);
  const digits = abs >= 10_000 ? 0 : abs >= 1 ? 2 : 4;
  let text = abs.toLocaleString('en-US', { minimumFractionDigits: digits === 4 ? 2 : digits, maximumFractionDigits: digits });
  if (Number(text.replace(/,/g, '')) === 0) text = '0.00';
  const zero = text === '0.00';
  return `${zero ? '' : value < 0 ? minus : '+'}$${text}`;
}

/** A price with the venue's decimals when the market is known, else five significant figures. */
export function priceWord(px: number, szDecimals: number | null): string {
  if (szDecimals !== null) {
    const limit = Math.max(0, 6 - szDecimals);
    const whole = px > 0 ? Math.floor(Math.log10(px)) + 1 : 1;
    const d = Math.min(limit, Math.max(0, 5 - whole) + 1);
    return px.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  return px.toLocaleString('en-US', { maximumSignificantDigits: 5 });
}

/**
 * How long, as a reader sees it unless the person showed the prices: «<1h», «5h», «5d». A time to the minute with the result
 * would pick the person's trade out of the venue's public trades.
 */
export function roughHeld(ms: number): string {
  const h = Math.floor(Math.max(0, ms) / 3_600_000);
  if (h < 1) return '<1h';
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

/** «<1m», «2m», «3h 05m», «2d 4h»: how long, once the person has shown the exact prices anyway. */
export function heldWord(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) return '<1m';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, '0')}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** «1 Nov 2026» (UTC): the day, never the time — see `roughHeld`. Another language writes the day its own way. */
export function dayWord(ms: number, { locale }: Pick<CardLang, 'locale'> = ENGLISH): string {
  const d = new Date(ms);
  if (locale !== 'en') return new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export type CardTone = 'up' | 'down' | 'flat';

/** Everything the card writes, in its own words. */
export type CardWords = Readonly<{
  practice: string | null;
  /** «LONG», «SHORT». */
  side: string;
  sideTone: 'long' | 'short';
  /** «2×», or null. */
  leverage: string | null;
  /** «CLOSED», «OPEN», «LIQUIDATED». */
  state: string;
  symbol: string;
  dex: string | null;
  figure: string;
  tone: CardTone;
  /** «Return · after fees» — the plain word for the return on margin, «Return on size» without leverage. */
  caption: string;
  /** Dollars, only when the person asked for them. */
  money: string | null;
  stats: readonly Readonly<{ label: string; value: string }>[];
  source: string;
  tagline: string;
  site: string;
  /** The tags on the card's chart: «ENTRY», «MARK», «EXIT», «THE TRADE». */
  tags: Readonly<{ entry: string; mark: string; exit: string; trade: string }>;
  /** «PRACTICE» across a practice card. */
  stamp: string;
}>;

/** The caption under the figure: «Practice · Return · at the mark, after fees». */
export function captionWords(f: Readonly<{ practice: boolean; basis: 'margin' | 'size'; open: boolean; afterFees: boolean }>, { t }: Pick<CardLang, 't'> = ENGLISH): string {
  return t('card.caption', { practice: f.practice ? 'yes' : 'no', basis: f.basis, open: f.open ? 'yes' : 'no', fees: f.afterFees ? 'after' : 'before' });
}

export function cardWords(view: ShareView, { usd = false, prices = false, szDecimals = null }: { usd?: boolean; prices?: boolean; szDecimals?: number | null } = {}, lang: CardLang = ENGLISH): CardWords {
  const { t } = lang;
  const tone: CardTone = Number(pctWord(view.pct).replace(/[^\d.]/g, '')) === 0 ? 'flat' : view.pct > 0 ? 'up' : 'down';
  const open = view.state === 'open';
  const stats = [
    ...(prices
      ? [
          { label: t('card.entry'), value: priceWord(view.entry, szDecimals) },
          { label: open ? t('card.mark') : t('card.exit'), value: priceWord(view.exit, szDecimals) },
        ]
      : [{ label: t('card.move'), value: moveWord(((view.exit - view.entry) / view.entry) * 100) }]),
    // How long — only when the first fill was read; never a guess.
    ...(view.openedAt !== null ? [{ label: open ? t('card.openFor') : t('card.held'), value: (prices ? heldWord : roughHeld)(view.at - view.openedAt) }] : []),
  ];
  const source = t('card.source', { kind: view.practice ? 'practice' : open ? 'open' : 'fills', day: dayWord(view.at, lang) });
  return {
    practice: view.practice ? t('card.practice') : null,
    side: t('card.side', { side: view.side }),
    sideTone: view.side,
    leverage: view.leverage ? `${trimNumber(view.leverage)}×` : null,
    state: t('card.state', { state: open ? 'open' : view.liquidated ? 'liquidated' : 'closed' }),
    symbol: symbolOf(view.coin),
    dex: dexOf(view.coin),
    figure: pctWord(view.pct),
    tone,
    caption: captionWords({ practice: view.practice, basis: view.basis, open, afterFees: view.afterFees }, lang),
    money: usd ? usdWord(view.pnl) : null,
    stats,
    source,
    tagline: t('card.tagline'),
    site: SITE_WORD,
    tags: { entry: t('card.tagEntry'), mark: t('card.tagMark'), exit: t('card.tagExit'), trade: t('card.tagTrade') },
    stamp: t('card.stamp'),
  };
}

const trimNumber = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/* --------------------------------------------------------------- post -- */

/** The link of a card: rxn.gg with the card's `ref` mark. */
export function shareLink(practice: boolean): string {
  return `${SITE_URL}/?ref=${practice ? SHARE_REF.practice : SHARE_REF.live}`;
}

/**
 * The post's words: English, the market as a $ticker, no leverage, no hashtag, no promise — what the trade did, what the
 * percent is of and what it left out, and a practice trade named as one. Dollars only when the card shows them.
 */
export function postText(view: ShareView, { usd = false }: { usd?: boolean } = {}, { t }: Pick<CardLang, 't'> = ENGLISH): string {
  const ticker = `$${symbolOf(view.coin).replace(/[^A-Za-z0-9]/g, '')}`;
  const result = t('post.result', { pct: pctWord(view.pct, '-'), basis: view.basis, money: usd ? 'yes' : 'no', usd: usd ? usdWord(view.pnl, '-') : '' });
  const values = { ticker, side: view.side, result, fees: view.afterFees ? 'after' : 'before' };
  const line = view.state === 'open' ? t('post.open', values) : view.liquidated ? t('post.liquidated', values) : t('post.closed', values);
  return `${view.practice ? `${t('post.practice')} ` : ''}${line}\n\n${t('card.tagline')}`;
}

/** X's own post window with the words and the link filled in: the person posts it, from their own account. */
export function intentUrl(text: string, link: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`;
}

/** The file a card is saved as: «rxn-btc-long-20261101-4x5.png» — the day, never the time, as on the card. */
export function fileName(view: ShareView, format: string, ext: 'png' | 'jpg' = 'png'): string {
  const d = new Date(view.at);
  const stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const market = view.coin.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `rxn-${view.practice ? 'practice-' : ''}${market}-${view.side}-${stamp}-${format}.${ext}`;
}

/* ------------------------------------------------------------- checks -- */

/**
 * Words that never go in a card's post or on its face (as `apps/rxn-cards` keeps them):
 * promises of money, «degen», points and airdrops — and no multiplier in the post: the leverage stays on the card.
 */
export const BANNED: readonly RegExp[] = [
  /guarantee/i,
  /\d{2,}\s?x(?![a-z0-9])/i,
  /\d+\s?x\s*(?:leverage|long|short|gains?|returns?|profit)/i,
  /\bx\s?\d{2,}\b/i,
  /\bdegen/i,
  /passive income/i,
  /risk[- ]?free/i,
  /no[- ]?loss/i,
  /free money/i,
  /airdrop/i,
  /(?<!basis )\bpoints?\b/i,
  /\bto the moon\b|\bmoon(?:ing|shot)?\b/i,
  /\bprofit(?:able)? (?:every|daily|always)\b|\bearn\b|\bget rich\b/i,
];
/** The post never names a leverage, even as the terminal writes it. */
const POST_ONLY = [/\d\s?×/, /leverage/i];

/** The first word a text may not say, or null. */
export function bannedIn(text: string, post = false): RegExp | null {
  return BANNED.find((re) => re.test(text)) ?? (post ? (POST_ONLY.find((re) => re.test(text)) ?? null) : null);
}

/** Every word the card writes but the market's own symbol — a ticker is the market's name, not our words. */
export function wordsOf(words: CardWords): string[] {
  return [words.practice, words.side, words.state, words.figure, words.caption, words.money, ...words.stats.flatMap((s) => [s.label, s.value]), words.source, words.tagline, words.site, ...Object.values(words.tags), words.stamp].filter((w): w is string => w !== null);
}
