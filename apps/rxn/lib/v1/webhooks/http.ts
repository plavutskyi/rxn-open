/**
 * The webhooks' addresses under rxn.gg/v1 — the one place the public API takes anything in, and only this: a
 * subscription to market events. No key to make one; its secret, said once, is what reads, tests, renews and deletes it.
 *
 *   POST   /v1/webhooks             {"url": "https://…", "events": [...]} → 201, the id and the secret, once; `pending`
 *   GET    /v1/webhooks/{id}        Authorization: Bearer <secret> → the subscription and its last delivery
 *   POST   /v1/webhooks/{id}/ping   Authorization: Bearer <secret> → 202, a `ping` queued (one waiting at a time)
 *   POST   /v1/webhooks/{id}/renew  Authorization: Bearer <secret> → its 30 days start again
 *   DELETE /v1/webhooks/{id}        Authorization: Bearer <secret> → 204
 *
 * - **Verified before it sends:** a new subscription is `pending` until its address answers the `verify` delivery with
 *   the challenge in it (`run.ts`) — an address nobody controls never fills a slot for long.
 * - **Server to server:** no CORS here — a page on another site cannot make subscriptions in its visitors' names.
 * - **Limits** (`WEBHOOK_LIMITS`): subscriptions per caller (IPv4 by its /24, IPv6 by its /48), in all, made an hour by one caller, events
 *   in one, the request's size — read no further than that. Pings: one waiting, a few an hour.
 * - An id that does not exist and a secret that does not match answer alike (404). Without the project's Redis there are
 *   no webhooks (503): the deliveries outlive a function, so they need a store that does too.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { WEBHOOK_LIMITS } from '../limits.ts';
import type { Window } from '../window.ts';
import { parseEvents } from './events.ts';
import { eventId, LIFE_MS, QUEUE_CAP } from './run.ts';
import { newSecret } from './sign.ts';
import type { Subscription, WebhookStore } from './store.ts';
import { targetProblem } from './target.ts';

export { WEBHOOK_LIMITS };

/** Pings a subscription may ask for an hour. */
export const PINGS_PER_HOUR = WEBHOOK_LIMITS.pingsPerHour;

export type WebhookDeps = Readonly<{ store: WebhookStore | null; window: Window; now: () => number; callerOf: (request: Request) => string; id?: () => string }>;

type Answer = Readonly<{ status: number; body?: unknown; headers?: Readonly<Record<string, string>> }>;

