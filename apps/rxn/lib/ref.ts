/**
 * The `ref` tag: where a visit came from — a post on X, a button of the Telegram bot, a card, a listing —
 * written into the link (`https://rxn.gg/trade?market=BTC&ref=tg-trade`) and kept by this browser alone.
 *
 * - **A tag names a place, never a person.** A closed list: the bot's messages (`tg`, `tg-trade`…), a shared card (`pnl`,
 *   `practice`, `points`, `leaderboard`, `results`), a kind of post with the day its numbers were read
 *   (`x-listing-20261102`; the founder's own posts — `x-founder-20261117`), a partner's link (`partner`, `partner-x`…)
 *   and a site that lists RXN (`defillama`, the listing, never who clicked it). Anything else — an address, a
 *   phone, a name in a link someone wrote by hand — is ignored. A new place is a change here, never a free word.
 * - **A partner's link** (`rxn.gg/r/<code>`) keeps the partner's code beside its tag (`via`): the word the
 *   partner chose and posts in the link, never a wallet — so each partner's people are counted apart.
 * - **A visit with no tag** has a place too, which the browser names itself and no link can: typed or
 *   bookmarked (`direct`), a search engine (`search`), an article of the blog read first (`news` — the blog's pages are
 *   written without the site's script, so the first page after one is where the browser is first seen), a competition's
 *   page opened first (`contest`), or the kind of site that linked here (`site-x`, `site-telegram`… — the kind,
 *   `lib/visits/hosts.ts`, never the site's address). Only while the count is on for the browser (below), only for a
 *   browser new here — nothing of the site in it yet — and only while no tag is kept: a tag names the place better.
 * - **Kept in the browser only** (`localStorage`, no cookie: nothing rides along with requests): the place, when it came,
 *   and the steps this browser took since — opened the terminal, connected a wallet, became ready to trade, money on the
 *   account, the first trade, a position, a trade on a later day than the first (the first one's UTC day is kept for
 *   that, nothing finer), a partner confirmed, a competition joined. A new place starts afresh; a place is forgotten after
 *   30 days. The address bar drops the tag once read, so a copied link carries no one's tag. A browser that already had
 *   the trader's mark when the tag came is `known`: counted once as such, and after that only for what it signs because
 *   of the tag — a partner, a competition — never for its wallet, money or trades, which are not what the tag brought.
 * - **No third party, nothing personal.** Each step is counted once a browser, and only when the build turns the count
 *   on (`NEXT_PUBLIC_RXN_REF_TALLY=1`, with the store behind `/api/ref` — `lib/ref-tally.ts`) and the browser does not
 *   ask not to be tracked (Global Privacy Control, Do Not Track — read as the visit count reads them): then the page
 *   tells its own site the place, a partner's code and the step — no address, no id, no time finer than the day.
 *   Otherwise nothing leaves the browser, and it keeps no more than it kept before the count of places: a link's tag,
 *   when it came and the five steps of then (`STEPS_BEFORE`) — never a partner's code, the first trade's day, a newer
 *   step or a place without a tag.
 *
 * The weekly report (`apps/rxn-report`) reads the counts as a funnel per tag, the operator's overview as one table of
 * places a week. Pure but for the functions under «the page», which touch it; tested by `ref.test.mjs`. Relative imports
 * only: `node --test` imports this module directly.
 */

import { codeOf, VIA_PARAM } from './partners/code.ts';
import { hasTraderMarkHere } from './route.ts';
import { earlierOf } from './visits/first.ts';
import { HOST_CHANNELS, hostChannelOf, hostOf } from './visits/hosts.ts';

export const REF_PARAM = 'ref';

/**
 * The steps, in the funnel's order: came by the place (a browser new to trading here), opened the terminal, connected a
 * wallet, ready to trade, money on the account (the fact, never the sum), the first trade, a position opened, a trade on
 * a later UTC day than the first (`second`); two things a person signs — a partner confirmed (`partner`), a competition
 * joined (`contest`); and `known` — a browser that was trading here already when the place sent it.
 */
