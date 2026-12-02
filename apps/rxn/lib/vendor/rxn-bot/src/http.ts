/**
 * The bot over HTTP — one handler of the web's own `Request` and `Response`, so it runs on Node (`server.mjs`), a
 * serverless function or a worker alike, apart from rxn.gg:
 *
 *   GET  /connect?address=0x…   «Connect Telegram» on rxn.gg: a one-time code, then Telegram (302 to t.me/<bot>?start=…);
 *                               `&tz=Europe/Kyiv` — the device's zone, for the Monitor's quiet hours
 *   POST /connect               the same with the wallet's signature (the Monitor, `signed.ts`), JSON in and out:
 *                                 `{ step: 'prepare', kind, address }` → the EIP-4361 words, kept under their nonce;
 *                                 `{ address, nonce, signature, zone }` → `{ url }`;
 *                                 `{ step: 'revoke', address, nonce, signature }` → `{ revoked }` (the owner of the address takes it back);
 *                               rxn.gg's notifications screen (`config.notify`): `kinds` beside a signed link
 *                                 (its key may change what the chat gets), or `{ step: 'plain', address, zone, kinds }`
 *                                 without a wallet → `{ url, key }` (that key only reads);
 *                                 `{ step: 'settings', key, kinds?, add?, remove? }` → `{ linked, waiting, manage, kinds }`;
 *                                 `{ step: 'unlink', key }` → `{ unlinked }` (the chat stops, as with /stop)
 *   POST /telegram              Telegram's webhook — only with the secret set in `setWebhook` (`secret_token`)
 *   POST /tick  (or GET)        one tick — only with `Authorization: Bearer <tick secret>` (a cron's call)
 *   GET  /health
 *
 * Without its secret a route is closed (503), never open. Telegram always gets 200 once it is who it says: an error of
 * ours must not make it send the same update again and again.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { kindsOf } from '../../../../engine/alerts-routes.ts';
import type { Bot } from './bot.ts';
import type { TelegramUpdate } from './telegram.ts';

export type HttpSecrets = Readonly<{
  /** The `secret_token` given to Telegram's `setWebhook`; Telegram sends it back in a header with every update. */
  webhook: string | null;
  /** What a cron sends as `Authorization: Bearer …` to run a tick. */
  tick: string | null;
}>;

/** Updates are small; anything bigger is not Telegram. */
const MAX_BODY = 64 * 1024;
/** A signed binding is a few fields; the screen's settings bring a few price alerts too. */
const SIGNED_BODY = 4 * 1024;

