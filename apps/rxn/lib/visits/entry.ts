/**
 * Where a visit came from and what it opened — the words the site's own counter keeps beside its views
 * (`visits.ts`), so the operator sees transitions without any third party:
 *
 * - **The entry** — once a page load, the first view says the host of the page that linked here (`document.referrer`,
 *   the host only: no path, no query) and the link's `ref` tag (`lib/ref.ts`, a closed list of places). The server makes
 *   a channel of them (X, Telegram, search, a partner's link, a card, a listing such as DefiLlama…) and keeps three counts of the day: per channel,
 *   per host (at most `HOST_CAP` hosts a day) and per tag. A host is a site, never a person.
 * - **The page** — the path's kind: the landing, the terminal, an article (its slug, for the article's views), other.
 * - **The steps** — distinct visitors of the day who opened the landing, the terminal, connected a wallet, became ready
 *   to trade, and had a Guard standing (`visits.ts` keeps them as HyperLogLogs keyed by the day's visitor key). A sum of
 *   days of them counts a person once a day: the day's activity, not a funnel.
 * - **The newcomer's steps** (`first.ts`) — words of a closed list a browser says once (`n:wallet`), with a view
 *   or as a hit of their own (`first`): the day's count of each, keyed by nothing.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isListingRef, isRef } from '../ref.ts';
import { isFirstField } from './first.ts';
import { ends, hostChannelOf, hostOf } from './hosts.ts';

export { hostOf };

export const STEPS = ['landing', 'terminal', 'wallet', 'ready', 'guard'] as const;
export type Step = (typeof STEPS)[number];

export const CHANNELS = ['direct', 'x', 'telegram', 'search', 'ai', 'partner', 'cards', 'listings', 'linkedin', 'reddit', 'youtube', 'discord', 'hyperliquid', 'other'] as const;
export type Channel = (typeof CHANNELS)[number];

/** Distinct hosts, tags and articles a day keeps counts for: past them a new one is not counted (a script costs no more). */
export const HOST_CAP = 300;

/** The locales a path may start with (`i18n/config.ts`), so `/uk/news/x` is an article as `/news/x` is. */
const LOCALE = /^\/(?:en|uk|es|tr|ru|zh|ko|pt|vi|ja|id|fr)(?=\/|$)/;
export const SLUG = /^[a-z0-9][a-z0-9-]{0,95}$/;

export type Page = Readonly<{ kind: 'landing' | 'terminal' | 'news' | 'partner' | 'other'; slug: string | null }>;

/** A path's kind: the locale prefix aside, `/` is the landing, `/trade…` the terminal, `/news/<slug>` an article. */
export function pageOf(path: unknown): Page | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.length > 128 || /[?#\s]/.test(path)) return null;
  const p = path.replace(LOCALE, '') || '/';
  if (p === '/') return { kind: 'landing', slug: null };
  if (p === '/trade' || p.startsWith('/trade/')) return { kind: 'terminal', slug: null };
  if (p.startsWith('/r/')) return { kind: 'partner', slug: null };
  const news = /^\/news\/([^/]+)\/?$/.exec(p);
  if (news && SLUG.test(news[1])) return { kind: 'news', slug: news[1] };
  return { kind: 'other', slug: null };
}

/** The channel of an entry: the tag first (it names the place), then the path of a partner's link, then the host (`hosts.ts`). */
export function channelOf(host: string | null, ref: string | null, page: Page | null, own = 'rxn.gg'): Channel {
  if (ref) {
    if (ref.startsWith('tg')) return 'telegram';
    if (ref.startsWith('x-')) return 'x';
    if (ref.startsWith('partner')) return 'partner';
    if (isListingRef(ref)) return 'listings';
    return 'cards';
  }
  if (page?.kind === 'partner') return 'partner';
  return hostChannelOf(host, own);
}

/** What one hit says beyond its kind: the page, and on a page load's first view the entry. */
export type Hit = Readonly<{
  kind: 'view' | 'beat' | 'wallet' | 'ready' | 'guard' | 'first';
  page: Page | null;
  entry: Readonly<{ channel: Channel; host: string | null; ref: string | null }> | null;
  /** The newcomer's words this hit says (`first.ts`): none, or each once. */
  firsts: readonly string[];
}>;

const KINDS = ['view', 'beat', 'wallet', 'ready', 'guard', 'first'] as const;

/** The most words one hit says: a browser's first view of the terminal says three (`r:visit`, `back`, `r:terminal`). */
export const MAX_FIRSTS = 8;

/** `f` as sent: absent (none), or a list of the newcomer's words — each of the closed list, none twice; null when not one. */
function firstsOf(f: unknown): string[] | null {
  if (f === undefined) return [];
  if (!Array.isArray(f) || f.length === 0 || f.length > MAX_FIRSTS || !f.every(isFirstField) || new Set(f).size !== f.length) return null;
  return [...f];
}

/**
 * What a page sent, or null: `{"k":"view"}` as before, or `{"k":"view","p":"/trade","e":1,"h":"t.co","r":"x-listing-20261104"}`
 * — `e` marks the page load's first view, the only one whose host and tag count. A view may also say the newcomer's
 * words (`"f":["n:visit","n:terminal"]`), and a hit of its own says only them (`{"k":"first","f":["n:wallet"]}`).
 * Nothing else is taken.
 */
export function hitOf(body: unknown, own = 'rxn.gg'): Hit | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { k, p, e, h, r, f, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length) return null;
  if (typeof k !== 'string' || !(KINDS as readonly string[]).includes(k)) return null;
  const kind = k as Hit['kind'];
  const firsts = firstsOf(f);
  if (!firsts) return null;
  const bare = p === undefined && e === undefined && h === undefined && r === undefined;
  if (kind === 'first') return bare && firsts.length ? { kind, page: null, entry: null, firsts } : null;
  if (kind !== 'view') return bare && f === undefined ? { kind, page: null, entry: null, firsts: [] } : null;
  const page = p === undefined ? null : pageOf(p);
  if (p !== undefined && !page) return null;
  if (e !== undefined && e !== 1) return null;
  const host = h === undefined || h === '' ? null : hostOf(h);
  const ref = r === undefined || r === '' ? null : isRef(r) ? r : null;
  return { kind, page, entry: e === 1 ? { channel: channelOf(host, ref, page, own), host: host && !ends(host, own) ? host : null, ref } : null, firsts };
}
