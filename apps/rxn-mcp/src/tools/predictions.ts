/**
 * Predictions for agents — read only: the events of rxn.gg's Predictions tab with their chances, one event
 * with its book, the outcome shares a public address holds, and the preview of a buy with its full price and fees. Two
 * sources, as the tab has them: Hyperliquid's own outcome markets (HIP-4), read from its public info API with the tab's
 * own functions (`apps/rxn/lib/predictions/hip4.ts`, `held.ts`); and the venues AGG aggregates — Polymarket, Limitless
 * and the others — read from rxn.gg's public AGG routes (`/api/predictions/agg/events`, `/book`).
 *
 * **No buy.** `preview_prediction_buy` gives the figures and a link that opens the event on rxn.gg, where the person
 * reviews the ticket and signs it themselves: nothing here signs, sends an order or moves money, and no tool can.
 *
 * Only when the server was started with `RXN_PREDICT_BOTS_LIVE` on — in any build, the catalog's too, since it only reads.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { outcomeBuyRxnRate } from '../../../rxn/engine/outcome-fee.ts';
import { predictBuyPreview, type PredictLevel } from '../../../rxn/engine/predict-ladder.ts';
import { aggToEvent, type AggWireItem } from '../../../rxn/lib/predictions/agg-event.ts';
import { readHeld } from '../../../rxn/lib/predictions/held.ts';
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf, type PredictionEvent } from '../../../rxn/lib/predictions/hip4.ts';
import { settleRate } from '../../../rxn/lib/predictions/paper.ts';
import type { HlReader } from '../../../rxn/lib/reads/hl.ts';
import { address, int, num, obj, oneOf, str } from '../../../rxn/lib/reads/schema.ts';
import { ToolError, type Tool, type ToolResult } from '../protocol.ts';

export const PREDICTION_NAMES = ['list_prediction_events', 'get_prediction_event', 'get_prediction_positions', 'preview_prediction_buy'] as const;

/** RXN's rate on an AGG buy as the site's routes default it (`RXN_AGG_FEE_BIPS`, 50 bps); the site's live quote says the one charged. */
export const AGG_FEE_BIPS = 50;

export type PredictionDeps = Readonly<{
  hl: HlReader;
  now: () => number;
  /** rxn.gg, whose public AGG routes this reads. */
  site: string;
  fetch?: typeof fetch;
  /**
   * RXN's fee on a Hyperliquid prediction at 0.05 % on a buy and a sale (rxn.gg's `RXN_OUTCOME_BUY_FEE`); off when not
   * said — none on a buy, 0.02 % on a sale. The engine's rates either way (`engine/outcome-fee.ts`).
   */
  outcomeBuyFee?: boolean;
}>;

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;
const SOURCE_HL = 'Hyperliquid public info API (HIP-4 outcome markets)';
const SOURCE_AGG = 'rxn.gg public AGG routes (Polymarket, Limitless and other venues AGG aggregates)';
const ID = /^(?:[oq]\d{1,15}|agg:[A-Za-z0-9_-]{1,120})$/;
const r4 = (n: number | null) => (n === null ? null : Math.round(n * 10_000) / 10_000);
const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

type Source = 'hyperliquid' | 'agg';
const sourceOf = (id: string): Source => (id.startsWith('agg:') ? 'agg' : 'hyperliquid');

/* ------------------------------------------------------------------ reads */

async function hipEvents(deps: PredictionDeps): Promise<readonly PredictionEvent[]> {
  const [metaBody, templatesBody, ctxBody] = await Promise.all([deps.hl.info({ type: 'outcomeMeta' }), deps.hl.info({ type: 'outcomeTemplates' }).catch(() => null), deps.hl.info({ type: 'spotMetaAndAssetCtxs' }).catch(() => null)]);
  const meta = parseOutcomeMeta(metaBody);
  if (!meta) throw new ToolError('Hyperliquid did not answer its outcome list as it should; try again in a moment.');
  return eventsOf(meta, ctxBody ? parseOutcomeCtxs(ctxBody) : new Map(), {}, templatesBody ? templatesOf(templatesBody) : new Map());
}

