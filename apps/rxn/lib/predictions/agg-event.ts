import type { PredictionEvent, PredictionMarket } from './hip4.ts';
import type { EventV2 } from './model/types.ts';
import { ENGLISH, type Words } from './words.ts';

/**
 * An AGG event — Polymarket, Kalshi and the other venues AGG aggregates — in the shape the Predictions tab
 * draws Hyperliquid's own events in (`hip4.ts` `PredictionEvent`), so one grid, one card and one page hold both.
 *
 * The server reads AGG and answers in model v2 (`/api/predictions/agg/events`, `lib/predictions/agg/normalize.ts`); this
 * module only reshapes that answer:
 *
 * - every two-sided market of the event is an outcome with its two sides — Yes and No, or two names — each side a
 *   «coin» `agg:<AGG outcome id>`: what the page holds a top, a book and a history by, as it holds `#123` for HIP-4. The
 *   feed reads those from RXN's AGG routes, never from Hyperliquid (`feed.ts`, `agg-feed.ts`);
 * - the chance before any top is read is AGG's midpoint of the first side (`mid`), the same «day» reading a HIP-4 card
 *   shows before its book answers;
 * - the class is AGG's first category in RXN's words (`aggClass`); the volume is AGG's, across the matched venues;
 * - a market of more or fewer than two outcomes is left out rather than drawn half.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** What the server answers for each event (`AggItem` in `lib/predictions/agg/normalize.ts`), as the page reads it. */
export type AggWireItem = Readonly<{
  event: EventV2;
  marketCount: number;
  leadingQuestion: string | null;
  chances: Readonly<Record<string, number | null>>;
  recurrence: string | null;
  sport: string | null;
  gameStartsAt: string | null;
}>;

export const AGG_COIN = 'agg:';
export const isAggCoin = (coin: string): boolean => coin.startsWith(AGG_COIN);
export const isAggEvent = (event: Pick<PredictionEvent, 'id'>): boolean => event.id.startsWith(AGG_COIN);
/** AGG's own outcome id behind a side's coin. */
export const aggOutcome = (coin: string): string => coin.slice(AGG_COIN.length);

/** The venues by the names people know them by; another as AGG writes it, first letter up. */
const VENUES: Readonly<Record<string, string>> = { polymarket: 'Polymarket', kalshi: 'Kalshi', limitless: 'Limitless', predict: 'Predict.fun', myriad: 'Myriad', opinion: 'Opinion', probable: 'Probable', novig: 'Novig', prophetx: 'ProphetX', betdex: 'BetDEX', tiprun: 'Tiprun', pred: 'Pred' };
export const venueName = (venue: string): string => VENUES[venue] ?? (venue ? venue.charAt(0).toUpperCase() + venue.slice(1) : 'AGG');

/** AGG's category in RXN's classes (`CLASS_NAMES`); one it does not know is «other». */
export function aggClass(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (/sport|soccer|football|basketball|baseball|hockey|tennis|golf|mma|ufc|boxing|cricket|f1|racing|esport/.test(c)) return 'sports';
  if (/politic|election|government|geopolit|world/.test(c)) return 'politics';
  if (/crypto|bitcoin|ethereum/.test(c)) return 'crypto';
  if (/econom|financ|macro|fed|rate|inflation/.test(c)) return 'economics';
  if (/stock|equit|compan|business|commodit|market/.test(c)) return 'markets';
  if (/tech|science|ai\b/.test(c)) return 'technology';
  if (/cultur|entertain|music|movie|film|celebr|media|tv|award/.test(c)) return 'culture';
  return 'other';
}

/**
 * An outcome's name within its event, from its market's question: «Will Candidate A win?» → «Candidate A», as a
 * question of HIP-4 names its outcomes. A question of another form stays as it is.
 */
export function outcomeName(question: string): string {
  /* A venue's outcome «None» (of the states, of the names) reads as itself, not as a blank: «None of these». */
  if (/^none\.?$/i.test(question.trim())) return 'None of these';
  const m = /^will (.+?) (?:win|be|become|finish|place|qualify|advance)\b.*\?$/i.exec(question.trim());
  return m && m[1]!.length <= 60 ? m[1]! : question;
}

/**
 * One outcome named alike on two venues — «Donald J. Trump» on Kalshi, «Donald Trump» on Polymarket — by the words that
 * name it: accents, case and dots aside, the initials that open a name joined («J.D. Vance» → «jd vance»), a middle
 * initial left out («John N. Kennedy» → «john kennedy»). «Jr.» and the like stay: a son is not his father.
 */
