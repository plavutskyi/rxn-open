/**
 * The partner programme's answers over plain `Request` and `Response` — the route handlers only call these, so
 * the tests run them as they are. Every answer is `no-store` and out of search.
 *
 *   GET  /r/<code>[?c=x|li]          → 302 to the site, the code and the visit's tag in the address (`code.ts`); a HEAD,
 *                                        a prefetch or a robot's agent (`lib/visits/robot.ts`) gets the same answer, but
 *                                        is no click
 *   GET  /api/partners                → { open }
 *   GET  /api/partners?code=<code>    → { open, valid, free } — whether a code may be claimed
 *   POST /api/partners  { step: 'prepare', kind, code, address }        → { message, address, nonce, issuedAt } to sign
 *   POST /api/partners  { kind, code, address, nonce, issuedAt, signature }
 *        claim → the partner's page · join → { ok } · view → the partner's page
 *   POST /api/partners  { kind: 'club', code, name, lang, … }  → the partner's page, the request «in review» — where the
 *                                        desk is on (`desk.ts`, `clubs.ts`); a partner's only
 *   GET  /api/partners/books[?from=n] → { log, payouts, statements, agents, next } — for the weekly job only (GitHub's
 *                                        token); the joins a page at a time, `next` the first of the next page or
 *                                        null; `agents` — the agent market's agents and runs
 *   GET  /api/partners/books?week=2026-W46 → { statement } — one week whole, its traders with it, for the rewards'
 *                                        shadow step of the same job; null when that week has none
 *   POST /api/partners/books  { statements }   → { kept } — the statements the weekly job made
 *
 * A partner's page — the link, its clicks and joins, the last statement's figures and, where the desk is on, the daily
 * figures and steps of the desk — goes only to the wallet that signs for it: nobody reads a stranger's earnings by knowing
 * an address. A claim, a join or a view is taken only from this site's own page and only with the wallet's signature over
 * the words the server wrote (`sign.ts`); tries are counted per caller and for everyone before the signature is looked at.
 * Until a store is chosen, every answer says the programme is not open.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { codeOf, isSource, landingOf, partnerLink, sourceOfChannel } from './code.ts';
import type { Partner } from './graph.ts';
import { PARTNER, PARTNER2, REVOKED_CODES, shareBpsOf } from './rules.ts';
import { askOf, freshAt, messageOf, nonceOf, signedOf, type Signed } from './sign.ts';
import type { PartnerStore } from './store.ts';
import { parseStatement, WEEK_LABEL, type Statement } from './books.ts';
import { REPOSITORY, refusalOf, type Jwk } from '../points/publish.ts';
import { clubEnded, clubExpired, clubNameOf, clubViewOf, type Club, type ClubStore } from './clubs.ts';
import { applicationOf } from '../creator-program/rules.ts';
import type { CreatorStore } from '../creator-program/store.ts';
import { creatorViewOf } from '../creator-program/view.ts';
import { recountWeeksOf, stepOf, type Desk } from './desk.ts';
import type { AgentStore } from '../agents/store.ts';
import { robot } from '../visits/robot.ts';

/** The wallet that signed `message`, or null — viem's `recoverMessageAddress` in the route; the same in tests. */
export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;

export type Deps = Readonly<{
  store: PartnerStore | null;
  recover: Recover;
  /** An address in EIP-55 (viem's `getAddress`). */
  checksum: (address: string) => string;
  /** The public site the links point at: `https://rxn.gg`. */
  site: string;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /**
   * Work that may finish after the answer (a link's click is counted once the person is on their way, so the
   * redirect waits for one read of the store, not four). Absent — the work is awaited before the answer, as in the tests.
   */
  later?: (work: () => Promise<unknown>) => void;
  /**
   * A request on a live code's link that is no person's click — a HEAD or a robot's agent — counted as left out on its day
   * (the count of places: `lib/ref-tally.ts` `skip`), so the operator sees how many the link left out. Absent — not
   * counted anywhere.
   */
  skipped?: (day: string) => Promise<void>;
  /**
   * The partner's desk (`desk-read.ts`): present only where it is switched on (`RXN_PARTNER_DESK`), and then a partner's
   * page carries it — the daily figures, the steps and the community page asked for. Absent — the page is as it was.
   */
  desk?: (partner: Partner, now: number) => Promise<Desk>;
  /** The community pages asked for (`clubs.ts`), beside the desk. */
  clubs?: ClubStore | null;
  /** Whether a community page's word is some competition's already. */
  pageTaken?: (code: string) => Promise<boolean>;
  /**
   * The creator programme's applications, beside the desk: present only where the programme is switched on
   * (`RXN_CREATOR_PROGRAM`). Then a partner's page carries their application and, once in, how many of their traders
   * count; and a partner may apply. `bounty` — what one counts for, micro-USDC, when the deployment says it.
   */
  creators?: CreatorStore | null;
  bounty?: number | null;
  /**
   * The programme counts by its second rules here (`rules.ts` `partners2On`): the page states their term, and the share on
   * it is the partner's step from the statements of this recount (`desk.ts` `stepOf`).
   */
  second?: boolean;
}>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });

