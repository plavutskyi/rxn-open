/**
 * Hyperliquid's outcome markets (HIP-4) as RXN reads them — reads only, nothing signed.
 *
 * - **The list** — `outcomeMeta`: every live outcome (`outcome`, `name`, `description`, `sideSpecs`, `quoteToken`) and
 *   every question that groups outcomes into one event (`namedOutcomes`, `fallbackOutcome`). A settled outcome drops
 *   out of the list for good. The list carries no price, volume, time or class as fields: the time, the underlying, the
 *   target and the class are written into `description` as `key:value|key:value` (`specOf`); a market made from a
 *   template says `template:<id>` and its words fill the template (`outcomeTemplates`, `templatesOf`).
 * - **A side's coin** — what its book, trades, candles and mid are asked by — is `#` and `10 · outcome + side` (side 0 —
 *   Yes or the first name, side 1 — No or the second); the id an order names is `100000000` plus the same number. Yes
 *   and No trade on one merged book: a Yes price p is a No price 1 − p.
 * - **The day** — price, volume, supply — comes with spot's contexts (`spotMetaAndAssetCtxs`), each found by its `#`
 *   coin (`parseOutcomeCtxs`). There is no open interest: shares outstanding (`circulatingSupply`) is the nearest, and
 *   it is not shown as one.
 * - **Classes** are as the data says them: a template's `category`, a recurring market's `class` (a price of a coin).
 *
 * Each event is also written in model v2 (`model/types.ts`): adapter and chain `hyperliquid`, tier `X` — the
 * fill and the claim live on HyperCore, off Solana.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { EventV2, MarketV2, OutcomeV2 } from './model/types.ts';
import { ENGLISH, type Words } from './words.ts';
import { underlyingName } from './names.ts';
import { OUTCOME_ASSET_BASE } from '../../engine/sub-builders.ts';

/* ------------------------------------------------------------------ the wire */

export type OutcomeSide = Readonly<{ name: string; token: number | null }>;

export type RawOutcome = Readonly<{
  outcome: number;
  name: string;
  description: string;
  sides: readonly OutcomeSide[];
  /** The token a share is priced and paid in: «USDC» (all of October 2026), «USDH» at launch. */
  quote: string;
  venue: string | null;
  deployer: string | null;
  /** The deployer's share of the venue's fee (0–10), as the list says it; null where it says none. */
  feeScale: number | null;
}>;

export type RawQuestion = Readonly<{
  question: number;
  name: string;
  description: string;
  /** The outcome that wins when none of the named ones does: «Other». */
  fallback: number;
  named: readonly number[];
  /** Named outcomes already settled and gone from `named`. */
  settled: readonly number[];
}>;