export function outcomeKey(name: string): string {
  const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean);
  /* The single letters that open the name, as one word; a single letter after a whole word, a middle initial, left out. */
  let lead = 0;
  while (lead < words.length && words[lead]!.length === 1) lead += 1;
  const rest = words.slice(lead).filter((w) => w.length > 1);
  const initials = words.slice(0, lead).join('');
  return [initials, ...rest].filter(Boolean).join(' ') || words.join(' ');
}

const ms = (iso: string | null): number | null => {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(t) ? t : null;
};

/** The event as the tab draws it; `whole` — read with every market, or the list's card with its lead market only. */
export function aggToEvent(item: AggWireItem, whole = false, rank: number | null = null): PredictionEvent {
  const e = item.event;
  /* Only the markets still trading: a settled one has no Yes or No to take. */
  const two = e.markets.filter((m) => m.outcomes.length === 2 && m.tradable !== false);
  /* An event of several markets is a question on its card too: the lead market named, «+N more» beside it. */
  const many = whole ? two.length > 1 : item.marketCount > 1;
  /* The same outcome on two venues is one line: the market with the most volume speaks for it, with both volumes. */
  const kept: (typeof two)[number][] = [];
  const volumes: (number | null)[] = [];
  const at = new Map<string, number>();
  for (const m of two) {
    const key = many ? outcomeKey(outcomeName(m.title)) : null;
    const i = key === null ? undefined : at.get(key);
    if (i === undefined) {
      if (key !== null) at.set(key, kept.length);
      kept.push(m);
      volumes.push(m.volumeUsd);
      continue;
    }
    volumes[i] = m.volumeUsd === null && volumes[i] === null ? null : (volumes[i] ?? 0) + (m.volumeUsd ?? 0);
    if ((m.volumeUsd ?? 0) > (kept[i]!.volumeUsd ?? 0)) kept[i] = m;
  }
  const markets: PredictionMarket[] = kept.map((m, i) => {
    const [yes, no] = m.outcomes as readonly [(typeof m.outcomes)[number], (typeof m.outcomes)[number]];
    return {
      outcome: i,
      label: many ? outcomeName(m.title) : e.title,
      yes: { label: yes.label, coin: `${AGG_COIN}${yes.id}`, asset: -1 },
      no: { label: no.label, coin: `${AGG_COIN}${no.id}`, asset: -1 },
      quote: 'USDC',
      feeScale: null,
      mid: item.chances[yes.id] ?? null,
      mark: null,
      prevDay: null,
      volume: volumes[i] ?? null,
      fallback: false,
    };
  });
  const rules = e.markets[0]?.resolution.rules.primary ?? null;
  const venue = e.providers[0] ?? e.markets[0]?.providerId ?? '';
  return {
    id: e.id,
    kind: many ? 'multi' : 'binary',
    title: e.title,
    subtitle: e.subtitle,
    cls: aggClass(e.category),
    closesAt: ms(e.closesAt),
    /* A start is a game's kick-off only — an event AGG names a sport for. The venues' own start date is when the market
     * opened, and AGG states a «game start» for a vote too (the day of the vote): as a start either would call a 2028
     * nomination «Starts Nov 7» and a two-year ceasefire market «Live». */
    startsAt: item.sport ? ms(item.gameStartsAt) : null,
    resolution: rules,
    markets,
    volume: e.volumeUsd,
    quote: 'USDC',
    subject: { underlying: null, company: null, sport: item.sport, competition: null, teams: null, short: [null, null], template: null, source: venueName(venue), target: null, price: null },
    agg: { venues: e.providers, image: e.image, rules, marketCount: whole ? markets.length : item.marketCount, whole, rank },
  };
}

/** Each side's best ask and bid as a top the page reads (`Top`): its own outcome's, as AGG states them. */
export function aggTops(item: AggWireItem, at: number): Readonly<Record<string, Readonly<{ bid: number | null; ask: number | null; at: number }>>> {
  const out: Record<string, { bid: number | null; ask: number | null; at: number }> = {};
  for (const m of item.event.markets) for (const o of m.outcomes) if (o.price.buy !== null || o.price.sell !== null) out[`${AGG_COIN}${o.id}`] = { bid: o.price.sell, ask: o.price.buy, at };
  return out;
}

/** The server's ticket (`lib/predictions/agg/ticket.ts`), as the page reads it. */
export type AggQuote = Readonly<{
  quoteId: string;
  side: 'buy' | 'sell';
  price: number | null;
  shares: number;
  payoutUsd: number;
  feesUsd: number | null;
  rxn: Readonly<{ bips: number; usd: number; charged: boolean }>;
  totalUsd: number;
  expiresAt: string;
  venues: readonly string[];
  line: string;
  details: readonly Readonly<{ id: string; label: string; usd: number | null }>[];
  warnings: readonly string[];
  error: string | null;
  /** Priced, but the balance is below the order: a live order needs a deposit first (`ticket.ts`). */
  short?: boolean;
  preview: boolean;
}>;

