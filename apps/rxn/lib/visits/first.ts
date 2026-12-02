/**
 * The newcomer's funnel: each step counted once a browser, never once a day. The site's own counter
 * (`visits.ts`) keeps day keys — the same person is a new visitor every day — so a funnel of those sums compares
 * different things. This one asks the browser instead:
 *
 * - **The mark** — `localStorage` `rxn.first.v1`, kept by this browser alone and never sent: which of the steps it has
 *   already told the counter, its cohort, and the UTC day it was last here. No id, no address, no wallet: nothing in it
 *   names a person, and nothing ties one browser's counts to another's on the server.
 * - **The steps**, in order: the first visit, the terminal opened, a wallet connected, the key and RXN's fee approved
 *   (ready to trade), money on the Hyperliquid account (only the fact, never the sum), the first order, the first trade.
 *   A step is sent once — the first time this browser takes it — as one word of a closed list (`n:wallet`); the server
 *   adds one to the day's count of that word. A browser that clears its data is a new one again: the funnel counts
 *   browsers, not people.
 * - **Two cohorts.** A browser seen for the first time with nothing of the site in it is new (`n`); one that already
 *   holds the site's data — a wallet connected before, settings, Demo — was here before this count began (`r`): its
 *   steps are counted apart, so old traders do not fill the newcomer's funnel. A browser that comes back on another day
 *   says so once that day (`back`): returning visitors, a count of their own.
 * - **The path in Demo** (`lib/path/words.ts`): the newcomer's five steps in Demo said the same way — the path
 *   seen, each of its steps done, finished or closed before the end — each once a browser, as `n:path-trade`. Kept in
 *   the same mark (`p`); the path's own memory is Demo's (`rxn.practice.path.v1`), never sent.
 * - **The deposit's one card** (`components/trading/QuickDeposit.tsx`): the card seen with an offer on it —
 *   money on Hyperliquid to trade, or one move from the wallet (`n:dep-card`) — and its one button pressed
 *   (`n:dep-tap`), each once a browser; kept in the same mark (`d`). Between «wallet» and «funded», they say whether the
 *   offer was seen and taken.
 * - **Not kept, not counted.** A browser that cannot keep the mark (private mode, storage full or blocked) sends no step:
 *   without the mark every view would look like a first visit. A browser that asks not to be tracked sends nothing.
 *
 * Pure but for the page's functions in `components/Visit.tsx`. Relative imports only: `node --test` imports this module.
 */

import { PATH_WORDS, type PathWord } from '../path/words.ts';

export const FIRST_KEY = 'rxn.first.v1';

export const FIRSTS = ['visit', 'terminal', 'wallet', 'ready', 'funded', 'order', 'trade'] as const;
export type First = (typeof FIRSTS)[number];

/** `n` — new: nothing of the site in the browser when first seen; `r` — was here before the count began. */
export const COHORTS = ['n', 'r'] as const;
export type Cohort = (typeof COHORTS)[number];

/** The steps the terminal reports (`visit` and `terminal` come with a page's view). */
export const TERMINAL_FIRSTS = ['wallet', 'ready', 'funded', 'order', 'trade'] as const satisfies readonly First[];
export type TerminalFirst = (typeof TERMINAL_FIRSTS)[number];

/** The deposit's one card: seen with an offer on it, and its button pressed. */
export const DEPOSIT_WORDS = ['card', 'tap'] as const;
export type DepositWord = (typeof DEPOSIT_WORDS)[number];

/** Every word a page may send: a cohort's step, a step of the path in Demo, the deposit card's, or a return on another day. */
export const FIRST_FIELDS: readonly string[] = [...COHORTS.flatMap((c) => [...FIRSTS.map((s) => `${c}:${s}`), ...PATH_WORDS.map((w) => `${c}:path-${w}`), ...DEPOSIT_WORDS.map((w) => `${c}:dep-${w}`)]), 'back'];
export const isFirstField = (value: unknown): value is string => typeof value === 'string' && FIRST_FIELDS.includes(value);

