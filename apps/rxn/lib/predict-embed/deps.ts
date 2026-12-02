/**
 * What the prediction event's widget reads on this server — public data only, nothing signed, no key:
 *
 * - **Hyperliquid's own events** (`o…`, `q…`): the list of outcome markets as the tab reads it (`outcomeMeta`, its
 *   templates, spot's `#` contexts, the mids), both books of the likeliest outcome — its chance by the tab's one rule —
 *   and a week of its hourly candles for the line.
 * - **AGG's** (`agg:…`): this deployment's own public routes (`/api/predictions/agg/events/<id>`, `…/chart`) — the same
 *   answers the tab reads, kept ten seconds on the CDN — asked at the deployment's own address as its environment names
 *   it (`ownOrigin`: rxn.gg in production, the deployment's URL on a preview), never at the host a request claims. Only
 *   off Vercel, on a machine's own stand, is the request's address taken. The AGG routes stay a module of their own: the
 *   open copy of the site holds the widget and not them. Without AGG here they answer «off» and the widget says the
 *   venue did not answer.
 * - **A partner's code**: live when the programme knows it and has not taken it back — the rule `rxn.gg/r/<code>`
 *   follows (`lib/partners/http.ts`); without the programme's store, no code is.
 *
 * Each read of the venue is kept a short while and shared (`lib/markets/read.ts` `keep`: the list and the books half a
 *   minute, the line ten minutes) and rests half a minute after it fails (`lib/embed/serve.ts` `resting`), as the
 * partners' other widgets' reads do; the event as a whole and the codes' words are kept once for the whole server
 * (`serve.ts` `keepCards`, `keepCodes`), not once a request. Server only; `serve.ts` takes these as its `deps`.
 */

import { resting } from '../embed/serve.ts';
import { EMBED } from '../network.ts';
import { info, keep } from '../markets/read.ts';
import { partnerStoreOf } from '../partners/store.ts';
import { REVOKED_CODES } from '../partners/rules.ts';
import { SITE } from '../site.ts';
import { aggOutcome, aggToEvent, aggTops, isAggEvent, venueName, type AggWireItem } from '../predictions/agg-event.ts';
import { artOf } from '../predictions/art.ts';
import { eventsOf, namedSides, parseOutcomeCtxs, parseOutcomeMeta, templatesOf, type PredictionEvent, type PredictionMarket } from '../predictions/hip4.ts';
import { listChance, rankedMarkets, type Top } from '../predictions/store.ts';
import { venuesInOrder, viewOnly } from '../predict-browse/names.ts';
import { keepCards, keepCodes, type EventDeps } from './serve.ts';
import { predictEmbedOn } from './switch.ts';
import type { EventCard } from './widget.ts';

const WEEK_MS = 7 * 86_400_000;
const KEEP = { list: 30_000, book: 30_000, line: 10 * 60_000 } as const;

/** Hyperliquid's outcome markets as the tab reads them. */
const hip4Events = resting((): Promise<readonly PredictionEvent[]> =>
  keep('predict-embed:hip4', KEEP.list, async () => {
    const [meta, ctxs, templates, mids] = await Promise.all([info({ type: 'outcomeMeta' }), info({ type: 'spotMetaAndAssetCtxs' }).catch(() => null), info({ type: 'outcomeTemplates' }).catch(() => null), info({ type: 'allMids' }).catch(() => ({}))]);
    const parsed = parseOutcomeMeta(meta);
    if (!parsed) throw new Error('outcomeMeta is not a list');
    return eventsOf(parsed, parseOutcomeCtxs(ctxs), (mids ?? {}) as Record<string, number>, templatesOf(templates));
  }),
);

type Level = Readonly<{ px?: unknown }>;
const firstPx = (levels: unknown): number | null => {
  const px = Number((Array.isArray(levels) ? (levels[0] as Level | undefined) : undefined)?.px);
  return Number.isFinite(px) && px >= 0 && px <= 1 ? px : null;
};

/** One side's best bid and ask, as its book says them now; a book that failed rests before it is asked again. */
const topOf = resting(
  (coin: string): Promise<Top> =>
    keep(`predict-embed:book:${coin}`, KEEP.book, async () => {
      const book = (await info({ type: 'l2Book', coin })) as { levels?: unknown[] } | null;
      return { bid: firstPx(book?.levels?.[0]), ask: firstPx(book?.levels?.[1]), at: Date.now() };
    }),
  (coin) => coin,
);

/** A week of a side's hourly closes, 0–1. */
const hip4Line = resting(
  (coin: string, now: number): Promise<EventCard['points']> =>
    keep(`predict-embed:line:${coin}`, KEEP.line, async () => {
      const candles = await info({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: now - WEEK_MS, endTime: now } });
      return (Array.isArray(candles) ? candles : []).map((c: { t?: unknown; c?: unknown }) => ({ t: Number(c.t), p: Number(c.c) })).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.p));
    }),
  (coin) => coin,
);