/* The quote in the page's words: the server's `line` and `label`s are its English; the page says the same figures in its own. */

/** Dollars as the server's quote writes them: whole from a thousand, cents under it. */
const quoteUsd = (n: number): string => (Math.abs(n) >= 1000 ? `$${Math.round(n).toLocaleString('en-US')}` : `$${n.toFixed(2)}`);
const quoteCents = (p: number): string => `${(p * 100).toFixed(p < 0.01 || p > 0.99 ? 1 : 0)}¢`;
/** A rate as the ticket says it: «0.5%», «1%», «1.25%» — no trailing zero. */
const quotePercent = (bips: number) => `${Number((bips / 100).toFixed(2))}%`;

/** A fee's name behind «i», by its id: RXN's own with its rate, or the venue's, the network's… */
export function detailLabel(detail: AggQuote['details'][number], quote: Pick<AggQuote, 'side' | 'rxn' | 'preview'>, { t }: Pick<Words, 't'> = ENGLISH): string {
  switch (detail.id) {
    case 'rxn':
      return quote.side === 'sell' ? t('agg.fee.rxnSell') : quote.rxn.charged || quote.preview ? t('agg.fee.rxn', { rate: quotePercent(quote.rxn.bips) }) : t('agg.fee.rxnNone');
    case 'contracts':
      return quote.side === 'sell' ? t('agg.fee.contractsSold') : t('agg.fee.contracts');
    case 'venue':
    case 'gas':
    case 'bridge':
    case 'setup':
    case 'referral':
      return t(`agg.fee.${detail.id}`);
    default:
      return detail.label;
  }
}

/**
 * A buy's fees in one short line, who takes each: the venue by its name, RXN, the network, a bridge, a one-time setup, a
 * referral — «Polymarket $0.09 · RXN $0.02 · network $0.01». The lines behind «i» say the same in full; a fee of
 * nothing, or one AGG does not state, is left out here. Null when nothing is left.
 */
export function feeSplit(quote: Pick<AggQuote, 'side' | 'venues' | 'details' | 'rxn' | 'preview'>, { t }: Pick<Words, 't'> = ENGLISH): string | null {
  if (quote.side !== 'buy') return null;
  const money = (v: number) => (v > 0 && v < 0.01 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`);
  const who = (id: string): string | null => {
    if (id === 'venue') return quote.venues.length > 0 ? quote.venues.map(venueName).join(', ') : t('agg.fee.venue');
    if (id === 'rxn') return quote.rxn.charged || quote.preview ? 'RXN' : null;
    if (id === 'gas' || id === 'bridge' || id === 'setup' || id === 'referral') return t(`agg.split.${id}`);
    return null;
  };
  const parts = quote.details
    .filter((d) => d.id !== 'contracts' && typeof d.usd === 'number' && d.usd > 0)
    .map((d) => {
      const name = who(d.id);
      return name ? `${name} ${money(d.usd as number)}` : null;
    })
    .filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** The one line before Confirm: the average price, what the shares pay or bring, and every fee together. */
export function quoteLine(quote: AggQuote, { t }: Pick<Words, 't'> = ENGLISH): string {
  const avg = quote.price !== null ? t('agg.quote.avg', { price: quoteCents(quote.price) }) : null;
  const fees = quote.details.filter((d) => d.id !== 'contracts');
  if (quote.side === 'buy') {
    const unstated = fees.some((d) => d.usd === null);
    const feeWords = quote.feesUsd === null ? t('agg.quote.feesNone') : unstated ? t('agg.quote.feesPartly', { amount: quoteUsd(quote.feesUsd) }) : t('agg.quote.fees', { amount: quoteUsd(quote.feesUsd) });
    return [avg, t('agg.quote.pays', { amount: quoteUsd(quote.shares) }), feeWords].filter(Boolean).join(' · ');
  }
  const venueFees = quote.details.find((d) => d.id === 'venue')?.usd ?? 0;
  const feeWords = quote.feesUsd === null ? t('agg.quote.feesNoGas', { amount: quoteUsd(venueFees) }) : t('agg.quote.fees', { amount: quoteUsd(quote.feesUsd) });
  return [avg, t('agg.quote.youGet', { amount: quoteUsd(quote.totalUsd) }), feeWords].filter(Boolean).join(' · ');
}