const WINDOW_MS = 10 * 60_000;

/**
 * Tries in ten minutes: per caller, and for everyone together — a ceiling on cost. A caller over its own limit never
 * spends the shared one, so one script cannot shut the programme by itself; many addresses can for ten minutes, which
 * the operator's firewall rule on `/api/partners` stops (as for the admin).
 */
export const LIMITS = {
  sign: { caller: 30, all: 6_000 },
  read: { caller: 120, all: 30_000 },
  click: { caller: 30 },
} as const;

const callerKey = (request: Request, onVercel: boolean): string => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function allowed(store: PartnerStore, kind: keyof typeof LIMITS, caller: string, now: number): Promise<boolean> {
  const limit = LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, limit.caller, WINDOW_MS, now))) return false;
  return 'all' in limit ? store.hit(`${kind}:all`, limit.all, WINDOW_MS, now) : true;
}

/** The partner behind a live code: none for a code the operator took back. */
async function liveByCode(store: PartnerStore, code: string): Promise<Partner | null> {
  return REVOKED_CODES.includes(code) ? null : store.byCode(code);
}

const WORDS = {
  closed: 'Partner links are not open yet.',
  bad: 'That request is not one RXN takes.',
  stale: 'The signature is too old. Sign again.',
  signer: 'The signature is not from this wallet.',
  taken: 'That link is taken. Pick another word.',
  hasCode: 'This wallet already has a partner link.',
  unknown: 'No partner has this link.',
  own: 'This is your own link.',
  busy: 'Too many requests. Try again in a few minutes.',
  noLink: 'Pick your partner link first.',
  pageTaken: 'That page’s word is taken. Pick another.',
  pageLive: 'Your community page is live already.',
  pageName: 'That name cannot be used. Leave out RXN, Hyperliquid, “official” and web addresses.',
  creatorChannel: 'Give your channel as a link to X, YouTube, TikTok, Instagram or Telegram.',
  creatorCountry: 'Choose the country you live in.',
  creatorContact: 'Give a Telegram @name or an email.',
  creatorClosed: 'The creator programme is not open where you live.',
  creatorXHere: 'On X the creator programme is not open in the European Union or Australia. Give another channel.',
  creatorAccepted: 'You are in the creator programme already.',
  payMin: 'Less than the least payout to claim yet.',
} as const;

/** Why an application cannot be signed, in the programme's own words and the page's key for them. */
const CREATOR_REFUSAL = { channel: 'creatorChannel', country: 'creatorCountry', contact: 'creatorContact', closed: 'creatorClosed', xHere: 'creatorXHere' } as const;

/**
 * `GET /r/<code>`: one click counted for a code the programme knows, and on to the site. Never an error page. A link
 * posted in a chat or a feed is fetched by that app's preview and by crawlers, and checked with HEAD by monitors: those
 * answer the same and are no click — the agent is read to tell, never kept.
 */
