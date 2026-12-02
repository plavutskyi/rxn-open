/**
 * Signing in to RXN Assistant: the wallet
 * signs words — EIP-4361, never a transaction, an approval or gas — and the server keeps the address in a cookie it
 * signed itself, for seven days. Credits belong to the address that signed; nobody spends another's by naming it.
 *
 * - The server writes the message and a nonce, and sets the nonce in a cookie of its own (`__Host-rxn_ai_n`) — the
 *   signature counts only from the browser that asked for it, within ten minutes.
 * - The session (`__Host-rxn_ai`) is «address.expiry.HMAC»: HttpOnly, Secure, SameSite=Strict — no script reads it, no
 *   other site sends it.
 * - A person is known to the credits' store only by `whoOf` — an HMAC of the address with the server's secret.
 *
 * Server only (node:crypto). Relative imports only: `node --test` imports this module directly.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = '__Host-rxn_ai';
export const NONCE_COOKIE = '__Host-rxn_ai_n';
export const SESSION_MS = 7 * 86_400_000;
export const SIGN_TTL_MS = 10 * 60_000;

export type SignIn = Readonly<{ address: string; host: string; nonce: string; issuedAt: string }>;

/** The words the wallet shows: EIP-4361, line for line (the address in EIP-55, as a wallet wants it). */
export function signInMessage(s: SignIn): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    'Sign in to RXN Assistant with this address. No transaction, no approval, no gas.',
    '',
    `URI: https://${s.host}/trade`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

export function freshSignIn(issuedAt: string, now: number): boolean {
  const at = Date.parse(issuedAt);
  return Number.isFinite(at) && at <= now + 120_000 && now - at <= SIGN_TTL_MS;
}

const mac = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('base64url');

/** The session cookie's value for an address until `until`. */
export function sessionValue(secret: string, address: string, until: number): string {
  const body = `${address.toLowerCase()}.${until}`;
  return `${body}.${mac(secret, `session:${body}`)}`;
}

/** The address a session cookie holds, or null — a forged, broken or old one is no session. */
export function sessionAddress(secret: string, value: string | null | undefined, now: number): string | null {
  if (!value) return null;
  const m = /^(0x[0-9a-f]{40})\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!m) return null;
  const want = Buffer.from(mac(secret, `session:${m[1]}.${m[2]}`));
  const got = Buffer.from(m[3]!);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return Number(m[2]) > now ? m[1]! : null;
}

/** How the credits' store knows an address: an HMAC with the server's secret, never the address itself. */
export function whoOf(secret: string, address: string): string {
  return createHmac('sha256', secret).update(`who:${address.toLowerCase()}`).digest('hex').slice(0, 32);
}

/** An IPv6 address written out whole — eight groups of four — or null when it is not one. */
export function expandIpv6(ip: string): string[] | null {
  const raw = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  if (!raw.includes(':')) return null;
  const [head, tail, ...more] = raw.split('::');
  if (more.length) return null;
  const left = head ? head.split(':') : [];
  const right = tail !== undefined ? (tail ? tail.split(':') : []) : [];
  /* A dotted IPv4 tail takes two groups. */
  const last = (right.length ? right : left).at(-1) ?? '';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(last)) {
    const [a, b, c, d] = last.split('.').map(Number) as [number, number, number, number];
    const groups = [((a << 8) | b).toString(16), ((c << 8) | d).toString(16)];
    if (right.length) right.splice(-1, 1, ...groups);
    else left.splice(-1, 1, ...groups);
  }
  const fill = tail !== undefined ? 8 - left.length - right.length : 0;
  if (fill < 0 || (tail === undefined && left.length !== 8)) return null;
  const all = [...left, ...Array(fill).fill('0'), ...right];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map((g) => g.padStart(4, '0'));
}

/**
 * A caller's network, as a key: an IPv4 address, or the /64 of an IPv6 one (`wide` — the /48, or the IPv4 /24) —
 * HMAC'd, never kept as it is. The address is written out whole first: a /64 taken from its short form would let a
 * caller choose bits of their own key.
 */
export function networkKey(secret: string, ip: string | null, wide = false): string {
  let raw = (ip ?? '').trim();
  /* An IPv4 address written as IPv6 (::ffff:a.b.c.d) is that IPv4 address. */
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(raw);
  if (mapped) raw = mapped[1]!;
  const v6 = expandIpv6(raw);
  const net = v6 ? v6.slice(0, wide ? 3 : 4).join(':') : wide ? raw.split('.').slice(0, 3).join('.') : raw || 'unknown';
  return createHmac('sha256', secret).update(`net${wide ? '-wide' : ''}:${net}`).digest('hex').slice(0, 24);
}

/** One cookie of a request, or null. */
export function cookieOf(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) {
      /* A malformed value is no cookie — never a 500. */
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setCookie(name: string, value: string, maxAgeMs: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}; HttpOnly; Secure; SameSite=Strict`;
}
