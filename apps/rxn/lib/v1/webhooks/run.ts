/**
 * The webhooks' minute, run by Vercel Cron every minute (`app/api/cron/v1-webhooks/route.ts`), one run at a
 * time: tidy the subscriptions' days, read the markets once with the REST's own reads (`lib/reads`, the same shared
 * fixed reads), find the events of the minute (`events.ts`), queue them, and send what is due.
 *
 * - **Nothing to watch, nothing read:** without active subscriptions the run reads nothing from Hyperliquid; with no
 *   subscription at all it asks the store one thing (`empty`) and ends — no lock, no list, no queue.
 * - **Verified first:** a new subscription gets a `verify` delivery; its address answers 2xx with the challenge in the
 *   body, and only then is it switched on. Not answered through every retry — it is gone.
 * - **Days:** a subscription lasts 30 days unless renewed; a paused one goes after 7; an unverified one after a day.
 * - **Queued before remembered:** the minute's events go in the queue before what was seen is written — a run that
 *   dies between the two sends an event twice (the same market again), never not at all.
 * - **Funding records** — each watched market once an hour, at its own minute of the hour (`bucketOf`), at most
 *   `FUNDING_PER_RUN` a run, under the cron's own share of Hyperliquid's weight (`CRON_WEIGHT_PER_MINUTE`): the REST's
 *   callers never wait for it. A market is marked checked only once its read succeeded.
 * - **Sending:** up to `AT_ONCE` at a time, taken one subscription at a time (`store.ts`, `lease`), each leased for a
 *   minute; nothing new is taken past `SEND_UNTIL_MS` of the run, so a run never outlives its function. A failed try is
 *   tried again after 1, 2, 5, 15 and 30 minutes, then 1 and 2 hours — eight tries, one event id; then it is given up.
 *   Three given up in a row pause the subscription.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { getFunding, type ReadDeps } from '../../reads/read.ts';
import type { Deliver, Delivered } from './deliver.ts';
import { crossingsOf, fundingRecordOf, listingsOf, type Fired, type FundingNow, type MarketNow } from './events.ts';
import { ID_HEADER, SIGNATURE_HEADER, signatureOf, TIMESTAMP_HEADER } from './sign.ts';
import type { Delivery, Subscription, WebhookStore } from './store.ts';

/** The pause after each failed try: 7 retries after the first, about four hours in all. */
export const BACKOFF_MS: readonly number[] = [60_000, 120_000, 300_000, 900_000, 1_800_000, 3_600_000, 7_200_000];
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;
/** Deliveries given up in a row that pause a subscription. */
export const PAUSE_AFTER = 3;
/** Tries waiting in one subscription's queue at most: past it, a new event for it is not kept. */
export const QUEUE_CAP = 20;
/** Tries one run sends at most, at once, and how long a taken try is the run's own. */
export const PER_RUN = 120;
export const AT_ONCE = 6;
export const LEASE_MS = 60_000;
/** Past this much of the run, no new try is taken: the function's minute is not outlived. */
export const SEND_UNTIL_MS = 40_000;
/** Funding records: markets a run checks at most, and the weight a minute the cron may take from Hyperliquid's budget. */
export const FUNDING_PER_RUN = 5;
export const CRON_WEIGHT_PER_MINUTE = 150;
/** A subscription's days. */
export const LIFE_MS = 30 * 86_400_000;
export const PAUSED_KEPT_MS = 7 * 86_400_000;
export const UNVERIFIED_KEPT_MS = 86_400_000;
const HOUR = 3_600_000;

export const USER_AGENT = 'RXN-Webhooks/1.0 (+https://rxn.gg/docs/developers#webhooks)';

export type RunDeps = Readonly<{
  reads: ReadDeps;
  store: WebhookStore;
  deliver: Deliver;
  now: () => number;
  id?: () => string;
  /** The cron's share of Hyperliquid's weight: `withShare` around its own reads (`lib/v1/serve.ts`). */
  share?: Readonly<{ run: <T>(work: () => Promise<T>) => Promise<T> }>;
}>;

export type RunReport = Readonly<{ ran: boolean; why?: string; subscriptions: number; fired: number; dropped: number; sent: number; delivered: number; retried: number; givenUp: number; verified: number; removed: number; fundingChecked: number; read: boolean }>;

