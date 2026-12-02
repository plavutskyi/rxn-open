/**
 * HTTP handlers for the Screener AI Market Analyst:
 * - `POST /api/movers/ai-brief` — concise Trading Day Brief tailored to the active lens
 * - `POST /api/movers/ai-coin`  — structured 4-block breakdown (Now · Structure · Workflow · Risk)
 *
 * Security, compliance & cost invariants:
 * - Strictly behind `RXN_AI` (`on` false -> 404 before reading body or env keys).
 * - Same-origin only (`fromPage`), restricted-region gate (`451` on Vercel edge headers).
 * - Shared short-lived response cache (5 min Day Brief, 3 min Coin Breakdown) so concurrent traders reuse one call.
 * - Strict sliding-window caller/network/global limits (requires shared Redis on Vercel; memory locally).
 * - Every generated text field runs through RXN's `adviceIn` guard (`lib/ai/guards.ts`) and engine validation.
 * - Zero trading/signing imports (`tests/door.test.mjs` clean).
 *
 * Pure except for injected `MoversAiDeps`. Relative imports only.
 */

import {
  AI_ANALYST_LIMITS,
  briefCacheKeyOf,
  coinCacheKeyOf,
  sanitizeBriefRequest,
  sanitizeCoinRequest,
  validateAiBrief,
  validateAiCoin,
  type AiCoinBreakdown,
  type AiDayBrief,
} from '../../engine/ai-analyst.ts';
import {
  sanitizeJournalChatRequest,
  sanitizeMemoryAiRequest,
  validateJournalChatResponse,
  validateMemoryAiResponse,
} from '../../engine/trader-memory.ts';
import { adviceIn } from '../ai/guards.ts';
import {
  ANALYST_TIMEOUT_MS,
  AnalystModelError,
  deterministicBrief,
  deterministicCoin,
  deterministicJournalChat,
  deterministicMemory,
  type AnalystModel,
} from './ai-model.ts';

export type RateTake = Readonly<{ ok: boolean; waitMs: number; id?: string }>;
export type RateWindow = Readonly<{
  take(key: string, cost: number, limit: number, windowMs: number, now: number): Promise<RateTake>;
  give(key: string, id: string): Promise<void>;
}>;

export function memoryRateWindow(): RateWindow {
  const seen = new Map<string, { at: number; cost: number; id: string }[]>();
  let next = 0;
  return {
    async take(key, cost, limit, windowMs, now) {
      const from = now - windowMs;
      if (!seen.has(key) && seen.size >= 10_000) {
        for (const [k, list] of seen) if (list.length === 0 || list[list.length - 1]!.at <= from) seen.delete(k);
      }
      const list = seen.get(key) ?? [];
      seen.set(key, list);
      while (list.length > 0 && list[0]!.at <= from) list.shift();
      const used = list.reduce((sum, e) => sum + e.cost, 0);
      if (used + cost > limit) {
        let freed = used;
        let at = now;
        for (const e of list) {
          freed -= e.cost;
          at = e.at + windowMs;
          if (freed + cost <= limit) break;
        }
        return { ok: false, waitMs: Math.max(1, at - now) };
      }
      const id = cost > 0 ? `m${++next}` : undefined;
      if (id) list.push({ at: now, cost, id });
      return { ok: true, waitMs: 0, ...(id ? { id } : {}) };
    },
    async give(key, id) {
      const list = seen.get(key);
      const idx = list?.findIndex((e) => e.id === id) ?? -1;
      if (idx >= 0) list!.splice(idx, 1);
    },
  };
}

export const MOVERS_AI_LIMITS = {
  caller: { tenMinutes: 12, day: 60 },
  net: { tenMinutes: 36, day: 180 },
  allHour: 200,
  allDay: 1_500,
  briefCacheSec: 300,
  coinCacheSec: 180,
} as const;

export const MOVERS_AI_EVERYONE = { hour: 'movers-ai:hour', day: 'movers-ai:day' } as const;

const CLOSED_COUNTRIES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'CA', 'GB', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY']);
const CLOSED_REGIONS: Readonly<Record<string, ReadonlySet<string>>> = { UA: new Set(['43', '40', '14', '09']) };

export interface MoversAiCache {
  get(key: string, now: number): Promise<string | null>;
  set(key: string, value: string, ttlSec: number, now: number): Promise<void>;
}