/** The outcome the widget names: a question's likeliest, a match's first side; a Yes-or-No — none. */
const outcomeOf = (event: PredictionEvent, market: PredictionMarket): string | null => (event.kind === 'multi' ? market.label : namedSides(market) ? market.yes.label : null);

/** The likeliest outcome by the venue's own middles — no book read yet — never the fallback while another stands. */
const leadOf = (event: PredictionEvent, tops: Readonly<Record<string, Top>> = {}): PredictionMarket | null => rankedMarkets(event, { tops, lasts: {} }, true)[0]?.market ?? null;

async function hip4Card(id: string): Promise<EventCard | null> {
  const event = (await hip4Events()).find((e) => e.id === id);
  const lead = event ? leadOf(event) : null;
  if (!event || !lead) return null;
  const now = Date.now();
  const [yes, no, points] = await Promise.all([topOf(lead.yes.coin), topOf(lead.no.coin).catch(() => null), hip4Line(lead.yes.coin, now).catch(() => [])]);
  const tops: Record<string, Top> = { [lead.yes.coin]: yes, ...(no ? { [lead.no.coin]: no } : {}) };
  const art = artOf(event);
  return {
    id,
    title: event.title,
    outcome: outcomeOf(event, lead),
    chance: listChance({ tops, lasts: {} }, lead),
    points,
    closesAt: event.closesAt,
    venues: null,
    art: art.kind === 'ticker' ? null : art.src,
    viewOnly: false,
    readAt: now,
  };
}

type Env = Readonly<Record<string, string | undefined>>;

/**
 * This deployment's own address, from its environment: rxn.gg in production, the deployment's own URL on a preview; off
 * Vercel (a machine's own stand) the address the request came by — there no one else's host can reach it.
 */
export function ownOrigin(env: Env, requestOrigin: string): string {
  if (env.VERCEL_ENV === 'production') return SITE;
  const deployment = env.VERCEL_URL?.trim();
  if (env.VERCEL && deployment && /^[a-z0-9.-]+$/i.test(deployment)) return `https://${deployment}`;
  if (env.VERCEL) return SITE;
  return requestOrigin;
}

/** One public read of this deployment's AGG routes: the answer the tab gets from `/api/predictions/agg/<path>`. */
async function aggRead(origin: string, path: string): Promise<Response> {
  return fetch(`${origin.replace(/\/+$/, '')}/api/predictions/agg/${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
}

async function aggCard(id: string, requestOrigin: string): Promise<EventCard | null> {
  const origin = ownOrigin(process.env, requestOrigin);
  const res = await aggRead(origin, `events/${encodeURIComponent(id)}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`AGG answered ${res.status}`);
  const { item } = (await res.json()) as { item: AggWireItem };
  const now = Date.now();
  const event = aggToEvent(item, true);
  const tops = aggTops(item, now);
  const lead = leadOf(event, tops);
  if (!lead) return null;
  let points: EventCard['points'] = [];
  try {
    const chart = await aggRead(origin, `chart?outcome=${encodeURIComponent(aggOutcome(lead.yes.coin))}`);
    if (chart.ok) points = ((await chart.json()) as { points?: EventCard['points'] }).points ?? [];
  } catch {
    // The line is not the widget's point: without it the chance stands alone.
  }
  const venues = event.agg?.venues ?? [];
  return {
    id,
    title: event.title,
    outcome: outcomeOf(event, lead),
    chance: listChance({ tops, lasts: {} }, lead),
    points,
    closesAt: event.closesAt,
    venues: venuesInOrder(venues).map(venueName),
    art: null,
    viewOnly: viewOnly(venues),
    readAt: now,
  };
}

/** Whether a code is a partner's live one: known to the programme and not taken back — as `rxn.gg/r/<code>` decides it. */
async function liveCode(code: string): Promise<boolean> {
  if (REVOKED_CODES.includes(code)) return false;
  const store = partnerStoreOf();
  return store ? (await store.byCode(code)) !== null : false;
}

/** The event as a whole and the codes' words: made once, shared by every request this server answers. */
const cards = keepCards((id, origin) => (isAggEvent({ id }) ? aggCard(id, origin) : hip4Card(id)));
const codes = keepCodes(liveCode);

/** The widget's reads on this server: Hyperliquid's own events from the venue, AGG's from this deployment's own routes. */
export function eventDeps(env: Env = process.env): EventDeps {
  return {
    on: predictEmbedOn(env, EMBED),
    card: cards,
    partner: codes,
    dev: env.NODE_ENV === 'development',
  };
}