export const eventId = () => `evt_${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** The body a subscriber receives — the same on every try of one event. */
export function bodyOf(d: Delivery): string {
  return JSON.stringify({ id: d.id, type: d.type, createdAt: new Date(d.createdAt).toISOString(), subscription: d.sub, data: d.data });
}

/** The headers of one try: who it is from, its id, its time and its signature. */
export function headersOf(d: Delivery, secret: string, body: string, nowMs: number): Record<string, string> {
  const timestamp = Math.floor(nowMs / 1000);
  return { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT, [ID_HEADER]: d.id, [TIMESTAMP_HEADER]: String(timestamp), [SIGNATURE_HEADER]: signatureOf(secret, timestamp, body) };
}

/** Puts events in their subscriptions' queues: how many were kept, and how many a full queue turned away. */
export async function queue(store: WebhookStore, fired: readonly Fired[], now: number, id: () => string = eventId): Promise<Readonly<{ kept: number; dropped: number }>> {
  let kept = 0;
  for (const f of fired) if (await store.enqueue({ id: id(), sub: f.sub, type: f.type, data: f.data, createdAt: now, attempt: 0 }, now, QUEUE_CAP)) kept += 1;
  return { kept, dropped: fired.length - kept };
}

/** A market's minute of the hour for its funding check: the same every hour, spread over the hour. */
export function bucketOf(coin: string): number {
  let h = 2166136261;
  for (const c of coin.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 60;
}

/** Whether a verify try's answer carries the challenge. */
const answered = (result: Delivered, challenge: string | undefined) => result.ok && typeof challenge === 'string' && (result.body ?? '').includes(challenge);

/** One try of one delivery; what became of it. */
async function send(deps: RunDeps, d: Delivery): Promise<'delivered' | 'verified' | 'retried' | 'given-up' | 'dropped'> {
  const sub = await deps.store.get(d.sub);
  const live = sub && (d.type === 'verify' ? sub.status === 'pending' : sub.status === 'active');
  if (!sub || !live) {
    await deps.store.done(d);
    if (d.type === 'ping') await deps.store.clearFlag(`ping:${d.sub}`);
    return 'dropped';
  }
  const body = bodyOf(d);
  const at = deps.now();
  const result: Delivered = await deps.deliver(sub.url, body, headersOf(d, sub.secret, body, at)).catch(() => ({ ok: false, status: null, error: 'failed' as const }));
  const verify = d.type === 'verify';
  const ok = verify ? answered(result, sub.challenge) : result.ok;
  const last = { at, ok, status: result.status, ...(ok ? {} : { error: verify && result.ok ? 'no-challenge' : (result.error ?? 'failed') }) };
  /* Read again just before writing: the run's own minute may have moved its price levels meanwhile. */
  const fresh = (await deps.store.get(d.sub)) ?? sub;
  const attempt = d.attempt + 1;
  if (ok) {
    await deps.store.done(d);
    if (d.type === 'ping') await deps.store.clearFlag(`ping:${d.sub}`);
    if (verify) {
      const { challenge: _challenge, ...rest } = fresh;
      await deps.store.update({ ...rest, status: 'active', failures: 0, last });
      return 'verified';
    }
    await deps.store.update({ ...fresh, failures: 0, last });
    return 'delivered';
  }
  if (attempt < MAX_ATTEMPTS) {
    await deps.store.retry({ ...d, attempt }, at + BACKOFF_MS[attempt - 1]!);
    await deps.store.update({ ...fresh, last });
    return 'retried';
  }
  await deps.store.done(d);
  if (d.type === 'ping') await deps.store.clearFlag(`ping:${d.sub}`);
  /* An address that never answered its verification is not kept. */
  if (verify) {
    await deps.store.remove(fresh);
    return 'given-up';
  }
  const failures = fresh.failures + 1;
  const pause = failures >= PAUSE_AFTER && fresh.status === 'active';
  await deps.store.update({ ...fresh, failures, last, ...(pause ? { status: 'paused' as const, pausedAt: at } : {}) });
  return 'given-up';
}

/** The days of the subscriptions: past them, gone. */
function expired(sub: Subscription, now: number): boolean {
  if (now >= sub.expiresAt) return true;
  if (sub.status === 'paused' && now - (sub.pausedAt ?? sub.createdAt) >= PAUSED_KEPT_MS) return true;
  return sub.status === 'pending' && now - sub.createdAt >= UNVERIFIED_KEPT_MS;
}

export async function runWebhooks(deps: RunDeps): Promise<RunReport> {
  const started = deps.now();
  const report = { subscriptions: 0, fired: 0, dropped: 0, sent: 0, delivered: 0, retried: 0, givenUp: 0, verified: 0, removed: 0, fundingChecked: 0, read: false };
  /* No subscription — nothing to watch, nothing queued (a subscription's queue goes with it): one command, not the lock,
     the list, the queue and the unlock. */
  if (deps.store.empty && (await deps.store.empty())) return { ran: true, ...report };
  const lock = await deps.store.lock(55_000);
  if (!lock) return { ran: false, why: 'another run holds the minute', ...report };
  try {
    const now = deps.now();
    const all = await deps.store.all();
    for (const sub of all) {
      if (!expired(sub, now)) continue;
      await deps.store.remove(sub);
      report.removed += 1;
    }
    const subs = all.filter((s) => s.status === 'active' && !expired(s, now));
    report.subscriptions = subs.length;
    if (subs.length > 0) {
      const data = await deps.reads.markets.read();
      report.read = true;
      const markets: MarketNow[] = data.markets.map((m) => ({ coin: m.coin, dex: m.dex || 'hyperliquid', price: m.mid ?? m.mark }));
      const seenBefore = await deps.store.seen();
      const listing = listingsOf(seenBefore === null ? null : new Set(seenBefore), markets, subs);
      const crossing = crossingsOf(subs, markets);
      const fired: Fired[] = [...listing.fired, ...crossing.fired];

      /* Funding: each watched market at its own minute of the hour, a few a run, under the cron's own share. */
      const hour = Math.floor(now / HOUR);
      const minute = Math.floor((now % HOUR) / 60_000);
      const coins = [...new Set(subs.flatMap((s) => s.events.flatMap((e) => (e.type === 'funding-record' ? [e.coin.toLowerCase()] : []))))];
      const due: string[] = [];
      for (const coin of coins.filter((c) => bucketOf(c) <= minute).sort((a, b) => bucketOf(a) - bucketOf(b) || a.localeCompare(b))) {
        if (due.length >= FUNDING_PER_RUN) break;
        if (!(await deps.store.flag(`funding:${coin}:${hour}`))) due.push(coin);
      }
      for (const coin of due) {
        const answer = await (deps.share ? deps.share.run(() => getFunding(deps.reads, { coin, hours: 168 })) : getFunding(deps.reads, { coin, hours: 168 })).catch(() => null);
        if (!answer || answer.error) continue;
        await deps.store.setFlag(`funding:${coin}:${hour}`, HOUR + 60_000);
        report.fundingChecked += 1;
        const record = fundingRecordOf(answer.data as FundingNow);
        if (!record) continue;
        for (const sub of subs) if (sub.events.some((e) => e.type === 'funding-record' && e.coin.toLowerCase() === coin)) fired.push({ sub: sub.id, type: 'funding-record', data: record });
      }

      /* Queued before remembered: a run that dies here sends again, never loses. */
      const queued = await queue(deps.store, fired, now, deps.id);
      report.fired = fired.length;
      report.dropped = queued.dropped;
      if (seenBefore === null || listing.seen.length !== seenBefore.length) await deps.store.setSeen(listing.seen);
      for (const [id, met] of crossing.met) {
        const sub = await deps.store.get(id);
        if (sub) await deps.store.update({ ...sub, met });
      }
    }

    /* Sending: a few at a time, one subscription at a time, nothing new past the run's own time. */
    while (report.sent < PER_RUN && deps.now() - started < SEND_UNTIL_MS) {
      const at = deps.now();
      const batch = await deps.store.lease(at, Math.min(AT_ONCE, PER_RUN - report.sent), at + LEASE_MS);
      if (batch.length === 0) break;
      report.sent += batch.length;
      for (const outcome of await Promise.all(batch.map((d) => send(deps, d)))) {
        if (outcome === 'delivered') report.delivered += 1;
        else if (outcome === 'verified') report.verified += 1;
        else if (outcome === 'retried') report.retried += 1;
        else if (outcome === 'given-up') report.givenUp += 1;
      }
    }
    return { ran: true, ...report };
  } finally {
    await deps.store.unlock(lock);
  }
}
