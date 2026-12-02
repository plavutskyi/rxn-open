/**
 * The predictions a person holds through AGG — Polymarket, Limitless and the other venues AGG routes to —
 * read from RXN's own AGG account route, as «Mine» lists them beside Hyperliquid's: the event, the side, the shares,
 * what a share cost on average and fetches now, the worth and the result, and what a sale needs — the venue's own
 * outcome id, which AGG's quote of a sale takes. A market AGG says is decided is apart: its result, and nothing to sell.
 *
 * `parseAggHeld` is pure; `readAggHeld` asks RXN's own routes, same site, only for the wallet signed in on Predictions
 * in this browser — the address on screen — and never another's (the server refuses it besides).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { appModeOf, fundsModeOf, notRealMoney, type AppMode } from './agg-money.ts';

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** Where AGG keeps its images: an image from anywhere else is not drawn. */
const AGG_IMAGES = 'https://storage.googleapis.com';

export type AggHeld = Readonly<{
  /**
   * One row per outcome held, unique: the venue outcome ids AGG holds it under (a market's own outcome, never shared with
   * another market of the same event); without them, the event, the market's question and the label.
   */
  id: string;
  /** The event as the Predictions tab opens it (`agg:<AGG event id>`); null when AGG names none. */
  eventId: string | null;
  question: string;
  /** The side held, as AGG labels it («Yes», «No», a name). */
  side: string;
  shares: number;
  /** What a share cost on average; null where AGG states none. */
  average: number | null;
  /** What a share fetches now; null where AGG states none. */
  price: number | null;
  /** The shares at the price now, as AGG values them. */
  value: number;
  /** What they cost: average × shares; null without an average. */
  cost: number | null;
  pnl: number;
  pnlPct: number | null;
  /** The venue outcome id AGG's quote of a sale takes — the venue holding the most of these shares. */
  outcomeId: string | null;
  /** The shares a sale through `outcomeId` takes: those that venue holds; every share where AGG names no venue's size. */
  sellable: number;
  /** The venues the shares are held on, the most first. */
  venues: readonly string[];
  image: string | null;
  /** Decided by AGG's word: won, lost, or settled without a side named (null); null while the market is open. */
  settled: Readonly<{ won: boolean | null; result: number | null }> | null;
}>;

export type AggAccount = Readonly<{ cash: number; rows: readonly AggHeld[] }>;

/** Market states AGG words a decided market with. */
const DECIDED = /^(resolved|settled|finalized|closed|redeemable|redeemed)$/i;

/** `/api/predictions/agg/account`'s positions, one row per outcome held; null when it is not that answer. */
export function parseAggHeld(body: unknown): AggAccount | null {
  const b = record(body);
  const balance = record(b?.balance);
  if (!b || !balance) return null;
  const cash = num(balance.cashBalance) ?? num(balance.available) ?? num(balance.total) ?? 0;
  const rows: AggHeld[] = [];
  for (const rawPosition of Array.isArray(b.positions) ? (b.positions as unknown[]) : []) {
    const p = record(rawPosition);
    const question = text(p?.question);
    if (!p || !question) continue;
    const eventKey = text(p.eventId) ?? text(p.venueEventId) ?? question;
    const marketDecided = DECIDED.test(String(p.marketStatus ?? '')) || p.status === 'closed';
    for (const rawOutcome of Array.isArray(p.outcomes) ? (p.outcomes as unknown[]) : []) {
      const o = record(rawOutcome);
      const shares = num(o?.totalSize);
      if (!o || shares === null || shares <= 0) continue;
      const average = num(o.avgEntryPrice);
      const price = num(o.currentPrice);
      const value = num(o.totalValue) ?? (price !== null ? shares * price : 0);
      const cost = average !== null && average > 0 ? average * shares : null;
      const pnl = num(o.unrealizedPnl) ?? (cost !== null ? value - cost : 0);
      const pct = num(o.unrealizedPnlPercent);
      const venues = (Array.isArray(o.venues) ? (o.venues as unknown[]) : [])
        .map(record)
        .filter((v): v is Record<string, unknown> => v !== null && text(v.venue) !== null)
        .sort((a, z) => (num(z.size) ?? 0) - (num(a.size) ?? 0));
      const winner = typeof o.winner === 'boolean' ? o.winner : null;
      const decided = winner !== null || marketDecided;
      /* A decided outcome pays a dollar a share when it won and nothing when it lost: the result against what it cost. */
      const settledResult = cost === null ? null : winner === true ? shares - cost : winner === false ? -cost : null;
      const image = text(p.image);
      /* «Yes» of one market and «Yes» of another in the same event are two rows: the key is the market's outcome. */
      const outcomeIds = venues.map((v) => text(v.outcomeId)).filter((id): id is string => id !== null);
      rows.push({
        id: outcomeIds.length > 0 ? `outcome:${[...outcomeIds].sort().join('+')}` : `market:${eventKey}:${question}:${String(o.label ?? '')}`,
        eventId: text(p.eventId) ? `agg:${text(p.eventId)}` : null,
        question,
        side: text(o.label) ?? '',
        shares,
        average: average !== null && average > 0 ? average : null,
        price: price !== null && price >= 0 ? price : null,
        value,
        cost,
        pnl,
        pnlPct: pct !== null ? pct / 100 : cost ? pnl / cost : null,
        outcomeId: venues.length > 0 ? text(venues[0]!.outcomeId) : null,
        sellable: venues.length > 0 && (num(venues[0]!.size) ?? 0) > 0 ? Math.min(shares, num(venues[0]!.size)!) : shares,
        venues: venues.map((v) => text(v.venue)!),
        image: image && image.startsWith(`${AGG_IMAGES}/`) ? image : null,
        settled: decided ? { won: winner, result: settledResult } : null,
      });
    }
  }
  return { cash, rows: rows.sort((a, z) => z.value - a.value) };
}