export async function linkRoute(deps: Deps, request: Request, raw: string): Promise<Response> {
  const url = new URL(request.url);
  let code: string | null = null;
  try {
    code = codeOf(decodeURIComponent(raw));
  } catch {
    /* a broken escape is no code */
  }
  let known = false;
  if (code && deps.store) {
    const store = deps.store;
    try {
      known = (await liveByCode(store, code)) !== null;
    } catch {
      /* a store that does not answer costs a count, never the visit */
    }
    // A prefetch is not a click, nor is a HEAD or a robot's fetch (counted as left out); a caller over its limit still
    // goes on, uncounted.
    const purpose = request.headers.get('purpose') ?? request.headers.get('sec-purpose') ?? '';
    const day = new Date(deps.now).toISOString().slice(0, 10);
    const notPerson = request.method === 'HEAD' || robot(request.headers.get('user-agent'));
    let work: (() => Promise<void>) | null = null;
    if (known && notPerson && deps.skipped) {
      const skipped = deps.skipped;
      work = async () => {
        try {
          await skipped(day);
        } catch {
          /* a count lost is only a count */
        }
      };
    } else if (known && !notPerson && !/prefetch|prerender/i.test(purpose)) {
      work = async () => {
        try {
          if (await allowed(store, 'click', callerKey(request, deps.onVercel), deps.now)) await store.click(code, day, sourceOfChannel(url.searchParams.get('c')));
        } catch {
          /* a store that does not answer costs a count, never the visit */
        }
      };
    }
    if (work && deps.later) deps.later(work);
    else if (work) await work();
  }
  return new Response(null, { status: 302, headers: { ...PRIVATE, Location: new URL(landingOf(code, url.searchParams.get('c'), known, url.searchParams), url.origin).toString() } });
}

/** `GET /api/partners`: whether the programme is open, and whether a code may be claimed. Never a partner's figures. */
export async function readRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return json(200, { open: false });
  const url = new URL(request.url);
  if (!url.searchParams.has('code')) return json(200, { open: true });
  if (!(await allowed(store, 'read', callerKey(request, deps.onVercel), deps.now))) return json(429, { error: WORDS.busy });
  const code = codeOf(url.searchParams.get('code'));
  return json(200, { open: true, valid: code !== null, free: code !== null && !REVOKED_CODES.includes(code) && (await store.byCode(code)) === null && !(await pageWordTaken(deps, code, '')) });
}

/** A small JSON body, or null. */
async function bodyOf(request: Request, max = 2_048): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  if (!(Number(request.headers.get('content-length') ?? Number.NaN) <= max)) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * A partner's own page: the link, its counts, the last statement's figures and the cabinet — no trader's full
 * address. Paid is the operator's record now, so a payout he marked shows at once; still to be paid is earned less that,
 * whatever its size.
 */
async function pageOf(deps: Deps, store: PartnerStore, address: string): Promise<Response> {
  const partner = await store.byAddress(address);
  if (!partner) return json(200, { open: true, partner: null });
  const [counts, kept, payouts, cabinet] = await Promise.all([store.counts(partner.code), store.stats(partner.address), store.payouts(), store.cabinet(partner.address)]);
  const mine = payouts.filter((p) => p.partner === partner.address && p.at <= deps.now);
  const paidMicro = mine.reduce((a, p) => a + p.micro, 0);
  const stats = kept ? { ...kept, paidMicro, owedMicro: Math.max(0, kept.earnedMicro - paidMicro) } : null;
  // «Claim»: the partner's latest ask, while no payout came after it.
  const ask = (await store.payAsks().catch(() => ({}) as Record<string, never>))[partner.address];
  const asked = ask && !mine.some((p) => p.at >= ask.at) ? ask : null;
  // The desk, where it is on: worked out for this partner alone, sums and counts only. A read that fails costs the desk,
  // never the page.
  const [desk, club] = deps.desk ? await Promise.all([deps.desk(partner, deps.now).catch(() => null), deps.clubs ? deps.clubs.of(partner.address).catch(() => null) : null]) : [undefined, undefined];
  const removed = club ? await pageRemoved(deps, club).catch(() => false) : false;
  // The creator programme, beside the desk: the partner's own application, and once in, their traders who count —
  // counted from the cabinet the statements made. A read that fails costs the row, never the page.
  const creators = deps.desk && deps.creators ? deps.creators : null;
  const creator = creators ? creatorViewOf(await creators.of(partner.address).catch(() => null), cabinet?.referrals ?? null, deps.bounty ?? null) : undefined;
  // The second rules: the step of this recount's latest statement. A statement not read is no statement of it — the
  // partner's least share, never more than a statement paid.
  const shareBps = deps.second
    ? stepOf((await Promise.all(recountWeeksOf(deps.now).map((label) => store.statement(label).catch(() => null)))).filter((s): s is Statement => s !== null), partner.address, deps.now).shareBps
    : shareBpsOf(partner.address);
  return json(200, {
    open: true,
    partner: { code: partner.code, link: partnerLink(deps.site, partner.code), shareBps, revoked: REVOKED_CODES.includes(partner.code), ...(deps.second ? { months: PARTNER2.months } : {}) },
    counts,
    stats,
    // The partner's own payouts, newest first: when, how much, the transfer's hash — nobody else's.
    payouts: [...mine].sort((a, b) => b.at - a.at).map(({ at, micro, tx }) => ({ at, micro, tx })),
    asked,
    cabinet,
    ...(deps.desk ? { desk, club: clubViewOf(club ?? null, deps.now, removed) } : {}),
    ...(creator !== undefined ? { creator } : {}),
  });
}

