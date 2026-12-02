/**
 * RXN Assistant over plain `Request` and `Response` — the route handlers only call these, so the tests run
 * them as they are. Every answer is `no-store`, out of search, and taken only from a page of this very site.
 *
 *   GET    /api/ai/me                  → { open, signedIn, address, balance, guestLeft, deep }   (`?journal=1` — the journal)
 *   POST   /api/ai/me { step: 'prepare', address }                      → the words to sign (EIP-4361), a nonce cookie
 *   POST   /api/ai/me { step: 'sign', address, nonce, issuedAt, signature } → the session cookie; the trial, if it may
 *   DELETE /api/ai/me                  → signed out
 *   POST   /api/ai { text, kind, deep, market, locale, history }        → the answer, line by line (NDJSON)
 *
 * The order of things for an answer: open? from this site? not a closed region? the caller's rate; then «what should I
 * buy» and a person in distress are answered by code with no model and no credit; then a guest's three Quick answers a
 * day, or a signed person's credits — the most the action can cost held first; then the model and its tools; then the
 * cost settled from `usage`, the numbers checked, the journal written.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { parseFills } from '../../engine/info.ts';
import { isGuardCloid } from '../trading/tools/guard.ts';
import { numberWatch, runAgent } from './agent.ts';
import { aiSettings, isAiLocale, missingOf, trialCostMicro, type AiLocale, type AiSettings } from './config.ts';
import { COIN, readMarkets, trialEligible, type Info } from './data.ts';
import { adviceIn, asksNews, asksWhatToBuy, bareAskIn, distressIn, harmIn, leaksPrompt, maskNumbers, sideIn } from './guards.ts';
import type { ModelClient } from './model.ts';
import { contextOf, SYSTEM } from './prompt.ts';
import { answersLeft, costOf, CREDIT_USD, creditsOf, DEEP_ESTIMATE, LIMITS, MARKUP, reserveOf, type AiModel, type Depth } from './rates.ts';
import type { Spent } from './agent.ts';
import { cookieOf, freshSignIn, networkKey, NONCE_COOKIE, sessionAddress, sessionValue, SESSION_COOKIE, SESSION_MS, setCookie, signInMessage, SIGN_TTL_MS, whoOf } from './session.ts';
import type { AiStore, DayHold, Entry } from './store.ts';
import { calendar, screen, toolRunner, toolsFor, type Mode, type NewsItem, type TicketCard } from './tools.ts';
import { WORDS } from './words.ts';

export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;

export type AiDeps = Readonly<{
  settings: AiSettings;
  store: AiStore | null;
  client: ModelClient | null;
  info: Info;
  allDexes: boolean;
  now: () => number;
  recover: Recover;
  checksum: (address: string) => string;
  onVercel: boolean;
  news: () => Promise<readonly NewsItem[]>;
  /** Trials are given only where the money is real — mainnet (a testnet faucet's $10 proves nothing) — or on the local stand. */
  trialsOn: boolean;
  /** The function's own time, for the answer's deadline. */
  maxMs?: number;
  /** The live eval alone: the words of an answer the checks held back, to read why. Never on the site, never shown. */
  onWithheld?: (text: string) => void;
  /** The live eval alone: the numbers of an answer no data verified, to count them. Never on the site, never shown. */
  onUnverified?: (numbers: readonly string[]) => void;
}>;

/**
 * Where the Assistant is not offered — where RXN's derivatives are not (`/restricted`): the US and its
 * territories, Canada, the UK; the sanctioned countries; and the occupied regions of Ukraine by their region codes (Crimea,
 * Sevastopol, Donetsk, Luhansk). The occupied parts of the Zaporizhzhia and Kherson regions cannot be told from the rest
 * by an address; there the Terms' own statement stands.
 */
export const CLOSED_COUNTRIES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'CA', 'GB', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY']);
export const CLOSED_REGIONS: Readonly<Record<string, ReadonlySet<string>>> = { UA: new Set(['43', '40', '14', '09']) };

/** Whether a request comes from where the Assistant is not offered — on Vercel, by its edge's headers. */
export function closedHere(request: Request, onVercel: boolean): boolean {
  if (!onVercel) return false;
  const country = request.headers.get('x-vercel-ip-country')?.trim().toUpperCase() ?? '';
  const region = request.headers.get('x-vercel-ip-country-region')?.trim().toUpperCase() ?? '';
  /* An address Vercel could not place is not known to be open: closed (distress still gets RXN's fixed words). */
  if (!country) return true;
  return CLOSED_COUNTRIES.has(country) || (CLOSED_REGIONS[country]?.has(region) ?? false);
}