export const REF_STEPS = ['visit', 'terminal', 'wallet', 'ready', 'funded', 'trade', 'position', 'second', 'partner', 'contest', 'known'] as const;
export type RefStep = (typeof REF_STEPS)[number];

/** Where the browser keeps it. */
export const REF_KEY = 'rxn.ref.v1';

/** A tag lives this long in a browser. */
export const REF_DAYS = 30;
const REF_TTL_MS = REF_DAYS * 86_400_000;

/** The bot's messages (`apps/rxn-bot/src/links.ts`), and RXN's channel (`tg-channel`). */
export const TG_REFS = ['tg', 'tg-trade', 'tg-alert', 'tg-guard', 'tg-listing', 'tg-channel'] as const;

/**
 * Kinds of post: the detector's types (`apps/rxn-signals`), the cards' (`apps/rxn-cards`), RXN's own week and the editor's
 * news, the market wire's (`wire-<kind>`: the market's link of a wire event — never in a post on X,
 * which carries no link; the Telegram channel's button re-tags it `tg-channel`; the odds and the day's summary too
 *), and the founder's own account
 * (`founder`, `x-founder-<day>` on a link in the founder's post, so the founder's people stand apart from RXN's).
 */
export const X_KINDS = ['founder', 'listing', 'dex-live', 'funding-record', 'closed-move', 'oi-flush', 'weekly', 'feature', 'weekend-move', 'liquidation-wave', 'weekly-recap', 'rxn-week', 'news', 'rule', 'rubric', 'diary', 'figure', 'steps', 'answer', 'wire-listing', 'wire-dex-live', 'wire-funding-record', 'wire-closed-move', 'wire-oi-flush', 'wire-hour-move', 'wire-report-today', 'wire-odds-move', 'wire-day-summary'] as const;

/**
 * A card someone shares — the PnL card (`lib/share/card.ts`), the points card (`lib/points`), the
 * leaderboard's (`lib/leaderboard`), the results card (`lib/share/results.ts`) and a trade's replay
 * (`lib/replay/page.ts`): which card, not whose.
 */
export const SHARE_REFS = ['pnl', 'practice', 'points', 'leaderboard', 'results', 'results-practice', 'replay'] as const;

/**
 * The site link in an X account's profile: `x-wire` — the market wire's (`@RXN_Wire`), `x-rxn` — RXN's own — so
 * the people a profile brings stand apart from a post's. The account, never the reader.
 */
export const PROFILE_REFS = ['x-wire', 'x-rxn'] as const;

/** A site that lists RXN and links to it (DefiLlama's page of RXN, `https://rxn.gg/?ref=defillama`): the site, never the reader. */
export const LISTING_REFS = ['defillama'] as const;

export const isListingRef = (value: unknown): boolean => typeof value === 'string' && (LISTING_REFS as readonly string[]).includes(value);

export function isRef(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if ((TG_REFS as readonly string[]).includes(value) || (SHARE_REFS as readonly string[]).includes(value)) return true;
  if (isListingRef(value)) return true;
  if ((PROFILE_REFS as readonly string[]).includes(value)) return true;
  if ((PARTNER_REFS as readonly string[]).includes(value) || (EMBED_REFS as readonly string[]).includes(value)) return true;
  const post = /^x-([a-z-]+)-(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!post || !(X_KINDS as readonly string[]).includes(post[1])) return false;
  // A day of the calendar in RXN's time: eight digits that are not one may be a phone.
  const day = `${post[2]}-${post[3]}-${post[4]}`;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return post[2] >= '2026' && post[2] < '2100' && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
}

/** The day of a post's tag (`x-listing-20261102` → `2026-11-02`); null for any other place. */
export function postDayOf(ref: string): string | null {
  const post = /^x-[a-z-]+-(\d{4})(\d{2})(\d{2})$/.exec(ref);
  return post && isRef(ref) ? `${post[1]}-${post[2]}-${post[3]}` : null;
}

/** A partner's link (`rxn.gg/r/<code>`): plain, or posted on X, Telegram, LinkedIn, a trade card or a widget — the place, never the partner. */
export const PARTNER_REFS = ['partner', 'partner-x', 'partner-tg', 'partner-li', 'partner-card', 'partner-embed'] as const;

