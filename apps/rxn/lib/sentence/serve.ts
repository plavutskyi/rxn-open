/**
 * `POST /api/bots/draft`: one sentence in, a draft of a bot out — the model's answer as the engine reads it
 * (`engine/sentence.ts` `readDraft`): a template with the numbers the person typed, or one question back, as a code.
 *
 * - **Behind its switch.** Without `RXN_SENTENCE` the address is the site's 404, whatever is asked of it.
 * - **From rxn.gg's own page only**, a small body: `{ sentence, locale }`, the sentence at most 280 characters.
 * - **A limit a person**: 10 sentences in ten minutes and 40 a day from one address (hashed; an IPv6 one by its /64).
 * - **A limit a network**: an IPv6 /48 — one host's 65 536 «addresses» — and an IPv4 /24 are one caller three times over.
 * - **A limit for everyone together**: an hour's budget and a day's — the day's cannot be burnt in minutes. Past either
 *   the answer says «try later», the model is not asked.
 * - **The ceiling holds or the route is shut.** Where the limits must be counted by every instance together (rxn.gg's
 *   production) and cannot be — no shared store, or it does not answer — the route answers 503 and the model is not
 *   asked: a ceiling each instance counts alone is no ceiling (`DraftDeps.ready`, `server.ts`).
 * - **What is paid stays counted.** A call the model answered — even cut short or with no JSON — keeps its turn of the
 *   shared budgets and of the person's day; only a call Anthropic refused with an error gives them back
 *   (`model.ts` `ParseError.paid`).
 * - **Always the route's own answer.** One call to the model, the limits read side by side, each step with its own
 *   time (`DRAFT_TIME`): the whole fits the platform's 30 seconds with room, so a person gets JSON with a code, never
 *   the platform's timeout — and a sentence the model did not answer does not cost them one of their day's forty.
 * - **Nothing kept.** The sentence is not logged, stored or echoed; the limits keep counters under a hash for a day.
 * - **No account.** The route reads no wallet, no balance, no position and no price: what a bot may be is the engine's
 *   check in the page, on the venue's facts the page already reads.
 *
 * Pure but for what it is handed (`DraftDeps`). Relative imports only: `node --test` imports this module directly.
 */

import { readDraft, SENTENCE, type SentenceReading } from '../../engine/sentence.ts';
import { isLocale } from '../../i18n/config.ts';
import type { Taken, Window } from '../v1/window.ts';
import { PARSE_MS, ParseError, type SentenceParser } from './model.ts';

export const DRAFT_LIMITS = {
  caller: { tenMinutes: 10, day: 40 },
  /** One network — an IPv6 /48, an IPv4 /24: three callers' worth, however many addresses it has. */
  net: { tenMinutes: 30, day: 120 },
  /** Everyone together, an hour: the day's budget lasts eight hours at the least. */
  allHour: 250,
  /** Everyone together, a day: a ceiling on what the model may cost (README, «one parse»). */
  allDay: 2_000,
  bodyBytes: 2_048,
} as const;

/**
 * The route's time, milliseconds: each read of the limits, the one call to the model (`PARSE_MS`, and a moment for the
 * SDK to give up by itself), each giving back. Two rounds of limits, the model, one round of giving back — under the
 * platform's 30 seconds (`route`, `app/api/bots/draft/route.ts` `maxDuration`) with room to spare.
 */
export const DRAFT_TIME = { limits: 2_500, model: PARSE_MS + 1_000, give: 2_000, route: 30_000 } as const;
export const DRAFT_WORST_MS = 2 * DRAFT_TIME.limits + DRAFT_TIME.model + DRAFT_TIME.give;

/** Everyone's budgets' keys: one for every environment on the store (`server.ts` `limitsWindowOf`). */
export const EVERYONE_KEYS = { hour: 'sentence:hour', day: 'sentence:all' } as const;

const TEN_MINUTES = 600_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export type DraftDeps = Readonly<{
  /** `RXN_SENTENCE`, as the build wrote it. */
  on: boolean;
  /** The model, or null without the operator's key. */
  parser: SentenceParser | null;
  window: Window;
  /**
   * Whether the limits may be trusted as a ceiling here. False — every instance must count together (production) and
   * there is no shared store: the route is shut. Absent — true. A shared store that fails throws from `window`, and the
   * route is shut for that call the same way.
   */
  ready?: boolean;
  /** A caller's key: a hash of their address. */
  callerOf(request: Request): string;
  /** The caller's network's key — an IPv6 /48, an IPv4 /24 — or null where there is none to tell (a machine of one's own). */
  netOf?(request: Request): string | null;
  now(): number;
}>;

export type DraftCode = 'bad' | 'limit' | 'unavailable' | 'model';
export type DraftAnswer = Readonly<{ reading: SentenceReading }> | Readonly<{ code: DraftCode; retryAfter?: number }>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: DraftAnswer, headers: Readonly<Record<string, string>> = {}) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
const notFound = () => new Response('Not found', { status: 404, headers: { ...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8' } });

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/** The sentence a body carries: one line of text within the limit, or null. */
export function sentenceOfBody(body: unknown): Readonly<{ sentence: string; locale: string }> | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { sentence, locale } = body as Record<string, unknown>;
  if (typeof sentence !== 'string') return null;
  /* Control characters go; what is left is one line. */
  const text = sentence.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > SENTENCE.maxChars) return null;
  return { sentence: text, locale: isLocale(locale) ? locale : 'en' };
}

class Late extends Error {}
/** A step with its own time: past it the step is over for the route, whatever it still does. */
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Late()), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