async function site(deps: PredictionDeps, path: string): Promise<unknown> {
  const res = await (deps.fetch ?? fetch)(`${deps.site}/api/predictions/agg/${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new ToolError(res.status === 404 || res.status === 400 ? 'rxn.gg has no such AGG event.' : `rxn.gg's AGG routes answered ${res.status}; AGG may be off there or busy — try again.`);
  return res.json();
}

async function aggList(deps: PredictionDeps, query: string | null, limit: number): Promise<readonly PredictionEvent[]> {
  const body = (await site(deps, `events?limit=${limit}${query ? `&q=${encodeURIComponent(query)}` : ''}`)) as { items?: unknown };
  const items = Array.isArray(body?.items) ? (body.items as AggWireItem[]) : [];
  return items.flatMap((item, i) => {
    try {
      const e = aggToEvent(item, false, i);
      return e.markets.length > 0 ? [e] : [];
    } catch {
      return [];
    }
  });
}

/** One AGG event read whole, and its markets' own ids (for their books) in the order the event lists them. */
async function aggOne(deps: PredictionDeps, id: string): Promise<Readonly<{ event: PredictionEvent; marketIds: readonly string[] }>> {
  const body = (await site(deps, `events/${encodeURIComponent(id)}`)) as { item?: AggWireItem };
  if (!body?.item?.event) throw new ToolError('rxn.gg has no such AGG event.');
  const event = aggToEvent(body.item, true);
  const ids = new Map<string, string>();
  for (const m of body.item.event.markets) for (const o of m.outcomes) ids.set(`agg:${o.id}`, m.id);
  return { event, marketIds: event.markets.map((m) => ids.get(m.yes.coin) ?? '') };
}

type Book = Readonly<{ yes: { bids: PredictLevel[]; asks: PredictLevel[] }; no: { bids: PredictLevel[]; asks: PredictLevel[] }; venues: readonly string[] }>;

const levels = (raw: unknown, depth: number): PredictLevel[] =>
  (Array.isArray(raw) ? raw : [])
    .map((l) => ({ price: Number((l as { price?: unknown; px?: unknown }).price ?? (l as { px?: unknown }).px), size: Number((l as { size?: unknown; sz?: unknown }).size ?? (l as { sz?: unknown }).sz) }))
    .filter((l) => l.price > 0 && l.price < 1 && l.size > 0)
    .slice(0, depth);
const flip = (l: PredictLevel): PredictLevel => ({ price: Math.round((1 - l.price) * 1e6) / 1e6, size: l.size });

/** A HIP-4 market's book: Yes's own, and No as its complement — one book, as the tab reads it. */
async function hipBook(deps: PredictionDeps, coin: string, depth: number): Promise<Book> {
  const raw = (await deps.hl.info({ type: 'l2Book', coin })) as { levels?: [unknown, unknown] } | null;
  const bids = levels(raw?.levels?.[0], depth);
  const asks = levels(raw?.levels?.[1], depth);
  return { yes: { bids, asks }, no: { bids: asks.map(flip), asks: bids.map(flip) }, venues: ['hyperliquid'] };
}

async function aggBookOf(deps: PredictionDeps, marketId: string, binary: boolean, depth: number): Promise<Book> {
  const body = (await site(deps, `book?market=${encodeURIComponent(marketId)}${binary ? '&binary=1' : ''}`)) as { book?: { yes?: { bids?: unknown; asks?: unknown }; no?: { bids?: unknown; asks?: unknown } }; venues?: unknown };
  const b = body?.book;
  return {
    yes: { bids: levels(b?.yes?.bids, depth), asks: levels(b?.yes?.asks, depth) },
    no: { bids: levels(b?.no?.bids, depth), asks: levels(b?.no?.asks, depth) },
    venues: Array.isArray(body?.venues) ? (body.venues as unknown[]).filter((v): v is string => typeof v === 'string') : [],
  };
}

async function eventById(deps: PredictionDeps, id: string): Promise<Readonly<{ event: PredictionEvent; marketIds: readonly string[] | null }>> {
  if (!ID.test(id)) throw new ToolError('Name an event by the id list_prediction_events gives: «o123», «q45» or «agg:…».');
  if (sourceOf(id) === 'agg') return aggOne(deps, id);
  const event = (await hipEvents(deps)).find((e) => e.id === id);
  if (!event) throw new ToolError('No open Hyperliquid outcome market has this id now; it may have settled. list_prediction_events gives the open ones.');
  return { event, marketIds: null };
}

/* ------------------------------------------------------------------ views */

function eventView(e: PredictionEvent, siteUrl: string, most = 5) {
  return {
    id: e.id,
    source: sourceOf(e.id),
    venues: e.agg?.venues ?? ['hyperliquid'],
    title: e.title,
    kind: e.kind,
    closesAt: iso(e.closesAt),
    volumeUsd: e.volume,
    markets: e.markets.slice(0, most).map((m, i) => ({ market: i, label: m.label, yes: { side: m.yes.label, chance: r4(m.mid) }, no: { side: m.no.label, chance: m.mid === null ? null : r4(1 - m.mid) } })),
    moreMarkets: Math.max(0, (e.agg?.marketCount ?? e.markets.length) - most),
    url: `${siteUrl}/trade?tab=predictions&event=${encodeURIComponent(e.id)}`,
  };
}

const marketAt = (e: PredictionEvent, i: unknown) => {
  const at = typeof i === 'number' && Number.isInteger(i) ? i : 0;
  const m = e.markets[at];
  if (!m) throw new ToolError(`This event has ${e.markets.length} market${e.markets.length === 1 ? '' : 's'}: market is 0 to ${e.markets.length - 1}.`);
  return { at, m };
};

/* ------------------------------------------------------------------ tools */

export function predictionTools(deps: PredictionDeps): readonly Tool[] {
  const siteUrl = deps.site.replace(/\/+$/, '');
  return [
    {
      name: 'list_prediction_events',
      title: 'Prediction events with chances',
      description:
        'Open prediction events on rxn.gg with each market’s chance (0–1, the mid of its Yes): Hyperliquid’s own outcome markets and the venues AGG aggregates (Polymarket, Limitless and others). Filter by source and words. Each event has an id for get_prediction_event and preview_prediction_buy, its close time, volume and its link on rxn.gg. Facts, not advice.',
      inputSchema: obj({ source: oneOf('Which markets: all (default), hyperliquid or agg.', ['all', 'hyperliquid', 'agg']), query: str('Words to look for in the title, e.g. "Fed" or "Bitcoin".', { maxLength: 80 }), limit: int('How many events, 1–25 (default 10).', { minimum: 1, maximum: 25 }) }),
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const source = (args.source as string | undefined) ?? 'all';
        const query = typeof args.query === 'string' && args.query.trim() ? args.query.trim() : null;
        const limit = typeof args.limit === 'number' ? args.limit : 10;
        const warnings: string[] = [];
        const words = query?.toLowerCase().split(/\s+/) ?? [];
        const match = (e: PredictionEvent) => words.every((w) => e.title.toLowerCase().includes(w));
        const [hip, agg] = await Promise.all([
          source === 'agg' ? Promise.resolve([]) : hipEvents(deps).catch((error: unknown) => (warnings.push(`Hyperliquid: ${(error as Error).message}`), [] as PredictionEvent[])),
          source === 'hyperliquid' ? Promise.resolve([]) : aggList(deps, query, Math.min(50, limit * 2)).catch((error: unknown) => (warnings.push(`AGG: ${(error as Error).message}`), [] as PredictionEvent[])),
        ]);
        const now = deps.now();
        const open = (e: PredictionEvent) => e.closesAt === null || e.closesAt > now;
        const events = [...hip.filter((e) => open(e) && match(e)).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)), ...agg.filter((e) => open(e) && match(e))];
        /* One source then the other, alternately, so neither crowds the other out of a short list. */
        const h = events.filter((e) => sourceOf(e.id) === 'hyperliquid');
        const a = events.filter((e) => sourceOf(e.id) === 'agg');
        const mixed: PredictionEvent[] = [];
        for (let i = 0; mixed.length < limit && (i < h.length || i < a.length); i += 1) {
          if (h[i]) mixed.push(h[i]!);
          if (a[i] && mixed.length < limit) mixed.push(a[i]!);
        }
        return { data: { events: mixed.map((e) => eventView(e, siteUrl)), asOf: new Date(now).toISOString(), sources: [source !== 'agg' ? SOURCE_HL : null, source !== 'hyperliquid' ? SOURCE_AGG : null].filter(Boolean), warnings } };
      },
    },
    {
      name: 'get_prediction_event',
      title: 'One prediction event with its book',
      description:
        'One prediction event by its id (from list_prediction_events): every market with its chance, the rules where the venue states them, and the book of one market — Yes and No, bids and asks, price 0–1 and shares at each level. A share pays $1 if its side wins. Facts, not advice.',
      inputSchema: obj({ id: str('The event id: «o123», «q45» or «agg:…».', { maxLength: 130 }), market: int('Which market of the event for the book, from 0 (default 0).', { minimum: 0, maximum: 200 }), depth: int('Levels a side, 1–20 (default 10).', { minimum: 1, maximum: 20 }) }, ['id']),
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const id = String(args.id);
        const depth = typeof args.depth === 'number' ? args.depth : 10;
        const { event, marketIds } = await eventById(deps, id);
        const { at, m } = marketAt(event, args.market);
        const book = marketIds ? await aggBookOf(deps, marketIds[at] ?? '', true, depth) : await hipBook(deps, m.yes.coin, depth);
        return {
          data: {
            event: { ...eventView(event, siteUrl, 50), rules: event.agg?.rules ?? event.resolution ?? null },
            book: { market: at, label: m.label, yes: { side: m.yes.label, ...book.yes }, no: { side: m.no.label, ...book.no }, venues: book.venues, note: 'Price is per share, 0–1; a share pays $1 if its side wins. No is read as the complement of Yes where the venues trade one book.' },
            asOf: new Date(deps.now()).toISOString(),
            source: marketIds ? SOURCE_AGG : SOURCE_HL,
          },
        };
      },
    },
    {
      name: 'get_prediction_positions',
      title: 'Prediction positions of an address',
      description:
        'The outcome shares a public address holds on Hyperliquid’s own prediction markets: each event and side, shares, what they cost, what they bring at the best bid now less the sale’s fees, and the profit or loss. Positions held through AGG (Polymarket and the other venues) sit in the person’s signed-in account on rxn.gg and are not public: the answer says so. Read only — nothing is signed.',
      inputSchema: obj({ address: address() }, ['address']),
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const who = String(args.address).toLowerCase();
        const rows = await readHeld(who, (body) => deps.hl.info(body), deps.outcomeBuyFee === true);
        if (rows === null) return { data: 'Hyperliquid did not answer the account’s balances as it should; try again in a moment.', error: true };
        return {
          data: {
            address: who,
            hyperliquid: rows.map((r) => ({ event: r.eventId, title: r.title, side: r.sideLabel, shares: r.shares, costUsd: r2(r.cost), bid: r.bid, valueUsd: r2(r.value), pnlUsd: r2(r.pnl), pnlPct: r4(r.pnlPct), url: r.eventId ? `${siteUrl}/trade?tab=predictions&event=${encodeURIComponent(r.eventId)}` : null })),
            agg: { readable: false, why: 'Shares bought through AGG are held in the person’s own AGG account, behind their wallet sign-in on rxn.gg; no public read shows them. The person sees them in Predictions → Mine.' },
            asOf: new Date(deps.now()).toISOString(),
            source: SOURCE_HL,
          },
        };
      },
    },
    {
      name: 'preview_prediction_buy',
      title: 'Preview a prediction buy',
      description:
        'The figures of buying one side of a prediction market for a sum, before anyone signs: shares, average and worst price off the book now, RXN’s fee, the venue’s fees where they are known, the total, what it pays if the side wins and what is lost if it does not — and a link that opens the event on rxn.gg, where the person reviews the ticket and signs it themselves. This tool buys nothing and no tool here can: the agent drafts, the person signs. Facts, not advice.',
      inputSchema: obj({ id: str('The event id: «o123», «q45» or «agg:…».', { maxLength: 130 }), market: int('Which market of the event, from 0 (default 0).', { minimum: 0, maximum: 200 }), side: oneOf('Yes (the first side) or no (the second).', ['yes', 'no']), usd: num('The sum to spend, fees in, in USD.', { exclusiveMinimum: 0, maximum: 100_000 }) }, ['id', 'side', 'usd']),
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const id = String(args.id);
        const usd = Number(args.usd);
        const side = args.side === 'no' ? 'no' : 'yes';
        const { event, marketIds } = await eventById(deps, id);
        const { at, m } = marketAt(event, args.market);
        const agg = marketIds !== null;
        const book = agg ? await aggBookOf(deps, marketIds[at] ?? '', true, 20) : await hipBook(deps, m.yes.coin, 20);
        const asks = side === 'yes' ? book.yes.asks : book.no.asks;
        const hipRate = outcomeBuyRxnRate(deps.outcomeBuyFee === true);
        const p = predictBuyPreview(agg ? { asks, spendUsd: usd, rxnBips: AGG_FEE_BIPS, venueBuyRate: null, settleRate: 0, wholeShares: false } : { asks, spendUsd: usd, rxnBips: hipRate * 10_000, venueBuyRate: 0, settleRate: settleRate(m.feeScale), wholeShares: true });
        const sideName = side === 'yes' ? m.yes.label : m.no.label;
        const warnings: string[] = [];
        if (p.problem === 'NO_ASKS') warnings.push('No one sells this side now: nothing would fill.');
        if (p.problem === 'TOO_SMALL') warnings.push('The sum is under the price of one share here.');
        if (p.short) warnings.push('The book runs out before the sum is spent: only part would fill at these prices.');
        if (!agg && p.totalUsd > 0 && p.totalUsd < 10) warnings.push('Hyperliquid takes orders worth at least $10.');
        if (agg) warnings.push('The venues’ own fees are not in the book: rxn.gg’s ticket states them, with RXN’s fee as AGG charges it, before the person signs. One order there is capped by the site.');
        return {
          data: {
            previewOnly: true,
            event: { id: event.id, title: event.title, market: at, label: m.label, side: sideName, venues: book.venues },
            spendUsd: usd,
            shares: Math.round(p.shares * 100) / 100,
            avgPrice: r4(p.avgPrice),
            worstPrice: p.worstPrice,
            contractsUsd: r2(p.contractsUsd),
            fees: { rxnUsd: r4(p.rxnFeeUsd), rxnRate: agg ? AGG_FEE_BIPS / 10_000 : hipRate, venueUsd: p.venueFeeUsd, settlementRateIfWins: agg ? null : settleRate(m.feeScale) },
            totalUsd: r2(p.totalUsd),
            ifWins: { payoutUsd: r2(p.payoutIfWinsUsd), netUsd: p.netIfWinsUsd },
            ifLoses: { netUsd: p.netIfLosesUsd },
            draft: { url: `${siteUrl}/trade?tab=predictions&event=${encodeURIComponent(event.id)}`, signedBy: 'the person, on rxn.gg', note: `Open the link, pick ${sideName}, enter $${usd}, check the ticket and sign it yourself. The agent cannot place it.` },
            warnings,
            asOf: new Date(deps.now()).toISOString(),
            source: agg ? SOURCE_AGG : SOURCE_HL,
          },
        };
      },
    },
  ];
}