/** A widget on someone's site (`rxn.gg/embed/*`) that carries no partner's code: the widget, never the site. */
export const EMBED_REFS = ['embed'] as const;

export const isRefStep = (value: unknown): value is RefStep => typeof value === 'string' && (REF_STEPS as readonly string[]).includes(value);

export const isPartnerRef = (value: unknown): boolean => typeof value === 'string' && (PARTNER_REFS as readonly string[]).includes(value);

/**
 * The places a browser names for itself when its link carried no tag — never a link's word, so no link can
 * claim one: typed or bookmarked, a search engine, an article of the blog read first, a competition's page opened first,
 * or the kind of site that linked here.
 */
export const ENTRY_REFS: readonly string[] = ['direct', 'search', 'news', 'contest', ...HOST_CHANNELS.filter((c) => c !== 'direct' && c !== 'search').map((c) => `site-${c}`)];

export const isEntryRef = (value: unknown): value is string => typeof value === 'string' && ENTRY_REFS.includes(value);

/** A place a count may name: a link's tag, or a place the browser named itself. */
export const isPlace = (value: unknown): value is string => isRef(value) || isEntryRef(value);

/** A competition's page (`rxn.gg/c/<code>`), in any language. */
const CONTEST_PATH = /^(?:\/[a-z]{2})?\/c\/[^/?#]+\/?$/;

/** The blog's pages — an article or a lesson (`/news/<slug>`), the lessons' list (`/learn`) — in any language. */
const BLOG_PATH = /^(?:\/[a-z]{2})?\/(?:news|learn)(?:\/|$)/;

/**
 * The place of a visit whose link carried no tag: a competition's page opened first; else the page that linked here
 * (`referrer` — its address, or its host alone): an article of this site's blog, or the kind of site it is
 * (`hosts.ts`) — none, or another page of this site, is `direct`. Only the host and, for this site, the path's kind are
 * read; nothing of it is kept.
 */
export function entryOf(path: string, referrer: string | null, own = 'rxn.gg'): string {
  if (CONTEST_PATH.test(path)) return 'contest';
  let host: string | null = null;
  let from = '';
  if (referrer && referrer.includes('://')) {
    try {
      const url = new URL(referrer);
      host = url.hostname;
      from = url.pathname;
    } catch {
      host = null;
    }
  } else host = referrer;
  const channel = hostChannelOf(hostOf(host), own);
  if (channel === 'direct') return host && BLOG_PATH.test(from) ? 'news' : 'direct';
  return channel === 'search' ? 'search' : `site-${channel}`;
}

/** The tag of a link's query, lower-cased; null when there is none or it is not a tag. */
export function refOf(search: string | URLSearchParams): string | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const raw = params.get(REF_PARAM)?.trim().toLowerCase() ?? '';
  return isRef(raw) ? raw : null;
}

/** The tag's channel — its first word: `x`, `tg` of `x-listing-20261102`, `tg-trade`. */
export const channelOf = (ref: string): string => ref.split('-')[0] || ref;

/**
 * A link with the tag: the query keeps its order and its HIP-3 colons as written (`?market=xyz:TSLA`); a tag already
 * there is replaced. A tag that is not one leaves the link as it was.
 */
export function withRef(url: string, ref: string): string {
  if (!isRef(ref)) return url;
  const hash = url.indexOf('#');
  const base = hash >= 0 ? url.slice(0, hash) : url;
  const tail = hash >= 0 ? url.slice(hash) : '';
  const q = base.indexOf('?');
  const path = q >= 0 ? base.slice(0, q) : base;
  const kept = q >= 0 ? base.slice(q + 1).split('&').filter((pair) => pair && pair.split('=')[0] !== REF_PARAM) : [];
  return `${path}?${[...kept, `${REF_PARAM}=${ref}`].join('&')}${tail}`;
}

/** The address without the tag — what the address bar shows once the tag is read. */
export function withoutRef(href: string): string {
  const url = new URL(href);
  if (!url.searchParams.has(REF_PARAM)) return href;
  url.searchParams.delete(REF_PARAM);
  return url.toString();
}

