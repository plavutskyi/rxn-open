/**
 * Joining the RXN Cup — `/api/cup-pool`, by one signature of the wallet, never a transaction, never an approval:
 *
 *   GET  ?address=0x…                                          → { joined, cup } — whether this wallet is in, and where
 *   POST { step: 'prepare', address, cup, lang }               → { message, address, nonce, issuedAt } — the words to sign
 *   POST { address, cup, lang, nonce, issuedAt, signature }    → { ok, cup } — joined
 *
 * The words, in the page's language (`lang`, `i18n/messages/<lang>/cupPool.ts` `sign`), say what joining shows and costs
 * (EIP-4361, as the competitions' and the partners' — `lib/competitions/sign.ts`): the address shortened on the cup's
 * table with its volume through RXN and the result of its perp trades, from Hyperliquid's public data; and that from now
 * to the season's end its trades through RXN earn no cashback but fill the cup's pool, the season's share of RXN's fee —
 * the table shows no wallet that did not sign them. A community's cup (`cup` — its code) is its partner's place: the same
 * signature joins the partner's link, and the words say what the partner sees.
 *
 * The door: the cup on with a share of RXN's fee set (no pool, no join: a join stops the wallet's cashback), its season not
 * over, fewer than `JOIN_MAX` wallets in (the reading keeps pace with that many); not from a place where RXN's derivatives are not offered
 * (`lib/legal/closed.ts`, by the place Vercel's edge gives the request); not an address on the sanctions list
 * (`engine/ofac.ts`); one cup a wallet a season, for good — no moving after the tables are seen. A signed message is
 * taken once (its nonce), and is good for ten minutes. Tries are counted per caller; a join's steps for everyone too.
 *
 * **Cashback stops the moment a wallet joins**, not before — by the join itself: cashback reads the join record
 * (`pause.ts`), written whole or not at all (`store.ts` `JOIN_SCRIPT`), so a wallet is in the cup with its cashback paused,
 * or neither. A `200` only for a join written; a join of a cup closed for good — none.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { seasonOf } from '../../engine/cup-pool.ts';
import { LOCALES, type Locale } from '../../i18n/config.ts';
import en from '../../i18n/messages/en/cupPool.ts';
import es from '../../i18n/messages/es/cupPool.ts';
import fr from '../../i18n/messages/fr/cupPool.ts';
import id from '../../i18n/messages/id/cupPool.ts';
import ja from '../../i18n/messages/ja/cupPool.ts';
import ko from '../../i18n/messages/ko/cupPool.ts';
import pt from '../../i18n/messages/pt/cupPool.ts';
import ru from '../../i18n/messages/ru/cupPool.ts';
import tr from '../../i18n/messages/tr/cupPool.ts';
import uk from '../../i18n/messages/uk/cupPool.ts';
import vi from '../../i18n/messages/vi/cupPool.ts';
import zh from '../../i18n/messages/zh/cupPool.ts';
import { ofacSdnEntry } from '../../engine/ofac.ts';
import { closedPlace } from '../legal/closed.ts';
import { nonceOf } from '../partners/sign.ts';
import type { PartnerStore } from '../partners/store.ts';
import { communityOf, type CommunityCup } from './communities.ts';
import type { CupPoolSetup } from './flag.ts';
import type { CupPoolStore } from './store.ts';

export const JOIN_TTL_MS = 10 * 60_000;
const AHEAD_MS = 2 * 60_000;
const WINDOW_MS = 10 * 60_000;
export const JOIN_LIMITS = { caller: 30, all: 3_000 } as const;
/**
 * Wallets a season's cups take at most. A turn reads up to 8 a minute as the weight allows — a quiet wallet costs ≈ 21, a
 * trading one ≈ 61, a busy one ≈ 100 and more. Measured over three hours of turns: with the cup's whole window, 100
 * wallets all trading are each read again within 18 minutes, with a dozen busy among them the others within 23; with half
 * the window (the address busy elsewhere), within 35 and 49. The page promises no more than «usually within half an hour,
 * longer at peak hours».
 */
