'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { hasTraderMarkHere } from '@/lib/route';
import { pageOf } from '@/lib/visits/entry';
import { earlierOf, FIRST_KEY, onDeposit, onPath, onStep, onView, parseFirst, type DepositWord, type FirstMark, type TerminalFirst } from '@/lib/visits/first';
import type { PathWord } from '@/lib/path/words';

/**
 * The site's own count of visits (`lib/visits/visits.ts`): a view when a page opens, a beat every four
 * minutes while it stays in front (it was two — «now» counts the last two five-minute buckets, and a beat at
 * most four minutes apart is in every bucket all the same, for half the store's commands). A view also says its path, and the page load's first view the host of
 * the page that linked here and the link's `ref` tag — what the count of entries reads (`lib/visits/entry.ts`); the
 * terminal adds its steps (a wallet connected, ready to trade, a Guard standing) through `visitStep`. The
 * newcomer's funnel too (`lib/visits/first.ts`): a view says the browser's first visit, its first view of the terminal and
 * a return on another day, and the terminal its first steps through `firstStep` — each once a browser, kept in this
 * browser's mark `rxn.first.v1` (no id, never sent) — and the path in Demo its steps through `pathFirst`. No cookie. Not on the admin, and not at all in a browser that asks
 * not to be tracked. Draws nothing.
 */

const BEAT_MS = 240_000;

/** The link this page load came by, read before the address bar drops its tag (`lib/ref.ts` `captureRef`). */
const firstSearch = typeof location === 'undefined' ? '' : location.search;
let entered = false;

const send = (body: Readonly<Record<string, string | number | readonly string[] | undefined>>) => {
  try {
    navigator.sendBeacon('/api/visit', JSON.stringify(body));
  } catch {
    /* A count that does not go costs the page nothing. */
  }
};

const asksNot = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === '1';
};

const referrerHost = () => {
  try {
    return document.referrer ? new URL(document.referrer).hostname.slice(0, 64) : '';
  } catch {
    return '';
  }
};

const counted = (path: string | null) => Boolean(path) && !path?.startsWith('/admin');

/** Whether the site's data was in this browser before any of this page load wrote its own: read as the code loads. */
const earlier = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return earlierOf(Object.keys(localStorage), hasTraderMarkHere());
  } catch {
    return false;
  }
})();

const today = () => new Date().toISOString().slice(0, 10);

function loadMark(): FirstMark | null {
  try {
    return parseFirst(localStorage.getItem(FIRST_KEY));
  } catch {
    return null;
  }
}

/** The mark kept, read back: a browser that cannot keep it says no step (each view would look like a first one). */
function keepMark(mark: FirstMark): boolean {
  try {
    const raw = JSON.stringify(mark);
    localStorage.setItem(FIRST_KEY, raw);
    return localStorage.getItem(FIRST_KEY) === raw;
  } catch {
    return false;
  }
}

/** The newcomer's words of a page's view: its first visit, a return on another day, its first view of the terminal. */
function viewWords(terminal: boolean): string[] {
  const { mark, fields } = onView(loadMark(), today(), terminal, earlier);
  return fields.length && keepMark(mark) ? [...fields] : [];
}

/**
 * A first step of the terminal: a wallet connected, ready to trade, money on the account, an order, a trade —
 * said once a browser, and only by a browser whose first visit was counted.
 */
export function firstStep(step: TerminalFirst): void {
  if (typeof window === 'undefined' || !counted(location.pathname) || asksNot()) return;
  const next = onStep(loadMark(), step);
  if (!next || !keepMark(next.mark)) return;
  send({ k: 'first', f: [...next.fields] });
}

/**
 * Steps of the newcomer's path in Demo: the path seen, a step done, finished or closed — each said once a
 * browser, and only by a browser whose first visit was counted, as the terminal's first steps are.
 */
export function pathFirst(words: readonly PathWord[]): void {
  if (typeof window === 'undefined' || !words.length || !counted(location.pathname) || asksNot()) return;
  const next = onPath(loadMark(), words);
  if (!next || !keepMark(next.mark)) return;
  send({ k: 'first', f: [...next.fields] });
}

/**
 * A word of the deposit's one card: seen with an offer, its button pressed — each said once a browser, and only
 * by a browser whose first visit was counted, as the terminal's first steps are.
 */
export function depositFirst(word: DepositWord): void {
  if (typeof window === 'undefined' || !counted(location.pathname) || asksNot()) return;
  const next = onDeposit(loadMark(), word);
  if (!next || !keepMark(next.mark)) return;
  send({ k: 'first', f: [...next.fields] });
}

/** A step of the terminal, counted once a page load: the server keeps distinct visitors of the day per step. */
const sent = new Set<string>();
export function visitStep(step: 'wallet' | 'ready' | 'guard'): void {
  if (typeof window === 'undefined' || sent.has(step) || !counted(location.pathname) || asksNot()) return;
  sent.add(step);
  send({ k: step });
}

export function Visit() {
  const path = usePathname();
  const on = counted(path);
  useEffect(() => {
    if (!on || asksNot()) return;
    const p = (path ?? '/').slice(0, 128);
    const words = viewWords(pageOf(p)?.kind === 'terminal');
    const f: { f?: readonly string[] } = words.length ? { f: words } : {};
    if (entered) return send({ k: 'view', p, ...f });
    entered = true;
    const ref = new URLSearchParams(firstSearch).get('ref')?.trim().toLowerCase().slice(0, 40) ?? '';
    send({ k: 'view', p, e: 1, ...(referrerHost() ? { h: referrerHost() } : {}), ...(ref ? { r: ref } : {}), ...f });
  }, [path, on]);
  useEffect(() => {
    if (!on || asksNot()) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') send({ k: 'beat' });
    }, BEAT_MS);
    return () => window.clearInterval(id);
  }, [on]);
  return null;
}