/**
 * An application to the creator programme, signed by the partner link's wallet: kept «in review» for RXN to let in or
 * send back. One per partner; a creator already in cannot apply again, and a signature older than the application kept
 * is refused — save the very same application sent twice, which changes nothing.
 */
async function askCreator(deps: Deps, store: PartnerStore, address: string, ask: Signed): Promise<Response> {
  const creators = deps.desk && deps.creators ? deps.creators : null;
  if (!creators || !ask.channel || !ask.country || !ask.contact) return json(404, { error: WORDS.closed });
  const partner = await store.byAddress(address);
  if (!partner || partner.code !== ask.code || REVOKED_CODES.includes(partner.code)) return json(403, { error: WORDS.noLink, reason: 'noLink' });
  const app = applicationOf({ channel: ask.channel, country: ask.country, contact: ask.contact });
  if (!app.ok) return json(400, { error: WORDS[CREATOR_REFUSAL[app.why]], reason: app.why });
  const signedAt = Date.parse(ask.issuedAt);
  const held = await creators.of(partner.address);
  if (held?.state === 'in') return json(409, { error: WORDS.creatorAccepted, reason: 'accepted' });
  if (held && signedAt <= held.signedAt) {
    const same = held.state === 'review' && held.channel === app.channel && held.country === app.country && held.contact === app.contact;
    return same ? pageOf(deps, store, address) : json(409, { error: WORDS.stale, reason: 'stale' });
  }
  const result = await creators.ask({ v: 1, partner: partner.address, code: partner.code, channel: app.channel, kind: app.kind, country: app.country, contact: app.contact, at: deps.now, signedAt, state: 'review', reason: null, decidedAt: null });
  if (result === 'in') return json(409, { error: WORDS.creatorAccepted, reason: 'accepted' });
  if (result === 'busy') return json(409, { error: WORDS.busy, reason: 'busy' });
  return pageOf(deps, store, address);
}

/**
 * A community page asked for by a partner, signed: kept «in review» for RXN to approve, its word held for this partner.
 * Only a partner may ask, for one page at a time; a word some competition holds, another partner's link or another
 * partner's request is taken; a name with RXN's words is refused. A signature made before the request kept now is
 * refused too — sent again, an old one would bring back words the partner has since changed — save the very request
 * kept, sent twice, which changes nothing.
 */