export const JOIN_MAX = 100;

export type JoinSigned = Readonly<{ address: string; cup: string | null; name: string | null; from: string; host: string; nonce: string; issuedAt: string; lang: Locale; shareBps: number }>;

const SIGN: Readonly<Record<Locale, typeof en.sign>> = { en: en.sign, uk: uk.sign, es: es.sign, tr: tr.sign, ru: ru.sign, zh: zh.sign, ko: ko.sign, pt: pt.sign, vi: vi.sign, ja: ja.sign, id: id.sign, fr: fr.sign };

const fill = (words: string, values: Readonly<Record<string, string>>): string => words.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all);

/** The page's language as the request says it; English when it says none the site speaks. */
export const langOf = (raw: unknown): Locale => (LOCALES as readonly string[]).includes(raw as string) ? (raw as Locale) : 'en';

/** The share of RXN's fee as the words say it: «50%». */
const shareWords = (bps: number): string => `${Math.round(bps) / 100}%`;

function statement(s: JoinSigned): string {
  const w = SIGN[s.lang];
  const where = s.cup ? fill(w.community, { name: s.name ?? s.cup, code: s.cup }) : w.main;
  const join = fill(w.join, { where, from: s.from, share: shareWords(s.shareBps) });
  const partner = s.cup ? ` ${fill(w.partner, { code: s.cup })}` : '';
  return `${join}${partner} ${w.tail}`;
}

/** The words the wallet shows: EIP-4361, line for line. */
export function joinMessageOf(s: JoinSigned): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    statement(s),
    '',
    `URI: https://${s.host}/cup${s.cup ? `/${s.cup}` : ''}`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

export const JOIN_REFUSALS = ['closed', 'bad', 'busy', 'over', 'full', 'region', 'sanctioned', 'unknown', 'stale', 'signer', 'other'] as const;
export type JoinRefusal = (typeof JOIN_REFUSALS)[number];

const WORDS: Readonly<Record<JoinRefusal, string>> = {
  closed: 'The RXN Cup is not open.',
  bad: 'That request is not one RXN takes.',
  busy: 'Too many requests. Try again in a few minutes.',
  over: 'This season is over: joining is closed.',
  full: 'This season’s cups are full.',
  region: 'The RXN Cup is not open where RXN does not offer derivatives (rxn.gg/restricted).',
  sanctioned: 'This address is on a sanctions list: it cannot join.',
  unknown: 'There is no cup at this link.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  other: 'This wallet already plays in another cup this season.',
};

const PRIVATE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(`${JSON.stringify(body)}\n`, { status, headers: PRIVATE });
const refuse = (status: number, code: JoinRefusal) => json(status, { error: WORDS[code], code });
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const callerOf = (request: Request, onVercel: boolean) => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/** Whether a message made at `issuedAt` is still good at `now`. */
export function joinFreshAt(issuedAt: string, now: number): boolean {
  const at = Date.parse(issuedAt);
  return Number.isFinite(at) && at <= now + AHEAD_MS && now - at <= JOIN_TTL_MS;
}

