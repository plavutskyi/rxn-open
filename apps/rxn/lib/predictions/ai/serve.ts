/**
 * HTTP handlers for the RXN Prediction AI Analyst:
 * - `POST /api/predictions/ai-brief` — AI Market Scan over live Hyperliquid prediction rows
 * - `POST /api/predictions/ai-event` — AI Plain-English Event Deep Research
 *
 * Security, compliance & cost invariants:
 * - Strictly behind `RXN_PREDICT_AI` (`on` false -> 404 before reading body or env keys).
 * - Same-origin only (`fromPage`), restricted-region gate (`451` on Vercel edge headers).
 * - Shared short-lived response cache (5 min Market Scan, 3 min Event Research) so concurrent users share one call.
 * - Strict sliding-window caller/network/global limits (Redis on Vercel, memory locally).
 * - Every generated text field runs through RXN's `adviceIn` guard (`lib/ai/guards.ts`) and engine validation.
 * - Zero trading/signing imports.
 *
 * Pure except for injected `PredictAiDeps`. Relative imports only.
 */

import {
  predictAskCacheKey,
  predictBriefCacheKey,
  predictEventCacheKey,
  sanitizePredictAskRequest,
  sanitizePredictBriefRequest,
  sanitizePredictEventRequest,
  validatePredictAiAsk,
  validatePredictAiBrief,
  validatePredictAiEvent,
  type PredictAiAskResponse,
  type PredictAiBrief,
  type PredictAiEvent,
} from '../../../engine/outcome-ai.ts';
import { adviceIn } from '../../ai/guards.ts';
import {
  deterministicPredictAsk,
  deterministicPredictBrief,
  deterministicPredictEvent,
  PREDICT_AI_TIMEOUT_MS,
  PredictAiModelError,
  type PredictAiModel,
} from './model.ts';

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
      const id = cost > 0 ? `p${++next}` : undefined;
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

export const PREDICT_AI_RATE = {
  caller: { tenMinutes: 12, day: 60 },
  net: { tenMinutes: 36, day: 180 },
  allHour: 200,
  allDay: 1_500,
  briefCacheSec: 300,
  eventCacheSec: 180,
  askCacheSec: 120,
} as const;

export const PREDICT_AI_EVERYONE = { hour: 'predict-ai:hour', day: 'predict-ai:day' } as const;

const CLOSED_COUNTRIES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'CA', 'GB', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY']);
const CLOSED_REGIONS: Readonly<Record<string, ReadonlySet<string>>> = { UA: new Set(['43', '40', '14', '09']) };

export interface PredictAiCache {
  get(key: string, now: number): Promise<string | null>;
  set(key: string, value: string, ttlSec: number, now: number): Promise<void>;
}

export function memoryPredictAiCache(): PredictAiCache {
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

export type PredictAiDeps = Readonly<{
  on: boolean;
  onVercel: boolean;
  ready: boolean;
  model: PredictAiModel | null;
  window: RateWindow;
  cache: PredictAiCache;
  callerOf(request: Request): string;
  netOf(request: Request): string;
  now?: () => number;
}>;

const NO_STORE = { 'cache-control': 'no-store' };

const jsonRes = (body: unknown, status = 200, extra?: Readonly<Record<string, string>>): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...NO_STORE, ...extra },
  });

export const closedPredictAi = (): Response => new Response(null, { status: 404, headers: NO_STORE });
export const wrongPredictAiMethod = (allow = 'POST'): Response => new Response(null, { status: 405, headers: { ...NO_STORE, allow } });

function originOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  const here = originOf(request.url);
  if (!here) return false;
  const origin = request.headers.get('origin');
  if (origin !== null) return origin === here;
  const referer = originOf(request.headers.get('referer'));
  return referer !== null && referer === here;
}

function closedGeo(request: Request, onVercel: boolean): boolean {
  if (!onVercel) return false;
  const country = request.headers.get('x-vercel-ip-country')?.trim().toUpperCase();
  if (!country) return false;
  if (CLOSED_COUNTRIES.has(country)) return true;
  const region = request.headers.get('x-vercel-ip-country-region')?.trim().toUpperCase();
  return Boolean(region && CLOSED_REGIONS[country]?.has(region));
}

async function readJsonBody(request: Request, maxBytes = 40_000): Promise<unknown> {
  const len = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(len) && len > maxBytes) return null;
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const hasAdvice = (text: string): boolean => adviceIn(text).length > 0;

function hasAdviceInBrief(b: PredictAiBrief): boolean {
  if (hasAdvice(b.headline) || hasAdvice(b.caution)) return true;
  for (const p of b.picks) if (hasAdvice(p.plain) || hasAdvice(p.edge) || hasAdvice(p.trap)) return true;
  return false;
}

function hasAdviceInEvent(e: PredictAiEvent): boolean {
  return hasAdvice(e.simple) || hasAdvice(e.signal) || hasAdvice(e.liquidity) || hasAdvice(e.strategy) || hasAdvice(e.risk);
}

