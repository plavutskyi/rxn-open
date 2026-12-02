/**
 * The odds radar's rows: what the Predictions tab holds, read into the engine's terms (`engine/radar.ts`) —
 * one event on two venues at different odds, a price event against its perp, and the near-twins RXN does not compare.
 *
 * - **Hyperliquid's venues.** HIP-4 lets several venues list outcomes; two of them listing the same question are read
 *   from their own words (`specOf`): the question and outcome as the tab titles them, the time, the source the words
 *   name, and the rules — every word of the market, its template among them. One word apart, and the pair is similar.
 * - **AGG's matched markets** (`/api/predictions/agg/radar`): AGG says which markets are the same on Polymarket, Kalshi
 *   and the rest, and how the venues settle the event (`settlementDiff`). RXN takes the pair as one event only when AGG
 *   names the sibling's outcome as this market's Yes and its first, both questions name the same figures, and AGG states
 *   the settlement with no difference. A difference AGG names is said in its own words.
 * - **Hyperliquid against AGG.** A price event on Hyperliquid settles on its perp's mark; no venue on AGG states that
 *   source. A sports contest's rules are the venues' own. Such near-twins are shown as similar, never compared.
 * - **Event against perp** — a Hyperliquid «above a level at a time» event, its chance against the perp's own model.
 *
 * Fees: Hyperliquid's are known (RXN's on a market order, Hyperliquid's on a winning settlement); a venue on AGG states
 * its own only in a quote, so a pair with an AGG side has no figure after fees — never one with a fee counted as zero.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import {
  alertable,
  byGap,
  compareTerms,
  divergence,
  figuresAgree,
  figuresOf,
  LEVEL_KINDS,
  perpChance,
  questionKinds,
  sameKind,
  sameSites,
  sitesOf,
  STALE_MS,
  watchable,
  perpGap,
  verdict,
  type Divergence,
  type HoldFees,
  type Side,
  type Term,
  type TermCheck,
  type Terms,
  type Top,
} from '../../engine/radar.ts';
import { aggClass, outcomeKey, outcomeName, venueName } from './agg-event.ts';
import type { AggRadarPair } from './radar-wire.ts';
import { specOf, templateOf, type OutcomeMeta, type PredictionEvent, type RawOutcome } from './hip4.ts';
import { paperRxnRate, settleRate } from './paper.ts';

export type { AggRadarPair } from './radar-wire.ts';

/**
 * What a side's button opens: the event, on the outcome whose first side is this coin — or, where AGG's card shows the
 * same outcome by another venue's market, the outcome its question names (`label`).
 */
export type Opening = Readonly<{ event: string; coin: string; label?: string | null }>;

/**
 * The outcome of an event an opening asks for: by its coin, else by the name its question gives (AGG keeps one market
 * an outcome, the busiest venue's); a lone outcome is the event's only one. Null while it is not there to find.
 */
export function wantedLeg(event: PredictionEvent, want: Opening): number | null {
  const at = event.markets.findIndex((m) => m.yes.coin === want.coin);
  if (at >= 0) return at;
  if (want.label) {
    const key = outcomeKey(outcomeName(want.label));
    const named = event.markets.findIndex((m) => outcomeKey(m.label) === key);
    if (named >= 0) return named;
  }
  return event.kind === 'binary' && event.markets.length === 1 ? 0 : null;
}

export type PairRow = Readonly<{
  kind: 'pair';
  key: string;
  title: string;
  /** The outcome within a question; null for a lone one. */
  outcome: string | null;
  cls: string;
  closesAt: number | null;
  venues: readonly [string, string];
  sides: readonly [Side, Side];
  div: Divergence;
  /** The gap the radar sorts and watches by; null where a side is thin. */
  gap: number | null;
  open: readonly [Opening, Opening];
  /** What the venues share, as AGG says it; null on Hyperliquid's own (the words are the same, word for word). */
  shared: string | null;
  alertable: boolean;
  /** Where the pair comes from: Hyperliquid's own venues (live on the socket), or AGG's matched markets (read). */
  source: 'hl' | 'agg';
  /** AGG's pair: when the older of its two tops was stated (ms); null on Hyperliquid's own. */
  asOf: number | null;
  /** The sites both venues name as where the result is read, though AGG words each venue's source its own way. */
  sites: readonly string[];
}>;