export type OutcomeMeta = Readonly<{ outcomes: readonly RawOutcome[]; questions: readonly RawQuestion[] }>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const num = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const whole = (value: unknown): number | null => {
  const n = num(value);
  return n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
const wholes = (value: unknown): number[] => (Array.isArray(value) ? value.map(whole).filter((n): n is number => n !== null) : []);

/** `outcomeMeta`: the live outcomes and questions; null when the answer is not the list. */
export function parseOutcomeMeta(body: unknown): OutcomeMeta | null {
  const root = record(body);
  if (!root || !Array.isArray(root.outcomes)) return null;
  /* An outcome names its venue, not its deployer: the list's own `deployers` say whose each venue is. */
  const deployerOf = new Map<string, string>();
  for (const raw of Array.isArray(root.deployers) ? root.deployers : []) {
    const d = record(raw);
    const venue = text(d?.venue);
    const deployer = text(d?.deployer);
    if (venue && deployer) deployerOf.set(venue, deployer.toLowerCase());
  }
  const outcomes: RawOutcome[] = [];
  const seen = new Set<number>();
  for (const raw of root.outcomes) {
    const o = record(raw);
    const outcome = whole(o?.outcome);
    const name = text(o?.name);
    if (!o || outcome === null || name === null || seen.has(outcome)) continue;
    const sides = (Array.isArray(o.sideSpecs) ? o.sideSpecs : [])
      .map((s) => record(s))
      .filter((s): s is Record<string, unknown> => s !== null && typeof s.name === 'string')
      .map((s) => ({ name: s.name as string, token: whole(s.token) }));
    /* An outcome is two sides — Yes and No, or two names; anything else is not one RXN can show. */
    if (sides.length !== 2) continue;
    seen.add(outcome);
    outcomes.push({
      outcome,
      name,
      description: text(o.description) ?? '',
      sides,
      quote: text(o.quoteToken) ?? 'USDC',
      venue: text(o.venue),
      deployer: text(o.deployer)?.toLowerCase() ?? deployerOf.get(text(o.venue) ?? '') ?? null,
      feeScale: num(o.deployerFeeScale),
    });
  }
  const questions: RawQuestion[] = [];
  for (const raw of Array.isArray(root.questions) ? root.questions : []) {
    const q = record(raw);
    const question = whole(q?.question);
    const fallback = whole(q?.fallbackOutcome);
    if (!q || question === null || fallback === null) continue;
    questions.push({ question, name: text(q.name) ?? '', description: text(q.description) ?? '', fallback, named: wholes(q.namedOutcomes), settled: wholes(q.settledNamedOutcomes) });
  }
  return { outcomes, questions };
}

/** A side's coin — what its book, trades, candles and mid are asked by: `#` and `10 · outcome + side`. */
export function outcomeCoin(outcome: number, side: 0 | 1): string {
  return `#${outcome * 10 + side}`;
}

/** The id an order on a side names: `100000000 + 10 · outcome + side` (for-developers/api/asset-ids) — the base is the engine's. */
export { OUTCOME_ASSET_BASE };
export function outcomeAsset(outcome: number, side: 0 | 1): number {
  return OUTCOME_ASSET_BASE + outcome * 10 + side;
}

/** An outcome side's coin read back: «#14730» → outcome 1473, side 0; anything else → null. */
export function sideOfCoin(coin: string): Readonly<{ outcome: number; side: 0 | 1 }> | null {
  const m = /^[#+](\d{1,15})$/.exec(coin);
  if (!m) return null;
  const n = Number(m[1]);
  const side = n % 10;
  return side === 0 || side === 1 ? { outcome: Math.floor(n / 10), side } : null;
}

export const OUTCOME_COIN = /^#\d{1,15}$/;

/* ------------------------------------------------------------------ the day */

export type OutcomeCtx = Readonly<{
  coin: string;
  mark: number | null;
  mid: number | null;
  prevDay: number | null;
  /** Dollars (the quote token) traded in the last day. */
  volume: number | null;
  /** Shares outstanding of this side. */
  supply: number | null;
}>;

/** The outcome sides among `spotMetaAndAssetCtxs`' contexts, by their `#` coin. */
export function parseOutcomeCtxs(body: unknown): ReadonlyMap<string, OutcomeCtx> {
  const out = new Map<string, OutcomeCtx>();
  const ctxs = Array.isArray(body) ? body[1] : null;
  if (!Array.isArray(ctxs)) return out;
  for (const raw of ctxs) {
    const c = record(raw);
    const coin = text(c?.coin);
    if (!c || !coin || !OUTCOME_COIN.test(coin)) continue;
    const price = (v: unknown) => {
      const n = num(v);
      return n !== null && n >= 0 && n <= 1 ? n : null;
    };
    out.set(coin, { coin, mark: price(c.markPx), mid: price(c.midPx), prevDay: price(c.prevDayPx), volume: num(c.dayNtlVlm), supply: num(c.circulatingSupply) });
  }
  return out;
}

/* ------------------------------------------------------------------ the words */

/**
 * The words of a description: `key:value|key:value`, each pair split at its first colon. A template's or a question's
 * own `metadata=` part (`metadata=category:sports|subCategory:football`) is read the same way. Text that is not such
 * pairs gives nothing.
 */
export function specOf(description: string): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  const at = description.indexOf('metadata=');
  const parts = at >= 0 ? [description.slice(0, at), description.slice(at + 'metadata='.length)] : [description];
  for (const part of parts) {
    for (const pair of part.split('|')) {
      const colon = pair.indexOf(':');
      if (colon <= 0) continue;
      const key = pair.slice(0, colon).trim();
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || key in out) continue;
      out[key] = pair.slice(colon + 1).trim();
    }
  }
  return out;
}

/** `YYYYMMDD-HHMM`, UTC, as the list writes a time → ms; null for anything else. */
export function timeOf(value: string | undefined): number | null {
  const m = value ? /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(value.trim()) : null;
  if (!m) return null;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isFinite(at) ? at : null;
}

/** A template market's name: `template:<id>` → the id; null for a market that is not one. */
export function templateOf(name: string): string | null {
  const m = /^template:([A-Za-z0-9_]+)$/.exec(name.trim());
  return m ? m[1]! : null;
}

