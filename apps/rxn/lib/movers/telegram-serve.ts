/**
 * Server handler for `GET` / `POST /api/movers/telegram-alert`:
 * Bridges Screener Alerts and Personal Rule Reminders directly into the trader's
 * linked `@rxn_gg_bot` Telegram chat with an inline "Open in RXN" deep-link button.
 *
 * Authentication (zero spoofing):
 * - Accepts EITHER `X-Desk-Key` (validated against `DeskCloudStore.owner`) OR `X-Telegram-Key` (validated against `botStore.getKey`);
 * - Resolves the verified wallet address, looks up its bound Telegram chat(s), enforces per-account rate limiting
 *   (12 alerts / 10 min) and per-event dedup (3 min), respects quiet hours for non-urgent screener alerts, and sends HTML + inline URL button.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { QuietHours } from '../../engine/alerts.ts';
import { quietFor, silentNow } from '../../engine/alerts-monitor.ts';
import { formatTelegramBridgeMessage, parseTelegramBridgeEvent } from '../../engine/telegram-bridge.ts';
import { deskHashOf } from '../workspace/cloud-serve.ts';
import type { DeskCloudStore } from '../workspace/cloud-store.ts';
import { DESK_DEVICE_KEY } from '../workspace/cloud-wire.ts';

export const TG_BRIDGE_LIMITS = {
  perAccountTenMin: 12,
  windowMs: 10 * 60_000,
  dedupWindowMs: 3 * 60_000,
  bodyMost: 4_096,
} as const;

const TG_KEY_RE = /^[A-Za-z0-9_-]{32}$/;

export type BridgeChatRecord = Readonly<{
  chatId: number;
  address: string;
  zone?: string | null;
  quiet?: QuietHours | null;
}>;

export type BridgeKeyRecord = Readonly<{
  address: string;
  chatId: number | null;
}>;

export type BridgeBotStore = Readonly<{
  getKey(hash: string, now: number): Promise<BridgeKeyRecord | null>;
  getChat(chatId: number): Promise<BridgeChatRecord | null>;
  chats(): Promise<readonly BridgeChatRecord[]>;
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}>;

export type BridgeTelegramSender = Readonly<{
  send(message: Readonly<{
    chatId: number;
    text: string;
    buttons: readonly (readonly Readonly<{ text: string; url: string }>[])[];
    silent?: boolean;
  }>): Promise<Readonly<{ kind: string }>>;
}>;

export type TelegramBridgeDeps = Readonly<{
  on: boolean;
  deskStore: DeskCloudStore | null;
  botStore: BridgeBotStore | null;
  telegram: BridgeTelegramSender | null;
  baseUrl: string;
  now: number;
}>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });

async function resolveVerifiedAccount(
  deps: TelegramBridgeDeps,
  request: Request,
): Promise<{ account: string; directChatId: number | null } | null> {
  const deskKey = request.headers.get('x-desk-key')?.trim() ?? '';
  if (deskKey && DESK_DEVICE_KEY.test(deskKey) && deps.deskStore) {
    const account = await deps.deskStore.owner(deskHashOf(deskKey));
    if (account) return { account: account.toLowerCase(), directChatId: null };
  }
  const tgKey = request.headers.get('x-telegram-key')?.trim() ?? '';
  if (tgKey && TG_KEY_RE.test(tgKey) && deps.botStore) {
    const rec = await deps.botStore.getKey(deskHashOf(tgKey), deps.now);
    if (rec && rec.chatId !== null) {
      return { account: rec.address.toLowerCase(), directChatId: rec.chatId };
    }
  }
  return null;
}

async function resolveTargetChats(botStore: BridgeBotStore, account: string, directChatId: number | null): Promise<readonly BridgeChatRecord[]> {
  if (directChatId !== null) {
    const chat = await botStore.getChat(directChatId);
    if (chat && chat.address.toLowerCase() === account) return [chat];
  }
  const all = await botStore.chats();
  return all.filter((c) => c.address.toLowerCase() === account);
}

export async function telegramAlertGetRoute(deps: TelegramBridgeDeps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { ok: false, reason: 'off' });
  if (!deps.botStore || !deps.telegram) return json(503, { ok: false, reason: 'store' });
  const verified = await resolveVerifiedAccount(deps, request);
  if (!verified) return json(401, { ok: false, reason: 'key' });
  const chats = await resolveTargetChats(deps.botStore, verified.account, verified.directChatId);
  return json(200, { ok: true, linked: chats.length > 0, chats: chats.length });
}

export async function telegramAlertPostRoute(deps: TelegramBridgeDeps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { ok: false, reason: 'off' });
  if (!deps.botStore || !deps.telegram) return json(503, { ok: false, reason: 'store' });
  const verified = await resolveVerifiedAccount(deps, request);
  if (!verified) return json(401, { ok: false, reason: 'key' });

  const rawText = await request.text().catch(() => '');
  if (!rawText || rawText.length > TG_BRIDGE_LIMITS.bodyMost) return json(400, { ok: false, reason: 'bad' });
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return json(400, { ok: false, reason: 'bad' });
  }
  const event = parseTelegramBridgeEvent(parsed);
  if (!event) return json(400, { ok: false, reason: 'bad' });

  const chats = await resolveTargetChats(deps.botStore, verified.account, verified.directChatId);
  if (chats.length === 0) return json(200, { ok: false, reason: 'unlinked', sent: 0 });

  const formatted = formatTelegramBridgeMessage(event, deps.baseUrl);
  const dedupOk = await deps.botStore.hit(
    `tgbridge:dedup:${verified.account}:${formatted.dedupKey}`,
    1,
    TG_BRIDGE_LIMITS.dedupWindowMs,
    deps.now,
  );
  if (!dedupOk) return json(200, { ok: false, reason: 'dedup', sent: 0 });

  const rateOk = await deps.botStore.hit(
    `tgbridge:rate:${verified.account}`,
    TG_BRIDGE_LIMITS.perAccountTenMin,
    TG_BRIDGE_LIMITS.windowMs,
    deps.now,
  );
  if (!rateOk) return json(429, { ok: false, reason: 'rate', sent: 0 });

  let sent = 0;
  for (const chat of chats.slice(0, 4)) {
    const quiet = chat.quiet === undefined ? quietFor(chat.zone ?? null) : chat.quiet;
    const silent = silentNow(formatted.urgent ? 'guard' : 'price', quiet, deps.now);
    const res = await deps.telegram.send({
      chatId: chat.chatId,
      text: formatted.text,
      buttons: [[{ text: formatted.buttonLabel, url: formatted.buttonUrl }]],
      ...(silent ? { silent: true } : {}),
    });
    if (res.kind === 'sent') sent += 1;
  }

  return json(200, { ok: sent > 0, sent });
}
