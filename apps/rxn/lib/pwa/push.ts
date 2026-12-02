import { PUSH } from '../network.ts';
import { deviceZone } from '../monitor/zone.ts';
import type { PriceAlert } from './notes';

/**
 * Web Push from RXN's server: this browser's subscription, told to the server with what it should watch
 * — the account, the price alerts, the device's zone (the Monitor's quiet hours) and the page's language (the words). Off until the operator turns it on: the
 * build says `RXN_PUSH=on` (`lib/network.ts` `PUSH`) and names the public half of the VAPID key
 * (`NEXT_PUBLIC_RXN_VAPID_KEY`), and `/api/push` has a store. Without them nothing here runs, and the open tab still says
 * every notification itself. On an iPhone, push reaches only RXN installed on the home screen (iOS 16.4 and later).
 *
 * The server answers with the price alerts it has said by push (`said`): this browser drops them, as it drops one it said
 * itself — an alert says once.
 */

/** The server's public key, as the build names it; empty — push is not set up. */
export const PUSH_KEY = process.env.NEXT_PUBLIC_RXN_VAPID_KEY ?? '';

/** Whether this build pushes at all: the switch and the key. */
export const PUSH_ON = PUSH && PUSH_KEY !== '';

/** The base64url key as the bytes `pushManager.subscribe` takes. */
export function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=');
  const text = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function canPush(): boolean {
  return PUSH_ON && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
}

/** The worker once it is active — alerts turned on in the first seconds of a visit wait for it a little. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000))]);
}

/**
 * `said` — what to do with the price alerts the server has said by push: this browser drops them. `kinds` — what the
 * notifications screen sends by push; unsaid — every kind.
 */
type Watch = Readonly<{ prices: readonly PriceAlert[]; address: string | null; said?: (ids: readonly string[]) => void; kinds?: readonly string[] }>;

/**
 * What the server said of this browser: `on` — kept, the watch reads it; `full` — no room for it now (the watch reads
 * only what it can a minute); `account` — this account has the most browsers push takes from this network; `busy` —
 * too many new devices from this network today; `later` — too many asks from here just now: the server changed nothing,
 * so what it said of this browser before still holds (`lib/pwa/notify.ts` keeps it); `off` — push not set up, or the
 * server not reached: the open tab still says everything.
 */
export type PushState = 'on' | 'full' | 'account' | 'busy' | 'later' | 'off';

/** The server's answer to a subscription, as the page says it. */
export function pushStateOf(status: number, body: unknown): PushState {
  if (status >= 200 && status < 300) return 'on';
  const why = (body as { why?: unknown } | null)?.why;
  if (status === 503 && why === 'account') return 'account';
  if (status === 503 && why === 'full') return 'full';
  // Only the day's new devices are `busy`; a limit of asks says nothing of this browser.
  if (status === 429) return why === 'busy' ? 'busy' : 'later';
  return 'off';
}

/** What the page keeps saying of this browser after an answer: `later` — and no answer — leave what it said as it was. */
export function keptState(before: PushState | null, said: PushState | null): PushState | null {
  return said === null || said === 'later' ? before : said;
}

/** The page's language, as `<html lang>` names it. */
const pageLang = (): string | null => (typeof document !== 'undefined' ? document.documentElement.lang || null : null);

/** The alert ids in the server's answer, checked. */
export function saidOf(body: unknown): readonly string[] {
  const said = (body as { said?: unknown } | null)?.said;
  return Array.isArray(said) ? said.filter((id): id is string => typeof id === 'string' && /^[a-z0-9]{4,24}$/.test(id)) : [];
}

/** What the page tells `/api/push`: `previous` — the subscription this one replaced, whose row it takes over. */
export function tellBody(subscription: Readonly<{ toJSON(): unknown }>, watch: Watch, previous: string | null, zone: string | null, lang: string | null): string {
  return JSON.stringify({ subscription: subscription.toJSON(), address: watch.address, prices: watch.prices, zone, lang, previous, ...(watch.kinds ? { kinds: watch.kinds } : {}) });
}

