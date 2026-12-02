/**
 * Receiving RXN's webhooks: every delivery is signed — HMAC-SHA256 of `<RXN-Webhook-Timestamp>.<raw body>` with the
 * subscription's secret, hex, sent as `RXN-Webhook-Signature: v1=<hex>` — and this module checks it the way RXN's
 * document says: over the raw body, in constant time, refusing a timestamp more than five minutes from this clock.
 * WebCrypto only (`crypto.subtle`), so it runs in Node, Deno, Bun, a browser's worker or an edge function alike.
 *
 * - `verifyWebhook` — the check alone, for a framework that hands you the raw body and the headers.
 * - `readWebhook` — a standard `Request` in, the delivery out, or a `WebhookError` with the status to answer.
 * - `webhookHandler` — a whole endpoint: answers the `verify` delivery with its challenge (that switches the subscription
 *   on), reserves each delivery's id before it passes the event to you — so two deliveries of one id at once are handled
 *   once — drops an id already handled, and answers 2xx only once you are done.
 *
 * «Once» is as wide as the store of ids: `recentIds()` is this process's memory — one long-running server; several
 * instances or a serverless function need one store they share (`redisIds`, `webhook-ids.ts`). And it is by id: RXN can
 * send the same market event again under a new id (a minute it runs twice), so what `onEvent` does should bear a repeat.
 */

import type { WebhookDelivery } from './openapi.ts';

export const SIGNATURE_HEADER = 'RXN-Webhook-Signature';
export const TIMESTAMP_HEADER = 'RXN-Webhook-Timestamp';
export const ID_HEADER = 'RXN-Webhook-Id';
/** How far a delivery's timestamp may be from this clock, in seconds — RXN's own tolerance. */
export const TOLERANCE_S = 300;

const encoder = new TextEncoder();

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