function hasAdviceInAsk(a: PredictAiAskResponse): boolean {
  if (hasAdvice(a.answer) || hasAdvice(a.caution)) return true;
  for (const h of a.highlights) if (hasAdvice(h)) return true;
  for (const p of a.picks) if (hasAdvice(p.why)) return true;
  return false;
}

const TEN_MIN = 10 * 60_000;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

async function takeAll(deps: PredictAiDeps, request: Request, now: number): Promise<Readonly<{ ok: true; held: readonly (readonly [string, string])[] }> | Readonly<{ ok: false; waitMs: number }>> {
  const caller = deps.callerOf(request);
  const net = deps.netOf(request);
  const checks: readonly (readonly [string, number, number])[] = [
    [`c10:${caller}`, PREDICT_AI_RATE.caller.tenMinutes, TEN_MIN],
    [`cd:${caller}`, PREDICT_AI_RATE.caller.day, DAY],
    [`n10:${net}`, PREDICT_AI_RATE.net.tenMinutes, TEN_MIN],
    [`nd:${net}`, PREDICT_AI_RATE.net.day, DAY],
    [PREDICT_AI_EVERYONE.hour, PREDICT_AI_RATE.allHour, HOUR],
    [PREDICT_AI_EVERYONE.day, PREDICT_AI_RATE.allDay, DAY],
  ];
  const held: (readonly [string, string])[] = [];
  for (const [key, limit, win] of checks) {
    const res = await deps.window.take(key, 1, limit, win, now);
    if (!res.ok) {
      await Promise.all(held.map(([k, id]) => deps.window.give(k, id).catch(() => {})));
      return { ok: false, waitMs: res.waitMs };
    }
    if (res.id) held.push([key, res.id]);
  }
  return { ok: true, held };
}

async function giveAll(deps: PredictAiDeps, held: readonly (readonly [string, string])[]): Promise<void> {
  await Promise.all(held.map(([k, id]) => deps.window.give(k, id).catch(() => {})));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new PredictAiModelError('Timed out', false)), ms);
    promise.then(
      (v) => {
        if (timer) clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        if (timer) clearTimeout(timer);
        reject(e);
      },
    );
  });
}

async function guardRequest(request: Request, deps: PredictAiDeps): Promise<Response | null> {
  if (!deps.on) return closedPredictAi();
  if (request.method !== 'POST') return wrongPredictAiMethod('POST');
  if (!fromPage(request)) return jsonRes({ error: 'origin' }, 403);
  if (closedGeo(request, deps.onVercel)) return jsonRes({ error: 'region' }, 451);
  if (!deps.ready || !deps.model) return jsonRes({ error: 'unavailable' }, 503);
  return null;
}

export async function servePredictAiBrief(request: Request, deps: PredictAiDeps): Promise<Response> {
  const denied = await guardRequest(request, deps);
  if (denied) return denied;
  const now = (deps.now ?? Date.now)();
  const body = await readJsonBody(request);
  const req = sanitizePredictBriefRequest(body);
  if (!req) return jsonRes({ error: 'bad_request' }, 400);

  const cacheKey = predictBriefCacheKey(req);
  const cachedRaw = await deps.cache.get(cacheKey, now).catch(() => null);
  if (cachedRaw) {
    try {
      const parsed = validatePredictAiBrief(JSON.parse(cachedRaw), req);
      if (parsed && !hasAdviceInBrief(parsed)) return jsonRes({ ok: true, cached: true, brief: parsed });
    } catch {
      /* ignore corrupt cache */
    }
  }

  const slot = await takeAll(deps, request, now);
  if (!slot.ok) return jsonRes({ error: 'rate_limit', retryAfterSec: Math.max(1, Math.ceil(slot.waitMs / 1000)) }, 429, { 'retry-after': String(Math.max(1, Math.ceil(slot.waitMs / 1000))) });

  try {
    const raw = await withTimeout(deps.model!.analyzeBrief(req), PREDICT_AI_TIMEOUT_MS + 1_500);
    const brief = validatePredictAiBrief(raw, req);
    if (!brief || hasAdviceInBrief(brief)) return jsonRes({ error: 'invalid_output' }, 502);
    await deps.cache.set(cacheKey, JSON.stringify(brief), PREDICT_AI_RATE.briefCacheSec, now).catch(() => {});
    return jsonRes({ ok: true, cached: false, source: 'claude', brief });
  } catch (err) {
    const paid = err instanceof PredictAiModelError ? err.paid : false;
    const msg = err instanceof Error ? err.message.slice(0, 140) : 'unknown';
    console.error('[predict-ai] brief fallback:', msg);
    if (!paid) await giveAll(deps, slot.held);
    const fallback = validatePredictAiBrief(deterministicPredictBrief(req), req);
    if (fallback && !hasAdviceInBrief(fallback)) {
      await deps.cache.set(cacheKey, JSON.stringify(fallback), 60, now).catch(() => {});
      return jsonRes({ ok: true, cached: false, source: 'engine', brief: fallback });
    }
    return jsonRes({ error: 'model_error' }, 502);
  }
}

