/**
 * What a bet on an outcome event is on, from the market's own words: what Yes and No mean, who settles it and
 * by what source, when it ends and what counts — the first card of the brief. The words a page says are the dictionary's
 * (`predictBrief`); here are only the facts they are filled with: names, levels and times as the venue writes them.
 *
 * Hyperliquid's events only (HIP-4): an event read through AGG has its own venue's rules and no brief.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { specOf, templateOf, timeOf, type OutcomeMeta, type PredictionEvent, type PredictionMarket } from '../hip4.ts';
import { underlyingName } from '../names.ts';

/** What counts toward the result, where the market says it. */
export type Counts =
  /** A contest's counted play: main time only, with any overtime — or the venue's own words where they are other. */
  | Readonly<{ kind: 'play'; key: 'regulation' | 'overtime' | null; text: string }>
  /** A price's average over some seconds of a named price: «the 60-second average of SOL-USDC perp mark». */
  | Readonly<{ kind: 'average'; seconds: number; of: string }>
  /** Any moment the named price touches the level before the time. */
  | Readonly<{ kind: 'touch'; of: string }>
  /** Hyperliquid's own price of the coin at the time, as the venue settles it. */
  | Readonly<{ kind: 'settle'; coin: string }>;

/** What the first side — Yes, or the first name — means. */
export type Meaning =
  /** Two names: each side is its name winning. */
  | Readonly<{ kind: 'names'; first: string; second: string }>
  | Readonly<{ kind: 'above'; coin: string; level: number }>
  | Readonly<{ kind: 'touch'; coin: string; level: number }>
  /** A leg of a question of several outcomes: Yes — this one; No — any other. */
  | Readonly<{ kind: 'leg'; leg: string; others: number }>
  /** Anything else: Yes if it happens as the question asks. */
  | Readonly<{ kind: 'asked' }>;

export type Terms = Readonly<{
  /** The question as the venue titles it. */
  question: string;
  meaning: Meaning;
  /** The side the brief is about, and its name as the venue gives it. */
  side: 0 | 1;
  pick: string;
  /** The source that settles it: «ESPN», «SOL-USDC perp mark», «Hyperliquid»; null where the words name none. */
  source: string | null;
  /** That source, where it is outside the venue's own prices ('' — none named: the deployer decides by an event off it); null — a price on Hyperliquid. */
  external: string | null;
  /** The market's deployer, by its venue's name on Hyperliquid («out», «xyz»); null where the list says none. */
  deployer: string | null;
  endsAt: number | null;
  startsAt: number | null;
  counts: Counts | null;
  /** The competition or league, where the words name it. */
  competition: string | null;
  /** A coin's price market: the perp it follows, its level and how it is decided — the breakdown's reach and its perp line. */
  price: Readonly<{ coin: string; level: number | null; kind: 'above' | 'touch' | 'bucket' }> | null;
}>;

/** The words of a market's raw description, and its deployer's venue: the lone outcome's, or a question's with its leg's. */
export type RawWords = Readonly<{ words: Readonly<Record<string, string>>; venue: string | null; template: string | null }>;

const plain = (v: string | undefined): string | null => (v && !v.includes('{') ? v.trim() || null : null);
const num = (v: string | undefined): number | null => {
  const n = v !== undefined && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * The raw words behind an event: a lone outcome's own description (`o<outcome>`); a question's (`q<question>`) with the
 * chosen leg's words under it (the question's win where both say a key). Null where the list does not hold it.
 */
export function rawWordsOf(meta: OutcomeMeta | null, event: Pick<PredictionEvent, 'id'>, market: Pick<PredictionMarket, 'outcome'> | null): RawWords | null {
  if (!meta) return null;
  const id = Number(event.id.slice(1));
  if (event.id.startsWith('o')) {
    const o = meta.outcomes.find((x) => x.outcome === id);
    return o ? { words: specOf(o.description), venue: o.venue, template: templateOf(o.name) } : null;
  }
  const q = meta.questions.find((x) => x.question === id);
  if (!q) return null;
  const leg = market ? meta.outcomes.find((x) => x.outcome === market.outcome) : undefined;
  return { words: { ...(leg ? specOf(leg.description) : {}), ...specOf(q.description) }, venue: leg?.venue ?? meta.outcomes.find((x) => q.named.includes(x.outcome))?.venue ?? null, template: templateOf(q.name) };
}