/**
 * How a template's keyword is written into its words (`outcomeTemplates` `keywords`): a time, a number, text — or, in a
 * template about a Hyperliquid perp, the perp by its name (`perp`) and a level of its price in dollars (`price`).
 */
export type KeywordKind = 'dateTime' | 'number' | 'price' | 'perp' | 'text';

/** The keywords of a perp's template that name a level of its price — any other decimal stays a number. */
const PRICE_KEYS = /^(threshold|target|targetPrice|low|high|price|strike)$/;

/**
 * `{keyword}` filled from the market's words — a time as a person reads it («Oct 1, 00:00 UTC»), a number with its
 * thousands («100,000»), a price in dollars («$105»), a perp by its name («Crude oil (WTI)»); a keyword the words do not
 * have gives null, never a half-filled line.
 */
export function fill(pattern: string, words: Readonly<Record<string, string>>, kinds: Readonly<Record<string, KeywordKind>> = {}): string | null {
  let missing = false;
  const out = pattern.replace(/\{([A-Za-z0-9_]+)\}/g, (_, key: string) => {
    const v = words[key];
    if (v === undefined || v === '') {
      missing = true;
      return '';
    }
    const kind = kinds[key] ?? (timeOf(v) !== null ? 'dateTime' : 'text');
    if (kind === 'dateTime') {
      const at = timeOf(v);
      return at !== null ? utcWords(at) : v;
    }
    return kind === 'number' ? figure(v) : kind === 'price' ? dollars(v) : kind === 'perp' ? underlyingName(v) : v;
  });
  /* A time is written with its zone; a template that names the zone after it would say it twice. */
  return missing ? null : out.replace(/\s+/g, ' ').replace(/\bUTC( UTC)+\b/g, 'UTC').trim();
}

/**
 * A template the venue fills (`outcomeTemplates` — an array of `{id, role, name, description, keywords}`): its name and
 * description patterns, its side names when it is a lone outcome, its parent when it is a leg of a question, and how
 * each keyword is written.
 */
export type Template = Readonly<{ id: string; name: string; description: string; sides: readonly string[] | null; parent: string | null; kinds: Readonly<Record<string, KeywordKind>> }>;