/** Two secrets compared in constant time. */
export function sameSecret(given: string | null, expected: string | null): boolean {
  if (!given || !expected) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

const text = (status: number, body: string): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

/**
 * Who asked, for the limit on codes, when the host does not say (`createHandler`'s `client`): the platform's own header
 * in front of a function — `x-real-ip`, or the first `x-forwarded-for` — which a function host writes itself. A process
 * behind the operator's own proxy passes the address it trusts instead (`server.mjs`).
 */
export function clientOf(request: Request): string {
  return request.headers.get('x-real-ip')?.trim() || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** The handler; `client` — who asked, as the host knows it (a process passes the address its proxy vouches for). */
export function createHandler(bot: Bot, secrets: HttpSecrets, log: (event: string, detail?: Readonly<Record<string, unknown>>) => void = () => {}): (request: Request, client?: string) => Promise<Response> {
  return async (request, client) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/health' && request.method === 'GET') return text(200, 'ok');

    if (path === '/connect' && request.method === 'GET') {
      const result = await bot.connect(url.searchParams.get('address') ?? '', client?.trim() || clientOf(request), url.searchParams.get('tz'));
      if (result.ok) return new Response(null, { status: 302, headers: { location: result.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
      if (result.reason === 'address') return text(400, 'Not a Hyperliquid address.');
      if (result.reason === 'busy') return text(429, 'Too many tries. Try again in a few minutes.');
      return text(503, 'The bot is not named yet.');
    }

    // The signed binding: the page sends what the wallet signed and opens Telegram at the address it gets back.
    if (path === '/connect' && request.method === 'POST') {
      const length = Number(request.headers.get('content-length') ?? '0');
      if (length > SIGNED_BODY) return text(413, 'too big');
      let body: Record<string, unknown> | null = null;
      try {
        const raw = await request.text();
        const parsed: unknown = raw.length <= SIGNED_BODY ? JSON.parse(raw) : null;
        body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
      } catch {
        body = null;
      }
      if (!body) return json(400, { ok: false, reason: 'body' });
      const str = (value: unknown): string => (typeof value === 'string' ? value : '');
      const who = client?.trim() || clientOf(request);
      const refused = (reason: string) => json(reason === 'busy' ? 429 : reason === 'unnamed' || reason === 'unchecked' ? 503 : reason === 'signature' ? 401 : 400, { ok: false, reason });
      if (body.step === 'prepare') {
        if (body.kind !== undefined && body.kind !== 'link' && body.kind !== 'unlink') return json(400, { ok: false, reason: 'body' });
        const prepared = await bot.prepareSigned(str(body.address), body.kind === 'unlink' ? 'unlink' : 'link', who);
        return prepared.ok ? json(200, prepared.ask) : refused(prepared.reason);
      }
      const kinds = Array.isArray(body.kinds) ? body.kinds.filter((k): k is string => typeof k === 'string').slice(0, 16) : null;
      if (body.step === 'settings') {
        const answer = await bot.settings({ key: str(body.key), kinds: kinds ? kindsOf(kinds) : null, add: Array.isArray(body.add) ? body.add : [], remove: Array.isArray(body.remove) ? body.remove.filter((id): id is string => typeof id === 'string') : [] }, who);
        if (answer.ok) return json(200, answer);
        // A key the bot does not know is an answer, not a missing page: the screen's look leaves the console clean.
        return json(answer.reason === 'busy' ? 429 : answer.reason === 'off' ? 404 : 200, { ok: false, reason: answer.reason });
      }
      if (body.step === 'unlink') {
        const answer = await bot.unlink({ key: str(body.key) }, who);
        if (answer.ok) return json(200, answer);
        return json(answer.reason === 'busy' ? 429 : answer.reason === 'off' ? 404 : 200, { ok: false, reason: answer.reason });
      }
      if (body.step === 'plain') {
        const plain = await bot.connect(str(body.address), who, typeof body.zone === 'string' ? body.zone : null, kinds ? kindsOf(kinds) : null);
        return plain.ok ? json(200, { ok: true, url: plain.url, ...(plain.key ? { key: plain.key } : {}) }) : refused(plain.reason);
      }
      const signed = { address: str(body.address), nonce: str(body.nonce), signature: str(body.signature), zone: typeof body.zone === 'string' ? body.zone : null, kinds };
      if (body.step === 'revoke') {
        const revoked = await bot.revokeSigned(signed, who);
        return revoked.ok ? json(200, { ok: true, revoked: revoked.revoked }) : refused(revoked.reason);
      }
      if (body.step !== undefined && body.step !== 'link') return json(400, { ok: false, reason: 'body' });
      const result = await bot.connectSigned(signed, who);
      return result.ok ? json(200, { ok: true, url: result.url, ...(result.key ? { key: result.key } : {}) }) : refused(result.reason);
    }

    if (path === '/telegram' && request.method === 'POST') {
      if (!secrets.webhook) return text(503, 'closed');
      if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'), secrets.webhook)) return text(401, 'no');
      const length = Number(request.headers.get('content-length') ?? '0');
      if (length > MAX_BODY) return text(413, 'too big');
      let update: TelegramUpdate | null = null;
      try {
        const raw = await request.text();
        if (raw.length <= MAX_BODY) update = JSON.parse(raw) as TelegramUpdate;
      } catch {
        update = null;
      }
      if (update && typeof update === 'object') {
        try {
          await bot.handleUpdate(update);
        } catch (error) {
          log('update-failed', { message: error instanceof Error ? error.message : 'unknown' });
        }
      }
      return text(200, 'ok');
    }

    if (path === '/tick' && (request.method === 'POST' || request.method === 'GET')) {
      if (!secrets.tick) return text(503, 'closed');
      const auth = request.headers.get('authorization') ?? '';
      if (!sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secrets.tick)) return text(401, 'no');
      const report = await bot.tick();
      return new Response(JSON.stringify(report), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }

    return text(404, 'not found');
  };
}
