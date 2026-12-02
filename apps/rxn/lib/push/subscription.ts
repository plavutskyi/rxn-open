/**
 * A browser's push subscription as RXN's server takes it: checked before it is kept, so a stored endpoint is
 * always a real push service — the server never posts to an address a request named — and its keys are what RFC 8291
 * needs: the browser's a point of P-256, its secret 16 bytes. Server only. Relative imports only: `node --test` imports
 * this module directly.
 */

import { ECDH } from 'node:crypto';
import { zoneOf } from '../../engine/alerts-monitor.ts';
import { kindsOf, type RouteKind } from '../../engine/alerts-routes.ts';
import { sanitizePriceAlerts, type PriceAlert } from '../pwa/notes.ts';
import { pushLangOf, type PushLang } from './words.ts';

export type PushSubscriptionData = Readonly<{ endpoint: string; keys: Readonly<{ p256dh: string; auth: string }> }>;

/**
 * What one browser asks the server to watch: its subscription, the account and the price alerts — and the device's zone,
 * for the Monitor's quiet hours, and the page's language, for the words. `previous` — the subscription it
 * renewed (the worker's `pushsubscriptionchange`).
 */
export type PushWatch = Readonly<{
  subscription: PushSubscriptionData;
  address: string | null;
  prices: readonly PriceAlert[];
  zone: string | null;
  lang?: PushLang | null;
  previous: string | null;
  /** The kinds this browser takes by push, chosen on the notifications screen; null — not said: every kind. */
  kinds?: readonly RouteKind[] | null;
}>;

/**
 * The push services of the browsers people use: Chrome, Edge on Android, Brave, Opera and Samsung Internet (Google's),
 * Firefox (Mozilla's), Safari on the Mac, iPhone and iPad (Apple's), Edge on Windows (Microsoft's).
 */
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
/**
 * Microsoft's push service (WNS) answers from one host a region — `wns2-par02p`, `wns2-bl2p`, `db5p`, `hk2` — directly
 * under `notify.windows.com`: a region's letters and number, never a name of anyone's choosing and never a deeper name.
 */
const WNS_HOST = /^(?:wns2-)?[a-z]{2,4}\d{1,2}p?\.notify\.windows\.com$/;

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1_024) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port !== '' && url.port !== '443')) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || WNS_HOST.test(host);
}

/** Base64url of exactly `size` bytes. */
function keyOf(value: unknown, size: number): string | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === size ? value.replace(/=+$/, '') : null;
}

/**
 * Whether a browser's key is a point of P-256, written uncompressed (65 bytes, 0x04 first) — the key a message is
 * encrypted for (RFC 8291 §3.1). 65 such bytes that are no point of the curve can never have a message encrypted for
 * them: a browser never makes one, and the server never keeps one.
 */
export function isPushKey(bytes: Uint8Array): boolean {
  if (bytes.length !== 65 || bytes[0] !== 4) return false;
  try {
    ECDH.convertKey(Buffer.from(bytes), 'prime256v1');
    return true;
  } catch {
    return false;
  }
}

/** Whether a message can be encrypted for these keys: the browser's a point of P-256, its secret 16 bytes. */
export const sealable = (keys: Readonly<{ p256dh: string; auth: string }>): boolean => isPushKey(Buffer.from(keys.p256dh, 'base64url')) && Buffer.from(keys.auth, 'base64url').length === 16;

/** A subscription as `PushSubscription.toJSON()` writes it, checked; anything else is null. */
export function subscriptionOf(raw: unknown): PushSubscriptionData | null {
  if (!raw || typeof raw !== 'object') return null;
  const { endpoint, keys } = raw as Record<string, unknown>;
  if (!isPushEndpoint(endpoint) || !keys || typeof keys !== 'object') return null;
  const p256dh = keyOf((keys as Record<string, unknown>).p256dh, 65);
  const auth = keyOf((keys as Record<string, unknown>).auth, 16);
  if (!p256dh || !auth || !isPushKey(Buffer.from(p256dh, 'base64url'))) return null;
  return { endpoint, keys: { p256dh, auth } };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The body of `POST /api/push`, checked: a subscription, and what to watch. */
export function watchOf(raw: unknown): PushWatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const subscription = subscriptionOf(body.subscription);
  if (!subscription) return null;
  const address = typeof body.address === 'string' && ADDRESS.test(body.address) ? body.address.toLowerCase() : null;
  const previous = isPushEndpoint(body.previous) ? body.previous : null;
  return { subscription, address, prices: sanitizePriceAlerts(body.prices), zone: zoneOf(body.zone), lang: pushLangOf(body.lang), previous, kinds: kindsOf(body.kinds) };
}
