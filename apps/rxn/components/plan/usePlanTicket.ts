'use client';

import { create } from 'zustand';
import { weekBounds, type PlanEntry, type Side } from '../../engine/plan.ts';
import { hlFetch } from '@/lib/market/info';
import { useJournalEntries } from '@/lib/portfolio/journal-entries';
import { blankDraft, currentDraft, draftKey, type PlanDraft, type UseFields } from '@/lib/plan/ticket-plan';
import { createTrendReader, type TrendRead } from '@/lib/plan/trend-read';
import { readAccountWeek, stale, WEEK_READ, type AccountRows } from '@/lib/plan/week-read';
import { info } from '@/lib/trading/venue';

/**
 * «Plan first» in the ticket as the page holds it: the card's drafts, by market and side, for this visit only
 * (never kept on the device: a plan is for the trade at hand); whether the card is open; the three lights of each market
 * read (`lib/plan/trend-read.ts`); and the account's week when a rule asks for it (`lib/plan/week-read.ts`). What a sent
 * trade opened with goes to the trader journal's entries (`lib/portfolio/journal-entries.ts`), its one source of plans.
 */

/** The trend's candles: the page's one reader of Hyperliquid's public lists, shared and kept a while. */
const trendReader = createTrendReader({ info: (body) => info(body, undefined, hlFetch) });

/** The device's offset from UTC at a moment: the week and the night are the device's own. */
export const deviceOffset = (at: number): number => new Date(at).getTimezoneOffset();

/**
 * The account's week as read: its rows; or when a read failed (asked again after `WEEK_READ.retryMs`); or the week — by its
 * start — that cannot be counted whole (more trades than are read, a fee in another token): never asked again that week.
 */
type Rows = Readonly<{ owner: string; rows: AccountRows | null; failedAt: number | null; uncountable: number | null }>;

/**
 * A plan in a ticket: where, and the size it last put there — a size the person typed over ends the following; in the
 * professional ticket, every field «Use» put (`put`): any of them the person changed ends it too.
 */
export type Applied = Readonly<{ coin: string; side: Side; at: 'pro' | 'simple'; amount: string; put: UseFields | null }>;

type PlanTicketState = Readonly<{
  drafts: Readonly<Record<string, PlanDraft>>;
  /** The card is open: a tap on its line, or «Plan only» on. */
  open: boolean;
  /** The side the simple ticket's card plans: the simple ticket has both buttons at once. */
  simpleSide: Side;
  trend: Readonly<Record<string, TrendRead>>;
  rows: Rows | null;
  /**
   * The plan put in a ticket by «Use», by market and side: the ticket follows it — only its size, as the plan of now
   * resizes with the price, and only while what «Use» put stands as it put it; the simple ticket sends its stop and take.
   */
  applied: Applied | null;
  edit: (coin: string, side: Side, patch: Partial<Omit<PlanDraft, 'coin' | 'side' | 'at'>>) => void;
  clear: (coin: string, side: Side) => void;
  setOpen: (open: boolean) => void;
  setSimpleSide: (side: Side) => void;
  apply: (applied: Applied | null) => void;
  /** A trade opened from the ticket was sent: what it had at its press — the plan of that moment or none, and the market. */
  entered: (entry: PlanEntry, owner: string) => void;
  readTrend: (coin: string) => Promise<void>;
  readRows: (owner: string, deposits: boolean, newestFill: number | null) => Promise<void>;
}>;

let rowsFlying: Promise<void> | null = null;

export const usePlanTicket = create<PlanTicketState>((set, get) => ({
  drafts: {},
  open: false,
  simpleSide: 'long',
  trend: {},
  rows: null,
  applied: null,
  edit(coin, side, patch) {
    const now = Date.now();
    const key = draftKey(coin, side);
    /* A draft past its time starts blank: an old «why» is not this trade's. */
    const base = currentDraft(get().drafts[key], coin, side, now) ?? blankDraft(coin, side, now);
    set({ drafts: { ...get().drafts, [key]: { ...base, ...patch, coin, side, at: now } } });
  },
  clear(coin, side) {
    const { [draftKey(coin, side)]: _gone, ...rest } = get().drafts;
    set({ drafts: rest });
  },
  setOpen: (open) => set({ open }),
  setSimpleSide: (simpleSide) => set({ simpleSide }),
  apply: (applied) => set({ applied }),
  entered(entry, owner) {
    /* The journal keeps what the trade opened with, by the wallet that sent it. */
    useJournalEntries.getState().keep(owner, entry);
    /* A trade opened on a plan used it: the next trade there starts from a blank card. */
    const { [draftKey(entry.coin, entry.side)]: _used, ...drafts } = get().drafts;
    const applied = get().applied;
    set({ drafts: entry.plan ? drafts : get().drafts, applied: entry.plan && applied?.coin === entry.coin && applied.side === entry.side ? null : applied });
  },
  async readTrend(coin) {
    const read = await trendReader.read(coin);
    set({ trend: { ...get().trend, [coin]: read } });
  },
  async readRows(owner, deposits, newestFill) {
    const now = Date.now();
    const held = get().rows;
    const mine = held && held.owner.toLowerCase() === owner.toLowerCase() ? held : null;
    if (mine?.uncountable != null && mine.uncountable === weekBounds(now, deviceOffset).since) return;
    if (mine?.failedAt != null && now - mine.failedAt < WEEK_READ.retryMs) return;
    if (mine?.rows && (deposits ? mine.rows.ledger !== null : true) && !stale(mine.rows, now, deviceOffset, newestFill)) return;
    if (rowsFlying) return rowsFlying;
    rowsFlying = readAccountWeek((body) => info(body), owner, now, deviceOffset, deposits)
      .then((read) => set({ rows: { owner, rows: read.rows, failedAt: read.unread === 'failed' ? Date.now() : null, uncountable: read.unread === 'uncountable' ? weekBounds(now, deviceOffset).since : null } }))
      .finally(() => {
        rowsFlying = null;
      });
    return rowsFlying;
  },
}));
