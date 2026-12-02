/**
 * «Connect Telegram» with the wallet's signature — the page's side: the bot writes EIP-4361 words for rxn.gg
 * with its own nonce (`/api/telegram/connect`, `{ step: 'prepare' }`), the wallet signs them, the page sends the nonce and
 * the signature back and gets the bot's `t.me` link with a one-time code. The address's owner takes it back the same way
 * (`kind: 'unlink'`, then `step: 'revoke'`): every chat linked with a signature keeps alerts and can no longer pause bots.
 * The wallet signs words only — no transaction, no approval, no gas. Without a wallet in the browser, the plain link
 * (alerts only), with the device's zone for the quiet hours.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { zoneQuery } from './zone.ts';

/** Where rxn.gg answers for the bot (`app/api/telegram/connect/route.ts`): the same site, so the page's policy allows it. */
export const CONNECT_PATH = '/api/telegram/connect';

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

/** Why a link did not come: the keys of `errors` in the `monitor` dictionary. */
export type LinkError = 'declined' | 'silent' | 'noAnswer' | 'busy' | 'stale' | 'signature' | 'off';

/** `key` — the settings key a binding from the notifications screen gets with its link; none otherwise. */
export type Linked = Readonly<{ ok: true; url: string; address: string; key?: string } | { ok: false; why: LinkError }>;

/** A settings key as the bot hands it out. */
const KEY = /^[A-Za-z0-9_-]{32}$/;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The plain link: a one-time code for a public address, alerts only; `tz` — the device's zone. */
export function plainConnectPath(address: string, zone: string | null): string | null {
  if (!ADDRESS.test(address)) return null;
  return `${CONNECT_PATH}?address=${address.toLowerCase()}${zoneQuery(zone)}`;
}