/** `v1=<hex>`: the signature RXN puts on a body sent at `timestamp` (seconds) — for a test, or a tool that replays one. */
export async function signWebhook(secret: string, timestamp: number, body: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `v1=${hex(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`)))}`;
}

/** Equal text, compared without stopping at the first difference. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type VerifyInput = Readonly<{
  secret: string;
  /** The body exactly as it arrived — not a parsed and re-written copy. */
  body: string;
  /** `RXN-Webhook-Signature`: one `v1=<hex>`, or several separated by commas. */
  signature: string | null | undefined;
  /** `RXN-Webhook-Timestamp`, in seconds. */
  timestamp: string | null | undefined;
  /** This clock in seconds; `Date.now()` unless said. */
  nowS?: number;
  toleranceS?: number;
}>;

/** Whether a delivery is RXN's own: its signature over its timestamp and raw body, and the timestamp within five minutes. */
export async function verifyWebhook(input: VerifyInput): Promise<boolean> {
  const { secret, body, signature, timestamp } = input;
  if (!secret || !signature || !timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  const nowS = input.nowS ?? Math.floor(Date.now() / 1000);
  if (Math.abs(nowS - Number(timestamp)) > (input.toleranceS ?? TOLERANCE_S)) return false;
  const want = await signWebhook(secret, Number(timestamp), body);
  let ok = false;
  for (const part of signature.split(',')) ok = sameText(part.trim(), want) || ok;
  return ok;
}

/** A delivery that is not RXN's, or not one: the status to answer with and why. */
export class WebhookError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'WebhookError';
    this.status = status;
  }
}

const TYPES = new Set(['verify', 'listing', 'funding-record', 'price', 'ping']);

/** A request RXN sent: checked, then read. Throws `WebhookError` (401 — not signed by this secret; 400 — not a delivery). */
export async function readWebhook(request: Request, secret: string, options: Readonly<{ nowS?: number }> = {}): Promise<WebhookDelivery> {
  const body = await request.text();
  const signed = await verifyWebhook({ secret, body, signature: request.headers.get(SIGNATURE_HEADER), timestamp: request.headers.get(TIMESTAMP_HEADER), ...(options.nowS !== undefined ? { nowS: options.nowS } : {}) });
  if (!signed) throw new WebhookError(401, 'not signed by this subscription’s secret, or more than five minutes old');
  let delivery: unknown;
  try {
    delivery = JSON.parse(body);
  } catch {
    throw new WebhookError(400, 'not JSON');
  }
  const d = delivery as Partial<WebhookDelivery> | null;
  if (!d || typeof d !== 'object' || typeof d.id !== 'string' || typeof d.type !== 'string' || !TYPES.has(d.type) || typeof d.data !== 'object' || d.data === null) throw new WebhookError(400, 'not an RXN delivery');
  if (request.headers.get(ID_HEADER) !== null && request.headers.get(ID_HEADER) !== d.id) throw new WebhookError(400, 'the id header and the body disagree');
  return d as WebhookDelivery;
}

/** What `reserve` found: the id is now this delivery's to handle, another delivery of it is being handled, or it was handled. */
export type Reserved = 'reserved' | 'handling' | 'done';

/**
 * Where the handler keeps delivery ids. Each id is reserved before its event is handled, in one step, so two deliveries of
 * one id at once cannot both have it. `recentIds()` is enough for one process; when several share the work — serverless
 * among them — give a store they share whose `reserve` is one atomic step and whose reservation lapses if a process dies
 * holding it: `redisIds()` (Redis `SET … NX PX`), or your own (an insert under a unique key).
 */
export type SeenIds = Readonly<{
  /** Takes the id for handling if no one has it: `'reserved'` — yours now; `'handling'` — another delivery has it; `'done'` — handled. */
  reserve(id: string): Reserved | Promise<Reserved>;
  /** Handled: from now on a delivery of the id is a repeat. */
  done(id: string): unknown;
  /** Not handled (`onEvent` threw): the id is free again, so RXN's next try of it is handled. */
  release(id: string): unknown;
}>;

/**
 * The last ids handled, at most `size` — the oldest handled one forgotten first — and the ones being handled now. In this
 * process's memory only: another instance does not see them, and a restart or a cold start forgets them.
 */
export function recentIds(size = 10_000): SeenIds {
  const ids = new Map<string, 'handling' | 'done'>();
  return {
    // No await between the look and the write: two deliveries in this process cannot both reserve one id.
    reserve: (id) => {
      const now = ids.get(id);
      if (now) return now;
      ids.set(id, 'handling');
      return 'reserved';
    },
    done: (id) => {
      ids.delete(id);
      ids.set(id, 'done');
      for (const [old, state] of ids) {
        if (ids.size <= size) break;
        if (state === 'done') ids.delete(old);
      }
    },
    release: (id) => {
      if (ids.get(id) === 'handling') ids.delete(id);
    },
  };
}

export type WebhookHandlerOptions = Readonly<{
  secret: string;
  /**
   * Each delivery id once (a listing, a price, a funding record, a ping), as far as `seen` reaches — two deliveries of it
   * at once included: the second answers 409 while the first is in hand. Throw, and the answer is 500: RXN tries it again
   * later. The same market event may still come twice under two ids: make what this does bear a repeat.
   */
  onEvent: (delivery: WebhookDelivery) => unknown | Promise<unknown>;
  /** Where the ids are kept: `recentIds()` — this process's memory — unless said; `redisIds()` for several instances. */
  seen?: SeenIds;
  /** This clock in seconds, for a test. */
  nowS?: () => number;
}>;

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/**
 * A webhook endpoint as a `(Request) => Response` function — a Next.js route handler, Bun, Deno, Hono or a worker take
 * it as it is. Answer within five seconds: hand slow work to a queue from `onEvent`.
 */
export function webhookHandler(options: WebhookHandlerOptions): (request: Request) => Promise<Response> {
  const seen = options.seen ?? recentIds();
  return async (request) => {
    if (request.method !== 'POST') return answer(405, { error: 'POST only' });
    let delivery: WebhookDelivery;
    try {
      delivery = await readWebhook(request, options.secret, options.nowS ? { nowS: options.nowS() } : {});
    } catch (error) {
      if (error instanceof WebhookError) return answer(error.status, { error: error.message });
      throw error;
    }
    if (delivery.type === 'verify') {
      const challenge = (delivery.data as { challenge?: unknown }).challenge;
      return typeof challenge === 'string' ? answer(200, { challenge }) : answer(400, { error: 'a verify delivery without its challenge' });
    }
    // Reserved before it is handled: a second delivery of the same id, at the same time, finds it taken.
    let reserved: Reserved;
    try {
      reserved = await seen.reserve(delivery.id);
    } catch {
      // The store did not answer: not 2xx, so RXN tries again later — never handled without the reservation.
      return answer(503, { error: 'event ids could not be checked; send it again later' });
    }
    if (reserved === 'done') return answer(200, { ok: true, repeat: true });
    // Not 2xx: the first delivery may yet fail, and RXN's next try must then reach `onEvent`.
    if (reserved === 'handling') return answer(409, { error: 'this event is being handled now; send it again later' });
    try {
      await options.onEvent(delivery);
    } catch {
      // Not handled: RXN tries the same event again later, under the same id. A reservation not released lapses.
      await Promise.resolve()
        .then(() => seen.release(delivery.id))
        .catch(() => undefined);
      return answer(500, { error: 'not handled; send it again' });
    }
    // Handled: 2xx whatever the store says now — an error here would only have RXN send it again.
    await Promise.resolve()
      .then(() => seen.done(delivery.id))
      .catch(() => undefined);
    return answer(200, { ok: true });
  };
}