export type PerpRow = Readonly<{
  kind: 'perp';
  key: string;
  title: string;
  cls: string;
  closesAt: number;
  /** The perp the event follows, its price now, the level, and its volatility over a year. */
  perp: string;
  price: number | null;
  level: number;
  vol: number | null;
  event: Top;
  model: number | null;
  reading: ReturnType<typeof perpGap>;
  gap: number | null;
  open: Opening;
  alertable: boolean;
}>;

export type SimilarRow = Readonly<{
  kind: 'similar';
  key: string;
  titles: readonly [string, string];
  venues: readonly [string, string];
  /** The terms that differ, and those not known: why the pair is not compared. */
  differ: readonly Term[];
  unknown: readonly Term[];
  /** The differences AGG names, in its words. */
  notes: readonly string[];
  open: readonly [Opening, Opening];
}>;

export type RadarRows = Readonly<{
  pairs: readonly PairRow[];
  perp: readonly PerpRow[];
  similar: readonly SimilarRow[];
  /** AGG's half was last read longer ago than a top may be (`STALE_MS`, by the server's clock): shown with its time, never watched. */
  aggStale: boolean;
  /** The server's clock less this device's (ms), as the last read measured it: every time here is read by the server's. */
  skew: number;
}>;

/* ------------------------------------------------------------- fees */

/**
 * Hyperliquid's side: RXN's fee on a buy, as the live ticket and practice charge it (`paper.ts`, `paper.test.mjs`) — none
 * with the deployment's switch off, 0.05 % with it on (`buyFee`) — and Hyperliquid's on a winning settlement, at the
 * outcome's scale.
 */
export function hip4Fees(feeScale: number | null, buyFee = false): HoldFees {
  return { buy: paperRxnRate('buy', buyFee), settle: settleRate(feeScale) };
}

/** A HIP-4 venue as the radar names it: Hyperliquid's own, or Hyperliquid and the venue that listed it. */
export const hip4Venue = (venue: string | null): string => (venue ? `Hyperliquid · ${venue}` : 'Hyperliquid');

/* ------------------------------------------------------------- Hyperliquid's venues */

/** Every word of a description, in one order: two markets with the same words say this the same. */
export function canonWords(description: string): string {
  return Object.entries(specOf(description))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v.trim()}`)
    .join('|');
}

export type Listing = Readonly<{
  event: PredictionEvent;
  leg: number;
  venue: string | null;
  terms: Terms;
  fees: HoldFees;
}>;

/** Each outcome of Hyperliquid's events with its venue and its terms, as its own words state them. */
export function hip4Listings(meta: OutcomeMeta, events: readonly PredictionEvent[], buyFee = false): readonly Listing[] {
  const outcomes = new Map<number, RawOutcome>(meta.outcomes.map((o) => [o.outcome, o] as const));
  const questions = new Map<string, OutcomeMeta['questions'][number]>(meta.questions.map((q) => [`q${q.question}`, q] as const));
  const out: Listing[] = [];
  for (const event of events) {
    if (event.agg || event.pm) continue;
    const question = event.kind === 'multi' ? (questions.get(event.id) ?? null) : null;
    event.markets.forEach((market, leg) => {
      const raw = outcomes.get(market.outcome);
      if (!raw) return;
      const own = `${templateOf(raw.name) ?? raw.name.trim()}#${canonWords(raw.description)}`;
      const rules = question ? `${templateOf(question.name) ?? question.name.trim()}#${canonWords(question.description)}/${own}` : own;
      out.push({
        event,
        leg,
        venue: raw.venue,
        terms: {
          question: event.title,
          outcome: event.kind === 'multi' ? market.label : `${market.yes.label}/${market.no.label}`,
          at: event.closesAt,
          source: event.subject.source,
          rules,
        },
        fees: hip4Fees(raw.feeScale, buyFee),
      });
    });
  }
  return out;
}

