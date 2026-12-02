/**
 * The Bots page's two lists as plain facts: what can be started in this build, and where each bot runs. Every
 * answer is what the code does — never a wish:
 *
 * - `open` — a loop in the open page: the grid on Hyperliquid, and every Demo bot. Closed, it waits; a live grid's orders
 *   stay on the exchange as they are.
 * - `exchange` — Hyperliquid runs it by itself: its own TWAP.
 * - `computer` — on the person's computer: an agent through RXN's MCP, the autopilot's DCA in RXN for the computer.
 * - `self` — an executor of RXN's own that needs no open page: not built, so nothing says it yet.
 *
 * Pure: tested by `tests/phone-bots.test.mjs`. Relative imports only.
 */

import { AGENTS_PATH, AUTOPILOT_PATH } from './places.ts';

export type Where = 'self' | 'exchange' | 'open' | 'computer';

/** The four, in the order the page explains them. */
export const WHERES: readonly Where[] = ['exchange', 'open', 'computer', 'self'];

/** What runs: the kinds a card names. */
export type BotKind = 'grid' | 'dca' | 'trend' | 'earnings' | 'legs' | 'chase' | 'twap' | 'trail';

/** Where a running bot of `kind` runs. Demo's are all the page's own loops; live, only Hyperliquid's TWAP is not. */
export function whereRuns(kind: BotKind, demo: boolean): Where {
  return !demo && kind === 'twap' ? 'exchange' : 'open';
}

export type StartId = 'agent' | 'sentence' | 'grid' | 'dca' | 'twap';

/**
 * How a start is reached here: `panel` — its form opens on this page; `link` — a page of its own (`href`); `demo` — in
 * Demo only for now; `desk` — with real money started on a computer (the desk's ticket, RXN for the computer), and tried
 * in Demo here; `soon` — not in this build.
 */
export type StartWay = 'panel' | 'link' | 'demo' | 'desk' | 'soon';

export type Start = Readonly<{ id: StartId; way: StartWay; where: Where; href?: string }>;

/** What the build has: whether it trades, and its own switches (`lib/network.ts`). */
export type BotsBuild = Readonly<{ trading: boolean; grid: boolean; pilot: boolean; sentence: boolean }>;

/**
 * The starts, in the page's order. `demo` — Demo is on in this tab; `phone` — a phone, whose ticket starts no «Algo»:
 * with real money nothing is started from a phone's page — only Demo's paper bots are.
 * A start the build lacks stays in the list and says so, so the page never promises it by silence or by a dead button.
 */
export function startsOf(build: BotsBuild, demo: boolean, phone: boolean): readonly Start[] {
  return [
    // An agent runs on the person's computer, with their own key and the budget they signed.
    { id: 'agent', way: 'link', where: 'computer', href: AGENTS_PATH },
    // One sentence drafts a bot that starts in Demo: a loop of the open page.
    build.sentence ? { id: 'sentence', way: 'link', where: 'open', href: AUTOPILOT_PATH } : { id: 'sentence', way: 'soon', where: 'open' },
    // The grid: Demo's on paper, right on the page. The live one, where the build has it, is driven by the open page too —
    // and a phone's page sleeps, so on a phone it is started on a computer, as in the ticket, and shown here once it runs.
    { id: 'grid', way: demo ? 'panel' : build.trading && build.grid ? (phone ? 'desk' : 'panel') : 'demo', where: 'open' },
    // DCA: Demo's in the page; with real money only the autopilot runs it, in RXN for the computer — a page a phone can
    // only read, so on a phone the start says so here and offers Demo instead of leading there.
    demo ? { id: 'dca', way: 'panel', where: 'open' } : build.trading && build.pilot ? (phone ? { id: 'dca', way: 'desk', where: 'computer' } : { id: 'dca', way: 'link', where: 'computer', href: AUTOPILOT_PATH }) : { id: 'dca', way: 'demo', where: 'open' },
    // TWAP: Demo's in the page; the live one is Hyperliquid's own, started in the ticket's «Algo» — which a phone's ticket leaves out.
    demo ? { id: 'twap', way: 'panel', where: 'open' } : build.trading ? { id: 'twap', way: phone ? 'desk' : 'link', where: 'exchange', ...(phone ? {} : { href: '/trade' }) } : { id: 'twap', way: 'demo', where: 'open' },
  ];
}

/**
 * Whether any start waits for a computer: started in the desk's ticket, or run there. The phone's page then says so once
 * and hands its own link over — never a dead end.
 */
export const needsComputer = (starts: readonly Start[]): boolean => starts.some((start) => start.way === 'desk' || (start.way === 'link' && start.where === 'computer'));

/** A share done as a card says it: «40%», never past 100. */
export function doneShare(done: number, total: number): string {
  if (!(total > 0) || !(done >= 0)) return '0%';
  return `${Math.min(100, Math.floor((done / total) * 100))}%`;
}

/** A signed sum of dollars as a card says it: «+$12.40», «−$3.05», «$0.00» — a loss as large as a gain. */
export function signedUsd(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return abs === '0.00' ? '$0.00' : `${value > 0 ? '+' : '−'}$${abs}`;
}

/** A sum's tone: up, down, or neither at zero. */
export function toneOf(value: number): 'up' | 'down' | 'flat' {
  return Math.abs(value) < 0.005 ? 'flat' : value > 0 ? 'up' : 'down';
}