export function templatesOf(body: unknown): ReadonlyMap<string, Template> {
  const out = new Map<string, Template>();
  for (const raw of Array.isArray(body) ? body : []) {
    const t = record(raw);
    const id = text(t?.id);
    const name = text(t?.name);
    if (!t || !id || name === null || out.has(id)) continue;
    const role = record(t.role);
    const standalone = record(role?.standaloneOutcome);
    const sides = Array.isArray(standalone?.sideNames) ? (standalone!.sideNames as unknown[]).filter((v): v is string => typeof v === 'string') : null;
    const kinds: Record<string, KeywordKind> = {};
    const pairs = (Array.isArray(t.keywords) ? t.keywords : []).filter((pair): pair is [string, string] => Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string');
    /* A template about a perp's price: its levels of that price (threshold, target, the scalar's low and high) in dollars. */
    const perp = pairs.some(([, kind]) => kind === 'hlPerp');
    for (const [key, kind] of pairs) {
      kinds[key] = kind === 'dateTime' || kind === 'date' ? 'dateTime' : kind === 'hlPerp' ? 'perp' : kind === 'uDecimal' && perp && PRICE_KEYS.test(key) ? 'price' : kind === 'uInt' || kind === 'uDecimal' ? 'number' : 'text';
    }
    out.set(id, { id, name, description: text(t.description) ?? '', sides: sides && sides.length === 2 ? sides : null, parent: text(record(role?.questionOutcome)?.parent), kinds });
  }
  return out;
}

/* ------------------------------------------------------------------ the events */

/** An event's class, as the data says it — `category` of a template, a recurring market's class — in RXN's words. */
export type ClassId = string;

/** Each class the venue writes, as RXN's class (its word: `classes.<key>` in the dictionary); one it does not know reads as written, first letter up. */
export const CLASS_KEYS = {
  crypto: 'crypto',
  economics: 'economics',
  macro: 'economics',
  sports: 'sports',
  politics: 'politics',
  culture: 'culture',
  /* Stocks, indices and commodities: «Markets» is RXN's screener. */
  markets: 'markets',
  technology: 'technology',
  other: 'other',
} as const;

export function className(id: ClassId, { t }: Words = ENGLISH): string {
  const key = (CLASS_KEYS as Readonly<Record<string, (typeof CLASS_KEYS)[keyof typeof CLASS_KEYS]>>)[id];
  return key ? t(`classes.${key}`) : id ? id.charAt(0).toUpperCase() + id.slice(1) : t('classes.other');
}

export type PredictionSide = Readonly<{ label: string; coin: string; asset: number }>;

/** Metadata carried by a direct Polymarket V2 outcome market (`RXN_PREDICT_POLYMARKET`). */
export type PolymarketMarketFacts = Readonly<{
  marketId: string;
  conditionId: string;
  yesTokenId: string;
  noTokenId: string;
  negRisk: boolean;
  protocol: 'v2' | 'ctf';
  tickSize: number;
  minOrderShares: number;
  /** Polymarket market-level protocol taker fee rate (e.g. 0, 0.01, 0.05). */
  feeRate: number;
  feeExponent: number;
  bestBid: number | null;
  bestAsk: number | null;
  liquidityUsd: number | null;
}>;

/** Metadata carried by a direct Polymarket V2 event (`RXN_PREDICT_POLYMARKET`). */
export type PolymarketEventFacts = Readonly<{
  eventId: string;
  slug: string;
  negRisk: boolean;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  totalVolumeUsd: number | null;
  categoryRaw: string | null;
  rules: string | null;
  /** External Polymarket URL for transparent settlement rules inspection. */
  url: string;
}>;

/** One outcome as RXN trades it: its two sides — Yes and No, or two names — on one merged book. */
export type PredictionMarket = Readonly<{
  outcome: number;
  /** The outcome's own name within its event: a bucket, a team, «Other»; the event's title for a lone outcome. */
  label: string;
  yes: PredictionSide;
  no: PredictionSide;
  quote: string;
  /** The deployer's share of the venue's fee (0–10); null where the list says none. */
  feeScale: number | null;
  /** The first side's day: its middle, mark and price a day ago, 0–1. */
  mid: number | null;
  mark: number | null;
  prevDay: number | null;
  volume: number | null;
  fallback: boolean;
  /** Present on direct Polymarket V2 markets (`pm:<tokenId>`). */
  pm?: PolymarketMarketFacts;
}>;

export type PredictionEvent = Readonly<{
  /** `o<outcome>` for a lone outcome, `q<question>` for a question, `pm:<slug>` for direct Polymarket. */
  id: string;
  kind: 'binary' | 'multi';
  title: string;
  subtitle: string | null;
  cls: ClassId;
  /** When the result is due (ms); null where the list says no time. */
  closesAt: number | null;
  startsAt: number | null;
  /** How it is decided, in a sentence, where the words say it. */
  resolution: string | null;
  markets: readonly PredictionMarket[];
  volume: number | null;
  quote: string;
  /** What the event is about, for its picture: the market it follows, the company, the sport, the two sides. */
  subject: Subject;
  /**
   * An event read through AGG — Polymarket, Kalshi and the other venues it aggregates — in this same shape, so
   * the cards and the page are one: what only such an event has. Absent on Hyperliquid's own (`agg-event.ts`).
   */
  agg?: AggFacts;
  /** Present on direct Polymarket V2 events (`RXN_PREDICT_POLYMARKET`). */
  pm?: PolymarketEventFacts;
}>;

/** True when an event comes from RXN's direct Polymarket V2 integration (not Hyperliquid, not AGG). */
export function isPolymarketEvent(event: Pick<PredictionEvent, 'id' | 'pm'> | null | undefined): boolean {
  return Boolean(event && (event.pm !== undefined || event.id.startsWith('pm:')));
}

export type AggFacts = Readonly<{
  /** The venues its markets trade on, as AGG names them (`polymarket`, `kalshi`). */
  venues: readonly string[];
  /** The venue's cover as AGG serves it (`assets.agg.market` only); null where it gives none. */
  image: string | null;
  /** The venue's rules, verbatim. */
  rules: string | null;
  /** How many markets the event holds; the list carries its lead market only, until the event is read whole. */
  marketCount: number;
  /** Read whole (every market), or the list's card (the lead market). */
  whole: boolean;
  /** Its place in AGG's own order of the list it came in (newest, ending soonest…); null off that list. */
  rank?: number | null;
}>;

export type Subject = Readonly<{
  /** The market a price outcome follows, as the list names it: «BTC», «xyz:CL». */
  underlying: string | null;
  /** The company an IPO outcome names: «Anthropic». */
  company: string | null;
  /** The sport, as the venue writes it: «Soccer», «football», «Esports». */
  sport: string | null;
  competition: string | null;
  /** A contest's two sides and their short names, where the words name them. */
  teams: readonly [string, string] | null;
  short: readonly [string | null, string | null];
  /** The template the venue made it from: «policyRateDecision». */
  template: string | null;
  /** Who settles it, as its words say: «ESPN», «Federal Open Market Committee», «ETH-USDC perp mark». */
  source: string | null;
  /** A price outcome's level to beat, in dollars: «above $76,637» → 76637. */
  target: number | null;
  /** A price outcome's kind: above a level at a time, or touching it by a time. */
  price: 'above' | 'touch' | null;
}>;

/** What a lone outcome's or a question's words say it is about. */
export function subjectOf(name: string, description: string): Subject {
  const w = specOf(description);
  const plain = (v: string | undefined) => (v && !v.includes('{') ? v.trim() : null);
  const a = plain(w.participantA);
  const b = plain(w.participantB);
  return {
    underlying: plain(w.perp) ?? plain(w.underlying),
    company: plain(w.company),
    sport: plain(w.sport),
    competition: plain(w.competition),
    teams: a && b ? [a, b] : null,
    short: [plain(w.shortNameA), plain(w.shortNameB)],
    template: templateOf(name),
    source: plain(w.officialSource) ?? plain(w.priceDescription) ?? (plain(w.underlying) ? 'Hyperliquid' : null),
    target: num(w.threshold ?? w.targetPrice),
    price: w.class === 'priceBinary' || templateOf(name) === 'binaryPrice' ? 'above' : templateOf(name) === 'priceTouch' ? 'touch' : null,
  };
}

const CRYPTO_CLASSES: ReadonlySet<string> = new Set(['priceBinary', 'priceBucket']);

/** A number as the list writes it, for a title: «83142» → «83,142», «0.5» → «0.5», «220.5» → «220.5». Its fraction stays: a line of 220.5 is not 221. */
export function figure(value: string | undefined): string {
  const n = num(value);
  if (n === null) return value ?? '';
  return n.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

/** A price level as a title says it: «105» → «$105», «79000» → «$79,000». */
export function dollars(value: string | undefined): string {
  return num(value) !== null ? `$${figure(value)}` : (value ?? '');
}

/** A UTC time as a title says it: «Sep 29, 06:00 UTC». */
export function utcWords(at: number): string {
  const d = new Date(at);
  const month = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${month} ${d.getUTCDate()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

/** The class of an underlying: a coin of Hyperliquid's own list is crypto; a HIP-3 market (`dex:NAME`) — markets. */
const priceClass = (underlying: string | undefined): ClassId => (underlying && /^[a-z0-9]+:/.test(underlying) ? 'markets' : 'crypto');

/** What a lone outcome or a question says of itself: its title, the words under it, its class, its times. */
type Reading = Readonly<{ title: string; subtitle: string | null; cls: ClassId; closesAt: number | null; startsAt: number | null; resolution: string | null; sides: readonly [string, string] | null }>;

function read(name: string, description: string, templates: ReadonlyMap<string, Template>, sides: readonly string[] | null): Reading {
  const words = specOf(description);
  const template = templateOf(name);
  const cls0 = words.category && !words.category.includes('{') ? (words.category === 'price' ? priceClass(words.perp ?? words.underlying) : words.category.toLowerCase()) : null;
  /* When the result is due, as the live templates write it: a price's own time, a rate's scheduled decision (its deadline only
     if none), a contest's or an IPO's last day. */
  const closes = timeOf(words.expiry) ?? timeOf(words.time) ?? timeOf(words.scheduledDecision) ?? timeOf(words.resolutionDeadline) ?? timeOf(words.dateTime) ?? timeOf(words.decisionDeadline) ?? timeOf(words.listingDeadline) ?? timeOf(words.deadline);
  /* Prose the venue wrote for a market that is not a template: what decides it, without its own `metadata=`. */
  const prose = description.split('metadata=')[0]!.trim();
  const starts = timeOf(words.scheduledStart);
  /* A side's name: as written («Yes»), or a template's («template:Yes», «template:{shortNameA}») filled from the words. */
  const sideWords = (fallback: readonly [string, string]): readonly [string, string] => {
    const named = (sides ?? []).map((side) => {
      if (!side.startsWith('template:')) return side;
      const rest = side.slice('template:'.length);
      return rest.includes('{') ? fill(rest, words) : rest;
    });
    return named.length === 2 && named.every((s): s is string => !!s) ? [named[0]!, named[1]!] : fallback;
  };

  /* A recurring market: a coin's price against a target, or in buckets. */
  if (words.class && CRYPTO_CLASSES.has(words.class)) {
    const coin = underlyingName(words.underlying);
    const when = closes !== null ? utcWords(closes) : null;
    if (words.class === 'priceBinary') {
      return { title: `${coin} above ${dollars(words.targetPrice)}${when ? ` at ${when}` : ''}`, subtitle: null, cls: cls0 ?? priceClass(words.underlying), closesAt: closes, startsAt: null, resolution: when ? `Yes if ${coin} is above ${dollars(words.targetPrice)} at ${when}, as Hyperliquid settles it.` : null, sides: sideWords(['Yes', 'No']) };
    }
    return { title: `${coin} price${when ? ` at ${when}` : ''}`, subtitle: null, cls: cls0 ?? priceClass(words.underlying), closesAt: closes, startsAt: null, resolution: when ? `The bucket ${coin} is in at ${when}, as Hyperliquid settles it.` : null, sides: sideWords(['Yes', 'No']) };
  }

  if (template === 'binaryPrice' || (words.threshold && (words.perp || words.underlying))) {
    const coin = underlyingName(words.perp ?? words.underlying);
    const when = closes !== null ? utcWords(closes) : null;
    const how = words.seconds && words.priceDescription ? `the ${words.seconds}-second average of ${words.priceDescription}` : `${coin}’s price`;
    return { title: `${coin} above ${dollars(words.threshold)}${when ? ` at ${when}` : ''}`, subtitle: null, cls: cls0 ?? priceClass(words.perp ?? words.underlying), closesAt: closes, startsAt: null, resolution: `Yes if ${how} is above ${dollars(words.threshold)}${when ? ` at ${when}` : ''}.`, sides: sideWords(['Yes', 'No']) };
  }

  /* A contest's total or spread: its own market beside the winner's, so its line is in the title. */
  if (words.participantA && words.participantB && (words.line || words.spread)) {
    const what = words.line ? `total ${figure(words.line)}` : `${words.shortNameA || words.participantA} ${words.spread}`;
    const counted = [words.measure, words.countedPlay].filter(Boolean).join(', ');
    return {
      title: `${words.participantA} vs ${words.participantB}: ${what}`,
      subtitle: [words.competition, words.stage].filter(Boolean).join(' · ') || null,
      cls: cls0 ?? 'sports',
      closesAt: closes,
      startsAt: starts,
      resolution: words.officialSource ? `${counted ? `${counted.charAt(0).toUpperCase()}${counted.slice(1)}, as` : 'As'} ${words.officialSource} records it.` : null,
      sides: sideWords(['Yes', 'No']),
    };
  }

  if (template === 'sportsContestWinner' || (words.participantA && words.participantB)) {
    const a = words.shortNameA || words.participantA || 'A';
    const b = words.shortNameB || words.participantB || 'B';
    const sub = [words.competition, words.stage].filter(Boolean).join(' · ') || null;
    return {
      title: `${words.participantA || a} vs ${words.participantB || b}`,
      subtitle: sub,
      cls: cls0 ?? 'sports',
      closesAt: closes,
      startsAt: starts,
      resolution: words.officialSource ? `The winner as ${words.officialSource} records it.` : null,
      sides: sideWords([a, b]),
    };
  }

  /* Any other template: its patterns filled from the market's words, where the venue's templates were read. */
  const t = template ? templates.get(template) : undefined;
  if (t) {
    const title = (fill(t.name, words, t.kinds) ?? oneWord(words) ?? humanize(template!)).replace(/\?$/, '');
    const said = fill(t.description.split('metadata=')[0]!.trim(), words, t.kinds);
    const tWords = specOf(t.description);
    const tCls = tWords.category ? (tWords.category === 'price' ? priceClass(words.perp ?? words.underlying) : tWords.category.toLowerCase()) : null;
    const named = t.sides?.map((side) => fill(side, words, t.kinds) ?? side);
    return { title, subtitle: null, cls: cls0 ?? tCls ?? 'other', closesAt: closes, startsAt: starts, resolution: said && said !== title ? said : null, sides: named && named.length === 2 ? [named[0]!, named[1]!] : sideWords(['Yes', 'No']) };
  }
  /* A template not read (its list did not answer): its one word when it has one («participant:Arsenal»), else its id in words. */
  const title = template ? (oneWord(words) ?? humanize(template)) : name.trim() || 'Outcome';
  const plain = !template && prose && Object.keys(specOf(prose)).length === 0 ? prose : null;
  return { title, subtitle: null, cls: cls0 ?? 'other', closesAt: closes, startsAt: starts, resolution: plain, sides: sideWords(['Yes', 'No']) };
}

/** The one word of a market made from a template that names one thing: «participant:Arsenal» → «Arsenal». */
function oneWord(words: Readonly<Record<string, string>>): string | null {
  const values = Object.entries(words).filter(([key]) => key !== 'category' && key !== 'subCategory' && key !== 'semanticRestriction');
  return values.length === 1 && values[0]![1] ? values[0]![1] : null;
}

/** «sportsContestWinner» → «Sports contest winner». */
export function humanize(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A question's legs named by its words: a price's buckets from its thresholds; else each leg's own words. */
function legLabel(leg: RawOutcome, question: RawQuestion | null, templates: ReadonlyMap<string, Template>): string {
  const own = specOf(leg.description);
  if (question) {
    const q = specOf(question.description);
    const index = own.index !== undefined ? Number(own.index) : Number.NaN;
    if (question.fallback === leg.outcome || leg.description.trim() === 'other') return 'Other';
    /* A match's draw, by its template's name — even before the templates are read: never «Sports contest draw2». */
    if (/^sportsContestDraw/i.test(templateOf(leg.name) ?? '')) return 'Draw';
    if (q.class === 'priceBucket' && q.priceThresholds && Number.isInteger(index)) {
      const cuts = q.priceThresholds.split(',').map((v) => v.trim()).filter(Boolean);
      if (index === 0) return `Below ${dollars(cuts[0])}`;
      if (index >= cuts.length) return `Above ${dollars(cuts.at(-1))}`;
      return `${dollars(cuts[index - 1])} – ${dollars(cuts[index])}`;
    }
  }
  /* A leg from a template reads as the template says; else its own words, else its name. */
  if (templateOf(leg.name) !== null) return read(leg.name, leg.description, templates, leg.sides.map((s) => s.name)).title;
  return own.name ?? own.label ?? own.title ?? (leg.name.trim() || `Outcome ${leg.outcome}`);
}

function marketOf(leg: RawOutcome, label: string, sides: readonly [string, string], ctxs: ReadonlyMap<string, OutcomeCtx>, mids: Readonly<Record<string, number>>, fallback: boolean): PredictionMarket {
  const yesCoin = outcomeCoin(leg.outcome, 0);
  const ctx = ctxs.get(yesCoin);
  const liveMid = mids[yesCoin];
  return {
    outcome: leg.outcome,
    label,
    yes: { label: sides[0], coin: yesCoin, asset: outcomeAsset(leg.outcome, 0) },
    no: { label: sides[1], coin: outcomeCoin(leg.outcome, 1), asset: outcomeAsset(leg.outcome, 1) },
    quote: leg.quote,
    feeScale: leg.feeScale,
    mid: typeof liveMid === 'number' && liveMid >= 0 && liveMid <= 1 ? liveMid : (ctx?.mid ?? null),
    mark: ctx?.mark ?? null,
    prevDay: ctx?.prevDay ?? null,
    volume: ctx?.volume ?? null,
    fallback,
  };
}

const sum = (values: readonly (number | null)[]): number | null => (values.some((v) => v !== null) ? values.reduce<number>((a, v) => a + (v ?? 0), 0) : null);

/**
 * Every event the list holds: each question with its live legs (the named ones in order, «Other» last), and each
 * outcome no question holds on its own. Mids from the socket (`mids`, by `#` coin) win over the contexts' minute-old
 * ones. An event's volume is its legs' first sides' — Yes and No share one merged book, so counting both would count
 * each trade twice.
 */
export function eventsOf(meta: OutcomeMeta, ctxs: ReadonlyMap<string, OutcomeCtx> = new Map(), mids: Readonly<Record<string, number>> = {}, templates: ReadonlyMap<string, Template> = new Map()): readonly PredictionEvent[] {
  const byId = new Map(meta.outcomes.map((o) => [o.outcome, o] as const));
  const held = new Set<number>();
  const events: PredictionEvent[] = [];
  for (const q of meta.questions) {
    const legs = [...q.named, q.fallback].map((id) => byId.get(id)).filter((o): o is RawOutcome => o !== undefined);
    for (const id of [...q.named, q.fallback, ...q.settled]) held.add(id);
    /* Every named outcome settled, only «Other» left: the question is over. */
    if (legs.every((leg) => leg.outcome === q.fallback)) continue;
    const reading = read(q.name, q.description, templates, null);
    const markets = legs.map((leg) => marketOf(leg, legLabel(leg, q, templates), ['Yes', 'No'], ctxs, mids, leg.outcome === q.fallback));
    events.push({ id: `q${q.question}`, kind: 'multi', title: reading.title, subtitle: reading.subtitle, cls: reading.cls, closesAt: reading.closesAt, startsAt: reading.startsAt, resolution: reading.resolution, markets, volume: sum(markets.map((m) => m.volume)), quote: legs[0]!.quote, subject: subjectOf(q.name, q.description) });
  }
  for (const o of meta.outcomes) {
    if (held.has(o.outcome)) continue;
    const reading = read(o.name, o.description, templates, o.sides.map((s) => s.name));
    const sides = reading.sides ?? ['Yes', 'No'];
    const market = marketOf(o, reading.title, sides, ctxs, mids, false);
    events.push({ id: `o${o.outcome}`, kind: 'binary', title: reading.title, subtitle: reading.subtitle, cls: reading.cls, closesAt: reading.closesAt, startsAt: reading.startsAt, resolution: reading.resolution, markets: [market], volume: market.volume, quote: o.quote, subject: subjectOf(o.name, o.description) });
  }
  return events;
}

/** Whether an outcome's sides are names (two teams, Over and Under) rather than Yes and No: neither side is «against». */
export function namedSides(market: Pick<PredictionMarket, 'yes' | 'no'>): boolean {
  return !(market.yes.label === 'Yes' && market.no.label === 'No');
}

/** An event's market whose first side a coin names, or whose second. */
export function marketByCoin(events: readonly PredictionEvent[], coin: string): Readonly<{ event: PredictionEvent; market: PredictionMarket; side: 0 | 1 }> | null {
  for (const event of events) {
    for (const market of event.markets) {
      if (market.yes.coin === coin) return { event, market, side: 0 };
      if (market.no.coin === coin) return { event, market, side: 1 };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ model v2 */

/**
 * The event in model v2: every outcome a market of kind `binary` with its two sides, priced by the first side's
 * middle (a share pays $1, so No is 1 − Yes on the merged book); a question an event of several. Buy and sell prices stay
 * null here: model v2 prices what a share costs and fetches now, which only the book says — the card reads it.
 */
export function toEventV2(event: PredictionEvent, now: number): EventV2 {
  const status = event.closesAt !== null && now >= event.closesAt ? 'resolving' : 'open';
  const iso = (at: number | null) => (at === null ? null : new Date(at).toISOString());
  const markets: MarketV2[] = event.markets.map((m) => {
    const outcomes: OutcomeV2[] = [
      { id: m.yes.coin, label: m.yes.label, price: { buy: null, sell: null }, winner: null, mint: null },
      { id: m.no.coin, label: m.no.label, price: { buy: null, sell: null }, winner: null, mint: null },
    ];
    return {
      kind: 'binary',
      id: `o${m.outcome}`,
      eventId: event.id,
      adapter: 'hyperliquid',
      providerId: 'hyperliquid',
      title: event.kind === 'binary' ? event.title : m.label,
      status,
      outcomes,
      tier: 'X',
      settleChain: 'hyperliquid',
      fillChain: null,
      marketKey: null,
      resolution: { source: event.resolution, rules: { primary: event.resolution, secondary: null }, oracle: null, dispute: 'unknown', timeline: { opensAt: null, closesAt: iso(event.closesAt), resolvesAt: iso(event.closesAt), resolvedAt: null }, result: null },
      tradable: status === 'open',
      volumeUsd: m.volume,
      image: null,
    };
  });
  return {
    id: event.id,
    adapter: 'hyperliquid',
    providers: ['hyperliquid'],
    title: event.title,
    subtitle: event.subtitle,
    category: className(event.cls),
    image: null,
    status,
    startsAt: iso(event.startsAt),
    closesAt: iso(event.closesAt),
    volumeUsd: event.volume,
    tiers: ['X'],
    markets,
  };
}