/** A contest's counted play, as the venue writes it: main time alone, or with any overtime; other words as they are. */
export function countedPlayOf(text: string): Counts {
  const t = text.trim().toLowerCase();
  const key = /^regulation(\s+time)?(\s+only)?$/.test(t) ? 'regulation' : /^regulation(\s+time)?\s+(and|plus|\+|including)\s+(any\s+)?overtime/.test(t) ? 'overtime' : null;
  return { kind: 'play', key, text: text.trim() };
}

/** The terms of a bet on `market`'s `side` in `event`. */
export function termsOf(event: PredictionEvent, market: PredictionMarket, side: 0 | 1, raw: RawWords | null): Terms {
  const w = raw?.words ?? {};
  const template = raw?.template ?? event.subject.template;
  const coin = plain(w.perp) ?? plain(w.underlying) ?? event.subject.underlying;
  const recurring = w.class === 'priceBinary' || w.class === 'priceBucket';
  const touch = template === 'priceTouch';
  const level = num(w.threshold ?? w.targetPrice ?? w.target) ?? event.subject.target;
  const priceKind: 'above' | 'touch' | 'bucket' | null = event.kind === 'multi' && w.class === 'priceBucket' ? 'bucket' : touch ? 'touch' : coin && level !== null && (recurring || template === 'binaryPrice' || w.threshold) ? 'above' : null;
  const price: Terms['price'] = coin && priceKind ? { coin, level: priceKind === 'bucket' ? null : level, kind: priceKind } : null;

  const meaning: Meaning =
    event.kind === 'multi'
      ? { kind: 'leg', leg: market.label, others: Math.max(0, event.markets.length - 1) }
      : market.yes.label !== 'Yes' || market.no.label !== 'No'
        ? { kind: 'names', first: fullName(event, 0, market.yes.label), second: fullName(event, 1, market.no.label) }
        : price && price.level !== null && price.kind !== 'bucket'
          ? { kind: price.kind, coin: underlyingName(price.coin), level: price.level }
          : { kind: 'asked' };

  const seconds = num(w.seconds);
  const of = plain(w.priceDescription);
  const counts: Counts | null = plain(w.countedPlay)
    ? countedPlayOf(w.countedPlay!)
    : touch && of
      ? { kind: 'touch', of }
      : seconds !== null && seconds > 0 && of
        ? { kind: 'average', seconds, of }
        : recurring && coin
          ? { kind: 'settle', coin: underlyingName(coin) }
          : null;

  /* Settled by a price on Hyperliquid (a perp's mark, the venue's own coin price) or by a source off it. */
  const onVenue = of !== null || recurring || (coin !== null && price !== null);
  const official = plain(w.officialSource);
  const source = official ?? of ?? (recurring ? 'Hyperliquid' : null);
  return {
    question: event.title,
    meaning,
    side,
    pick: side === 0 ? market.yes.label : market.no.label,
    source,
    external: onVenue && !official ? null : (official ?? ''),
    deployer: raw?.venue ?? null,
    endsAt: event.closesAt,
    startsAt: event.startsAt,
    counts,
    competition: plain(w.competition) ?? event.subject.competition,
    price,
  };
}

/** A contest's side by its full name where the words have it: «PHI» → «Philadelphia Eagles». */
function fullName(event: PredictionEvent, n: 0 | 1, label: string): string {
  const teams = event.subject.teams;
  if (teams && (label === event.subject.short[n] || label === teams[n])) return teams[n]!;
  return label;
}
