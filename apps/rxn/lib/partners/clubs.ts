/**
 * A partner's request for a community page of their own, `rxn.gg/c/<code>`: the name the community goes by, the word of
 * its link and the language its people read, signed by the partner's wallet (`sign.ts`, `club`). It stays «in review»
 * until RXN approves it with one press on the admin's desk, which makes the page — a community competition with the
 * default rules and the partner's link behind its «Join» (`lib/competitions`) — and marks the request live; or returns
 * it with a reason the partner reads on their desk, which lets its word go and lets the partner ask again.
 *
 * - **One request a partner.** One still in review may be sent again with other words; its old word is let go. A request
 *   is sent with a signature good for ten minutes: one signed before the request kept now is refused, so an old signature
 *   sent again cannot bring back words the partner has since changed.
 * - **A word is held** by one partner's request at a time (`SET NX`), so two partners cannot both wait for the same page —
 *   and for `REVIEW_DAYS` at most: a request nobody looked at by then lets its word go to the next who asks.
 * - **A page runs `COMPETITION_LIMITS.maxDays`** from the day it was approved; after it the desk says it ended, and the
 *   partner may ask for the next one with a new word, as a community's next competition takes one.
 * - **The admin approves what it read**: the desk shows each request with its print (`clubPrintOf` — its words and the
 *   moment they were sent) and the press carries it; words changed since are neither approved nor returned — checked at
 *   the moment the request is marked, so words sent while a page is made are never marked live under the old ones.
 * - **The name** is the community's, never RXN's or another's: no «RXN», «Hyperliquid» or «official» (in any of the
 *   site's languages), no web address and no character that turns text around or hides (`clubNameOf`).
 *
 * On rxn.gg it lives in the project's Upstash beside the programme's own keys (`rxn:partners:club:…`); a preview or a
 * machine of one's own keeps apart under its own name. `RXN_PARTNERS_STORE=fixtures` keeps it in this process's memory,
 * never on a deployment. It holds what the partner signed and their public address, nothing else.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { COMPETITION_LIMITS } from '../../engine/competition.ts';
import { isLiveLocale, type Locale } from '../../i18n/config.ts';
import { nameOf } from '../competitions/model.ts';
import { CAS_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { REASON_MAX, REASON_MIN, REVIEW_DAYS, type ClubView } from './club-view.ts';
import { isCode } from './code.ts';
import { PARTNERS_PREFIX } from './store.ts';

export type ClubState = 'review' | 'live' | 'returned';

const DAY_MS = 86_400_000;

export type Club = Readonly<{
  /** The partner's address, lower case. */
  partner: string;
  /** The partner's own link word, behind the page's «Join». */
  partnerCode: string;
  /** The page's word: `rxn.gg/c/<code>`. */
  code: string;
  name: string;
  lang: Locale;
  at: number;
  /** When the partner's wallet signed it (the signed words' time); absent on a request kept before it was. */
  signedAt?: number;
  state: ClubState;
  /** When RXN approved it; null in review or returned. */
  liveAt: number | null;
  /** Why RXN sent it back (`clubReasonOf`): on a returned request only, read by the partner on their desk. */
  reason?: string;
}>;

/**
 * The print of a request's words as the admin reads them: who, the page's word, its name and language, and the moment it
 * came. Sent again with other words, it is another print.
 */
export function clubPrintOf(club: Pick<Club, 'partner' | 'code' | 'name' | 'lang' | 'at'>): string {
  return createHash('sha256').update(JSON.stringify([club.partner.toLowerCase(), club.code, club.name, club.lang, club.at])).digest('hex').slice(0, 20);
}

/** When a live page's competition is over: the end of its last day, `maxDays` from the day it was approved. */
export function clubEndsAt(club: Pick<Club, 'liveAt'>): number | null {
  if (club.liveAt === null) return null;
  return Math.floor(club.liveAt / DAY_MS) * DAY_MS + COMPETITION_LIMITS.maxDays * DAY_MS;
}

/** A request in review nobody looked at in `REVIEW_DAYS`: its word is free again. */
export const clubExpired = (club: Pick<Club, 'state' | 'at'>, now: number): boolean => club.state === 'review' && now - club.at >= REVIEW_DAYS * DAY_MS;

/** A page approved whose competition is over. */
export const clubEnded = (club: Pick<Club, 'state' | 'liveAt'>, now: number): boolean => club.state === 'live' && now >= (clubEndsAt(club) ?? Number.POSITIVE_INFINITY);

/** Characters that turn text around or hide: a name with any is not taken. */
const HIDDEN = /[\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff]/u;