export async function servePredictAiEvent(request: Request, deps: PredictAiDeps): Promise<Response> {
  const denied = await guardRequest(request, deps);
  if (denied) return denied;
  const now = (deps.now ?? Date.now)();
  const body = await readJsonBody(request);
  const req = sanitizePredictEventRequest(body);
  if (!req) return jsonRes({ error: 'bad_request' }, 400);

  const cacheKey = predictEventCacheKey(req);
  const cachedRaw = await deps.cache.get(cacheKey, now).catch(() => null);
  if (cachedRaw) {
    try {
      const parsed = validatePredictAiEvent(JSON.parse(cachedRaw), req.locale);
      if (parsed && !hasAdviceInEvent(parsed)) return jsonRes({ ok: true, cached: true, research: parsed });
    } catch {
      /* ignore corrupt cache */
    }
  }

  const slot = await takeAll(deps, request, now);
  if (!slot.ok) return jsonRes({ error: 'rate_limit', retryAfterSec: Math.max(1, Math.ceil(slot.waitMs / 1000)) }, 429, { 'retry-after': String(Math.max(1, Math.ceil(slot.waitMs / 1000))) });

  try {
    const raw = await withTimeout(deps.model!.analyzeEvent(req), PREDICT_AI_TIMEOUT_MS + 1_500);
    const research = validatePredictAiEvent(raw, req.locale);
    if (!research || hasAdviceInEvent(research)) return jsonRes({ error: 'invalid_output' }, 502);
    await deps.cache.set(cacheKey, JSON.stringify(research), PREDICT_AI_RATE.eventCacheSec, now).catch(() => {});
    return jsonRes({ ok: true, cached: false, source: 'claude', research });
  } catch (err) {
    const paid = err instanceof PredictAiModelError ? err.paid : false;
    const msg = err instanceof Error ? err.message.slice(0, 140) : 'unknown';
    console.error('[predict-ai] event fallback:', msg);
    if (!paid) await giveAll(deps, slot.held);
    const fallback = validatePredictAiEvent(deterministicPredictEvent(req), req.locale);
    if (fallback && !hasAdviceInEvent(fallback)) {
      await deps.cache.set(cacheKey, JSON.stringify(fallback), 60, now).catch(() => {});
      return jsonRes({ ok: true, cached: false, source: 'engine', research: fallback });
    }
    return jsonRes({ error: 'model_error' }, 502);
  }
}

export async function servePredictAiAsk(request: Request, deps: PredictAiDeps): Promise<Response> {
  const denied = await guardRequest(request, deps);
  if (denied) return denied;
  const now = (deps.now ?? Date.now)();
  const body = await readJsonBody(request, 60_000);
  const req = sanitizePredictAskRequest(body);
  if (!req) return jsonRes({ error: 'bad_request' }, 400);

  const cacheKey = predictAskCacheKey(req);
  const cachedRaw = await deps.cache.get(cacheKey, now).catch(() => null);
  if (cachedRaw) {
    try {
      const parsed = validatePredictAiAsk(JSON.parse(cachedRaw), req);
      if (parsed && !hasAdviceInAsk(parsed)) return jsonRes({ ok: true, cached: true, reply: parsed });
    } catch {
      /* ignore corrupt cache */
    }
  }

  const slot = await takeAll(deps, request, now);
  if (!slot.ok) return jsonRes({ error: 'rate_limit', retryAfterSec: Math.max(1, Math.ceil(slot.waitMs / 1000)) }, 429, { 'retry-after': String(Math.max(1, Math.ceil(slot.waitMs / 1000))) });

  try {
    const fn = deps.model?.analyzeAsk;
    const raw = fn ? await withTimeout(fn(req), PREDICT_AI_TIMEOUT_MS + 1_500) : deterministicPredictAsk(req);
    const reply = validatePredictAiAsk(raw, req);
    if (!reply || hasAdviceInAsk(reply)) {
      const fallback = validatePredictAiAsk(deterministicPredictAsk(req), req);
      if (fallback && !hasAdviceInAsk(fallback)) {
        await deps.cache.set(cacheKey, JSON.stringify(fallback), 60, now).catch(() => {});
        return jsonRes({ ok: true, cached: false, source: 'engine', reply: fallback });
      }
      return jsonRes({ error: 'invalid_output' }, 502);
    }
    await deps.cache.set(cacheKey, JSON.stringify(reply), PREDICT_AI_RATE.askCacheSec, now).catch(() => {});
    return jsonRes({ ok: true, cached: false, source: fn ? 'claude' : 'engine', reply });
  } catch (err) {
    const paid = err instanceof PredictAiModelError ? err.paid : false;
    const msg = err instanceof Error ? err.message.slice(0, 140) : 'unknown';
    console.error('[predict-ai] ask fallback:', msg);
    if (!paid) await giveAll(deps, slot.held);
    const fallback = validatePredictAiAsk(deterministicPredictAsk(req), req);
    if (fallback && !hasAdviceInAsk(fallback)) {
      await deps.cache.set(cacheKey, JSON.stringify(fallback), 60, now).catch(() => {});
      return jsonRes({ ok: true, cached: false, source: 'engine', reply: fallback });
    }
    return jsonRes({ error: 'model_error' }, 502);
  }
}