export type JoinDeps = Readonly<{
  setup: CupPoolSetup | null;
  store: CupPoolStore | null;
  partners: PartnerStore | null;
  communities: readonly CommunityCup[];
  /** This season's cup closed for good before its end (`store.ts` `season.closed`): no join. */
  closed?: boolean;
  /** The wallet that signed `message` (viem's `recoverMessageAddress` in the route), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  checksum: (address: string) => string;
  now: number;
  onVercel: boolean;
}>;

/** A try counted per caller; a join's step (a POST) is counted for everyone too — a page's status read is not. */
async function allowed(store: CupPoolStore, caller: string, now: number, joining: boolean): Promise<boolean> {
  if (!(await store.hit(`join:${caller}`, JOIN_LIMITS.caller, WINDOW_MS, now))) return false;
  return !joining || store.hit('join:all', JOIN_LIMITS.all, WINDOW_MS, now);
}

export async function cupPoolJoinRoute(request: Request, deps: JoinDeps): Promise<Response> {
  const { setup, store } = deps;
  if (!setup || !store) return refuse(404, 'closed');
  const caller = callerOf(request, deps.onVercel);
  if (!(await allowed(store, caller, deps.now, request.method === 'POST'))) return refuse(429, 'busy');

  if (request.method === 'GET') {
    const address = new URL(request.url).searchParams.get('address') ?? '';
    if (!ADDRESS.test(address)) return refuse(400, 'bad');
    const joined = await store.joined(address);
    return json(200, { joined: joined !== null, cup: joined?.cup ?? null });
  }

  if (request.method !== 'POST' || !fromPage(request)) return refuse(403, 'bad');
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return refuse(400, 'bad');
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.address !== 'string' || !ADDRESS.test(body.address) || !(body.cup === null || typeof body.cup === 'string')) return refuse(400, 'bad');
  const community = body.cup === null ? null : communityOf(body.cup, deps.communities);
  if (body.cup !== null && !community) return refuse(404, 'unknown');
  if (setup.mode === 'closed' || setup.shareBps <= 0 || deps.closed) return refuse(404, 'closed');
  if (deps.now >= seasonOf(setup.from).end) return refuse(409, 'over');
  if (closedPlace(request.headers.get('x-vercel-ip-country'), request.headers.get('x-vercel-ip-country-region')) === true) return refuse(451, 'region');
  if (ofacSdnEntry(body.address)) return refuse(451, 'sanctioned');
  const address = deps.checksum(body.address);
  const wallet = address.toLowerCase();
  const cup = community?.code ?? null;
  const host = new URL(request.url).host;
  const lang = langOf(body.lang);

  const was = await store.joined(wallet);
  if (!was && (await store.joinedCount()) >= JOIN_MAX) return refuse(409, 'full');

  if (body.step === 'prepare') {
    if (was && was.cup !== cup) return refuse(409, 'other');
    const signed: JoinSigned = { address, cup, name: community?.name ?? null, from: setup.from, host, nonce: nonceOf((n) => new Uint8Array(randomBytes(n))), issuedAt: new Date(deps.now).toISOString(), lang, shareBps: setup.shareBps };
    return json(200, { message: joinMessageOf(signed), address, nonce: signed.nonce, issuedAt: signed.issuedAt });
  }

  const nonce = typeof body.nonce === 'string' && /^[0-9a-f]{16}$/.test(body.nonce) ? body.nonce : null;
  const issuedAt = typeof body.issuedAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.issuedAt) ? body.issuedAt : null;
  const signature = typeof body.signature === 'string' && /^0x[0-9a-fA-F]{130}$/.test(body.signature) ? (body.signature as `0x${string}`) : null;
  if (!nonce || !issuedAt || !signature) return refuse(400, 'bad');
  if (!joinFreshAt(issuedAt, deps.now)) return refuse(400, 'stale');
  const message = joinMessageOf({ address, cup, name: community?.name ?? null, from: setup.from, host, nonce, issuedAt, lang, shareBps: setup.shareBps });
  const signer = await deps.recover(message, signature).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  // A signed message is taken once: the same words sent again change nothing.
  if (!(await store.once(nonce, JOIN_TTL_MS + 2 * 60_000))) return refuse(400, 'stale');
  if (was && was.cup !== cup) return refuse(409, 'other');
  // One script writes the whole join or nothing; only its own answer says it is done.
  const joined = await store.join({ address: wallet, cup, at: was?.at ?? deps.now, shareBps: setup.shareBps }, JOIN_MAX).catch(() => null);
  if (joined === 'other') return refuse(409, 'other');
  if (joined === 'full') return refuse(409, 'full');
  if (joined !== 'ok') return refuse(503, 'busy');
  // A community's cup is its partner's place: the words just signed said what the partner sees.
  if (cup && deps.partners) await deps.partners.join({ referee: wallet, code: cup, at: deps.now, source: 'direct', told: true }).catch(() => {});
  return json(200, { ok: true, cup });
}