async function askClub(deps: Deps, store: PartnerStore, address: string, ask: Readonly<{ code: string; name?: string; lang?: Signed['lang']; issuedAt: string }>): Promise<Response> {
  const clubs = deps.clubs;
  if (!deps.desk || !clubs || !ask.name || !ask.lang) return json(404, { error: WORDS.closed });
  const partner = await store.byAddress(address);
  if (!partner || REVOKED_CODES.includes(partner.code)) return json(403, { error: WORDS.noLink, reason: 'noLink' });
  const name = clubNameOf(ask.name);
  if (!name) return json(400, { error: WORDS.pageName, reason: 'pageName' });
  const signedAt = Date.parse(ask.issuedAt);
  const held = await clubs.of(partner.address);
  if (held && signedAt <= (held.signedAt ?? held.at)) {
    const same = held.state === 'review' && held.code === ask.code && held.name === name && held.lang === ask.lang;
    return same ? pageOf(deps, store, address) : json(409, { error: WORDS.stale, reason: 'stale' });
  }
  if (deps.pageTaken && (await deps.pageTaken(ask.code))) return json(409, { error: WORDS.pageTaken, reason: 'pageTaken' });
  // Another partner's link word: a page under it would pass for theirs.
  const linkOwner = await store.byCode(ask.code);
  if (linkOwner && linkOwner.address !== partner.address) return json(409, { error: WORDS.pageTaken, reason: 'pageTaken' });
  const result = await clubs.ask({ partner: partner.address, partnerCode: partner.code, code: ask.code, name, lang: ask.lang, at: deps.now, signedAt, state: 'review', liveAt: null }, held ? await pageRemoved(deps, held) : false);
  if (result === 'taken') return json(409, { error: WORDS.pageTaken, reason: 'pageTaken' });
  if (result === 'live') return json(409, { error: WORDS.pageLive, reason: 'pageLive' });
  return pageOf(deps, store, address);
}

/** A live page whose competition RXN took down (removed on the admin's desk) before its days ran out. */
async function pageRemoved(deps: Deps, club: Club): Promise<boolean> {
  return club.state === 'live' && !clubEnded(club, deps.now) && deps.pageTaken !== undefined && !(await deps.pageTaken(club.code));
}

/** Whether a word is a community page's — a competition's, or another partner's request still waiting for RXN (not `address`'s). */
async function pageWordTaken(deps: Deps, code: string, address: string): Promise<boolean> {
  if (deps.pageTaken && (await deps.pageTaken(code))) return true;
  const asked = deps.clubs ? await deps.clubs.list() : [];
  return asked.some((c) => c.code === code && c.partner !== address && c.state === 'review' && !clubExpired(c, deps.now));
}