/** `p` — the path's words already said; `d` — the deposit card's; each absent until the first of them. */
export type FirstMark = Readonly<{ c: Cohort; l: string; s: readonly First[]; p?: readonly PathWord[]; d?: readonly DepositWord[] }>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What the browser kept, if it is whole; null otherwise (a mark that is not one is as if there were none). */
export function parseFirst(raw: string | null): FirstMark | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as { c?: unknown; l?: unknown; s?: unknown; p?: unknown; d?: unknown };
    if (!(COHORTS as readonly unknown[]).includes(m.c) || typeof m.l !== 'string' || !DAY.test(m.l) || !Array.isArray(m.s)) return null;
    const said = Array.isArray(m.p) ? PATH_WORDS.filter((w) => (m.p as unknown[]).includes(w)) : [];
    const card = Array.isArray(m.d) ? DEPOSIT_WORDS.filter((w) => (m.d as unknown[]).includes(w)) : [];
    return { c: m.c as Cohort, l: m.l, s: FIRSTS.filter((st) => (m.s as unknown[]).includes(st)), ...(said.length ? { p: said } : {}), ...(card.length ? { d: card } : {}) };
  } catch {
    return null;
  }
}

export type Marked = Readonly<{ mark: FirstMark; fields: readonly string[] }>;

/**
 * A view of a page: the mark after it, and the words it says. The first view ever: the visit, in the cohort the browser's
 * own data tells (`earlier` — the site's data was there before the mark); a view on a later UTC day than the last: a
 * return; the first view of the terminal: its step. Nothing new — no words.
 */
export function onView(mark: FirstMark | null, today: string, terminal: boolean, earlier: boolean): Marked {
  const fields: string[] = [];
  let m: FirstMark;
  if (!mark) {
    m = { c: earlier ? 'r' : 'n', l: today, s: ['visit'] };
    fields.push(`${m.c}:visit`);
    if (earlier) fields.push('back');
  } else {
    m = mark;
    if (mark.l < today) {
      fields.push('back');
      m = { ...m, l: today };
    }
  }
  if (terminal && !m.s.includes('terminal')) {
    m = { ...m, s: FIRSTS.filter((st) => st === 'terminal' || m.s.includes(st)) };
    fields.push(`${m.c}:terminal`);
  }
  return { mark: m, fields };
}

/** A step of the terminal: said once a browser — and only by a browser whose visit was counted (it has a mark). */
export function onStep(mark: FirstMark | null, step: TerminalFirst): Marked | null {
  if (!mark || mark.s.includes(step)) return null;
  return { mark: { ...mark, s: FIRSTS.filter((st) => st === step || mark.s.includes(st)) }, fields: [`${mark.c}:${step}`] };
}

/**
 * Words of the path in Demo: those not said before, in the path's order — said once a browser, and only by a
 * browser whose visit was counted (it has a mark). Null — nothing new.
 */
export function onPath(mark: FirstMark | null, words: readonly PathWord[]): Marked | null {
  if (!mark) return null;
  const said = mark.p ?? [];
  const fresh = PATH_WORDS.filter((w) => words.includes(w) && !said.includes(w));
  if (!fresh.length) return null;
  return { mark: { ...mark, p: PATH_WORDS.filter((w) => fresh.includes(w) || said.includes(w)) }, fields: fresh.map((w) => `${mark.c}:path-${w}`) };
}

/**
 * A word of the deposit's one card: said once a browser, and only by a browser whose visit was counted (it has
 * a mark). Null — said before.
 */
export function onDeposit(mark: FirstMark | null, word: DepositWord): Marked | null {
  if (!mark) return null;
  const said = mark.d ?? [];
  if (said.includes(word)) return null;
  return { mark: { ...mark, d: DEPOSIT_WORDS.filter((w) => w === word || said.includes(w)) }, fields: [`${mark.c}:dep-${word}`] };
}

/**
 * Whether a browser already holds the site's data — what makes a first-seen browser one that was here before. Read once
 * as the page's code loads, before any of the page writes its own: the tag and the partner's code a link brings, and
 * what lives only for the tab, are not a sign of an earlier visit.
 */
export function earlierOf(keys: readonly string[], traderMark: boolean): boolean {
  if (traderMark) return true;
  return keys.some((k) => (k.startsWith('rxn.') || k.startsWith('rxn:')) && !k.startsWith('rxn.ref.') && !k.startsWith('rxn.partner.') && !k.startsWith('rxn.first.'));
}
