/**
 * The Telegram mission: «you are in RXN's channel», as the channel itself says it. The person logs in with
 * Telegram (`oauth.telegram.org`, the login Telegram gives a bot's site): Telegram sends the page back with the account's
 * id and a hash signed with RXN's bot token, the server checks the hash (`loginOf`) and asks the channel about that id
 * (`getChatMember`). The bot must be an admin of the channel to be told — while it is not, the mission is hidden
 * (`botIsAdmin`). Nothing is posted, no message is sent, and no reward depends on liking, forwarding or inviting.
 *
 * Telegram's API (`api.telegram.org`) is asked by the server only, with the bot's token; the token never leaves it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** A login is taken this long after Telegram signed it. */
export const LOGIN_TTL_S = 24 * 3_600;

export type TelegramLogin = Readonly<{ id: string; authDate: number }>;

/**
 * Telegram's login, checked: every field but `hash`, as `key=value` lines sorted by key, signed with HMAC-SHA-256 under
 * the SHA-256 of the bot's token. Null when it is not Telegram's, or too old.
 */
export function loginOf(raw: unknown, token: string, nowS: number): TelegramLogin | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const hash = typeof r.hash === 'string' && /^[0-9a-f]{64}$/.test(r.hash) ? r.hash : null;
  const id = typeof r.id === 'number' || typeof r.id === 'string' ? String(r.id) : '';
  const authDate = Number(r.auth_date);
  if (!hash || !/^\d{1,15}$/.test(id) || !Number.isSafeInteger(authDate)) return null;
  if (nowS - authDate > LOGIN_TTL_S || authDate - nowS > 300) return null;
  const lines = Object.keys(r)
    .filter((k) => k !== 'hash' && r[k] !== undefined && r[k] !== null && /^[a-z_]{1,32}$/.test(k))
    .sort()
    .map((k) => `${k}=${String(r[k])}`);
  const secret = createHash('sha256').update(token).digest();
  const want = createHmac('sha256', secret).update(lines.join('\n')).digest();
  const got = Buffer.from(hash, 'hex');
  return got.length === want.length && timingSafeEqual(got, want) ? { id, authDate } : null;
}

/** One ask of the bot's API: the `result`, or throws. */
export type BotCall = (method: string, params: Readonly<Record<string, string>>) => Promise<unknown>;

export function botCallOf(token: string, fetchImpl: typeof fetch = fetch, timeoutMs = 6_000): BotCall {
  return async (method, params) => {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as { ok?: unknown; result?: unknown } | null;
    if (!body || body.ok !== true) throw new Error(`telegram: ${method} refused`);
    return body.result;
  };
}

/** A member's status in the channel: `{ status, is_member }` as Telegram answers it. */
export async function memberOf(call: BotCall, channel: string, id: string): Promise<Readonly<{ status: unknown; isMember: unknown }>> {
  const r = (await call('getChatMember', { chat_id: channel, user_id: id })) as { status?: unknown; is_member?: unknown } | null;
  return { status: r?.status ?? null, isMember: r?.is_member ?? null };
}

let admin: { at: number; value: boolean } | null = null;
const ADMIN_KEPT_MS = 10 * 60_000;

/** Whether the bot is an admin of the channel — asked at most every ten minutes; false when Telegram does not answer. */
export async function botIsAdmin(call: BotCall, channel: string, botId: string, now: number): Promise<boolean> {
  if (admin && now - admin.at < ADMIN_KEPT_MS) return admin.value;
  let value = false;
  try {
    const m = await memberOf(call, channel, botId);
    value = m.status === 'administrator' || m.status === 'creator';
  } catch {
    value = false;
  }
  admin = { at: now, value };
  return value;
}

/** Forgets what the bot was told: for the tests. */
export const forgetAdmin = (): void => {
  admin = null;
};