/** `POST /api/partners`: the words to sign; then a claim, a join, a view or a community page asked for, each with the wallet's signature. */
export async function signRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return json(404, { error: WORDS.closed });
  if (!fromPage(request)) return json(403, { error: WORDS.bad });
  if (!(await allowed(store, 'sign', callerKey(request, deps.onVercel), deps.now))) return json(429, { error: WORDS.busy });
  const body = await bodyOf(request);
  const host = new URL(request.url).host;

  // «Claim»: a partner asks to be paid what they are owed now, from the least payout. It needs no signature:
  // a payout goes only ever to the partner's own address, by the operator, so an ask pressed for someone else moves nothing
  // anywhere else — it only puts their own money in the operator's queue sooner.
  if ((body as { step?: unknown } | null)?.step === 'pay') {
    const raw = (body as { address?: unknown }).address;
    const address = typeof raw === 'string' && /^0x[0-9a-fA-F]{40}$/.test(raw.trim()) ? raw.trim().toLowerCase() : null;
    if (!address) return json(400, { error: WORDS.bad });
    const partner = await store.byAddress(address);
    if (!partner || REVOKED_CODES.includes(partner.code)) return json(404, { error: WORDS.unknown });
    const [kept, payouts] = await Promise.all([store.stats(partner.address), store.payouts()]);
    const paid = payouts.filter((p) => p.partner === partner.address && p.at <= deps.now).reduce((a, p) => a + p.micro, 0);
    const owed = kept ? Math.max(0, kept.earnedMicro - paid) : 0;
    if (owed < PARTNER.payoutMinMicro) return json(409, { error: WORDS.payMin, code: 'payMin' });
    const asked = { at: deps.now, micro: owed };
    await store.askPay(partner.address, asked);
    return json(200, { ok: true, asked });
  }

  if ((body as { step?: unknown } | null)?.step === 'prepare') {
    // An application the programme would refuse says why before the wallet is asked to sign it — once the programme
    // is open: while it is off, nothing of it answers but the 404.
    const b = body as Record<string, unknown>;
    if (b.kind === 'creator') {
      if (!(deps.desk && deps.creators)) return json(404, { error: WORDS.closed });
      const app = applicationOf({ channel: b.channel, country: b.country, contact: b.contact });
      if (!app.ok) return json(400, { error: WORDS[CREATOR_REFUSAL[app.why]], reason: app.why });
    }
    const ask = askOf(body);
    if (!ask) return json(400, { error: WORDS.bad });
    if (ask.kind === 'club' && !deps.desk) return json(404, { error: WORDS.closed });
    // Refused before the wallet is asked to sign words that would be refused after.
    if (ask.kind === 'club' && !clubNameOf(ask.name)) return json(400, { error: WORDS.pageName, reason: 'pageName' });
    if (ask.kind === 'creator' && !(deps.desk && deps.creators)) return json(404, { error: WORDS.closed });
    const signed = { ...ask, address: deps.checksum(ask.address), host, nonce: nonceOf((n) => new Uint8Array(randomBytes(n))), issuedAt: new Date(deps.now).toISOString() };
    return json(200, { message: messageOf(signed), address: signed.address, nonce: signed.nonce, issuedAt: signed.issuedAt });
  }

  const sent = signedOf(body, host);
  const signature = (body as { signature?: unknown } | null)?.signature;
  if (!sent || typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return json(400, { error: WORDS.bad });
  if (!freshAt(sent, deps.now)) return json(400, { error: WORDS.stale });
  const signed = { ...sent, address: deps.checksum(sent.address) };
  const signer = await deps.recover(messageOf(signed), signature as `0x${string}`).catch(() => null);
  const address = signed.address.toLowerCase();
  if (!signer || signer.toLowerCase() !== address) return json(400, { error: WORDS.signer });

  if (signed.kind === 'view') return pageOf(deps, store, address);
  if (signed.kind === 'club') return askClub(deps, store, address, signed);
  if (signed.kind === 'creator') return askCreator(deps, store, address, signed);
  if (signed.kind === 'claim') {
    if (REVOKED_CODES.includes(signed.code)) return json(409, { error: WORDS.taken });
    // A community's page word — its competition's, or another partner's request in review: a link under it would pass
    // for that community's own.
    if (await pageWordTaken(deps, signed.code, address)) return json(409, { error: WORDS.taken });
    const result = await store.claim({ code: signed.code, address, at: deps.now });
    if (result === 'taken') return json(409, { error: WORDS.taken });
    if (result === 'has-code') return json(409, { error: WORDS.hasCode });
    return pageOf(deps, store, address);
  }
  const partner = await liveByCode(store, signed.code);
  if (!partner) return json(404, { error: WORDS.unknown });
  if (partner.address === address) return json(400, { error: WORDS.own, own: true });
  // Where the link was: the browser's word, a place from a closed list — it changes no money, only the partner's table.
  // The words just signed said the partner sees this address shortened (`sign.ts`): the join is `told`.
  const source = (body as { source?: unknown }).source;
  await store.join({ referee: address, code: signed.code, at: deps.now, ...(isSource(source) ? { source } : {}), told: true });
  return json(200, { ok: true });
}

/** The weekly job that makes the statements (`.github/workflows/rxn-partners.yml` on `rxn`), as GitHub names it in its token. */
export const BOOKS_WORKFLOW = `${REPOSITORY}/.github/workflows/rxn-partners.yml@refs/heads/main`;

/** Statements sent at once: a run makes the weeks from the first it must make again to the last, at most a quarter. */
const BOOKS_MAX = 13;
/** Under the 4.5 MB a function takes. */
const BOOKS_BODY = 4 * 1024 * 1024;
/** Joins a page: ~90 bytes each — under half a megabyte, well inside what Upstash and a function answer. */
export const JOINS_PAGE = 5_000;

export type BooksDeps = Readonly<{
  store: PartnerStore | null;
  keys: (fresh: boolean) => Promise<readonly Jwk[]>;
  now: number;
  /** The agent market: its creators are paid from these books, so the job reads its agents and runs here too. */
  agents?: AgentStore | null;
  /**
   * Whether this deployment counts by the programme's second rules (`rules.ts` `partners2On`): the one switch — the job
   * reads it here, and a statement of the other rules is not taken.
   */
  second?: boolean;
}>;