/** Greek and Cyrillic letters that look like Latin ones, folded before the words are looked for. */
const LOOKALIKE: Readonly<Record<string, string>> = {
  '0': 'o', '×': 'x', '✕': 'x', '✖': 'x', 'ⅹ': 'x',
  α: 'a', β: 'b', ε: 'e', ζ: 'z', η: 'h', ι: 'i', κ: 'k', μ: 'm', ν: 'n', ο: 'o', ρ: 'p', τ: 't', υ: 'y', χ: 'x',
  а: 'a', в: 'b', е: 'e', ё: 'e', і: 'i', ј: 'j', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', ѕ: 's', т: 't', у: 'y', х: 'x', ӏ: 'l', ԁ: 'd',
};

/**
 * Words a community's name may not carry: RXN's own (as a word of its own, at a word's end — «TheRXN» — or in capitals
 * inside one, «MyRXNClub»; «Starxnova» stays a name), the venue's, a claim to be official (spelt right or not), a web
 * address.
 */
const RESERVED: readonly RegExp[] = [/(^|[^a-z0-9])r[^a-z0-9]*x[^a-z0-9]*n/, /rxn([^a-z0-9]|$)/, /hyper[^a-z0-9]*liquid/, /of+ic+i?al/, /https?:|www\./, /[a-z0-9-]\.[a-z]{2,}/];

/** RXN in capitals anywhere in the name as written, look-alike letters folded but their case kept. */
const CAPITALS = /R[^A-Za-z0-9]*X[^A-Za-z0-9]*N/;

/** «Official» in the site's languages, looked for in the name as written. */
const OFFICIAL = /офіцій|официальн|oficial|officiel|ufficial|resmi|公式|공식|chính thức|官方/u;

/** A community's name as a partner may ask for it — `nameOf`'s tidy name, none of RXN's words nor hidden characters; else null. */
export function clubNameOf(raw: unknown): string | null {
  if (typeof raw !== 'string' || HIDDEN.test(raw)) return null;
  const name = nameOf(raw);
  if (!name) return null;
  const plain = name.normalize('NFKC').toLowerCase();
  const folded = [...plain].map((ch) => LOOKALIKE[ch] ?? ch).join('');
  const cased = [...name.normalize('NFKC')].map((ch) => {
    const like = LOOKALIKE[ch.toLowerCase()];
    return like ? (ch === ch.toLowerCase() ? like : like.toUpperCase()) : ch;
  }).join('');
  return RESERVED.some((word) => word.test(folded)) || CAPITALS.test(cased) || OFFICIAL.test(plain) ? null : name;
}

/**
 * Why a request is sent back, as the partner will read it: one line, spaces tidied, `REASON_MIN`…`REASON_MAX`
 * characters, no character that turns text around or hides; else null.
 */
export function clubReasonOf(raw: unknown): string | null {
  if (typeof raw !== 'string' || HIDDEN.test(raw)) return null;
  const reason = raw.replace(/\s+/g, ' ').trim();
  return reason.length >= REASON_MIN && reason.length <= REASON_MAX ? reason : null;
}

/** What a request comes to: kept, its word another partner's, or this partner's page is live already. */
export type AskResult = 'ok' | 'taken' | 'live';

export interface ClubStore {
  of(address: string): Promise<Club | null>;
  /** Every request, the newest first. */
  list(): Promise<readonly Club[]>;
  /**
   * A request kept «in review» at `club.at` — over one in review or returned, over a live page whose competition is over
   * or that RXN took down (`removed`: the caller found its competition gone).
   */
  ask(club: Club, removed?: boolean): Promise<AskResult>;
  /**
   * The request marked live once its page is made; null when there is none in review — or, with `print`, when the request
   * in review is no longer the one with that print (the partner sent other words).
   */
  live(address: string, at: number, print?: string): Promise<Club | null>;
  /** The request in review returned to the partner with why, its word let go; null as for `live`. */
  back(address: string, reason: string, print?: string): Promise<Club | null>;
}

/** Whether the request a partner has now leaves room for a new one at `now`: none, in review, returned, or a page that ended or was taken down. */
const askable = (held: Club | null, now: number, removed = false) => !held || held.state !== 'live' || clubEnded(held, now) || removed;

