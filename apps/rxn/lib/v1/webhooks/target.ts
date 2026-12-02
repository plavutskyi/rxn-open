/**
 * Where a webhook may be sent: an address on the public internet, over HTTPS, and nothing else — never this
 * server's own network, a cloud's metadata address, a private range or a name that only means something inside one.
 * Checked twice: the address as written when the subscription is made (`targetProblem`), and every address its name
 * resolves to when a delivery connects (`publicAddress`, used as the connection's own lookup in `deliver.ts`) — so a name
 * that later points inside cannot be used to reach it.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { isIP } from 'node:net';

export const MAX_TARGET_LENGTH = 512;

/** Names that are never on the public internet. */
const LOCAL_NAMES = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|invalid|test|example|onion|arpa)$/i;
/**
 * Public names that answer with whatever address is written into them (`10.0.0.1.nip.io` → 10.0.0.1): a way to point
 * inside under a public-looking name. The connection's own check would refuse them anyway; they are refused at once.
 */
const ECHO_DNS = /(^|\.)(nip\.io|sslip\.io|xip\.io|nip\.direct|traefik\.me|localtest\.me|lvh\.me|vcap\.me|lacolhost\.com|localhost\.run|1u\.ms|rbndr\.us)$/i;

const v4 = (ip: string): number[] | null => {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
};

/** An IPv4 address on the public internet: none of the ranges IANA keeps for special use. */
function publicV4(ip: string): boolean {
  const n = v4(ip);
  if (!n) return false;
  const [a, b, c] = n as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // shared address space (carrier NAT)
  if (a === 169 && b === 254) return false; // link-local, the clouds' metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

/** An IPv6 address written out to eight groups of 16 bits; null when it is not one. */
function groups(ip: string): number[] | null {
  let text = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail) {
    const n = v4(tail[1]!);
    if (!n) return null;
    text = `${text.slice(0, -tail[1]!.length)}${((n[0]! << 8) | n[1]!).toString(16)}:${((n[2]! << 8) | n[3]!).toString(16)}`;
  }
  const [head = '', rest] = text.split('::');
  const left = head ? head.split(':') : [];
  const right = rest ? rest.split(':') : [];
  if (rest === undefined && left.length !== 8) return null;
  const all = rest === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  if (all.length !== 8 || !all.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map((g) => parseInt(g, 16));
}

/** An IPv6 address on the public internet: global unicast (2000::/3) outside documentation, and a v4 inside one judged as v4. */
function publicV6(ip: string): boolean {
  const g = groups(ip);
  if (!g) return false;
  const v4of = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  // ::ffff:a.b.c.d (mapped) and 64:ff9b::a.b.c.d (NAT64): the v4 inside decides.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return publicV4(v4of(g[6]!, g[7]!));
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return publicV4(v4of(g[6]!, g[7]!));
  if ((g[0]! & 0xe000) !== 0x2000) return false; // not global unicast: ::1, ::, fc00::/7, fe80::/10, ff00::/8 …
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  if (g[0] === 0x2001 && g[1]! < 0x0200) return false; // 2001::/23 — Teredo, benchmarking, ORCHID…
  if (g[0] === 0x2002) return false; // 6to4: a v4 behind it that this check cannot see
  return true;
}

/** Whether a connection may go to `ip`: only an address on the public internet. */
export function publicAddress(ip: string): boolean {
  const kind = isIP(ip.replace(/^\[|\]$/g, ''));
  if (kind === 4) return publicV4(ip);
  if (kind === 6) return publicV6(ip);
  return false;
}

/** Why `text` cannot be a webhook's address — or null when it can (its name is checked again when a delivery connects). */
export function targetProblem(text: unknown): string | null {
  if (typeof text !== 'string' || text.length === 0) return 'url is required';
  if (text.length > MAX_TARGET_LENGTH) return `url is longer than ${MAX_TARGET_LENGTH} characters`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return 'url is not an address';
  }
  if (url.protocol !== 'https:') return 'url must be https';
  if (url.username || url.password) return 'url must not carry a user or a password';
  if (url.port && url.port !== '443') return 'url must use the standard HTTPS port (443)';
  if (url.hash) return 'url must not carry a fragment';
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return publicAddress(host) ? null : 'url must point to the public internet';
  if (host.endsWith('.')) return 'url must name its host without a trailing dot';
  if (!host.includes('.') || LOCAL_NAMES.test(host) || ECHO_DNS.test(host) || !/^[a-z0-9.-]+$/i.test(host)) return 'url must name a public host';
  return null;
}