/**
 * The weekly job's door: `GET` — the log, the operator's payouts and the statements kept, which the job makes the
 * next statements from; `POST {"statements": [...]}` — what it made, each checked whole (`parseStatement`) and none of a
 * week not yet over. Only with the token GitHub signs for that job on `rxn` (as the points' round, `lib/points/publish.ts`):
 * no secret is shared, and no page, person or other job reads the operator's books here.
 */
export async function booksRoute(deps: BooksDeps, request: Request): Promise<Response> {
  if (!deps.store) return json(404, { error: WORDS.closed });
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return json(401, { error: 'A GitHub Actions token is needed.' });
  const why = await refusalOf(token, deps.keys, deps.now, BOOKS_WORKFLOW).catch((e: unknown) => `keys not read: ${(e as Error).message}`);
  if (why) return json(403, { error: `Refused: ${why}.` });
  return booksAnswer(deps, request);
}

/**
 * The books' answer once the caller is known to be the weekly job — the door above after GitHub's token, and the site's
 * own daily cron, which calls it in the same function and never over the network.
 */
export async function booksAnswer(deps: Omit<BooksDeps, 'keys'>, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return json(404, { error: WORDS.closed });

  if (request.method === 'GET') {
    // One week's statement whole, its traders with it: the rewards' shadow step reads which fills a partner
    // already earns a share of, so the same fee is not given back again.
    const one = new URL(request.url).searchParams.get('week');
    if (one !== null) {
      if (!WEEK_LABEL.test(one)) return json(400, { error: WORDS.bad });
      return json(200, { statement: await store.statement(one) });
    }
    const raw = new URL(request.url).searchParams.get('from') ?? '0';
    if (!/^\d{1,9}$/.test(raw)) return json(400, { error: WORDS.bad });
    const from = Number(raw);
    const joins = await store.joinsFrom(from, JOINS_PAGE);
    const next = joins.length === JOINS_PAGE ? from + JOINS_PAGE : null;
    if (from > 0) return json(200, { joins, next });
    const [partners, payouts, statements, listings, runs] = await Promise.all([store.claims(), store.payouts(), store.statements(), deps.agents?.listings() ?? [], deps.agents?.runs() ?? []]);
    // The job makes the next weeks from the earlier weeks' lines and standings: the cabinet's rows stay here, so
    // the books it reads grow with the weeks, not with every trader of every week.
    const lean = statements.map(({ referrals: _r, days: _d, ...rest }) => rest);
    const decisions = deps.second ? await store.decisions() : [];
    return json(200, { log: { partners, joins }, payouts, statements: lean, agents: { listings, runs }, rules: deps.second ? PARTNER2.version : 'p1', decisions, next });
  }
  if (request.method !== 'POST') return json(405, { error: WORDS.bad });
  if (!(Number(request.headers.get('content-length') ?? Number.NaN) <= BOOKS_BODY)) return json(413, { error: 'Too large.' });
  const text = await request.text().catch(() => '');
  if (text.length > BOOKS_BODY) return json(413, { error: 'Too large.' });
  let list: unknown;
  try {
    list = (JSON.parse(text) as { statements?: unknown } | null)?.statements;
  } catch {
    return json(400, { error: 'Not JSON.' });
  }
  if (!Array.isArray(list) || list.length === 0 || list.length > BOOKS_MAX) return json(400, { error: `1 to ${BOOKS_MAX} statements.` });
  const today = new Date(deps.now).toISOString().slice(0, 10);
  const checked: Statement[] = [];
  for (const [i, raw] of list.entries()) {
    const st = parseStatement(raw);
    if (!st) return json(422, { error: `statements[${i}] is not a statement the site reads.` });
    if (st.week.end >= today) return json(422, { error: `statements[${i}]: ${st.week.label} is not over.` });
    if (checked.some((c) => c.week.label === st.week.label)) return json(422, { error: `statements[${i}]: ${st.week.label} twice.` });
    // One switch: a statement counted by other rules than this deployment's is never kept.
    if ((st.rules.version === PARTNER2.version) !== (deps.second === true)) return json(422, { error: `statements[${i}]: counted by the ${st.rules.version === PARTNER2.version ? 'second' : 'first'} rules, rxn.gg by the ${deps.second ? 'second' : 'first'}.` });
    checked.push(st);
  }
  await store.keep(checked);
  return json(200, { kept: checked.map((c) => c.week.label).sort() });
}