type Rung = Readonly<{ key: string; limit: number; windowMs: number }>;
type Round = Readonly<{ taken: readonly (Readonly<{ rung: Rung; id: string }>)[]; refused: Readonly<{ rung: Rung; answer: Taken }> | null; failed: boolean }>;

/** Several limits read side by side, in one step's time. Whatever was counted is named, to be given back. */
async function takeAll(window: Window, rungs: readonly Rung[], now: number): Promise<Round> {
  const settled = await Promise.allSettled(rungs.map((rung) => within(window.take(rung.key, 1, rung.limit, rung.windowMs, now), DRAFT_TIME.limits)));
  const taken: { rung: Rung; id: string }[] = [];
  let refused: { rung: Rung; answer: Taken } | null = null as { rung: Rung; answer: Taken } | null;
  let failed = false;
  settled.forEach((result, i) => {
    if (result.status === 'rejected') failed = true;
    /* Several past their limit: the one that is past it longest is the answer. */
    else if (!result.value.ok) refused = !refused || result.value.waitMs > refused.answer.waitMs ? { rung: rungs[i]!, answer: result.value } : refused;
    else if (result.value.id) taken.push({ rung: rungs[i]!, id: result.value.id });
  });
  return { taken, refused, failed };
}

/** Counted turns given back, side by side, in one step's time; a store that does not answer keeps them. */
async function giveAll(window: Window, taken: Round['taken']): Promise<void> {
  if (taken.length === 0) return;
  await within(Promise.allSettled(taken.map((t) => window.give(t.rung.key, t.id))), DRAFT_TIME.give).catch(() => undefined);
}

export async function serveDraft(deps: DraftDeps, request: Request): Promise<Response> {
  if (!deps.on) return notFound();
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...PRIVATE, Allow: 'POST' } });
  if (!fromPage(request)) return json(403, { code: 'bad' });
  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > DRAFT_LIMITS.bodyBytes) return json(413, { code: 'bad' });
  let asked: ReturnType<typeof sentenceOfBody> = null;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length <= DRAFT_LIMITS.bodyBytes) asked = sentenceOfBody(JSON.parse(text));
  } catch {
    asked = null;
  }
  if (!asked) return json(400, { code: 'bad' });
  /* Without the key nothing is counted: nobody spends their day's sentences on a route that cannot answer. */
  if (!deps.parser) return json(503, { code: 'unavailable' });
  /* Without a ceiling every instance shares, the model is not asked — and nothing is counted. */
  if (deps.ready === false) return json(503, { code: 'unavailable' });

  const now = deps.now();
  const caller = deps.callerOf(request);
  const net = deps.netOf?.(request) ?? null;
  const limited = (wait: number) => json(429, { code: 'limit', retryAfter: Math.ceil(wait / 1_000) }, { 'Retry-After': String(Math.ceil(wait / 1_000)) });

  /* The person's own limits first: a caller past them never touches what everyone shares. */
  const short: Rung = { key: `sentence:c:${caller}`, limit: DRAFT_LIMITS.caller.tenMinutes, windowMs: TEN_MINUTES };
  const long: Rung = { key: `sentence:d:${caller}`, limit: DRAFT_LIMITS.caller.day, windowMs: DAY };
  const own = await takeAll(deps.window, [short, long], now);
  if (own.failed || own.refused) {
    await giveAll(deps.window, own.taken);
    return own.failed ? json(503, { code: 'unavailable' }) : limited(own.refused!.answer.waitMs);
  }
  /* Then the network's, and everyone's hour and day. */
  const all: Rung[] = [
    ...(net ? [{ key: `sentence:n:${net}`, limit: DRAFT_LIMITS.net.tenMinutes, windowMs: TEN_MINUTES }, { key: `sentence:nd:${net}`, limit: DRAFT_LIMITS.net.day, windowMs: DAY }] : []),
    { key: EVERYONE_KEYS.hour, limit: DRAFT_LIMITS.allHour, windowMs: HOUR },
    { key: EVERYONE_KEYS.day, limit: DRAFT_LIMITS.allDay, windowMs: DAY },
  ];
  const shared = await takeAll(deps.window, all, now);
  if (shared.failed || shared.refused) {
    /* Not asked of the model: nothing of it is the person's or anyone's to pay. A network past its limit is a limit; everyone's budget spent is «try later». */
    await giveAll(deps.window, [...own.taken, ...shared.taken]);
    if (shared.failed) return json(503, { code: 'unavailable' });
    const { rung, answer } = shared.refused!;
    return rung.key.startsWith('sentence:n') ? limited(answer.waitMs) : json(503, { code: 'unavailable', retryAfter: Math.ceil(answer.waitMs / 1_000) });
  }

  try {
    const { raw } = await within(deps.parser.parse(asked.sentence, asked.locale), DRAFT_TIME.model);
    return json(200, { reading: readDraft(raw, asked.sentence) });
  } catch (error) {
    /*
     * The model gave no draft. What was paid for stays counted — everyone's budgets and the person's day: an answer that
     * was made, cut or not JSON, and a call whose time ran out. Only a call Anthropic refused with an error gives its
     * turns back, and the person's day does not lose a sentence that was never answered; their ten minutes keep it, so a
     * model that is down is not asked without end.
     */
    const paid = !(error instanceof ParseError) || error.paid;
    const back = paid ? [] : [...own.taken.filter((t) => t.rung === long), ...shared.taken];
    await giveAll(deps.window, back);
    return json(502, { code: 'model' });
  }
}