/**
 * What the browser keeps: the place, when it came, the steps since; `via` — a partner's code with a partner's tag;
 * `tradeDay` — the UTC day of the first trade, for a trade on a later day.
 */
export type RefMemory = Readonly<{ ref: string; at: number; steps: readonly RefStep[]; known?: boolean; via?: string; tradeDay?: string }>;

/** What a browser that was trading here before the place sent it may still give the place: what it signs because of it. */
const KNOWN_STEPS: readonly RefStep[] = ['known', 'partner', 'contest'];

/** Steps the browser derives itself and a caller never asks for: `known` from a visit, `second` from a trade. */
const DERIVED: readonly RefStep[] = ['known', 'second'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What the browser kept, if it is whole and not too old. */
export function parseMemory(raw: string | null, now: number): RefMemory | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as { ref?: unknown; at?: unknown; steps?: unknown; known?: unknown; via?: unknown; tradeDay?: unknown };
    if (!isPlace(m.ref) || typeof m.at !== 'number' || !Number.isFinite(m.at) || !Array.isArray(m.steps)) return null;
    if (now - m.at > REF_TTL_MS || m.at > now + 60_000) return null;
    const via = isPartnerRef(m.ref) ? codeOf(m.via) : null;
    const tradeDay = typeof m.tradeDay === 'string' && DAY.test(m.tradeDay) ? m.tradeDay : null;
    return {
      ref: m.ref,
      at: m.at,
      steps: REF_STEPS.filter((s) => (m.steps as unknown[]).includes(s)),
      ...(m.known === true ? { known: true } : {}),
      ...(via ? { via } : {}),
      ...(tradeDay ? { tradeDay } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * A visit: a new place starts afresh, the same place keeps its steps, no place keeps what was there. A partner's code
 * goes only with a partner's tag; another partner's code is another place.
 */
export function arrive(memory: RefMemory | null, ref: string | null, now: number, known = false, via: string | null = null): RefMemory | null {
  if (!ref) return memory;
  const code = isPartnerRef(ref) ? codeOf(via) : null;
  if (memory && memory.ref === ref && (memory.via ?? null) === code) return memory;
  return { ref, at: now, steps: [], ...(known ? { known: true } : {}), ...(code ? { via: code } : {}) };
}

export type Taken = Readonly<{ memory: RefMemory | null; fresh: boolean; step: RefStep }>;

/**
 * A step taken: the memory with it, whether it is new (only a new step is counted), and the step it counts as. A visit
 * of a `known` browser counts as `known`, and such a browser gives nothing more but a partner or a competition. A trade
 * once the first is kept counts as `second` — once, and only on a later UTC day (`today`) than the first.
 */
export function take(memory: RefMemory | null, step: RefStep, today: string | null = null): Taken {
  const none: Taken = { memory, fresh: false, step };
  if (!memory || DERIVED.includes(step)) return none;
  let said: RefStep = step;
  if (memory.known) {
    if (said === 'visit') said = 'known';
    if (!KNOWN_STEPS.includes(said)) return none;
  }
  if (said === 'trade' && memory.steps.includes('trade')) {
    if (!today || !memory.tradeDay || memory.tradeDay >= today) return none;
    said = 'second';
  }
  if (memory.steps.includes(said)) return { ...none, step: said };
  const steps = REF_STEPS.filter((s) => s === said || memory.steps.includes(s));
  return { memory: { ...memory, steps, ...(said === 'trade' && today ? { tradeDay: today } : {}) }, fresh: true, step: said };
}

/** The body the page sends its own site for one counted step: the place, the step, a partner's code — nothing else. */
export const tallyBody = (ref: string, step: RefStep, via: string | null = null): string => JSON.stringify({ ref, step, ...(via ? { via } : {}) });

/* ———— the page ———— */

function load(): RefMemory | null {
  try {
    return parseMemory(localStorage.getItem(REF_KEY), Date.now());
  } catch {
    return null;
  }
}

function save(memory: RefMemory | null): void {
  try {
    if (memory) localStorage.setItem(REF_KEY, JSON.stringify(memory));
    else localStorage.removeItem(REF_KEY);
  } catch {
    /* private mode or storage full: the tag is simply not kept */
  }
}

/** This browser has traded here already. */
function traderBefore(): boolean {
  try {
    return hasTraderMarkHere();
  } catch {
    return false;
  }
}

/**
 * Whether the browser held the site's data before this page load wrote any (`lib/visits/first.ts`): read once, as the
 * code loads, before any of the page writes its own — as the site's visit count reads it.
 */
const earlierHere: boolean = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return earlierOf(Object.keys(localStorage), hasTraderMarkHere());
  } catch {
    return false;
  }
})();

