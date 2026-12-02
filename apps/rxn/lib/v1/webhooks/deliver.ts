/**
 * One delivery of a webhook: a signed POST to the subscriber's address over HTTPS, within five seconds. The
 * connection looks the name up itself and goes only to an address on the public internet (`target.ts`,
 * `publicAddress`) — a name that resolves inside a private network, or to a cloud's metadata, is refused at the moment
 * of connecting, not just when the subscription was made. No redirect is followed; the answer's body is not read past a
 * few bytes, and the whole try ends at five seconds. A 2xx is a delivery; anything else is a failure for `run.ts` to
 * try again, said only by its class.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { publicAddress } from './target.ts';

/**
 * What became of one try: a 2xx is a delivery. `error` is only the class of a failure — never the connection's own words,
 * which may carry addresses and names of the subscriber's network. `body` — the first bytes of the answer, for the
 * address's verification (`run.ts`).
 */
export type Delivered = Readonly<{ ok: boolean; status: number | null; error?: DeliveryError; body?: string }>;
export type DeliveryError = 'timeout' | 'refused' | 'not-public' | 'dns' | 'tls' | 'reset' | 'http' | 'failed';
export type Deliver = (url: string, body: string, headers: Readonly<Record<string, string>>) => Promise<Delivered>;

/** One try, from the first byte out to the last byte in: past it, the try has failed. */
export const DELIVERY_TIMEOUT_MS = 5_000;
/** The answer's bytes kept, at most. */
const ANSWER_BYTES = 4_096;

/** A connection's failure as its class. */
export function errorClassOf(error: NodeJS.ErrnoException | undefined): DeliveryError {
  const code = error?.code ?? '';
  if (code === 'ENOTPUBLIC') return 'not-public';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT' || /time/i.test(error?.message ?? '')) return 'timeout';
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return 'refused';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ENODATA') return 'dns';
  if (code === 'ECONNRESET' || code === 'EPIPE') return 'reset';
  if (/^ERR_TLS|CERT|SSL|DEPTH_ZERO|UNABLE_TO_VERIFY/i.test(code)) return 'tls';
  return 'failed';
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** `dns.lookup` that answers only with public addresses — the connection's own lookup. */
export function publicLookup(hostname: string, options: LookupOptions, callback: LookupCallback): void {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    const allowed = (addresses as LookupAddress[]).filter((a) => publicAddress(a.address));
    if (allowed.length === 0) return callback(Object.assign(new Error(`${hostname} does not resolve to a public address`), { code: 'ENOTPUBLIC' }), []);
    if (options.all) return callback(null, allowed);
    callback(null, allowed[0]!.address, allowed[0]!.family);
  });
}

/**
 * A delivery as RXN sends it. Its parts may be given for a test on this machine — a lookup that lets a local address
 * through, the test's own certificate, a shorter deadline; production uses `deliverHttps`, with none of them changed.
 */
export function makeDeliver(options: Readonly<{ lookup?: typeof publicLookup; ca?: string; timeoutMs?: number; allowIp?: (ip: string) => boolean }> = {}): Deliver {
  const lookup = options.lookup ?? publicLookup;
  const timeoutMs = options.timeoutMs ?? DELIVERY_TIMEOUT_MS;
  const allowIp = options.allowIp ?? publicAddress;
  return (url, body, headers) => new Promise((resolve) => {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return resolve({ ok: false, status: null, error: 'failed' });
    }
    const host = target.hostname.replace(/^\[|\]$/g, '');
    if (target.protocol !== 'https:' || (isIP(host) && !allowIp(host))) return resolve({ ok: false, status: null, error: 'not-public' });
    let settled = false;
    const done = (result: Delivered) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      resolve(result);
    };
    const req = request(target, { method: 'POST', headers: { ...headers, 'Content-Length': String(Buffer.byteLength(body)) }, lookup: lookup as never, ...(options.ca ? { ca: options.ca } : {}) }, (res) => {
      const status = res.statusCode ?? 0;
      const chunks: Buffer[] = [];
      let read = 0;
      res.on('data', (chunk: Buffer) => {
        if (read < ANSWER_BYTES) chunks.push(chunk.subarray(0, ANSWER_BYTES - read));
        read += chunk.length;
        if (read >= ANSWER_BYTES) res.destroy();
      });
      const finish = () => {
        const ok = status >= 200 && status < 300;
        done({ ok, status, ...(ok ? {} : { error: 'http' as const }), body: Buffer.concat(chunks).toString('utf8') });
      };
      res.on('end', finish);
      res.on('close', finish);
      res.on('error', () => undefined);
    });
    /* The whole try within five seconds — not only silence on the line: a slow drip of bytes is a failure too. */
    const deadline = setTimeout(() => {
      req.destroy();
      done({ ok: false, status: null, error: 'timeout' });
    }, timeoutMs);
    req.on('error', (error: NodeJS.ErrnoException) => done({ ok: false, status: null, error: errorClassOf(error) }));
    req.end(body);
  });
}

export const deliverHttps: Deliver = makeDeliver();