/** Whether the word held for `holder` stands against another partner at `now`: their request in review and not stale, or their page. */
const holds = (holder: Club | null, code: string, now: number) => holder !== null && holder.code === code && holder.state !== 'returned' && !clubExpired(holder, now);

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A request as the store gave it back, checked whole; null — not one. */
export function parseClub(raw: unknown): Club | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.partner !== 'string' || !ADDRESS.test(c.partner) || !isCode(c.partnerCode) || !isCode(c.code)) return null;
  if (typeof c.name !== 'string' || nameOf(c.name) !== c.name || !isLiveLocale(c.lang)) return null;
  if (typeof c.at !== 'number' || !Number.isFinite(c.at) || (c.state !== 'review' && c.state !== 'live' && c.state !== 'returned')) return null;
  if (c.liveAt !== null && (typeof c.liveAt !== 'number' || !Number.isFinite(c.liveAt))) return null;
  if (c.signedAt !== undefined && (typeof c.signedAt !== 'number' || !Number.isFinite(c.signedAt))) return null;
  if (c.reason !== undefined && (c.state !== 'returned' || clubReasonOf(c.reason) !== c.reason)) return null;
  return {
    partner: c.partner,
    partnerCode: c.partnerCode,
    code: c.code,
    name: c.name,
    lang: c.lang,
    at: c.at,
    ...(c.signedAt !== undefined ? { signedAt: c.signedAt } : {}),
    state: c.state,
    liveAt: c.liveAt,
    ...(typeof c.reason === 'string' ? { reason: c.reason } : {}),
  };
}

const newestFirst = (a: Club, b: Club) => b.at - a.at || (a.code < b.code ? -1 : 1);

/** A request as kept in review: what the partner signed, no reason of an earlier one. */
const inReview = (club: Club, partner: string): Club => {
  const { reason: _reason, ...rest } = club;
  return { ...rest, partner, state: 'review', liveAt: null };
};

/** Whether the request kept is the one in review with `print`, when a print is asked for. */
const isShown = (held: Club | null, print?: string): held is Club => held !== null && held.state === 'review' && (print === undefined || clubPrintOf(held) === print);

export function memoryClubStore(): ClubStore {
  const clubs = new Map<string, Club>();
  const words = new Map<string, string>();
  return {
    async of(address) {
      return clubs.get(address.toLowerCase()) ?? null;
    },
    async list() {
      return [...clubs.values()].sort(newestFirst);
    },
    async ask(club, removed) {
      const partner = club.partner.toLowerCase();
      const held = clubs.get(partner) ?? null;
      if (!askable(held, club.at, removed)) return 'live';
      const holder = words.get(club.code);
      if (holder && holder !== partner && holds(clubs.get(holder) ?? null, club.code, club.at)) return 'taken';
      // A page that ran keeps its word: the competition holds it.
      if (held && held.code !== club.code && held.state === 'review' && words.get(held.code) === partner) words.delete(held.code);
      words.set(club.code, partner);
      clubs.set(partner, inReview(club, partner));
      return 'ok';
    },
    async live(address, at, print) {
      const held = clubs.get(address.toLowerCase()) ?? null;
      if (!isShown(held, print)) return null;
      const club = { ...held, state: 'live' as const, liveAt: at };
      clubs.set(held.partner, club);
      return club;
    },
    async back(address, reason, print) {
      const held = clubs.get(address.toLowerCase()) ?? null;
      const why = clubReasonOf(reason);
      if (!why || !isShown(held, print)) return null;
      const club = { ...held, state: 'returned' as const, liveAt: null, reason: why };
      clubs.set(held.partner, club);
      if (words.get(held.code) === held.partner) words.delete(held.code);
      return club;
    },
  };
}

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/**
 * The requests in Redis, under the programme's prefix: `club:<address>` → the request (JSON) · `club-word:<code>` → the
 * address holding that word · `clubs` → the set of addresses with a request.
 */