/** The address of the page that linked here — read for its place (`entryOf`), never kept or sent. */
function referrer(): string | null {
  try {
    return document.referrer || null;
  } catch {
    return null;
  }
}

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The operator's own pages: no place anyone came by — the site's visit count leaves them out the same way. */
const OWNERS = /^\/admin(?:\/|$)/;

/** The browser asks not to be tracked: Global Privacy Control or Do Not Track, read as `components/Visit.tsx` reads them. */
function asksNot(): boolean {
  try {
    const n = navigator as Navigator & { globalPrivacyControl?: boolean };
    return n.globalPrivacyControl === true || n.doNotTrack === '1';
  } catch {
    return false;
  }
}

/** The count is on for this browser: the build turns it on, and the browser does not ask not to be tracked. */
function counting(): boolean {
  return process.env.NEXT_PUBLIC_RXN_REF_TALLY === '1' && !asksNot();
}

/** The steps a browser kept before the count of places: all it keeps while the count is off for it. */
export const STEPS_BEFORE: readonly RefStep[] = ['visit', 'terminal', 'wallet', 'ready', 'position'];

/** One counted step to the site's own `/api/ref` — only while the count is on for this browser. */
function tally(ref: string, step: RefStep, via: string | null): void {
  if (!counting()) return;
  try {
    navigator.sendBeacon?.('/api/ref', new Blob([tallyBody(ref, step, via)], { type: 'application/json' }));
  } catch {
    /* a count lost is only a count */
  }
}

/**
 * A step this browser took, counted once for the place it came by; nothing when no place is kept. While the count is
 * off for this browser, only a step of `STEPS_BEFORE` is kept, and nothing is sent.
 */
export function markRef(step: RefStep): void {
  if (typeof window === 'undefined') return;
  const on = counting();
  const { memory, fresh, step: said } = take(load(), step, on ? dayOf(Date.now()) : null);
  if (!fresh || !memory || (!on && !STEPS_BEFORE.includes(said))) return;
  save(memory);
  tally(memory.ref, said, memory.via ?? null);
}

/**
 * On a page's first load: the link's tag read and kept (with a partner's code while the count is on), the visit
 * counted, the address bar cleaned. Without a tag, a browser new here names the place it came from itself (`entryOf`) —
 * once, while nothing is kept and the count is on for it; a browser that was here before is not counted for a visit
 * without a tag.
 */
export function captureRef(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const ref = refOf(params);
  if (params.has(REF_PARAM)) {
    // A moment later: the router wraps `history` in an effect of its own, which runs after this page's first effects. Then
    // a null state is taken as the router's own address (as the ticket's link does); before it, it would wipe the router's
    // state from the entry and leave «Back» to this page dead.
    setTimeout(() => history.replaceState(null, '', withoutRef(location.href)), 0);
  }
  const kept = load();
  const on = counting();
  if (ref) {
    save(arrive(kept, ref, Date.now(), traderBefore(), on ? params.get(VIA_PARAM) : null));
    markRef('visit');
    return;
  }
  if (kept) return;
  if (!on || earlierHere || OWNERS.test(location.pathname)) {
    // An old place past its days goes. A visit without a tag names its place only while the count is on for this browser
    // (the build's word, and no Global Privacy Control or Do Not Track), only for a browser new here and never on the
    // owner's own pages: otherwise the browser keeps what it kept before — a link's tag alone.
    save(null);
    return;
  }
  save(arrive(null, entryOf(location.pathname, referrer(), location.hostname), Date.now()));
  markRef('visit');
}