type Fetch = typeof fetch;

/**
 * AGG's app mode, as RXN's status names it: «live» — real money; «paper» — AGG's paper trading, made-up money on real
 * markets; «unknown» — the status names none. One reader for the whole tab: the money card's (`agg-money.ts`).
 */
export type AggMode = AppMode;

/**
 * What RXN's AGG status says this browser may do: the wallet signed in, whether trading is open on this deployment, AGG's
 * mode, and `funds` — the money the positions were read in (the account's `balanceMode`), which is what their rows and
 * sum are marked by; `feeBips` — RXN's rate here, the most a fee of RXN's may take.
 */
export type AggSession = Readonly<{ wallet: string; trading: boolean; selfCustody: boolean; maxOrderUsd: number | null; mode: AggMode; funds: AggMode; feeBips?: number | null }>;

/** The mode in RXN's AGG status (`appMode`): anything but «live» or «paper», or none, is unknown. */
export const aggModeOf = (status: unknown): AggMode => appModeOf(record(status));

/**
 * Whether the positions are to be called made-up money: read on paper, or in money not known to be real. A session
 * without `funds` (an older answer) goes by AGG's mode.
 */
export const aggPaper = (session: Partial<Pick<AggSession, 'mode' | 'funds'>> | null): boolean => notRealMoney(session?.funds ?? session?.mode ?? 'unknown');

/**
 * What a sale through AGG filled, by AGG's own word on its orders (`actualShares`, `filledUsd` — for a sale, what it
 * brought, the venue's fee out): the shares sold and the dollars, each null where AGG states none.
 */
export function aggFilled(execution: unknown): Readonly<{ shares: number | null; usd: number | null }> {
  const orders = record(execution)?.orders;
  let shares: number | null = null;
  let usd: number | null = null;
  for (const raw of Array.isArray(orders) ? (orders as unknown[]) : []) {
    const o = record(raw);
    const s = num(o?.actualShares);
    const u = num(o?.filledUsd);
    if (s !== null && s > 0) shares = (shares ?? 0) + s;
    if (u !== null && u > 0) usd = (usd ?? 0) + u;
  }
  return { shares: shares === null ? null : Math.round(shares * 1e6) / 1e6, usd };
}

/**
 * The person's AGG positions, for the address on screen when it is the wallet signed in on Predictions in this browser:
 * null otherwise — signed out, another wallet's session, AGG off on this deployment, or a read that failed.
 */
export async function readAggHeld(address: string, fetchImpl: Fetch = fetch): Promise<(AggAccount & Readonly<{ session: AggSession }>) | null> {
  const me = address.toLowerCase();
  try {
    const status = await fetchImpl('/api/predictions/agg/status', { cache: 'no-store', credentials: 'same-origin' });
    if (!status.ok) return null;
    const s = record(await status.json());
    if (s?.account !== true || typeof s.wallet !== 'string' || s.wallet.toLowerCase() !== me) return null;
    const response = await fetchImpl(`/api/predictions/agg/account?wallet=${me}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) return null;
    const body = record(await response.json());
    if (typeof body?.wallet !== 'string' || body.wallet.toLowerCase() !== me) return null;
    const read = parseAggHeld(body);
    if (!read) return null;
    /* The positions are marked by the money they were read in; an answer that does not say goes by AGG's mode. */
    const funds = body.balanceMode === 'live' || body.balanceMode === 'paper' ? fundsModeOf(body) : aggModeOf(s);
    return { ...read, session: { wallet: me, trading: s.trading === true && body.trading !== false, selfCustody: s.selfCustody === true, maxOrderUsd: num(s.maxOrderUsd), mode: aggModeOf(s), funds, ...(num(s.feeBips) !== null ? { feeBips: num(s.feeBips) } : {}) } };
  } catch {
    return null;
  }
}