const newId = () => `wh_${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
const ID = /^wh_[0-9a-f]{20}$/;
const HOUR = 3_600_000;

/** What a subscription says of itself: never its secret, its challenge, or who made it. */
export function viewOf(sub: Subscription) {
  return {
    id: sub.id,
    url: sub.url,
    events: sub.events,
    status: sub.status,
    createdAt: new Date(sub.createdAt).toISOString(),
    expiresAt: new Date(sub.expiresAt).toISOString(),
    failures: sub.failures,
    lastDelivery: sub.last ? { at: new Date(sub.last.at).toISOString(), ok: sub.last.ok, status: sub.last.status, ...(sub.last.error ? { error: sub.last.error } : {}) } : null,
  };
}

/** The secret a request carries, compared in constant time with the subscription's. */
function holds(request: Request, sub: Subscription): boolean {
  const auth = request.headers.get('authorization') ?? '';
  const given = createHash('sha256').update(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '').digest();
  return timingSafeEqual(given, createHash('sha256').update(sub.secret).digest());
}

/** The request's JSON, read no further than the limit — its stated length refused before a byte is read. */
async function bodyOf(request: Request): Promise<Readonly<{ value: unknown } | { problem: string; status: number }>> {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return { problem: 'Send the subscription as JSON (Content-Type: application/json).', status: 415 };
  const tooLarge = { problem: `The request is larger than ${WEBHOOK_LIMITS.bodyBytes} bytes.`, status: 413 };
  const stated = Number(request.headers.get('content-length') ?? NaN);
  if (Number.isFinite(stated) && stated > WEBHOOK_LIMITS.bodyBytes) return tooLarge;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const part = reader ? await reader.read() : { done: true as const, value: undefined };
    if (part.done) break;
    size += part.value.byteLength;
    if (size > WEBHOOK_LIMITS.bodyBytes) {
      await reader?.cancel().catch(() => undefined);
      return tooLarge;
    }
    chunks.push(part.value);
  }
  try {
    return { value: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { problem: 'The request is not JSON.', status: 400 };
  }
}

const ALLOWED: Readonly<Record<string, string>> = { '': 'POST', id: 'GET, HEAD, DELETE', ping: 'POST', renew: 'POST' };

/** The answer to an address under `/v1/webhooks`: `segments` are the parts after `webhooks`. */
export async function serveWebhooks(request: Request, segments: readonly string[], deps: WebhookDeps): Promise<Answer> {
  const shape = segments.length === 0 ? '' : segments.length === 1 ? 'id' : segments.length === 2 && (segments[1] === 'ping' || segments[1] === 'renew') ? segments[1] : null;
  if (shape === null) return { status: 404, body: { error: 'No such route. Every route is in /v1/openapi.json.' } };
  const allowed = ALLOWED[shape]!;
  if (!allowed.split(', ').includes(request.method)) return { status: 405, body: { error: `This address takes ${allowed}.` }, headers: { Allow: allowed } };
  if (!deps.store) return { status: 503, body: { error: 'Webhooks are not available on this deployment: they need its store.' } };
  const store = deps.store;
  const now = deps.now();

  if (shape === '') {
    const body = await bodyOf(request);
    if ('problem' in body) return { status: body.status, body: { error: body.problem } };
    const value = body.value && typeof body.value === 'object' && !Array.isArray(body.value) ? (body.value as Record<string, unknown>) : null;
    if (!value) return { status: 400, body: { error: 'Send an object: {"url": "https://…", "events": [...]}.' } };
    const extra = Object.keys(value).find((k) => k !== 'url' && k !== 'events');
    if (extra) return { status: 400, body: { error: `Invalid request: ${extra} is not a field of a subscription (it takes: url, events).` } };
    const urlProblem = targetProblem(value.url);
    if (urlProblem) return { status: 400, body: { error: `Invalid request: ${urlProblem}.` } };
    const events = parseEvents(value.events);
    if ('problem' in events) return { status: 400, body: { error: `Invalid request: ${events.problem}.` } };
    const caller = deps.callerOf(request);
    const pace = await deps.window.take(`wh-made:${caller}`, 1, WEBHOOK_LIMITS.createdPerHour, HOUR, now);
    if (!pace.ok) {
      const wait = Math.max(1, Math.ceil(pace.waitMs / 1000));
      return { status: 429, body: { error: `This address made ${WEBHOOK_LIMITS.createdPerHour} subscriptions in the last hour. Ask again in ${wait} s.`, retryInSeconds: wait }, headers: { 'Retry-After': String(wait) } };
    }
    const challenge = `rxn_challenge_${randomBytes(16).toString('hex')}`;
    const sub: Subscription = { id: (deps.id ?? newId)(), url: String(value.url), events: events.events, secret: newSecret(), caller, createdAt: now, status: 'pending', challenge, expiresAt: now + LIFE_MS, failures: 0, met: {}, last: null };
    const added = await store.add(sub, WEBHOOK_LIMITS.perCaller, WEBHOOK_LIMITS.total);
    if (added === 'caller-full') return { status: 429, body: { error: `This address already has ${WEBHOOK_LIMITS.perCaller} subscriptions; delete one to make another.` } };
    if (added === 'full') return { status: 503, body: { error: 'RXN takes no more subscriptions for now; try again later.' } };
    await store.enqueue({ id: eventId(), sub: sub.id, type: 'verify', data: { challenge, note: 'Answer 2xx with this challenge in the body to switch the subscription on.' }, createdAt: now, attempt: 0 }, now, QUEUE_CAP);
    return {
      status: 201,
      body: { ...viewOf(sub), secret: sub.secret, note: 'Keep the secret: it is shown only now. Your address gets a `verify` delivery within a minute — answer it 2xx with its challenge in the body, and the subscription switches on.' },
      headers: { Location: `/v1/webhooks/${sub.id}` },
    };
  }

  const id = segments[0]!;
  const sub = ID.test(id) ? await store.get(id) : null;
  if (!sub || !holds(request, sub)) return { status: 404, body: { error: 'No such subscription for this secret (Authorization: Bearer <secret>).' } };
  if (shape === 'ping') {
    if (sub.status !== 'active') return { status: 409, body: { error: sub.status === 'pending' ? 'This subscription is not verified yet: answer its verify delivery first.' : 'This subscription is paused after three deliveries in a row failed; make a new one.' } };
    if (await store.flag(`ping:${sub.id}`)) return { status: 409, body: { error: 'A ping for this subscription is already waiting to be sent.' } };
    const pace = await deps.window.take(`wh-ping:${sub.id}`, 1, PINGS_PER_HOUR, HOUR, now);
    if (!pace.ok) {
      const wait = Math.max(1, Math.ceil(pace.waitMs / 1000));
      return { status: 429, body: { error: `${PINGS_PER_HOUR} pings an hour. Ask again in ${wait} s.`, retryInSeconds: wait }, headers: { 'Retry-After': String(wait) } };
    }
    if (!(await store.enqueue({ id: eventId(), sub: sub.id, type: 'ping', data: { note: 'A test delivery: your endpoint and its signature check work.' }, createdAt: now, attempt: 0 }, now, QUEUE_CAP))) return { status: 409, body: { error: 'This subscription has as many deliveries waiting as it may.' } };
    await store.setFlag(`ping:${sub.id}`, 5 * HOUR);
    return { status: 202, body: { queued: true, note: 'Sent within a minute, signed as every delivery is.' } };
  }
  if (shape === 'renew') {
    if (sub.status === 'paused') return { status: 409, body: { error: 'This subscription is paused after three deliveries in a row failed; make a new one.' } };
    const renewed = { ...sub, expiresAt: now + LIFE_MS };
    await store.update(renewed);
    return { status: 200, body: viewOf(renewed) };
  }
  if (request.method === 'DELETE') {
    await store.remove(sub);
    return { status: 204 };
  }
  return { status: 200, body: viewOf(sub) };
}