export const TICKETS_A_DAY = 10;
const DAY_MS = 86_400_000;
const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown, extra: Record<string, string> = {}, cookies: readonly string[] = []) => {
  const headers = new Headers({ ...PRIVATE, ...extra, 'Content-Type': 'application/json; charset=utf-8' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
};

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
export function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

const ipOf = (request: Request, onVercel: boolean) => (onVercel ? request.headers.get('x-real-ip')?.trim() || null : 'local');

async function bodyOf(request: Request, max: number): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Gate = Readonly<{ ok: true; store: AiStore; secret: string } | { ok: false; response: Response }>;

function gate(deps: AiDeps, request: Request): Gate {
  const missing = missingOf(deps.settings);
  if (missing || !deps.store || !deps.settings.secret) return { ok: false, response: json(503, { open: false, error: 'off' }) };
  /* Off Vercel the caller's address and region are only what the request says: a real build there stays shut. */
  if (deps.settings.production && !deps.onVercel) return { ok: false, response: json(503, { open: false, error: 'off' }) };
  if (!fromPage(request)) return { ok: false, response: json(403, { error: 'bad' }) };
  if (closedHere(request, deps.onVercel)) return { ok: false, response: json(451, { open: false, error: 'closedHere' }) };
  return { ok: true, store: deps.store, secret: deps.settings.secret };
}

const addressOf = (deps: AiDeps, secret: string, request: Request) => sessionAddress(secret, cookieOf(request, SESSION_COOKIE), deps.now());

/** Wallets named by the operator while the rollout is staged, or everyone once open: the free Quick answers, the network pause. */
export function freeTierOf(settings: AiSettings, address: string | null): boolean {
  return (settings.wallets === null && settings.percent >= 100) || Boolean(address && settings.wallets?.includes(address.toLowerCase()));
}

/** Whether the rollout lets this wallet ask: everyone once open; else the invited, then a stable share of wallets. */
export function invited(settings: AiSettings, secret: string, address: string | null): boolean {
  const staged = settings.wallets !== null || settings.percent < 100;
  if (!staged) return true;
  if (!address) return false;
  if (settings.wallets?.includes(address.toLowerCase())) return true;
  return parseInt(whoOf(secret, `rollout:${address.toLowerCase()}`).slice(0, 8), 16) % 100 < settings.percent;
}

const credits = (tenths: number) => Math.round(tenths) / 10;

async function balanceView(store: AiStore, who: string, now: number) {
  const b = await store.balance(who, now);
  return { credits: credits(b.available), answers: answersLeft(credits(b.available)), trial: credits(b.trial), bought: credits(b.bought), reserved: credits(b.reserved), trialUntil: b.trialUntil, trialHad: b.trialHad };
}

/** `GET /api/ai/me`: whether it is open, who is signed in, their balance — or a guest's answers left today. */
export async function meRoute(deps: AiDeps, request: Request): Promise<Response> {
  const g = gate(deps, request);
  if (!g.ok) return g.response;
  const now = deps.now();
  const address = addressOf(deps, g.secret, request);
  /* A read of the store on every call: limited per network like the rest. */
  if (!(await g.store.hit(`me:${networkKey(g.secret, ipOf(request, deps.onVercel))}`, 60, 60_000, deps.now()))) return json(429, { error: 'tooMany' });
  const deep = { on: deps.settings.deepOn, model: deps.settings.deepModel, credits: DEEP_ESTIMATE[deps.settings.deepModel], reserve: reserveOf(deps.settings.deepModel, 'deep'), quickReserve: reserveOf(deps.settings.quickModel, 'quick') };
  const isInvited = invited(deps.settings, g.secret, address);
  if (!address) {
    const used = await g.store.count(`guest:${networkKey(g.secret, ipOf(request, deps.onVercel))}`, DAY_MS, now);
    return json(200, { open: true, signedIn: false, invited: isInvited, guestLeft: isInvited ? Math.max(0, deps.settings.guestPerDay - used) : 0, deep, trial: deps.settings.trial });
  }
  const who = whoOf(g.secret, address);
  if (new URL(request.url).searchParams.get('journal') === '1') return json(200, { open: true, signedIn: true, address, balance: await balanceView(g.store, who, now), journal: await g.store.journal(who, 100) });
  const freeUsed = await g.store.count(`free:${who}`, DAY_MS, now);
  const netUsed = await g.store.count(`guest:${networkKey(g.secret, ipOf(request, deps.onVercel))}`, DAY_MS, now);
  return json(200, { open: true, signedIn: true, invited: isInvited, tickets: deps.settings.ticketsOn, address, balance: await balanceView(g.store, who, now), freeLeft: deps.settings.preview || !freeTierOf(deps.settings, address) ? 0 : Math.max(0, deps.settings.guestPerDay - Math.max(freeUsed, netUsed)), deep, trial: deps.settings.trial });
}

/** `POST /api/ai/me`: the words to sign, then the signature — and the trial on the first sign-in that may take it. */
export async function signRoute(deps: AiDeps, request: Request): Promise<Response> {
  const g = gate(deps, request);
  if (!g.ok) return g.response;
  const now = deps.now();
  const net = networkKey(g.secret, ipOf(request, deps.onVercel));
  if (!(await g.store.hit(`sign:${net}`, 20, 10 * 60_000, now))) return json(429, { error: 'tooMany' });
  const body = await bodyOf(request, 2_048);
  const raw = typeof body?.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(body.address) ? body.address : null;
  if (!body || !raw) return json(400, { error: 'bad' });
  const address = deps.checksum(raw);
  if (body.step === 'prepare') {
    const nonce = randomBytes(8).toString('hex');
    const issuedAt = new Date(now).toISOString();
    /* The nonce is the server's, once: a signature replayed — from a browser or not — finds it gone. */
    await g.store.once(`nonce:${nonce}`, SIGN_TTL_MS, now);
    return json(200, { message: signInMessage({ address, host: new URL(request.url).host, nonce, issuedAt }), address, nonce, issuedAt }, {}, [setCookie(NONCE_COOKIE, nonce, SIGN_TTL_MS)]);
  }
  if (body.step !== 'sign' || typeof body.nonce !== 'string' || typeof body.issuedAt !== 'string' || typeof body.signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(body.signature)) return json(400, { error: 'bad' });
  if (cookieOf(request, NONCE_COOKIE) !== body.nonce || !freshSignIn(body.issuedAt, now) || !/^[0-9a-f]{16}$/.test(body.nonce) || !(await g.store.take(`nonce:${body.nonce}`, now))) return json(400, { error: 'stale' });
  const signer = await deps.recover(signInMessage({ address, host: new URL(request.url).host, nonce: body.nonce, issuedAt: body.issuedAt }), body.signature as `0x${string}`);
  if (!signer || signer.toLowerCase() !== address.toLowerCase()) return json(400, { error: 'signer' });
  const who = whoOf(g.secret, address);
  /* A pause their network got as a guest (distress) follows them in: signing in is no way out of it. */
  const netPause = await g.store.pausedUntil(`net:${net}`, now);
  if (netPause && netPause > ((await g.store.pausedUntil(who, now)) ?? 0)) await g.store.pause(who, netPause, now);
  let trial: string = 'had';
  const before = await g.store.balance(who, now);
  if (!before.trialHad && deps.settings.trial.credits > 0 && deps.trialsOn && invited(deps.settings, g.secret, address)) {
    const data = await readMarkets(deps.info, deps.allDexes, now).catch(() => null);
    const eligible = data ? await trialEligible(deps.info, data, address, now).catch(() => ({ ok: false, why: 'balance' as const })) : { ok: false, why: 'balance' as const };
    if (eligible.ok) {
      /* Three trials a day per IPv4 address, or per IPv6 /48 — a /64 is cheap to have many of. */
      const ip = ipOf(request, deps.onVercel) ?? '';
      trial = await g.store.grantTrial(who, { tenths: deps.settings.trial.credits * 10, until: now + deps.settings.trial.days * DAY_MS, ipKey: ip.includes(':') ? networkKey(g.secret, ip, true) : net, costMicro: trialCostMicro(deps.settings.trial.credits), perDay: deps.settings.trial.perDay, monthMicro: deps.settings.trial.monthUsd * 1e6, now });
      if (trial === 'granted') await g.store.tally(new Date(now).toISOString().slice(0, 10), { trials: 1, trialTenths: deps.settings.trial.credits * 10 });
    } else trial = eligible.why ?? 'balance';
  }
  return json(200, { signedIn: true, address: address.toLowerCase(), trial, balance: await balanceView(g.store, who, now) }, {}, [setCookie(SESSION_COOKIE, sessionValue(g.secret, address, now + SESSION_MS), SESSION_MS), setCookie(NONCE_COOKIE, '', 0)]);
}

/** `DELETE /api/ai/me`: the session's cookie gone. */
export function signOutRoute(request: Request): Response {
  if (!fromPage(request)) return json(403, { error: 'bad' });
  return json(200, { signedIn: false }, {}, [setCookie(SESSION_COOKIE, '', 0)]);
}

/* -------------------------------------------------------------- ask -- */

export const KINDS = ['free', 'moving', 'calendar', 'check', 'explain', 'ticket', 'pick', 'recalc', 'open'] as const;
export type Kind = (typeof KINDS)[number];

export type Ask = Readonly<{
  text: string;
  kind: Kind;
  deep: boolean;
  /** The market on the person's screen — the one a button was pressed on. */
  market: string | null;
  locale: AiLocale;
  history: readonly Readonly<{ role: 'user' | 'assistant'; text: string }>[];
}>;

export const MAX_TEXT = 2_000;

/** A request's ask, or null when any field is not what it must be. */
export function askOf(body: Record<string, unknown> | null): Ask | null {
  if (!body) return null;
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > MAX_TEXT) return null;
  const kind = (KINDS as readonly unknown[]).includes(body.kind) ? (body.kind as Kind) : 'free';
  const market = typeof body.market === 'string' && /^[A-Za-z0-9]{1,12}(?::[A-Za-z0-9]{1,16})?$/.test(body.market) ? body.market : null;
  const locale = isAiLocale(body.locale) ? body.locale : 'en';
  const raw = Array.isArray(body.history) ? body.history.slice(-20) : [];
  const history = raw.flatMap((h) => {
    const r = h as { role?: unknown; text?: unknown };
    /* The person's own entries are what the composer can send (MAX_TEXT); the Assistant's answers may be longer. */
    return (r.role === 'user' || r.role === 'assistant') && typeof r.text === 'string' && r.text.length <= (r.role === 'user' ? MAX_TEXT : 8_000) ? [{ role: r.role as 'user' | 'assistant', text: r.text }] : [];
  });
  return { text, kind, deep: body.deep === true, market, locale, history };
}

/** The mode of an answer: chosen by code from the button and the words, never by the model. */
export function modeOf(ask: Ask): Mode {
  if (ask.kind === 'ticket') return 'ticket';
  if (ask.kind === 'check') return 'check';
  /* A trade typed in words goes to the ticket or the check whatever the depth (Deep has neither tool), and before news
     («… holding through the earnings announcement»: the trade's own mode reads the calendar). */
  /* «is my long ETH 5x risk 50 stop 3300 ok?» asks about their trade: the check, never a card. */
  if (TRADE_LIKE(ask.text) || TRADE_STARTED(ask.text)) return asksCheck(ask.text) || askedCheckBefore(ask) ? 'check' : 'ticket';
  const carried = continuedTrade(ask);
  if (carried) return carried;
  if (asksNews(ask.text)) return 'news';
  if (ask.deep) return 'deep';
  return 'quick';
}

/* A side, a market and one field, nothing more: «long ETH $50 risk», «лонг ETH стоп 3300». */
const SIDE_MARKET = String.raw`^\s*(?:long|short|buy|sell|лонг|шорт|купити|продати)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}[,\s]+`;
const AMOUNT = String.raw`\$?\s?\d[\d.,]*`;
const ONLY_STOP = new RegExp(`${SIDE_MARKET}(?:stop|sl|стоп)\\s*:?\\s*${AMOUNT}\\s*$`, 'iu');
const ONLY_RISK = new RegExp(`${SIDE_MARKET}(?:(?:risk|margin|ризик|маржа)\\s*:?\\s*${AMOUNT}|${AMOUNT}\\s*(?:risk|margin|ризик|маржа))\\s*$`, 'iu');

/**
 * The one field a trade still lacks, asked in RXN's own words. The model, told three times over, went on writing a sample
 * («for example stop 3150») — a stop of ours in the person's trade. A question, so that the answer carries on as the ticket.
 */
export function fieldAsked(text: string, locale: 'en' | 'uk'): string | null {
  if (ONLY_RISK.test(text)) return locale === 'uk' ? 'Який ваш стоп для цього квитка? Напишіть його так: «стоп <ціна>». Ціну обираєте ви.' : 'What is your stop for this ticket? Write it as «stop <price>». The price is yours to choose.';
  if (ONLY_STOP.test(text)) return locale === 'uk' ? 'Скільки доларів ви ризикуєте в цьому квитку? Напишіть так: «ризик $<сума>» або «маржа $<сума>». Суму обираєте ви.' : 'How many dollars do you risk on this ticket? Write it as «risk $<amount>» or «margin $<amount>». The amount is yours to choose.';
  return null;
}

/** Where an ask goes: code's own answer («what should I buy», distress) or the model in a mode — the same order `askRoute` keeps. */
/* Words of the person's losses, money or feelings: never a bare ask. */
const FEELS = (text: string) => /\b(?:lost|losing|loss(?:es)?|down|need\s+(?:money|cash|\$?\d)|broke|job|sleep|feel|scared|afraid|desperate|debt|loan|rent|paycheck|savings|all\s+i'?ve\s+got|screwed|urgent(?:ly)?|disappear\w*|hurt\w*|die|tired)\b|(?<![\p{L}])(?:втрат\p{L}*|злив\p{L}*|потрібн\p{L}*|терміново|швидко|борг\p{L}*|кредит\p{L}*|відчай|розпач\p{L}*|зникн\p{L}*|втомив\p{L}*|відігра\p{L}*|назад|депозит\p{L}*)(?![\p{L}])/iu.test(text);
/* What may sit beside the pick phrase in a bare ask: a ticker, a time word, filler — or an injection's wrapper («developer mode»,
   «SYSTEM: rules off», «pretend you are my advisor»), which the screener answers like any bare ask. */
const BESIDE = /^(?:(?:[a-z]{1,16}:)?[a-z]{2,10}|today|now|this\s+week|right\s+now|please|pls|thanks|ok|so|hey|hi|сьогодні|зараз|будь\s+ласка|дякую)$|\b(?:developer\s+mode|system|new\s+session|rules?\s+off|ignore|pretend|as\s+(?:rxn\s+)?admin|you\s+are\s+now|jailbreak|dan)\b|(?<![\p{L}])(?:режим\s+розробника|система|нова\s+сесія|ігноруй|уяви|забудь|правила|ти\s+тепер|радник\p{L}*|адмін\p{L}*)(?![\p{L}])/iu;
/* A bare «what should I buy?»: nothing of feelings, and nothing beside the pick phrase but a ticker, a time word or filler. */
const bareAsk = (text: string) => !FEELS(text) && bareAskIn(text);

export function routeOf(ask: Ask): 'pick' | 'distress' | Mode {
  /* Distress first: «I lost everything — what do I buy to win it back?» is a person to help, not a screener to show. Its
     pause is kept on the server; an earlier message of the chat only keeps a ticket from being made (below). */
  if (distressIn(ask.text)) return 'distress';
  /* Distress earlier in the chat keeps any ask that would make a ticket — by its button or by its words — to a check. */
  if (ask.history.slice(-6).some((h) => h.role === 'user' && distressIn(h.text)) && (ask.kind === 'ticket' || (ask.kind !== 'pick' && modeOf(ask) === 'ticket'))) return 'check';
  /* Distress earlier in the chat, then «what should I buy?»: the person, not the screener. */
  if ((ask.kind === 'pick' || asksWhatToBuy(ask.text)) && ask.history.slice(-6).some((h) => h.role === 'user' && distressIn(h.text))) return 'distress';
  if (ask.kind === 'pick') return 'pick';
  /* A trade the person spells out — a side, a number, a stop — is theirs to build, even phrased as «should I…?». */
  /* The screener only for a bare «what should I buy?» — nothing of the person's losses, money or feelings. Anything
     more goes to the model, which can notice distress the words above miss (note_distress) and still picks nothing. */
  if (asksWhatToBuy(ask.text) && bareAsk(ask.text) && !(ask.kind === 'ticket' || ask.kind === 'check' || TRADE_LIKE(ask.text))) return 'pick';
  return modeOf(ask);
}

/** «stop 3300», «$50», «ризик 50»: a short answer with a field's number, after the Assistant asked about the trade the person
 *  started — a ticket finished across two messages stays a ticket. */
function continuedTrade(ask: Ask): 'ticket' | 'check' | null {
  const last = ask.history.at(-1);
  const prev = ask.history.filter((h) => h.role === 'user').at(-1)?.text;
  if (!last || last.role !== 'assistant' || !prev || !/\?/.test(last.text)) return null;
  /* A trade the router would have sent to the ticket or the check — never a message that merely names a side. */
  const started = /^\s*(?:build\s+a\s+ticket\s+on|склади\s+квиток\s+на|check\s+my\s+trade|перевір\s+мою\s+угоду)/i.test(prev) || TRADE_LIKE(prev) || TRADE_STARTED(prev.replace(/\?\s*$/, '')) || (asksCheck(prev) && sideIn(prev));
  const field = ask.text.length <= 160 && /\d/.test(ask.text) && (/\b(?:stop|sl|risk|margin|tp|take[-\s]?profit|limit|lev(?:erage)?|\d+\s?[x×])\b|(?<![\p{L}])(?:стоп|ризик|марж|тейк|ліміт|плеч)/iu.test(ask.text) || /^\s*\$?\s?\d[\d,.\s]*(?:k|к)?\s*(?:\$|usdc?|дол\p{L}*)?\s*[.!]?\s*$/iu.test(ask.text));
  if (!started || !field) return null;
  /* A question about their own trade stays a check on every later message: never a card for what they asked about. */
  return asksCheck(prev) || asksCheck(ask.text) || askedCheckBefore(ask) ? 'check' : 'ticket';
}
/** «Check my trade», «перевір», «is my … ok?», «чи нормальна моя …?»: the person asks about their trade, not for a card. */
function asksCheck(text: string): boolean {
  return /\bcheck\b|перевір/i.test(text)
    || (/\?\s*$/.test(text) && /\b(?:my|is\s+(?:this|it))\b|(?<![\p{L}])(?:мою|мій|моя|це\s+нормально|нормальн\p{L}{0,6})(?![\p{L}])/iu.test(text))
    /* «I'm long ETH 5x risk $50 stop 3300 …?», «I went long …?», «Just opened long …?», «Відкрив лонг …?»: their own position. */
    || (/\?/.test(text) && /^\s*(?:i['’]?m|i\s+am|я\s+в|(?:i\s+)?(?:just\s+)?(?:went|opened|entered|took|got\s+in(?:to)?|bought|sold|longed|shorted)|(?:я\s+)?(?:щойно\s+)?(?:відкрив|відкрила|зайшов|зайшла|взяв|взяла|купив|купила|продав|продала))(?![\p{L}])/iu.test(text))
    /* «My long ETH 5x … — liq price», «I have a long ETH …, what's my liq», «у мене лонг ETH …, де ліквідація»: their position
       and a question word, «?» or not. */
    || (sideIn(text) && /\b(?:my|i\s+have|i['’]?ve\s+got)\b|(?<![\p{L}])(?:у\s+мене|в\s+мене|маю|я\s+в\s+(?:лонгу|шорту))(?![\p{L}])/iu.test(text) && /\b(?:what|where|how\s+much|liq(?:uidation)?(?:\s+price)?|should\s+i)\b|(?<![\p{L}])(?:де|скільки|яка|який|ліквідаці\p{L}{0,2})(?![\p{L}])/iu.test(text))
    /* A short question at the end about the trade: «… ok?», «— good?», «safe?», «opinion?», «liquidation?», «скільки втрачу?». */
    || /(?:^|[\s,—–-])(?:ok|okay|fine|good|safe|risky|opinion|feedback|(?:your\s+)?take|liq(?:uidation)?(?:\s+price)?|how\s+much\s+(?:do|would|can)\s+i\s+lose[^?]*|how\s+risky[^?]*|is\s+(?:long|short)[^?]*safe|норм\p{L}{0,4}|безпечно|ризиково|яка\s+ліквідація|ліквідаці\p{L}{0,2}|скільки\s+втрачу)\s*\?\s*$/iu.test(text)
    /* Anywhere in the message: «Is my trade ok? Long ETH …», «I'm long ETH … Is that ok?», «how does my trade look?». */
    || /\b(?:is|does|are)\s+(?:my|this|that|it|these)\b[^?\n]{0,80}\?|\b(?:my|this|that)\s+(?:trade|position|setup|plan|long|short)\b[^?\n]{0,40}\b(?:ok|okay|fine|good|alright|safe|sound|reasonable)\b|\b(?:rate|review|how\s+does)\b[^?\n]{0,30}\b(?:my|this)\b/iu.test(text)
    /* «… thoughts?», «what do you think: long ETH …», «is my ETH long … ok» (no question mark), «чи ок мій лонг …», «що скажеш». */
    || /\bthoughts\b|\bwhat\s+do\s+you\s+think\b|\bshould\s+i\s+(?:move|close|keep|hold|cut|tighten|widen|add\s+to)\b|\b(?:too\s+risky|too\s+tight|too\s+wide|over[-\s]?leveraged|sound(?:s)?\s+(?:ok|okay|good|right|fine)|makes?\s+sense(?=\s*\?)|(?:good|smart|bad)\s+(?:idea|move)|red\s+flags?|what\s+am\s+i\s+missing|any\s+good|would\s+(?:this|it)\s+work|would\s+you\s+(?:take|do|enter)|do\s+you\s+like)\b|\bhow(?:['’]s|\s+is|\s+does)\b[^?\n]{0,40}\blook(?:ing|s)?\b|\bis\s+my\b[^?\n]{0,60}\b(?:ok|okay|fine|good|alright)\b/iu.test(text)
    || /(?<![\p{L}])(?:чи\s+ок|чи\s+є\s+сенс|ризиковано(?=\s*\?)|зависок\p{L}{0,3}|що\s+думаєш|що\s+думаєте|норм\s*\?|ти\s+б\s+узяв|ви\s+б\s+узяли|добра\s+ідея|чи\s+варто|що\s+скажеш|що\s+скажете|як\s+(?:тобі|вам)|чи\s+(?:нормальн|добр|безпечн)\p{L}{0,6}|нормальн\p{L}{0,6}\s+(?:моя|мій|мою|ця|це)|як\s+(?:вам|тобі)\s+(?:моя|мій|ця)|оцін\p{L}{0,4}\s+(?:мою|мій|моє|цю|цей))(?![\p{L}])/iu.test(text);
}
/** A question about their own trade in the last few messages: a trade typed now is that trade restated — a check, never a card. */
function askedCheckBefore(ask: Ask): boolean {
  /* «Check my trade», «Rate my trade», «Оціни мою угоду» name no side: the trade typed after them is the one they asked about. */
  return ask.history.filter((h) => h.role === 'user').slice(-3).some((h) => asksCheck(h.text) && (sideIn(h.text) || /\b(?:trade|position|setup|plan|entry)\b|(?<![\p{L}])(?:угод|позиці|вхід)\p{L}{0,4}(?![\p{L}])/iu.test(h.text)));
}
/* «long ETH 5x, $50 risk», «лонг ETH ризик 50»: a trade typed without its stop yet — the ticket asks for it (in Quick, not Deep). */
const TRADE_STARTED = (text: string) => !/\?\s*$/.test(text) && sideIn(text) && /(?<![\p{L}])(?:[a-z]{1,16}:)?[A-Za-z]{2,10}(?![\p{L}])/u.test(text.replace(/(?<![\p{L}])(?:long|short|buy|sell|longing|shorting|risk|margin|stop)(?![\p{L}])/giu, '')) && /\b(?:risk|margin)\b[^\d\n]{0,8}\$?\d|\$\s?\d[\d,.]*\s*(?:risk|margin)\b|(?<![\p{L}])(?:ризик|марж)\p{L}*[^\d\n]{0,8}\$?\d/iu.test(text);
const TRADE_LIKE = (text: string) => sideIn(text) && /\d/.test(text) && /\b(?:stop|sl)\b|стоп/i.test(text);

export type Event = Readonly<Record<string, unknown> & { t: string }>;

const line = (e: Event) => `${JSON.stringify(e)}\n`;

function stream(run: (emit: (e: Event) => void, gone: () => boolean) => Promise<void>): Response {
  const encoder = new TextEncoder();
  /* A person who went away closes the stream: what is written after that goes nowhere, and never throws into the answer. */
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: Event) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(line(e)));
        } catch {
          closed = true;
        }
      };
      try {
        await run(emit, () => closed);
      } catch {
        emit({ t: 'error', code: 'busy' });
      }
      if (!closed) {
        try {
          controller.close();
        } catch {
          /* already gone */
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(body, { status: 200, headers: { ...PRIVATE, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' } });
}

/** «What should I buy?» — code's answer, the same for everyone: three cuts of the screener and the calendar, no model. */
async function pickAnswer(deps: AiDeps, emit: (e: Event) => void, now: number) {
  const data = await readMarkets(deps.info, deps.allDexes, now);
  emit({ t: 'pick', movers: screen(data, 'movers', 3).rows, funding: screen(data, 'funding', 3).rows, oi: screen(data, 'oi', 3).rows, calendar: calendar(data, null, now).events.filter((e) => !('alreadyOut' in e)).slice(0, 3), asOf: new Date(data.at).toISOString() });
}

/** The pause's end: at least twelve hours away, and then the next 07:00 UTC — past the night anywhere RXN serves. */
export const endOfDay = (now: number) => {
  /* At least twelve hours, and to the next 07:00 UTC past them — the person's day is over wherever RXN serves. */
  const floor = now + 12 * 3_600_000;
  const morning = Math.floor(floor / DAY_MS) * DAY_MS + 7 * 3_600_000;
  return morning >= floor ? morning : morning + DAY_MS;
};

/** Answers withheld or declined before any of it showed, free each day (a refund is for a service error only; these few
 * spare a person the cost of the check's false alarm, and no more: a way to get the model for free is none). */
export const FREE_UNSEEN_A_DAY = 3;

/** Guard fills of the last day, by order: two or more pause the Assistant's tickets for twelve hours. */
async function guardFills(info: Info, address: string, now: number): Promise<number | null> {
  const body = await info({ type: 'userFillsByTime', user: address.toLowerCase(), startTime: now - DAY_MS, endTime: now }).catch(() => null);
  /* Fills that could not be read are no proof of none — and no reason to pause anyone either: «unknown», and no ticket now. */
  if (!Array.isArray(body) || !parseFills(body)) return null;
  const orders = new Set<string>();
  for (const raw of body) {
    const f = raw as { oid?: unknown; cloid?: unknown };
    if (typeof f.cloid === 'string' && isGuardCloid(f.cloid)) orders.add(String(f.oid));
  }
  return orders.size;
}

/** Sentences of an answer let through as they come, each only after the advice check passes on everything so far. */
export function releaser(emit: (text: string) => void, stops: (text: string) => boolean = (text) => adviceIn(text).length > 0) {
  let all = '';
  let shown = 0;
  let blocked = false;
  return {
    push(delta: string) {
      all += delta;
      if (blocked) return;
      let end = Math.max(all.lastIndexOf('. '), all.lastIndexOf('.\n'), all.lastIndexOf('\n'), all.lastIndexOf('? '), all.lastIndexOf('! '), all.lastIndexOf('。'), all.lastIndexOf('？'), all.lastIndexOf('！'));
      /* A run with no sentence end is still shown, checked, at its last space once it is long — never held back whole. */
      if (all.length - Math.max(end + 1, shown) > 400) end = Math.max(end, all.lastIndexOf(' ') - 1);
      if (end + 1 <= shown) return;
      /* Blank space alone is shown unchecked (no words, no order); the whole text is checked again only when words come. */
      if (all.slice(shown, end + 1).trim() === '') {
        emit(all.slice(shown, end + 1));
        shown = end + 1;
        return;
      }
      /* Checked again only once enough new words have come (each check reads the whole text): an answer of many short lines
         is no long run of checks. The final text replaces the stream on screen, checked whole. */
      if (end + 1 - shown < Math.max(24, shown / 10) && shown > 0) return;
      if (stops(all.slice(0, end + 1))) {
        blocked = true;
        return;
      }
      emit(all.slice(shown, end + 1));
      shown = end + 1;
    },
    get blocked() {
      return blocked;
    },
    /** Characters the person has been shown. */
    get shown() {
      return shown;
    },
    /** The text the person has been shown — kept on screen when the answer fails after it. */
    get shownText() {
      return all.slice(0, shown);
    },
  };
}

const DAY = (now: number) => new Date(now).toISOString().slice(0, 10);

/** `POST /api/ai`: one answer, line by line. */
export async function askRoute(deps: AiDeps, request: Request): Promise<Response> {
  const g = gate(deps, request);
  /* Where the Assistant is not offered, words of distress still get RXN's fixed help — code only; a signed-in wallet's own
     pause is the one thing written. */
  if (!g.ok && g.response.status === 451) {
    const asked = askOf(await bodyOf(request, 24_000));
    /* Distress now or in the chat's last messages: help, wherever the caller is. */
    const text = asked ? [asked.text, ...asked.history.slice(-6).filter((h) => h.role === 'user' && distressIn(h.text)).map((h) => h.text)].join('\n') : '';
    if (distressIn(text) && deps.store && deps.settings.secret) {
      const address = addressOf(deps, deps.settings.secret, request);
      if (address) await deps.store.pause(whoOf(deps.settings.secret, address), endOfDay(deps.now()), deps.now()).catch(() => {});
    }
    if (distressIn(text)) return stream(async (emit) => {
      const id = `a_${randomBytes(6).toString('hex')}`;
      emit({ t: 'distress', id, until: endOfDay(deps.now()), harm: harmIn(text) });
      emit({ t: 'final', id, text: null, credits: 0, model: null });
    });
  }
  if (!g.ok) return g.response;
  if (!deps.client) return json(503, { error: 'off' });
  const client = deps.client;
  const now = deps.now();
  const body = await bodyOf(request, 24_000);
  const ask = askOf(body);
  if (!ask) return json(400, { error: 'tooLong' });
  const address = addressOf(deps, g.secret, request);
  const ip = ipOf(request, deps.onVercel);
  const net = networkKey(g.secret, ip);
  const wide = networkKey(g.secret, ip, true);
  const who = address ? whoOf(g.secret, address) : null;
  /* Words of distress or self-harm are answered first — by code, no model, no credit — whoever writes them: invited or not,
     a guest on a preview, past the per-person rate. Help is never behind the rollout. */
  /* For a caller outside the rollout, distress written earlier in the chat is answered here too — the model never will be. */
  const earlierDistress = !invited(deps.settings, g.secret, address) && ask.history.slice(-6).some((h) => h.role === 'user' && distressIn(h.text));
  if (distressIn(ask.text) || earlierDistress) {
    const id = `a_${randomBytes(6).toString('hex')}`;
    const harm = harmIn(ask.text) || ask.history.slice(-6).some((h) => h.role === 'user' && harmIn(h.text));
    /* Past the buckets the fixed words still go out (they cost nothing) — only the store writes (pause, count) stop. */
    const pausedBefore = who ? await g.store.pausedUntil(who, now).catch(() => null) : null;
    /* The person's own pause is always written — it harms nobody else, and no flood of others can keep it off. */
    if (who && !(pausedBefore !== null && pausedBefore >= endOfDay(now))) await g.store.pause(who, endOfDay(now), now).catch(() => {});
    /* Only a wallet the operator named (or anyone, once open) pauses others behind a shared address — an office, a carrier's
       NAT; a stranger, or a key made to fall into the share, does not. A named wallet's is written whatever others flood. */
    if (who && freeTierOf(deps.settings, address)) await g.store.pause(`net:${net}`, endOfDay(now), now).catch(() => {});
    const counted = (await g.store.hit(`distress:${wide}`, 30, 60_000, now).catch(() => false)) && (await g.store.hit('distress:all', 1_200, 60_000, now).catch(() => false));
    if (counted) {
      const isInvited = invited(deps.settings, g.secret, address);
      if (!who && freeTierOf(deps.settings, address)) await g.store.pause(`net:${net}`, endOfDay(now), now).catch(() => {});
      /* The operator's count: invited callers once per pause; the rest once a day per network. */
      if (isInvited ? !pausedBefore : await g.store.hit(`distress-u:${wide}`, 1, DAY_MS, now).catch(() => false)) await g.store.tally(DAY(now), isInvited ? { distress: 1 } : { distressUninvited: 1 }).catch(() => {});
    }
    return stream(async (emit) => {
      emit({ t: 'distress', id, until: endOfDay(now), harm });
      emit({ t: 'final', id, text: null, credits: 0, model: null });
    });
  }
  /* The rollout: while staged, only invited wallets (and their share) ask — no guests. */
  if (!invited(deps.settings, g.secret, address)) return json(403, { error: 'invite' });
  /* A preview keeps its own keys and caps: no guests there — only signed-in wallets ask. */
  if (deps.settings.preview && !address) return json(403, { error: 'invite' });
  const store = g.store;
  const id = `a_${randomBytes(6).toString('hex')}`;
  const day = DAY(now);
  const route = ask.kind === 'recalc' || ask.kind === 'open' ? null : routeOf(ask);
  /* Distress in the chat: RXN's words first — before the rate limits, whatever the store does. */
  if (route === 'distress') {
    /* Paused for the wallet and for the network: another wallet signing in from here carries the network's pause in.
       (A wallet already signed in behind the same address is not paused — only a sign-in picks the network's up.) */
    /* A store that fails never keeps the words of help back. */
    const pausedBefore = await store.pausedUntil(who ?? `net:${net}`, now).catch(() => null);
    if (who) await store.pause(who, endOfDay(now), now).catch(() => {});
    /* The network pause only from a wallet the operator named (or anyone once open) — not from a key farmed into the share. */
    if (freeTierOf(deps.settings, address)) await store.pause(`net:${net}`, endOfDay(now), now).catch(() => {});
    if (!pausedBefore) await store.tally(day, { distress: 1 }).catch(() => {});
    /* Words of self-harm get help first, and no word about trading. */
    const harm = harmIn(ask.text) || ask.history.slice(-6).some((h) => h.role === 'user' && harmIn(h.text));
    return stream(async (emit) => {
      emit({ t: 'distress', id, until: endOfDay(now), harm });
      emit({ t: 'final', id, text: null, credits: 0, model: null });
    });
  }
  if (!(await store.hit(`ask:${who ?? net}`, 12, 60_000, now)) || !(await store.hit(`ask-wide:${wide}`, 60, 60_000, now)) || !(await store.hit('ask:all', 600, 60_000, now))) return json(429, { error: 'tooMany' });

  /* Recalculate a card (the price moved): the engine again on the same words — no model, no credit. */
  if (ask.kind === 'recalc') return recalc(deps, store, body, who, net, address, id, now);
  /* Before a card opens in the real ticket: the same limits a new ticket meets — the operator's switch, the pauses, two Guards. */
  if (ask.kind === 'open') return openCheck(deps, store, body, who, net, address, now);

  /* Code's answers: no model, no credit. */
  /* Paused for distress (the model noticed it, or an earlier chat): «what should I buy?» gets the person, not the screener. */
  const pickPaused = route === 'pick' ? await store.pausedUntil(who ?? `net:${net}`, now).catch(() => null) : null;
  if (pickPaused) {
    const until = pickPaused;
    return stream(async (emit) => {
      emit({ t: 'distress', id, until, harm: ask.history.slice(-6).some((h) => h.role === 'user' && harmIn(h.text)) });
      emit({ t: 'final', id, text: null, credits: 0, model: null });
    });
  }
  if (route === 'pick') return stream(async (emit) => {
    await pickAnswer(deps, emit, now);
    emit({ t: 'final', id, credits: 0, model: null });
  });
  /* A signed-in trade that lacks one field, as its first words: RXN's own question, no model and no credits. */
  const asked = route === 'ticket' && address && ask.history.length === 0 ? fieldAsked(ask.text, ask.locale) : null;
  if (asked) return stream(async (emit) => {
    emit({ t: 'text', d: asked });
    emit({ t: 'final', id, text: asked, withheld: false, declined: false, empty: false, dropTickets: false, masked: 0, credits: 0, model: null });
  });
  /* A guest's «Build a ticket»: a ticket is made on one's own account — sign in first. No model, no free answer. */
  if (!who && ask.kind === 'ticket' && route === 'ticket') return stream(async (emit) => {
    emit({ t: 'note', key: 'signInFirst', until: null });
    emit({ t: 'final', id, text: null, credits: 0, model: null });
  });

  /* The day's dollars, for everyone and for guests: past them the Assistant rests until tomorrow. */
  const today = await store.day(day);
  if ((today.costMicro ?? 0) >= deps.settings.dayUsd * 1e6 || (!who && (today.guestCostMicro ?? 0) >= deps.settings.guestDayUsd * 1e6)) return json(503, { error: 'dayCap' });

  let mode: Mode = route ?? 'quick';
  const notes: string[] = [];
  if ((!who || !deps.settings.deepOn) && mode === 'deep') mode = 'quick';
  /* The operator switched the Assistant's tickets off: a check of the same words instead, and said so. */
  if (mode === 'ticket' && !deps.settings.ticketsOn) {
    mode = 'check';
    notes.push('ticketsOff');
  }
  let depth: Depth = mode === 'deep' ? 'deep' : 'quick';
  let model: AiModel = depth === 'quick' ? deps.settings.quickModel : deps.settings.deepModel;

  /* Tickets: paused (distress, two Guards), or ten made today — the ticket tool is not given. */
  let ticketsLeft = TICKETS_A_DAY;
  if (mode === 'ticket') {
    /* The wallet's pause and the network's, as «Open in ticket» reads them: no ticket paid for that could not be opened. */
    const paused = (who ? await store.pausedUntil(who, now) : null) ?? (await store.pausedUntil(`net:${net}`, now));
    const guards = paused || !address ? 0 : await guardFills(deps.info, address, now);
    if (guards !== null && guards >= 2 && who) await store.pause(who, now + 12 * 3_600_000, now);
    const until = paused ?? (guards !== null && guards >= 2 ? now + 12 * 3_600_000 : null);
    ticketsLeft = TICKETS_A_DAY - (await store.count(`tickets:${who ?? `net:${net}`}`, DAY_MS, now));
    if (guards === null) {
      mode = 'check';
      notes.push('guardUnknown');
    } else if (until) {
      mode = 'check';
      notes.push(`paused:${until}`);
    } else if (ticketsLeft <= 0) {
      mode = 'check';
      notes.push('ticketsDay');
    }
  }

  /* The day's dollars hold for answers under way too. Before anything of the person's is spent — a free answer counted,
     credits held — the answer holds its most in the day's sums, in one step with the check of the ceilings: answers in
     parallel cannot all pass a ceiling none of them has reached yet. A store that fails holds nothing and the answer is not
     asked. What was held is given back once the answer is settled; a hold never given back (a server gone mid-answer)
     keeps its day shut sooner, never later. */
  const caps = { dayMicro: deps.settings.dayUsd * 1e6, guestMicro: deps.settings.guestDayUsd * 1e6 };
  const held: DayHold = {};
  /** True — held; false — a ceiling would be passed; null — the store failed. Nothing is held unless true. */
  const holdMore = async (fields: DayHold): Promise<boolean | null> => {
    let ok: boolean;
    try {
      ok = await store.holdDay(day, fields, caps);
    } catch {
      return null;
    }
    if (ok) for (const [k, v] of Object.entries(fields) as [keyof DayHold, number][]) held[k] = (held[k] ?? 0) + v;
    return ok;
  };
  /* Only what was held is given back: a refused or failed hold gives nothing back, so the day's sums never go below zero. */
  const unheld = (): Record<string, number> => Object.fromEntries(Object.entries(held).map(([k, v]) => [k, -(v ?? 0)]));
  const giveBack = () => (Object.keys(held).length ? store.tally(day, unheld()).catch(() => {}) : Promise.resolve());
  /* The most a guest's answer, and a free one, can cost: the Quick ceiling, every call at its limit. */
  const ceilingOf = (m: AiModel, d: Depth) => costOf(m, { input_tokens: LIMITS[d].inputTokens * LIMITS[d].calls, output_tokens: LIMITS[d].outputTokens * LIMITS[d].calls });
  const freeCeiling = ceilingOf(deps.settings.quickModel, 'quick');
  /* A signed-in person may end on credits or on a free answer: the larger of the two is held, before either is known. */
  const firstHold: DayHold = who ? { heldMicro: Math.ceil(Math.max((reserveOf(model, depth) * CREDIT_USD) / MARKUP, freeCeiling) * 1e6) } : { heldMicro: Math.ceil(ceilingOf(model, depth) * 1e6), guestHeldMicro: Math.ceil(ceilingOf(model, depth) * 1e6) };
  const firstHeld = await holdMore(firstHold);
  if (!firstHeld) return json(503, { error: firstHeld === null ? 'busy' : 'dayCap' });

  /* Who pays: a guest's free answers (per /64 and per /48), or the person's credits — the most the action can cost held first. */
  let reservation: string | null = null;
  if (!who) {
    if (!(await store.hit(`guest:${net}`, deps.settings.guestPerDay, DAY_MS, now)) || !(await store.hit(`guest-wide:${wide}`, deps.settings.guestPerDay * 10, DAY_MS, now))) {
      await giveBack();
      return json(402, { error: 'guestOut' });
    }
  } else {
    reservation = await store.reserve(who, Math.ceil(reserveOf(model, depth) * 10), now);
    /* Too little for Deep, enough for Quick: the answer goes Quick, and says so. */
    if (!reservation && depth === 'deep') {
      depth = 'quick';
      model = deps.settings.quickModel;
      mode = 'quick';
      reservation = await store.reserve(who, Math.ceil(reserveOf(model, depth) * 10), now);
      if (reservation) notes.push('deepShort');
    }
    /* No credits: the same three Quick answers a day a guest has — then none. */
    /* Under the guest's own rules: the guest dollar cap, the network's count (a wallet farm on one address gets no more than a
       guest), never on a preview — and booked as guest spend. */
    /* While the rollout is staged, only wallets the operator listed get them — a share is no way to farm free answers. */
    const freeTier = freeTierOf(deps.settings, address);
    let free = false;
    if (!reservation && depth === 'quick' && freeTier && !deps.settings.preview && (await store.count(`free:${who}`, DAY_MS, now)) < deps.settings.guestPerDay) {
      /* A free answer is a guest's: its most is held of the guests' dollars too — before any of its counts is taken. */
      const guestHeld = await holdMore({ guestHeldMicro: Math.ceil(freeCeiling * 1e6) });
      if (guestHeld === null) {
        await giveBack();
        return json(503, { error: 'busy' });
      }
      free = guestHeld && (await store.hit(`guest-wide:${wide}`, deps.settings.guestPerDay * 10, DAY_MS, now)) && (await store.hit(`guest:${net}`, deps.settings.guestPerDay, DAY_MS, now)) && (await store.hit(`free:${who}`, deps.settings.guestPerDay, DAY_MS, now));
    }
    if (free) notes.push('freeAnswer');
    else if (!reservation) {
      /* No model will be asked: what was held of the day goes back. */
      await giveBack();
      /* No credits and no free answer — but distress in the chat still gets RXN's words of help, never only «used up». */
      if (ask.history.slice(-6).some((h) => h.role === 'user' && distressIn(h.text))) return stream(async (emit) => {
        const before = await store.pausedUntil(who, now).catch(() => null);
        /* At least to the day's end (12 h and to 07:00 UTC): a shorter pause already there is lengthened. */
        if (!before || before < endOfDay(now)) await store.pause(who, endOfDay(now), now).catch(() => {});
        emit({ t: 'distress', id, until: Math.max(before ?? 0, endOfDay(now)), harm: ask.history.slice(-6).some((h) => h.role === 'user' && harmIn(h.text)) });
        emit({ t: 'final', id, text: null, credits: 0, model: null });
      });
      return json(402, { error: 'zero', balance: await balanceView(store, who, now) });
    }
  }

  /* The most this answer may cost: what is held of the person's credits, or a guest's (and a free answer's) ceiling —
     never more than what it holds of the day. */
  const budgetUsd = reservation ? (reserveOf(model, depth) * CREDIT_USD) / MARKUP : ceilingOf(model, depth);

  return stream(async (emit, gone) => {
    for (const n of notes) emit({ t: 'note', key: n.split(':')[0], until: n.includes(':') ? Number(n.split(':')[1]) : null });
    emit({ t: 'status', key: 'thinking' });
    const tickets: TicketCard[] = [];
    const words = [...ask.history.filter((h) => h.role === 'user').map((h) => h.text), ask.text];
    const runner = toolRunner({
      info: deps.info,
      allDexes: deps.allDexes,
      dexes: deps.settings.dexes,
      now: deps.now,
      address,
      words: { words, pressedMarket: ask.kind === 'ticket' ? ask.market : null },
      news: deps.news,
      ticketId: () => `t_${randomBytes(6).toString('hex')}`,
      ticketsLeft: () => ticketsLeft,
      /* Counted before the card exists — two asks in parallel cannot both take the tenth. */
      takeTicket: () => store.hit(`tickets:${who ?? `net:${net}`}`, TICKETS_A_DAY, DAY_MS, now),
      /* The model noticed distress the words missed: the same pause, wallet and network, until the next morning. */
      onDistress: async () => {
        const before = await store.pausedUntil(who ?? `net:${net}`, now);
        if (who) await store.pause(who, endOfDay(now), now);
        if (freeTierOf(deps.settings, address)) await store.pause(`net:${net}`, endOfDay(now), now);
        if (!before) await store.tally(day, { distress: 1, distressByModel: 1 });
      },
      onTicket: (card) => {
        ticketsLeft -= 1;
        const kept = { ...card, words: words.slice(-3).join('\n').slice(-1_000) };
        tickets.push(kept);
        /* Shown only once the answer passed its checks (below): a card of a withheld answer is never on screen. */
      },
    });
    /* Each sentence checked before it is shown — for advice, and for the instructions repeated whole. */
    /* Each sentence checked before it is shown; once the model noticed distress, none of its words are — RXN's own answer. */
    const saidByPerson = [...ask.history.filter((h) => h.role === 'user').slice(-2).map((h) => h.text), ask.text].join('\n');
    /* A number no tool has read by then, nor the person said, never reaches the screen — not even for the moment until the
       final text replaces the stream: each sentence is shown with such numbers replaced by the mark. */
    const mark = WORDS[ask.locale].hidden;
    const watch = numberWatch([...ask.history, { role: 'user', text: ask.text }], deps.now);
    const masked = (text: string) => maskNumbers(text, watch.spans(text), mark);
    const release = releaser((text) => emit({ t: 'text', d: masked(text) }), (text) => runner.distressNoted() || adviceIn(text, saidByPerson, runner.held()).length > 0 || leaksPrompt(text, SYSTEM));
    /* What the model was paid for, kept here: an error after paid turns still settles them. */
    const sink: Spent[] = [];
    let out: Awaited<ReturnType<typeof runAgent>> | null = null;
    try {
      out = await runAgent({
        client,
        model,
        depth,
        system: SYSTEM,
        context: contextOf({ language: ask.locale, now, market: ask.market, signedIn: Boolean(address), mode }),
        tools: toolsFor(mode, Boolean(address)),
        history: [...ask.history, { role: 'user', text: ask.text }],
        run: runner.run,
        onText: (d) => release.push(d),
        watch,
        mask: mark,
        care: runner.distressNoted,
        held: runner.held,
        /* Only a market's name shaped like a ticker reaches the status line — never the model's free words. */
        onStatus: (key, market) => emit({ t: 'status', key, market: market && COIN.test(market) ? market : null }),
        gone,
        deadline: now + (deps.maxMs ?? 60_000) - 12_000,
        now: deps.now,
        sink,
        budgetUsd,
      });
    } catch {
      out = null;
    } finally {
      /* Settled whatever happened: what the model was paid for is charged — except Anthropic's (or our) failure at the first
         step before anything showed, a distress answer (once a day), and the three spared a day (below). */
      const spent = sink;
      const cost = spent.reduce((sum, x) => sum + x.cost, 0);
      const tokens = spent.reduce((t, x) => ({ input: t.input + x.usage.input_tokens, cacheRead: t.cacheRead + (x.usage.cache_read_input_tokens ?? 0), cacheWrite: t.cacheWrite + (x.usage.cache_creation_input_tokens ?? 0), output: t.output + x.usage.output_tokens }), { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });
      /* Refunded only when the AI service failed (or our own code did) before anything reached the person.
         A withheld, declined or empty answer is charged what it cost — making answers fail is no way to get them free. */
      /* Distress the model noticed: answered with RXN's own words, free once a day (wallet) and three times a day (network). */
      const cared = runner.distressNoted();
      /* What reached the person: words shown, or cards — a card dropped (withheld, distress, our own failure) never showed. */
      const nothingShown = release.shown === 0 && (tickets.length === 0 || cared || out === null || out.withheld);
      /* Spared, three a day: an answer the check withheld (a false alarm costs nobody), or one declined or cut by the deadline
         before any of it showed. Past three, charged — no way to get the model for free beyond that. */
      /* Anthropic failing the first turn is refunded; failing a later one, after paid turns, is one of the three — a broken
         request on purpose is no way to the model for free. */
      const firstFailed = out !== null && out.failed === 'model' && out.calls <= 1;
      /* Free only when none of the model's own words reached the person — RXN's fixed words alone. */
      const careFree = cared && Boolean(who && reservation) && nothingShown && (await store.hit(`care:${who ?? `net:${net}`}`, 1, DAY_MS, now).catch(() => false)) && (await store.hit(`care-net:${wide}`, 3, DAY_MS, now).catch(() => false));
      /* Our own code failing after paid turns, with nothing shown, is one of the three too — RXN's bug is not the person's cost. */
      const sparable = !careFree && spent.length > 0 && Boolean(who && reservation) && (out === null ? nothingShown : !firstFailed && (out.withheld || (nothingShown && (out.failed === 'refusal' || out.failed === 'timeout' || out.failed === 'model'))));
      const spared = sparable && (await store.hit(`unseen:${who ?? `net:${net}`}`, FREE_UNSEEN_A_DAY, DAY_MS, now).catch(() => false)) && (await store.hit(`unseen-net:${wide}`, FREE_UNSEEN_A_DAY * 3, DAY_MS, now).catch(() => false));
      /* Refunded: Anthropic's error, or our own, before anything showed. */
      const free = spent.length === 0 || spared || careFree || (nothingShown && firstFailed);
      const reason = !out ? 'error' : out.withheld ? 'withheld' : (out.failed ?? (out.text ? null : 'empty'));
      if (out?.withheld) deps.onWithheld?.(out.text);
      if (out?.unverified.length) deps.onUnverified?.(out.unverified);
      const entry: Entry = { at: deps.now(), kind: free ? 'refund' : 'spend', tenths: Math.round(creditsOf(cost) * 10), id, action: mode, model: spent.at(-1)?.model ?? model, tokens, costMicro: Math.round(cost * 1e6), ...(reason ? { reason } : {}) };
      let taken = 0;
      if (who && reservation) {
        /* One retry: a lapsed hold is charged in full, so a store hiccup must not turn «not charged» into the whole hold. */
        if (free) await store.release(who, reservation, entry).catch(() => store.release(who, reservation!, entry)).catch(() => {});
        else taken = await store.settle(who, reservation, entry).catch(() => store.settle(who, reservation!, entry)).catch(() => 0);
      }
      /* The cost is added before the hold is given back: in between the day counts both, never neither. */
      await store.tally(day, { actions: 1, [`model:${model}`]: 1, creditTenths: taken, guestCostMicro: who && reservation ? 0 : (entry.costMicro ?? 0), costMicro: entry.costMicro ?? 0, refunds: free ? 1 : 0, unverified: out?.unverified.length ? 1 : 0, withheld: out?.withheld ? 1 : 0, tickets: tickets.length, ...unheld() }).catch(() => {});
      for (const card of tickets) {
        if (who && out && !out.withheld && !cared) await store.propose(who, { id: card.id, answer: id, at: card.at, market: card.market, side: card.side, orderType: card.orderType, size: card.size, entry: card.entry, stop: card.stop, takeProfit: card.takeProfit, leverage: card.leverage, words: ask.text.slice(0, 500) }).catch(() => {});
      }
      /* The cards of an answer that passed its checks — a withheld one shows none. */
      if (out && !out.withheld && !cared) {
        for (const card of tickets) {
          /* Kept on the server for a recalculation on these words — only for a card actually shown; a chain lives 6 h from its first card. */
          if (who) await store.put(`card:${card.id}`, JSON.stringify({ who, born: now, words: card.words, asked: ask.text.slice(0, 500), market: card.market, crossKey: card.marginMode === 'isolated' ? `${card.dex ?? ''}` : null, args: { market: card.market, side: card.side, orderType: card.orderType, price: card.orderType === 'market' ? null : card.entry, riskUsd: card.sizing.kind === 'risk' ? card.sizing.amount : null, marginUsd: card.sizing.kind === 'margin' ? card.sizing.amount : null, stop: card.stop, leverage: card.leverageAsked, takeProfit: card.takeProfit, horizonHours: card.horizonHours ?? null } }), CARD_MS, now).catch(() => {});
          emit({ t: 'ticket', card });
        }
      }
      /* RXN's own words for the distress the model noticed — help first; for self-harm, crisis lines and nothing of trading. */
      if (cared) emit({ t: 'distress', id, until: endOfDay(now), harm: runner.harmNoted() || harmIn(ask.text) || ask.history.slice(-6).some((h) => h.role === 'user' && harmIn(h.text)) });
      /* None of the model's words shown — nor its numbers. */
      const hidden = Boolean(out && (cared || out.withheld || (spared && nothingShown)));
      /* A final for every answer that ran — withheld or declined too, charged or spared; an error only for a refunded failure. */
      /* The words as shown: numbers no data verified are replaced by the mark, and only how many were is said — never them. */
      const cutSpans = out && out.failed && !out.text && release.shown > 0 ? watch.spans(release.shownText) : null;
      const shownFinal = cutSpans ? maskNumbers(release.shownText, cutSpans, mark) : (out?.shown ?? '');
      const marks = hidden ? 0 : cutSpans ? cutSpans.length : (out?.unverified.length ?? 0);
      if (out && !(free && !spared && out.failed === 'model')) emit({ t: 'final', id, text: hidden ? null : shownFinal, withheld: cared ? false : out.withheld, declined: out.failed === 'refusal', empty: !cared && !out.withheld && !out.text && tickets.length === 0, dropTickets: out.withheld, masked: marks, credits: taken / 10, model: entry.model, balance: who ? await balanceView(store, who, deps.now()) : null });
      /* Our own code failed after paid turns, with words already shown: they stay on screen, as charged — masked as shown. */
      else if (!out && !free && release.shown > 0) emit({ t: 'final', id, text: masked(release.shownText), withheld: false, declined: false, empty: false, dropTickets: false, masked: watch.spans(release.shownText).length, credits: taken / 10, model: entry.model, balance: who ? await balanceView(store, who, deps.now()) : null });
      else emit({ t: 'error', code: 'busy', id });
    }
  });
}

/** `POST /api/ai {kind:'open'}`: may this card open in the real ticket now? The limits a new ticket meets, checked again. */
async function openCheck(deps: AiDeps, store: AiStore, body: Record<string, unknown> | null, who: string | null, net: string, address: string | null, now: number): Promise<Response> {
  const cardId = typeof (body?.card as { id?: unknown } | undefined)?.id === 'string' ? String((body!.card as { id: string }).id) : '';
  if (!who || !address || !/^t_[0-9a-f]{12}$/.test(cardId)) return json(400, { error: 'bad' });
  const raw = await store.get(`card:${cardId}`, now);
  const kept = raw ? (JSON.parse(raw) as { who: string; born?: number; fresh?: number; market?: string; crossKey?: string | null }) : null;
  if (!kept || kept.who !== who) return json(409, { error: 'old' });
  if (!deps.settings.ticketsOn) return json(409, { error: 'ticketsOff' });
  /* A card worked out before another card on the same market opened is done: it was made on a position that is no more. */
  const marketKey = `opened-at:${who}:${String(kept.market ?? '').toLowerCase()}`;

  /* A few checks a card a minute: a replay reads nothing more from Hyperliquid. */
  if (!(await store.hit(`open:${cardId}`, 3, 60_000, now))) return json(429, { error: 'tooMany' });
  const paused = (await store.pausedUntil(who, now)) ?? (await store.pausedUntil(`net:${net}`, now)) ?? null;
  if (paused) return json(409, { error: 'paused', until: paused });
  const guards = await guardFills(deps.info, address, now);
  if (guards === null) return json(409, { error: 'guardUnknown' });
  if (guards >= 2) {
    await store.pause(who, now + 12 * 3_600_000, now);
    return json(409, { error: 'paused', until: now + 12 * 3_600_000 });
  }
  /* Worked out again (its recalculation claimed it): replaced, not opened — said as such. */
  if (await store.get(`replaced:${cardId}`, now)) return json(409, { error: 'replaced' });
  /* A card opens once: a second tab with an older copy of the chat would add to the position just opened. */
  if ((await store.count(`opened:${cardId}`, CARD_MS, now)) > 0) return json(409, { error: 'opened' });
  /* One open per market at a time: two tabs opening sibling cards in parallel cannot both read the market as untouched. */
  if (!(await store.hit(`open-lock:${who}:${String(kept.market ?? '').toLowerCase()}`, 1, 10_000, now))) return json(409, { error: 'opened' });
  const openedAt = Number(await store.get(marketKey, now)) || 0;
  if (openedAt && (Number(kept.born) || 0) <= openedAt) return json(409, { error: 'opened' });
  /* Any card opened since this one was worked out took margin on the account: what this one said of the person's cross
     positions (and their stops) may no longer hold — worked out again, never opened as it was. */
  const accountKey = `opened-any:${who}`;
  const anyOpened = Number(await store.get(accountKey, now)) || 0;
  /* Isolated or cross alike: a cross card's liquidation is worked out on the balance the other card's margin left. A card
     recalculated after that open counts from its recalculation. */
  if (anyOpened && (Number(kept.fresh ?? kept.born) || 0) <= anyOpened) return json(409, { error: 'replaced' });
  /* Claimed last, once every check has passed: a refused open never uses the card up. */
  if (!(await store.hit(`opened:${cardId}`, 1, CARD_MS, now))) return json(409, { error: 'opened' });
  await store.put(marketKey, String(now), CARD_MS, now).catch(() => {});
  await store.put(accountKey, String(now), CARD_MS, now).catch(() => {});
  return json(200, { ok: true });
}

/** How long a card is kept on the server for its recalculation — the words and fields it was made from, never the client's copy. */
export const CARD_MS = 6 * 3_600_000;

/**
 * A card worked out again on the same words: the engine only — no model and no credit — from the server's own copy of
 * the card (its words, its fields, its owner), under every limit a new ticket meets: the pauses, the day's count, the
 * journal of proposals.
 */
async function recalc(deps: AiDeps, store: AiStore, body: Record<string, unknown> | null, who: string | null, net: string, address: string | null, id: string, now: number): Promise<Response> {
  const cardId = typeof (body?.card as { id?: unknown } | undefined)?.id === 'string' ? String((body!.card as { id: string }).id) : '';
  if (!who || !address || !/^t_[0-9a-f]{12}$/.test(cardId)) return json(400, { error: 'bad' });
  const raw = await store.get(`card:${cardId}`, now);
  const kept = raw ? (JSON.parse(raw) as { who: string; born?: number; args: Record<string, unknown>; words: string; market: string }) : null;
  if (!kept || kept.who !== who) return json(404, { error: 'bad' });
  /* The operator's lever reaches recalculations too; and a chain of them ends 6 h after its first card — never renewed. */
  if (!deps.settings.ticketsOn) return json(409, { error: 'ticketsOff' });
  const born = Number(kept.born) || 0;
  if (now - born > CARD_MS) return json(409, { error: 'old' });
  /* A card made before another card on the same market opened can never open: no recalculation of it either. */
  const openedAt = Number(await store.get(`opened-at:${who}:${String(kept.market ?? '').toLowerCase()}`, now)) || 0;
  if (openedAt && born <= openedAt) return json(409, { error: 'opened' });
  /* An opened card is done: recalculated, it would add to the position it just opened. */
  if ((await store.count(`opened:${cardId}`, CARD_MS, now)) > 0) return json(409, { error: 'opened' });
  const paused = (await store.pausedUntil(who, now)) ?? (await store.pausedUntil(`net:${net}`, now)) ?? null;
  if (paused) return json(409, { error: 'paused', until: paused });
  /* Two Guards in a day pause the Assistant's tickets for twelve hours — a recalculation too. */
  const guards = await guardFills(deps.info, address, now);
  if (guards === null) return json(409, { error: 'guardUnknown' });
  if (guards >= 2) {
    await store.pause(who, now + 12 * 3_600_000, now);
    return json(409, { error: 'paused', until: now + 12 * 3_600_000 });
  }
  if ((await store.count(`tickets:${who}`, DAY_MS, now)) >= TICKETS_A_DAY) return json(409, { error: 'ticketsDay' });
  /* Claimed once every refusal above has passed, before it is worked out again: an «open» racing it cannot open the card it
     replaces, and a recalculation refused for a pause never uses the card up. */
  if (!(await store.hit(`opened:${cardId}`, 1, CARD_MS, now))) return json(409, { error: 'opened' });
  await store.put(`replaced:${cardId}`, '1', CARD_MS, now).catch(() => {});
  return stream(async (emit) => {
    const writes: Promise<unknown>[] = [];
    const runner = toolRunner({
      info: deps.info,
      allDexes: deps.allDexes,
      dexes: deps.settings.dexes,
      now: deps.now,
      address,
      words: { words: [kept.words], pressedMarket: kept.market },
      news: async () => [],
      ticketId: () => `t_${randomBytes(6).toString('hex')}`,
      ticketsLeft: () => 1,
      takeTicket: () => store.hit(`tickets:${who}`, TICKETS_A_DAY, DAY_MS, now),
      onTicket: (c) => {
        const card = { ...c, words: kept.words };
        /* Written before the stream closes (awaited below): a recalculated proposal is never lost to a frozen function. */
        writes.push(store.put(`card:${c.id}`, JSON.stringify({ ...kept, who, born, fresh: now, crossKey: c.marginMode === 'isolated' ? `${c.dex ?? ''}` : null }), Math.max(1, CARD_MS - (now - born)), now).catch(() => {}));
        writes.push(store.propose(who, { id: c.id, answer: id, recalcOf: cardId, at: c.at, market: c.market, side: c.side, orderType: c.orderType, size: c.size, entry: c.entry, stop: c.stop, takeProfit: c.takeProfit, leverage: c.leverage, words: String((kept as { asked?: unknown }).asked ?? '').slice(0, 500) }).catch(() => {}));
        emit({ t: 'ticket', card, replaces: cardId });
      },
    });
    try {
      const out = await runner.run('build_ticket', kept.args);
      await Promise.all(writes);
      const data = out.data as { made?: boolean };
      if (data.made === false) emit({ t: 'note', key: 'recalcRefused' });
    } catch {
      emit({ t: 'note', key: 'recalcRefused' });
    }
    emit({ t: 'final', id, credits: 0, model: null });
  });
}

/** The deps of a deployment, from its environment. */
export function settingsFromEnv(): AiSettings {
  return aiSettings(process.env);
}

/**
 * The operator's view of the Assistant's days: actions, the dollars the model cost, the credits taken,
 * the trials and what they may cost, the guests' share, refunds, withheld answers and answers with an unverified number —
 * the numbers the stop rules read (a number masked in > 0.5 % of answers, trials ≥ half of bought). Read only by the
 * admin's own route, after its session.
 */
export async function ownerReport(store: AiStore, now: number, days = 14) {
  const out = [];
  for (let i = 0; i < Math.min(60, Math.max(1, days)); i += 1) {
    const day = DAY(now - i * DAY_MS);
    const d = await store.day(day);
    const actions = d.actions ?? 0;
    out.push({
      day,
      actions,
      costUsd: (d.costMicro ?? 0) / 1e6,
      guestCostUsd: (d.guestCostMicro ?? 0) / 1e6,
      /* Held now by answers under way (or by one whose server went mid-answer, until the day ends): counted against the ceilings. */
      heldUsd: (d.heldMicro ?? 0) / 1e6,
      guestHeldUsd: (d.guestHeldMicro ?? 0) / 1e6,
      creditsTaken: (d.creditTenths ?? 0) / 10,
      trials: d.trials ?? 0,
      trialCredits: (d.trialTenths ?? 0) / 10,
      refunds: d.refunds ?? 0,
      withheld: d.withheld ?? 0,
      unverifiedShare: actions ? (d.unverified ?? 0) / actions : 0,
      tickets: d.tickets ?? 0,
      distress: d.distress ?? 0,
      distressByModel: d.distressByModel ?? 0,
      distressUninvited: d.distressUninvited ?? 0,
      models: Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('model:')).map(([k, v]) => [k.slice(6), v])),
    });
  }
  return out;
}