type Held = Readonly<{ tops: Readonly<Record<string, Top>>; books: Readonly<Record<string, Side['book']>> }>;

const sideOf = (l: Listing, held: Held): Side => {
  const coin = l.event.markets[l.leg]!.yes.coin;
  return { venue: hip4Venue(l.venue), top: held.tops[coin] ?? { bid: null, ask: null }, book: held.books[coin] ?? null, fees: l.fees };
};

const opening = (l: Listing): Opening => ({ event: l.event.id, coin: l.event.markets[l.leg]!.yes.coin });

/**
 * Hyperliquid's outcomes listed by two venues under one title: a pair where every term is the same, else a similar row
 * with its reasons. Listings of one venue are never a pair.
 */
export function hip4Pairs(listings: readonly Listing[], held: Held): Readonly<{ pairs: readonly PairRow[]; similar: readonly SimilarRow[] }> {
  const groups = new Map<string, Listing[]>();
  for (const l of listings) {
    const key = `${(l.terms.question ?? '').toLowerCase()}#${(l.terms.outcome ?? '').toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const pairs: PairRow[] = [];
  const similar: SimilarRow[] = [];
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const a = group[i]!;
        const b = group[j]!;
        if ((a.venue ?? '') === (b.venue ?? '')) continue;
        const v = verdict(compareTerms(a.terms, b.terms));
        const coins = [opening(a).coin, opening(b).coin].sort().join('|');
        if (v.same) {
          const sides = [sideOf(a, held), sideOf(b, held)] as const;
          const div = divergence(sides[0], sides[1]);
          const market = a.event.markets[a.leg]!;
          pairs.push({
            kind: 'pair',
            key: `hl:${coins}`,
            title: a.event.title,
            outcome: a.event.kind === 'multi' ? market.label : null,
            cls: a.event.cls,
            closesAt: a.event.closesAt,
            venues: [sides[0].venue, sides[1].venue],
            sides,
            div,
            gap: div.kind === 'gap' ? div.gap : null,
            open: [opening(a), opening(b)],
            shared: null,
            alertable: alertable(a.event.cls),
            source: 'hl',
            asOf: null,
            sites: [],
          });
        } else {
          similar.push({ kind: 'similar', key: `hl:${coins}`, titles: [a.event.title, b.event.title], venues: [hip4Venue(a.venue), hip4Venue(b.venue)], differ: v.differ, unknown: v.unknown, notes: [], open: [opening(a), opening(b)] });
        }
      }
    }
  }
  return { pairs, similar };
}

/* ------------------------------------------------------------- AGG's matched markets */

const TIME_WORDS = /time|date|deadline|expir|close|end|cutoff|window|period|schedule/i;
const SOURCE_WORDS = /source|oracle|data|feed|index|price|reference|authority/i;
const yesLike = (label: string) => /^(yes|up|over)$/i.test(label.trim());

/** Two of AGG's words on a venue alike, case and spacing aside. */
const said = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Of two readings of one term, the less certain: a difference anywhere is a difference; else anything not known is not. */
const both = (a: boolean | null, b: boolean | null): boolean | null => (a === false || b === false ? false : a === null || b === null ? null : true);

/**
 * What AGG's answer says of a pair's terms.
 *
 * - The question: both venues' questions known, naming the same figures both ways (a year one leaves out the only
 *   difference allowed, months in words counted) and decided the same way (reaching a level is not closing above it).
 * - The outcome: AGG names the sibling's outcome as this market's Yes, and it is the sibling's first, a Yes there too.
 * - Time, source and rules: AGG states the settlement, and each difference it names is read for these two venues by what
 *   it says of each (`perVenue`): the same words — no difference here; different — a difference of its kind; one of the two
 *   not named — not known. Rules a venue does not state are not known either.
 */
export function aggCheck(pair: AggRadarPair): TermCheck {
  const [own, other] = pair.venues;
  const question = own.question && other.question ? figuresAgree(own.question, other.question) && sameKind(own.question, other.question) : null;
  const yes = other.yes;
  const alike = (a: string, b: string) => (yesLike(a) && yesLike(b)) || a.trim().toLowerCase() === b.trim().toLowerCase();
  const outcome = yes === null ? null : yes.first && alike(yes.label, pair.outcomes[0].label);
  const stated = Boolean(own.rules?.trim() && other.rules?.trim());
  if (!pair.settlement) return { question, outcome, time: null, source: null, rules: null };
  let time: boolean | null = true;
  let source: boolean | null = true;
  let rules: boolean | null = stated ? true : null;
  for (const d of pair.settlement.differences) {
    const per = d.perVenue ?? {};
    const a = per[own.venue];
    const b = per[other.venue];
    /* A difference that names no venue stands for all of them. */
    const here: boolean | null = Object.keys(per).length === 0 ? false : typeof a === 'string' && typeof b === 'string' ? said(a) === said(b) : null;
    if (here === true || sourceAlike(pair, d)) continue;
    const kind = `${d.type} ${d.title}`;
    if (TIME_WORDS.test(kind)) time = both(time, here);
    if (SOURCE_WORDS.test(kind)) source = both(source, here);
    rules = both(rules, here);
  }
  return { question, outcome, time, source, rules };
}

/** A question decided by a level of a price, on either venue. */
const priced = (pair: AggRadarPair) => pair.venues.some((v) => v.question !== null && questionKinds(v.question).some((k) => LEVEL_KINDS.has(k)));

/**
 * A difference AGG names in where the result is read, that is no difference for this pair: a game — sports or esports —
 * whose venues' words name the same sites, at least one, and say nothing else, or the same else («Official info from
 * https://gol.gg or credible reporting» and «gol.gg official record or consensus of credible reporting»; not «Per gol.gg;
 * if postponed past 7 days, resolves 50-50», not «gol.gg result of map 1» against «gol.gg series result»). Never a price:
 * crypto and markets, or a question of a price's level, where one exchange's site may still be read by a different
 * candle, pair or average. Only AGG's `resolution_source`; any other difference stays one.
 */
function sourceAlike(pair: AggRadarPair, d: NonNullable<AggRadarPair['settlement']>['differences'][number]): boolean {
  /* Sports and esports only: a crypto or a market's question is a price, whatever its words — «Bitcoin price on Dec 31?»
     names no level, and one exchange's site still reads by different candles. */
  if (!/^resolution_source$/i.test(d.type.trim()) || aggClass(pair.category) !== 'sports' || priced(pair)) return false;
  const a = d.perVenue?.[pair.venues[0].venue];
  const b = d.perVenue?.[pair.venues[1].venue];
  return typeof a === 'string' && typeof b === 'string' && sameSites(a, b);
}

/** The sites both venues name as the source of the result, where AGG worded it differently for each (`sourceAlike`). */
export function sharedSites(pair: AggRadarPair): readonly string[] {
  const out = new Set<string>();
  for (const d of pair.settlement?.differences ?? []) if (sourceAlike(pair, d)) for (const site of sitesOf(d.perVenue[pair.venues[0].venue] ?? '')) out.add(site);
  return [...out].sort();
}

/** What AGG says a difference is for these two venues, in its words: «Different price sources — Polymarket: … · Kalshi: …». */
function differenceWords(pair: AggRadarPair): readonly string[] {
  const venues = [pair.venues[0].venue, pair.venues[1].venue];
  return (pair.settlement?.differences ?? []).flatMap((d) => {
    const per = d.perVenue ?? {};
    const a = per[venues[0]!];
    const b = per[venues[1]!];
    if ((typeof a === 'string' && typeof b === 'string' && said(a) === said(b)) || sourceAlike(pair, d)) return [];
    const each = venues.filter((v) => typeof per[v] === 'string').map((v) => `${venueName(v)}: ${per[v]}`);
    return [each.length > 0 ? `${d.title} — ${each.join(' · ')}` : d.title];
  });
}

const ms = (iso: string | null): number | null => {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(t) ? t : null;
};

/**
 * AGG's pairs: one event where its terms say so, a similar row with AGG's own words where they do not. A top is as old as
 * its venue states it, else as the read (`readAt`); one older than a minute by `now` is not read.
 */
export function aggPairs(wire: readonly AggRadarPair[], now?: number, readAt: number | null = null): Readonly<{ pairs: readonly PairRow[]; similar: readonly SimilarRow[] }> {
  const pairs: PairRow[] = [];
  const similar: SimilarRow[] = [];
  for (const p of wire) {
    const v = verdict(aggCheck(p));
    const names = [venueName(p.venues[0].venue), venueName(p.venues[1].venue)] as const;
    const coin = `agg:${p.outcomes[0].id}`;
    const open = [
      { event: p.eventId, coin, label: p.question },
      { event: p.eventId, coin, label: p.question },
    ] as const;
    const key = `agg:${p.venues[0].marketId}|${p.venues[1].marketId}`;
    if (!v.same) {
      const notes = differenceWords(p);
      similar.push({ kind: 'similar', key, titles: [p.venues[0].question ?? p.question, p.venues[1].question ?? p.question], venues: names, differ: v.differ, unknown: v.unknown, notes, open });
      continue;
    }
    const sideAt = (i: 0 | 1): Side => ({ venue: names[i], top: p.venues[i].top, book: p.venues[i].book, fees: null, at: p.venues[i].at ?? readAt });
    const sides = [sideAt(0), sideAt(1)] as const;
    const div = divergence(sides[0], sides[1], now);
    const times = sides.map((side) => side.at).filter((t): t is number => typeof t === 'number');
    const cls = aggClass(p.category);
    pairs.push({
      kind: 'pair',
      key,
      title: p.title,
      outcome: p.question !== p.title ? p.question : null,
      cls,
      closesAt: ms(p.closesAt),
      venues: names,
      sides,
      div,
      gap: div.kind === 'gap' ? div.gap : null,
      open,
      shared: p.settlement?.shared ?? null,
      alertable: alertable(cls),
      source: 'agg',
      asOf: times.length > 0 ? Math.min(...times) : null,
      sites: sharedSites(p),
    });
  }
  return { pairs, similar };
}

/* ------------------------------------------------------------- Hyperliquid against AGG */

/** A coin as people write it on other venues: «BTC» → bitcoin, btc. */
const NAMES: Readonly<Record<string, readonly string[]>> = {
  BTC: ['bitcoin', 'btc'],
  ETH: ['ethereum', 'eth', 'ether'],
  SOL: ['solana', 'sol'],
  HYPE: ['hyperliquid', 'hype'],
  XRP: ['xrp', 'ripple'],
  DOGE: ['dogecoin', 'doge'],
};
const spoken = (underlying: string): readonly string[] => NAMES[underlying.toUpperCase()] ?? [underlying.replace(/^[a-z0-9]+:/, '').toLowerCase()];
const mentions = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(text);

/**
 * The one coin a question names in words, of those people write by name on other venues («Will Bitcoin close above…» →
 * BTC); null for none, or for two (a ratio, a race between them). What the event page reads its news and its hedge by.
 */
export function coinOfText(text: string): string | null {
  const named = Object.keys(NAMES).filter((coin) => NAMES[coin]!.some((w) => mentions(text, w)));
  return named.length === 1 ? named[0]! : null;
}

/** Within this of each other, two events' times make them near-twins worth naming; never a match by itself. */
const TWIN_MS = 24 * 3_600_000;

/**
 * Hyperliquid's events beside AGG's that look like one: a price event on the same coin, the same level and a time
 * within a day; a contest between the same two sides within a day. Never compared — a Hyperliquid price event settles on
 * its perp's mark, which no venue on AGG states, and a contest's rules are each venue's own.
 */
export function crossTwins(hip: readonly PredictionEvent[], agg: readonly PredictionEvent[], venueOf: (eventId: string) => string = () => 'Hyperliquid'): readonly SimilarRow[] {
  const out: SimilarRow[] = [];
  for (const h of hip) {
    if (h.agg || h.closesAt === null) continue;
    const s = h.subject;
    let best: { e: PredictionEvent; d: number } | null = null;
    for (const a of agg) {
      if (!a.agg || a.closesAt === null) continue;
      const d = Math.abs(a.closesAt - h.closesAt);
      if (d > TWIN_MS) continue;
      const text = `${a.title} ${a.markets.map((m) => m.label).join(' ')}`;
      const price = s.price !== null && s.underlying !== null && s.target !== null && spoken(s.underlying).some((w) => mentions(text, w)) && a.markets.some((m) => figuresOf(`${a.title} ${m.label}`).includes(String(s.target)));
      const contest = s.teams !== null && s.teams.every((team) => mentions(text, team.split(/\s+/).at(-1)!.toLowerCase()));
      if ((price || contest) && (!best || d < best.d)) best = { e: a, d };
    }
    if (!best) continue;
    const a = best.e;
    const time: boolean | null = Math.floor(a.closesAt! / 60_000) === Math.floor(h.closesAt / 60_000);
    out.push({
      kind: 'similar',
      key: `x:${h.id}|${a.id}`,
      titles: [h.title, a.title],
      venues: [venueOf(h.id), venueName(a.agg?.venues[0] ?? '')],
      differ: time ? [] : ['time'],
      unknown: ['source', 'rules'],
      notes: [],
      open: [
        { event: h.id, coin: h.markets[0]!.yes.coin },
        { event: a.id, coin: a.markets[0]?.yes.coin ?? '' },
      ],
    });
  }
  return out;
}

/* ------------------------------------------------------------- event against perp */

/** A perp's volatility over a year as the radar read it, and when. */
export type Vol = Readonly<{ vol: number; at: number }>;

/** Hyperliquid's «above a level at a time» events still due: what the perp model is read for. */
export function perpEvents(hip: readonly PredictionEvent[], now: number): readonly PredictionEvent[] {
  return hip.filter((e) => !e.agg && !e.pm && e.kind === 'binary' && e.subject.price === 'above' && e.subject.underlying !== null && e.subject.target !== null && e.closesAt !== null && e.closesAt > now);
}

export function perpRows(hip: readonly PredictionEvent[], tops: Readonly<Record<string, Top>>, prices: Readonly<Record<string, number>>, vols: Readonly<Record<string, Vol>>, now: number): readonly PerpRow[] {
  return perpEvents(hip, now).map((e) => {
    const perp = e.subject.underlying!;
    const level = e.subject.target!;
    const price = prices[perp] ?? null;
    const vol = vols[perp]?.vol ?? null;
    const coin = e.markets[0]!.yes.coin;
    const event = tops[coin] ?? { bid: null, ask: null };
    const model = price !== null && vol !== null ? perpChance({ price, level, msLeft: e.closesAt! - now, vol }) : null;
    const reading = perpGap(event, model);
    return { kind: 'perp', key: `perp:${coin}`, title: e.title, cls: e.cls, closesAt: e.closesAt!, perp, price, level, vol, event, model, reading, gap: reading?.gap ?? null, open: { event: e.id, coin }, alertable: alertable(e.cls) };
  });
}

/* ------------------------------------------------------------- all of it */

export type RadarInput = Readonly<{
  meta: OutcomeMeta | null;
  events: readonly PredictionEvent[];
  held: Held;
  agg: readonly AggRadarPair[];
  /** When AGG's half was last read (ms, the server's clock); null — not yet. */
  aggAt?: number | null;
  /** The server's clock less this device's (ms, `clockSkew`); 0 — not known. */
  skew?: number;
  prices: Readonly<Record<string, number>>;
  vols: Readonly<Record<string, Vol>>;
  now: number;
  /** The deployment's switch on RXN's outcome fee (`engine/outcome-fee.ts`): what a Hyperliquid buy pays RXN. */
  buyFee?: boolean;
}>;

/**
 * The radar: pairs by their gap, the widest first; event against perp the same; similar ones after, as read. Every age and
 * every time left is read by the server's clock (`now` and `skew`): a phone's clock a few minutes off makes no price stale
 * that is not, nor fresh one that is.
 */
export function radarRows(input: RadarInput): RadarRows {
  const hip = input.events.filter((e) => !e.agg && !e.pm);
  const aggEvents = input.events.filter((e) => e.agg);
  const listings = input.meta ? hip4Listings(input.meta, hip, input.buyFee === true) : [];
  const own = hip4Pairs(listings, input.held);
  const aggAt = input.aggAt ?? null;
  const skew = Number.isFinite(input.skew) ? (input.skew as number) : 0;
  const serverNow = input.now + skew;
  const fromAgg = aggPairs(input.agg, serverNow, aggAt);
  const venues = new Map(listings.map((l) => [l.event.id, hip4Venue(l.venue)] as const));
  return {
    pairs: byGap([...own.pairs, ...fromAgg.pairs]),
    perp: byGap(perpRows(hip, input.held.tops, input.prices, input.vols, serverNow)),
    similar: [...own.similar, ...fromAgg.similar, ...crossTwins(hip, aggEvents, (id) => venues.get(id) ?? 'Hyperliquid')],
    aggStale: aggStaleAt(aggAt, input.now, skew),
    skew,
  };
}

/**
 * The server's clock less this device's, from an answer's own `Date` — and its `Age`, the seconds a cache held it — at the
 * moment the answer came (`receivedAt`, this device's clock). A `Date` is written to the second: its middle is taken. 0
 * where the answer carries no `Date` that reads.
 */
export function clockSkew(date: string | null | undefined, age: string | null | undefined, receivedAt: number): number {
  const at = date ? Date.parse(date) : Number.NaN;
  if (!Number.isFinite(at) || !Number.isFinite(receivedAt)) return 0;
  const held = Number(age);
  return at + 500 + (Number.isFinite(held) && held > 0 ? held * 1000 : 0) - receivedAt;
}

/**
 * Whether AGG's read is older than a top may be: its age is the server's clock now — this device's `now` and `skew` — less
 * the server's own time of the read (`aggAt`). Not read yet is not stale.
 */
export function aggStaleAt(aggAt: number | null, now: number, skew: number = 0): boolean {
  return aggAt !== null && now + skew - aggAt > STALE_MS;
}

/**
 * What a watch looks at: the pairs of venues — on an asset's price, ending no sooner than in 15 minutes, and AGG's
 * only while its read is fresh. An event against its perp's model only when the person asks for it (`model`).
 */
export function watched(rows: RadarRows, now: number, model = false): readonly Readonly<{ key: string; gap: number | null }>[] {
  /* The time left to an event's end, by the server's clock: the venue's end is the venue's time, not this device's. */
  const at = now + rows.skew;
  const pairs = rows.pairs.filter((r) => watchable(r, at) && !(r.source === 'agg' && rows.aggStale));
  const perp = model ? rows.perp.filter((r) => watchable(r, at)) : [];
  return [...pairs, ...perp].map((r) => ({ key: r.key, gap: r.gap }));
}