async function tell(own: Own, watch: Watch): Promise<PushState> {
  const response = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: tellBody(own.subscription, watch, own.previous, deviceZone(), pageLang()),
  });
  const body = await response.json().catch(() => null);
  const state = pushStateOf(response.status, body);
  if (state !== 'on') return state;
  const said = saidOf(body).filter((id) => watch.prices.some((p) => p.id === id));
  if (said.length) watch.said?.(said);
  return state;
}

/**
 * The subscription being made, if one is: a change told while it is made (the first alert, set in the same tap that
 * allowed notifications) waits for it, or it would find no subscription and never reach the server.
 */
let subscribing: Promise<void> | null = null;

/** Whether a subscription was made with this build's key: one made with another (the key changed) is refused by its push service. */
export function sameKey(subscription: Pick<PushSubscription, 'options'> | null, key: string = PUSH_KEY): boolean {
  const made = subscription?.options?.applicationServerKey;
  if (!made) return true;
  const want = keyBytes(key);
  const have = new Uint8Array(made);
  return have.length === want.length && have.every((b, i) => b === want[i]);
}

/** This browser's subscription, and the one it replaced (its endpoint), if it replaced one. */
type Own = Readonly<{ subscription: PushSubscription; previous: string | null }>;

/**
 * This browser's subscription with this build's key: the one it has, or a new one — and one made with another key is
 * dropped first, since its push service refuses every message signed with this one. The new one names it (`previous`),
 * so the server moves its row — its place among the accounts included — over to the new one, as it does when the
 * browser renews a subscription itself (`public/sw.js`), instead of keeping a dead row and asking room for a new.
 */
export async function ownSubscription(reg: Pick<ServiceWorkerRegistration, 'pushManager'>): Promise<Own> {
  const had = await reg.pushManager.getSubscription();
  if (had && sameKey(had)) return { subscription: had, previous: null };
  if (had) await had.unsubscribe().catch(() => false);
  const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_KEY) });
  return { subscription, previous: had && had.endpoint !== subscription.endpoint ? had.endpoint : null };
}

/**
 * Subscribes this browser (the person has just allowed notifications) and tells the server what to watch: what the
 * server said of it, or null where push is not part of this build. A browser the server had no room for asks again with
 * its next change or visit; until then the alerts row says so (`components/pwa/DeviceRows.tsx`).
 */
export async function pushOn(watch: Watch): Promise<PushState | null> {
  if (!canPush()) return null;
  let state: PushState = 'off';
  const made = (async () => {
    try {
      const reg = await registration();
      if (!reg) return;
      state = await tell(await ownSubscription(reg), watch);
    } catch {
      // The server not set up or not reached: the open tab keeps saying everything.
    }
  })();
  subscribing = made;
  await made;
  if (subscribing === made) subscribing = null;
  return state;
}

/** What the server watches, again — the alerts or the account changed. Only a browser already subscribed. */
export async function pushSync(watch: Watch & Readonly<{ on: boolean }>): Promise<PushState | null> {
  if (!canPush() || !watch.on) return null;
  await subscribing;
  try {
    const reg = await registration();
    const had = await reg?.pushManager.getSubscription();
    // One made with another key is made again with this one: notifications are allowed already, nothing is asked.
    if (reg && had) return await tell(sameKey(had) ? { subscription: had, previous: null } : await ownSubscription(reg), watch);
  } catch {
    // Told again with the next change.
  }
  return 'off';
}

/** Notifications off: the server forgets this browser, the browser drops the subscription. */
export async function pushOff(): Promise<void> {
  if (!canPush()) return;
  // Off right after on: the subscription being made is dropped too, not left with the server.
  await subscribing;
  try {
    const subscription = await (await registration())?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => undefined);
    await subscription.unsubscribe();
  } catch {
    // Nothing to drop.
  }
}