async function post(fetchImpl: typeof fetch, body: unknown): Promise<Readonly<{ status: number; value: Record<string, unknown> }>> {
  const response = await fetchImpl(CONNECT_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { status: response.status, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

/** The bot's refusal, as the page says it. */
function refusal(status: number, reason: unknown): LinkError {
  if (status === 404) return 'off';
  if (status === 429 || reason === 'busy') return 'busy';
  if (reason === 'signature') return 'signature';
  if (reason === 'stale') return 'stale';
  return 'noAnswer';
}

export type Revoked = Readonly<{ ok: true; revoked: number } | { ok: false; why: LinkError }>;

/** The bot's words for `address` (`kind`), signed by its wallet: the nonce and the signature, or why there are none. */
async function signed(provider: Signer, address: string, kind: 'link' | 'unlink', fetchImpl: typeof fetch): Promise<Readonly<{ ok: true; address: string; nonce: string; signature: string }> | Readonly<{ ok: false; why: LinkError }>> {
  let ask: Record<string, unknown>;
  try {
    const prepared = await post(fetchImpl, { step: 'prepare', kind, address });
    if (prepared.status !== 200 || typeof prepared.value.message !== 'string' || typeof prepared.value.nonce !== 'string') return { ok: false, why: refusal(prepared.status, prepared.value.reason) };
    ask = prepared.value;
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
  let signature: unknown;
  try {
    signature = await provider.request({ method: 'personal_sign', params: [hexOf(ask.message as string), address] });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, why: code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'silent' };
  }
  if (typeof signature !== 'string') return { ok: false, why: 'silent' };
  return { ok: true, address: String(ask.address), nonce: ask.nonce as string, signature };
}

/** The bot's answer with a link: the `t.me` link, and the settings key when it gave one. */
function linkOf(sent: Readonly<{ status: number; value: Record<string, unknown> }>, address: string): Linked {
  if (sent.status === 200 && sent.value.ok === true && typeof sent.value.url === 'string' && sent.value.url.startsWith('https://t.me/')) {
    const key = typeof sent.value.key === 'string' && KEY.test(sent.value.key) ? sent.value.key : undefined;
    return { ok: true, url: sent.value.url, address, ...(key ? { key } : {}) };
  }
  return { ok: false, why: refusal(sent.status, sent.value.reason) };
}

/**
 * The bot's words, signed by the wallet of `address`, sent: the bot's link, or why there is none. `kinds` — what the chat
 * will get, chosen on the notifications screen: the bot answers with a settings key too.
 */
export async function linkTelegram(provider: Signer, address: string, zone: string | null, fetchImpl: typeof fetch = fetch, kinds?: readonly string[]): Promise<Linked> {
  const s = await signed(provider, address, 'link', fetchImpl);
  if (!s.ok) return s;
  try {
    return linkOf(await post(fetchImpl, { address: s.address, nonce: s.nonce, signature: s.signature, zone, ...(kinds ? { kinds } : {}) }), s.address);
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
}

/** The notifications screen without a wallet in the browser: the plain link — alerts only — with the kinds and a settings key. */
export async function plainTelegram(address: string, zone: string | null, kinds: readonly string[], fetchImpl: typeof fetch = fetch): Promise<Linked> {
  if (!ADDRESS.test(address)) return { ok: false, why: 'noAnswer' };
  try {
    return linkOf(await post(fetchImpl, { step: 'plain', address: address.toLowerCase(), zone, kinds }), address.toLowerCase());
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
}

/**
 * How the key's chat stands: bound, waiting for Start, or neither — with what it gets, and whether this key may
 * change that (`manage`: a link the wallet signed; a plain link's key only reads); or why the bot did not say.
 */
export type TelegramState =
  | Readonly<{ ok: true; linked: boolean; waiting: boolean; manage: boolean; kinds: readonly string[] }>
  | Readonly<{ ok: false; why: 'key' | 'off' | 'busy' | 'noAnswer' }>;

/** A price alert of the bell, as the bot takes it. */
export type BellAlert = Readonly<{ id: string; coin: string; op: 'above' | 'below'; level: number }>;

/** What the notifications screen asks with its key: a look, the kinds the chat gets, the bell's alerts set and taken back. */
export async function telegramSettings(
  change: Readonly<{ key: string; kinds?: readonly string[]; add?: readonly BellAlert[]; remove?: readonly string[] }>,
  fetchImpl: typeof fetch = fetch,
): Promise<TelegramState> {
  try {
    const sent = await post(fetchImpl, { step: 'settings', ...change });
    const v = sent.value;
    if (sent.status === 200 && v.ok === true && typeof v.linked === 'boolean') {
      return { ok: true, linked: v.linked, waiting: v.waiting === true, manage: v.manage === true, kinds: Array.isArray(v.kinds) ? v.kinds.filter((k): k is string => typeof k === 'string') : [] };
    }
    if (sent.status === 429) return { ok: false, why: 'busy' };
    if (v.reason === 'key') return { ok: false, why: 'key' };
    if (sent.status === 404) return { ok: false, why: 'off' };
    return { ok: false, why: 'noAnswer' };
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
}

/**
 * «Disconnect Telegram»: with a key the wallet signed, the chat stops, as /stop does (`unlinked: true`). A plain
 * key — or one whose signature was revoked — never stops the chat: the bot lets go of the key alone (`unlinked: false`),
 * and only /stop in the chat disconnects it. A key still waiting for Start is let go the same way.
 */
export type Unlinked = Readonly<{ ok: true; unlinked: boolean }> | Readonly<{ ok: false; why: 'key' | 'off' | 'busy' | 'noAnswer' }>;

export async function unlinkTelegram(key: string, fetchImpl: typeof fetch = fetch): Promise<Unlinked> {
  try {
    const sent = await post(fetchImpl, { step: 'unlink', key });
    const v = sent.value;
    if (sent.status === 200 && v.ok === true) return { ok: true, unlinked: v.unlinked === true };
    if (sent.status === 429) return { ok: false, why: 'busy' };
    if (v.reason === 'key') return { ok: false, why: 'key' };
    if (sent.status === 404) return { ok: false, why: 'off' };
    return { ok: false, why: 'noAnswer' };
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
}

/**
 * While a link waits for Start, the screen looks how it stands — soon at first, then less and less often: the bot lets an
 * internet address look 120 times in ten minutes, and a phone network puts many people behind one. `n` — the looks so
 * far; a busy answer doubles the wait. Coming back to the page (from Telegram) looks at once (`NotifyScreen`).
 */
export const LOOK_FIRST_MS = 5_000;
export const LOOK_MOST_MS = 60_000;
export function lookAfter(n: number, busy = false): number {
  const ms = Math.min(LOOK_MOST_MS, LOOK_FIRST_MS * 1.5 ** Math.max(0, n));
  return busy ? Math.min(2 * LOOK_MOST_MS, ms * 2) : ms;
}

/**
 * Whether this deployment links Telegram from the notifications screen: the Monitor live and the bot reading the screen's
 * switch — a look with no key the bot knows answers «key», and anything else (off, no bot, no answer) means no.
 */
export async function telegramOpen(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const state = await telegramSettings({ key: '' }, fetchImpl);
  return !state.ok && state.why === 'key';
}

/** The revoke's words, signed by the wallet of `address`, sent: how many chats lost their signature, or why none did. */
export async function revokeTelegram(provider: Signer, address: string, fetchImpl: typeof fetch = fetch): Promise<Revoked> {
  const s = await signed(provider, address, 'unlink', fetchImpl);
  if (!s.ok) return s;
  try {
    const sent = await post(fetchImpl, { step: 'revoke', address: s.address, nonce: s.nonce, signature: s.signature });
    if (sent.status === 200 && sent.value.ok === true && typeof sent.value.revoked === 'number') return { ok: true, revoked: sent.value.revoked };
    return { ok: false, why: refusal(sent.status, sent.value.reason) };
  } catch {
    return { ok: false, why: 'noAnswer' };
  }
}