export function redisClubStore(call: RedisCall, prefix = PARTNERS_PREFIX): ClubStore {
  const key = (name: string) => `${prefix}${name}`;
  /**
   * The request in review changed as `next` says — only if it is still the very one read (compare and set): a request
   * sent again between the read and the write is left as the partner sent it.
   */
  const mark = async (address: string, print: string | undefined, next: (held: Club) => Club): Promise<Club | null> => {
    const name = key(`club:${address.toLowerCase()}`);
    const raw = await call(['GET', name]);
    const held = parseClub(parse(raw));
    if (typeof raw !== 'string' || !isShown(held, print)) return null;
    const club = next(held);
    const swapped = await call(['EVAL', CAS_SCRIPT, '2', name, key('clubs'), raw, JSON.stringify(club), held.partner]);
    return Number(swapped) === 1 ? club : null;
  };
  const store: ClubStore = {
    async of(address) {
      return parseClub(parse(await call(['GET', key(`club:${address.toLowerCase()}`)])));
    },
    async list() {
      const members = await call(['SMEMBERS', key('clubs')]);
      const list = Array.isArray(members) ? members.filter((m): m is string => typeof m === 'string' && ADDRESS.test(m)) : [];
      if (!list.length) return [];
      const raw = await call(['MGET', ...list.map((a) => key(`club:${a}`))]);
      return (Array.isArray(raw) ? raw : [])
        .map((v) => parseClub(parse(v)))
        .filter((c): c is Club => c !== null)
        .sort(newestFirst);
    },
    async ask(club, removed) {
      const partner = club.partner.toLowerCase();
      const held = await store.of(partner);
      if (!askable(held, club.at, removed)) return 'live';
      const wordKey = key(`club-word:${club.code}`);
      // Held for the days a request waits at most: a request whose writing failed half-way lets its word go by itself.
      if ((await call(['SET', wordKey, partner, 'NX', 'PX', String(REVIEW_DAYS * DAY_MS)])) !== 'OK') {
        const holder = await call(['GET', wordKey]);
        if (holder !== partner) {
          // Held by another: only while their request stands — or is being written (no request of theirs kept yet: two
          // partners asking at once). A stale one gives the word up — taken over only if it is still that holder's (no
          // third partner came between).
          const theirs = typeof holder === 'string' ? await store.of(holder) : null;
          if (typeof holder === 'string' && (theirs === null || holds(theirs, club.code, club.at))) return 'taken';
          // Compare and set: the word moves only if it is still the holder read (the partner joins the set as below).
          const swapped = await call(['EVAL', CAS_SCRIPT, '2', wordKey, key('clubs'), typeof holder === 'string' ? holder : '', partner, partner]);
          if (Number(swapped) !== 1) return 'taken';
        }
      }
      // A page that ran keeps its word: the competition holds it.
      if (held && held.code !== club.code && held.state === 'review' && (await call(['GET', key(`club-word:${held.code}`)])) === partner) await call(['DEL', key(`club-word:${held.code}`)]);
      await call(['SET', key(`club:${partner}`), JSON.stringify(inReview(club, partner))]);
      await call(['SADD', key('clubs'), partner]);
      return 'ok';
    },
    async live(address, at, print) {
      return mark(address, print, (held) => ({ ...held, state: 'live', liveAt: at }));
    },
    async back(address, reason, print) {
      const why = clubReasonOf(reason);
      if (!why) return null;
      const club = await mark(address, print, (held) => ({ ...held, state: 'returned', liveAt: null, reason: why }));
      if (club && (await call(['GET', key(`club-word:${club.code}`)])) === club.partner) await call(['DEL', key(`club-word:${club.code}`)]);
      return club;
    },
  };
  return store;
}

type Env = Readonly<Record<string, string | undefined>>;

/** Any deployment — production or a preview — where made-up requests must never stand. */
const deployed = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

/** One store of made-up requests for the whole process: the page and the admin's desk read the same one. */
const FIXTURES = Symbol.for('rxn-partner-clubs-fixtures');

/**
 * The requests' store: the project's Redis, as the programme's own store reads it — none where the programme is closed
 * (`RXN_PARTNERS_STORE=off`, no Redis); this process's memory for `RXN_PARTNERS_STORE=fixtures` off a deployment, or when
 * the admin's desk itself shows fixtures.
 */
export function clubStoreOf(env: Env = process.env, fixtures = false): ClubStore | null {
  const choice = env.RXN_PARTNERS_STORE?.trim();
  if ((choice === 'fixtures' || fixtures) && !deployed(env)) {
    const held = globalThis as unknown as Record<symbol, ClubStore | undefined>;
    held[FIXTURES] ??= memoryClubStore();
    return held[FIXTURES];
  }
  if (choice === 'off' || choice === 'fixtures') return null;
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return redisClubStore(upstashTransport(url, token), env.VERCEL_ENV === 'production' ? PARTNERS_PREFIX : `${PARTNERS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  } catch {
    return null;
  }
}

export { REASON_MAX, REASON_MIN, REVIEW_DAYS, type ClubView };

/** A request as the partner's desk shows it at `now` (`club-view.ts`); `removed` — its live page's competition is gone. */
export function clubViewOf(club: Club | null, now: number, removed = false): ClubView | null {
  if (!club) return null;
  const state = clubEnded(club, now) ? 'ended' : clubExpired(club, now) ? 'expired' : club.state === 'live' && removed ? 'removed' : club.state;
  return {
    code: club.code,
    name: club.name,
    lang: club.lang,
    state,
    path: `${club.lang === 'en' ? '' : `/${club.lang}`}/c/${club.code}`,
    endsAt: clubEndsAt(club),
    reason: state === 'returned' ? (club.reason ?? null) : null,
  };
}