export function memoryMoversAiCache(): MoversAiCache {
  const map = new Map<string, { value: string; until: number }>();
  return {
    async get(key, now) {
      const hit = map.get(key);
      if (!hit) return null;
      if (hit.until <= now) {
        map.delete(key);
        return null;
      }
      return hit.value;
    },
    async set(key, value, ttlSec, now) {
      if (map.size > 400) {
        for (const [k, v] of map) if (v.until <= now) map.delete(k);
        if (map.size > 400) map.clear();
      }
      map.set(key, { value, until: now + ttlSec * 1_000 });
    },
  };
}

export type MoversAiDeps = Readonly<{
  on: boolean;
  onVercel: boolean;
  ready: boolean;
  model: AnalystModel | null;
  window: RateWindow;
  cache: MoversAiCache;
  callerOf(request: Request): string;
  netOf?(request: Request): string | null;
  now(): number;
}>;

const PRIVATE: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, private',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'same-origin',
};

const json = (status: number, body: unknown, extra: Readonly<Record<string, string>> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, ...extra, 'Content-Type': 'application/json; charset=utf-8' } });

const notFound = () =>
  new Response('Not found', { status: 404, headers: { ...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8' } });

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  try {
    return request.headers.get('origin') === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function closedHere(request: Request, onVercel: boolean): boolean {
  if (!onVercel) return false;
  const country = request.headers.get('x-vercel-ip-country')?.trim().toUpperCase() ?? '';
  const region = request.headers.get('x-vercel-ip-country-region')?.trim().toUpperCase() ?? '';
  if (!country) return true;
  return CLOSED_COUNTRIES.has(country) || (CLOSED_REGIONS[country]?.has(region) ?? false);
}

async function readBody(request: Request): Promise<unknown | null> {
  const len = Number(request.headers.get('content-length') ?? '0');
  if (len > AI_ANALYST_LIMITS.bodyBytes) return null;
  try {
    const text = await request.text();
    if (!text || new TextEncoder().encode(text).length > AI_ANALYST_LIMITS.bodyBytes) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new AnalystModelError('Timeout', true)), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

type Rung = Readonly<{ key: string; limit: number; windowMs: number }>;

async function consumeLimits(
  deps: MoversAiDeps,
  request: Request,
  now: number,
): Promise<Readonly<{ ok: true; taken: readonly Readonly<{ key: string; id: string }>[] } | { ok: false; response: Response }>> {
  const caller = deps.callerOf(request);
  const net = deps.netOf?.(request) ?? null;
  const rungs: Rung[] = [
    { key: `c10:${caller}`, limit: MOVERS_AI_LIMITS.caller.tenMinutes, windowMs: 600_000 },
    { key: `c24:${caller}`, limit: MOVERS_AI_LIMITS.caller.day, windowMs: 86_400_000 },
    ...(net
      ? [
          { key: `n10:${net}`, limit: MOVERS_AI_LIMITS.net.tenMinutes, windowMs: 600_000 },
          { key: `n24:${net}`, limit: MOVERS_AI_LIMITS.net.day, windowMs: 86_400_000 },
        ]
      : []),
    { key: MOVERS_AI_EVERYONE.hour, limit: MOVERS_AI_LIMITS.allHour, windowMs: 3_600_000 },
    { key: MOVERS_AI_EVERYONE.day, limit: MOVERS_AI_LIMITS.allDay, windowMs: 86_400_000 },
  ];

  const settled = await Promise.allSettled(rungs.map((r) => within(deps.window.take(r.key, 1, r.limit, r.windowMs, now), 2_500)));
  const taken: Array<{ key: string; id: string }> = [];
  let waitMs = 0;
  let failed = false;
  settled.forEach((res, i) => {
    if (res.status === 'rejected') failed = true;
    else if (!res.value.ok) waitMs = Math.max(waitMs, res.value.waitMs);
    else if (res.value.id) taken.push({ key: rungs[i]!.key, id: res.value.id });
  });

  if (failed || waitMs > 0) {
    await Promise.allSettled(taken.map((t) => deps.window.give(t.key, t.id)));
    if (failed) return { ok: false, response: json(503, { code: 'unavailable' }) };
    const retryAfter = Math.max(1, Math.ceil(waitMs / 1_000));
    return { ok: false, response: json(429, { code: 'limit', retryAfter }, { 'Retry-After': String(retryAfter) }) };
  }
  return { ok: true, taken };
}

async function refundLimits(deps: MoversAiDeps, taken: readonly Readonly<{ key: string; id: string }>[]): Promise<void> {
  if (taken.length === 0) return;
  await Promise.allSettled(taken.map((t) => deps.window.give(t.key, t.id)));
}

function commonGate(deps: MoversAiDeps, request: Request): Response | null {
  if (!deps.on) return notFound();
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...PRIVATE, Allow: 'POST' } });
  if (!fromPage(request)) return json(403, { code: 'bad' });
  if (closedHere(request, deps.onVercel)) return json(451, { code: 'closedHere' });
  if (!deps.ready) return json(503, { code: 'unavailable' });
  return null;
}

const hasAdvice = (text: string): boolean => adviceIn(text).length > 0;

export async function serveMoversAiBrief(deps: MoversAiDeps, request: Request): Promise<Response> {
  const blocked = commonGate(deps, request);
  if (blocked) return blocked;

  const raw = await readBody(request);
  const req = sanitizeBriefRequest(raw);
  if (!req) return json(400, { code: 'bad' });

  const now = deps.now();
  const cacheKey = briefCacheKeyOf(req);
  const cachedRaw = await deps.cache.get(cacheKey, now).catch(() => null);
  if (cachedRaw) {
    try {
      const parsed = JSON.parse(cachedRaw) as AiDayBrief;
      if (parsed && typeof parsed.headline === 'string') {
        return json(200, { brief: { ...parsed, cached: true } });
      }
    } catch {
      /* Ignore corrupted cache entries and recompute cleanly. */
    }
  }

  const lim = await consumeLimits(deps, request, now);
  if (!lim.ok) return lim.response;

  if (!deps.model) {
    const fallback = validateAiBrief(deterministicBrief(req), req, deps.now(), hasAdvice);
    if (fallback) return json(200, { brief: { ...fallback, fallback: true } });
    return json(503, { code: 'unavailable' });
  }

  try {
    const rawOut = await within(deps.model.analyzeBrief(req), ANALYST_TIMEOUT_MS + 1_500);
    const brief = validateAiBrief(rawOut, req, deps.now(), hasAdvice);
    if (!brief) {
      console.warn(JSON.stringify({ job: 'movers-ai', kind: 'brief', why: 'validate' }));
      return json(502, { code: 'model' });
    }
    await deps.cache.set(cacheKey, JSON.stringify(brief), MOVERS_AI_LIMITS.briefCacheSec, deps.now()).catch(() => undefined);
    return json(200, { brief });
  } catch (err) {
    console.warn(JSON.stringify({ job: 'movers-ai', kind: 'brief', why: err instanceof Error ? err.message.slice(0, 260) : 'error' }));
    if (err instanceof AnalystModelError && !err.paid) await refundLimits(deps, lim.taken);
    const fallback = validateAiBrief(deterministicBrief(req), req, deps.now(), hasAdvice);
    if (fallback) return json(200, { brief: { ...fallback, fallback: true } });
    return json(502, { code: 'model' });
  }
}

export async function serveMoversAiCoin(deps: MoversAiDeps, request: Request): Promise<Response> {
  const blocked = commonGate(deps, request);
  if (blocked) return blocked;

  const raw = await readBody(request);
  const req = sanitizeCoinRequest(raw);
  if (!req) return json(400, { code: 'bad' });

  const now = deps.now();
  const cacheKey = coinCacheKeyOf(req);
  const cachedRaw = await deps.cache.get(cacheKey, now).catch(() => null);
  if (cachedRaw) {
    try {
      const parsed = JSON.parse(cachedRaw) as AiCoinBreakdown;
      if (parsed && typeof parsed.now === 'string') {
        return json(200, { breakdown: { ...parsed, cached: true } });
      }
    } catch {
      /* Ignore corrupted cache entries and recompute cleanly. */
    }
  }

  const lim = await consumeLimits(deps, request, now);
  if (!lim.ok) return lim.response;

  if (!deps.model) {
    const fallback = validateAiCoin(deterministicCoin(req), req, deps.now(), hasAdvice);
    if (fallback) return json(200, { breakdown: { ...fallback, fallback: true } });
    return json(503, { code: 'unavailable' });
  }

  try {
    const rawOut = await within(deps.model.analyzeCoin(req), ANALYST_TIMEOUT_MS + 1_500);
    const breakdown = validateAiCoin(rawOut, req, deps.now(), hasAdvice);
    if (!breakdown) {
      console.warn(JSON.stringify({ job: 'movers-ai', kind: 'coin', why: 'validate' }));
      return json(502, { code: 'model' });
    }
    await deps.cache.set(cacheKey, JSON.stringify(breakdown), MOVERS_AI_LIMITS.coinCacheSec, deps.now()).catch(() => undefined);
    return json(200, { breakdown });
  } catch (err) {
    console.warn(JSON.stringify({ job: 'movers-ai', kind: 'coin', why: err instanceof Error ? err.message.slice(0, 260) : 'error' }));
    if (err instanceof AnalystModelError && !err.paid) await refundLimits(deps, lim.taken);
    const fallback = validateAiCoin(deterministicCoin(req), req, deps.now(), hasAdvice);
    if (fallback) return json(200, { breakdown: { ...fallback, fallback: true } });
    return json(502, { code: 'model' });
  }
}

/**
 * Private, zero-cache Trader Memory AI review (`POST /api/journal/ai-memory`).
 * Receives strictly aggregated journal statistics (zero addresses, fills, or notes),
 * explains personal execution edge and leaks in plain language, and enforces `adviceIn` guard.
 */
export async function serveJournalAiMemory(deps: MoversAiDeps, request: Request): Promise<Response> {
  const blocked = commonGate(deps, request);
  if (blocked) return blocked;

  const raw = await readBody(request);
  const req = sanitizeMemoryAiRequest(raw);
  if (!req) return json(400, { code: 'bad' });

  const lim = await consumeLimits(deps, request, deps.now());
  if (!lim.ok) return lim.response;

  if (!deps.model?.analyzeMemory) {
    const fallback = validateMemoryAiResponse(deterministicMemory(req));
    if (fallback && !hasAdvice(fallback.headline) && !hasAdvice(fallback.strength) && !hasAdvice(fallback.leak) && !hasAdvice(fallback.todayFocus)) {
      return json(200, { review: { ...fallback, fallback: true } });
    }
    return json(503, { code: 'unavailable' });
  }

  try {
    const rawOut = await within(deps.model.analyzeMemory(req), ANALYST_TIMEOUT_MS + 1_500);
    const review = validateMemoryAiResponse(rawOut);
    if (
      !review ||
      hasAdvice(review.headline) ||
      hasAdvice(review.strength) ||
      hasAdvice(review.leak) ||
      hasAdvice(review.todayFocus)
    ) {
      console.warn(JSON.stringify({ job: 'journal-ai', kind: 'memory', why: 'validate' }));
      return json(502, { code: 'model' });
    }
    return json(200, { review });
  } catch (err) {
    console.warn(JSON.stringify({ job: 'journal-ai', kind: 'memory', why: err instanceof Error ? err.message.slice(0, 260) : 'error' }));
    if (err instanceof AnalystModelError && !err.paid) await refundLimits(deps, lim.taken);
    const fallback = validateMemoryAiResponse(deterministicMemory(req));
    if (fallback && !hasAdvice(fallback.headline) && !hasAdvice(fallback.strength) && !hasAdvice(fallback.leak) && !hasAdvice(fallback.todayFocus)) {
      return json(200, { review: { ...fallback, fallback: true } });
    }
    return json(502, { code: 'model' });
  }
}

/**
 * Interactive AI Journal Coach chat (`POST /api/journal/ai-chat`).
 * Answers specific trader questions strictly from aggregated engine statistics (zero PII, zero trade advice).
 */
export async function serveJournalAiChat(deps: MoversAiDeps, request: Request): Promise<Response> {
  const blocked = commonGate(deps, request);
  if (blocked) return blocked;

  const raw = await readBody(request);
  const req = sanitizeJournalChatRequest(raw);
  if (!req) return json(400, { code: 'bad' });

  const lim = await consumeLimits(deps, request, deps.now());
  if (!lim.ok) return lim.response;

  if (!deps.model?.chatJournal) {
    const fallback = validateJournalChatResponse(deterministicJournalChat(req));
    if (fallback && !hasAdvice(fallback.answer) && !hasAdvice(fallback.takeaway)) {
      return json(200, { reply: { ...fallback, fallback: true } });
    }
    return json(503, { code: 'unavailable' });
  }

  try {
    const rawOut = await within(deps.model.chatJournal(req), ANALYST_TIMEOUT_MS + 1_500);
    const reply = validateJournalChatResponse(rawOut);
    if (!reply || hasAdvice(reply.answer) || hasAdvice(reply.takeaway)) {
      console.warn(JSON.stringify({ job: 'journal-ai', kind: 'chat', why: 'validate' }));
      return json(502, { code: 'model' });
    }
    return json(200, { reply });
  } catch (err) {
    console.warn(JSON.stringify({ job: 'journal-ai', kind: 'chat', why: err instanceof Error ? err.message.slice(0, 260) : 'error' }));
    if (err instanceof AnalystModelError && !err.paid) await refundLimits(deps, lim.taken);
    const fallback = validateJournalChatResponse(deterministicJournalChat(req));
    if (fallback && !hasAdvice(fallback.answer) && !hasAdvice(fallback.takeaway)) {
      return json(200, { reply: { ...fallback, fallback: true } });
    }
    return json(502, { code: 'model' });
  }
}
