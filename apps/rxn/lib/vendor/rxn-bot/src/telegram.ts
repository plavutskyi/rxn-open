/**
 * The bot's side of Telegram: the updates it takes (a message, a button's callback) and the two calls it makes —
 * `sendMessage` and `answerCallbackQuery`. Buttons are links or callbacks only: no `web_app`, no `login_url` — the bot
 * is a plain bot, outside Telegram's Mini App rules for blockchains (core.telegram.org/bots/blockchain-guidelines).
 *
 * The token is the operator's (BotFather): the server hands it in; nothing here reads it from anywhere.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Button, OutMessage } from './store.ts';

/**
 * The calls the bot makes — every one of them; `getUpdates` only in the local trial (`pollUpdates`), never with a webhook.
 * RXN's chat (`community.ts`) adds its moderation, and only there: take a message down, ban an impostor — a
 * person or a channel it writes as — lift a ban the operator or an admin lifts, pin the rules; RXN's channel (`channel.ts`)
 * one more, `sendPhoto`, on the operator's «To Telegram» alone.
 */
export const TELEGRAM_METHODS = ['sendMessage', 'answerCallbackQuery', 'getUpdates', 'deleteMessage', 'banChatMember', 'unbanChatMember', 'banChatSenderChat', 'unbanChatSenderChat', 'pinChatMessage', 'sendPhoto'] as const;

/** The calls of a chat's moderation: nothing else goes through `act`. */
export const MODERATION_METHODS = ['deleteMessage', 'banChatMember', 'unbanChatMember', 'banChatSenderChat', 'unbanChatSenderChat', 'pinChatMessage'] as const;
export type ModerationMethod = (typeof MODERATION_METHODS)[number];

/** `language_code` — the person's language in Telegram (`uk`, `pt-br`): the Monitor speaks it. */
export type TelegramUser = Readonly<{ id: number; is_bot?: boolean; username?: string; first_name?: string; last_name?: string; language_code?: string }>;
export type TelegramChat = Readonly<{ id: number; type: 'private' | 'group' | 'supergroup' | 'channel'; username?: string; title?: string }>;
/** A link or a mention as Telegram marks it in a message: `url` (the text is the address), `text_link` (the address apart). */
export type TelegramEntity = Readonly<{ type: string; offset: number; length: number; url?: string }>;
export type TelegramMessage = Readonly<{
  message_id: number;
  chat: TelegramChat;
  from?: TelegramUser;
  /**
   * A message written as a chat: the group itself (an anonymous admin), its linked channel, or any channel a member writes
   * as — the last is checked as a member is.
   */
  sender_chat?: TelegramChat;
  /** A post of the linked channel, forwarded into its discussion group by Telegram itself. */
  is_automatic_forward?: boolean;
  text?: string;
  caption?: string;
  entities?: readonly TelegramEntity[];
  caption_entities?: readonly TelegramEntity[];
  reply_to_message?: TelegramMessage;
  /** People (and bots) who joined, as the service message says. */
  new_chat_members?: readonly TelegramUser[];
  date: number;
}>;
export type TelegramCallback = Readonly<{ id: string; from: TelegramUser; message?: TelegramMessage; data?: string }>;
/** `edited_message` — a message changed after it was sent: RXN's chat checks it as a new one. */
export type TelegramUpdate = Readonly<{ update_id: number; message?: TelegramMessage; edited_message?: TelegramMessage; callback_query?: TelegramCallback }>;

/** The updates the bot asks Telegram for — the webhook's and the local trial's alike. */
export const ALLOWED_UPDATES = ['message', 'edited_message', 'callback_query'] as const;

/**
 * How a send went: sent; the chat is gone (the person blocked the bot, or the chat does not exist); Telegram said wait
 * (the whole queue waits); it failed on the way and may go later (a network error, Telegram's own 5xx); or Telegram
 * refused this message for good.
 */
export type SendResult =
  | Readonly<{ kind: 'sent' }>
  | Readonly<{ kind: 'gone' }>
  | Readonly<{ kind: 'retry'; afterMs: number }>
  | Readonly<{ kind: 'later' }>
  | Readonly<{ kind: 'failed' }>;

export interface TelegramApi {
  send(message: OutMessage): Promise<SendResult>;
  answer(callbackId: string, text?: string): Promise<void>;
  /** A moderation call in RXN's chat: true — Telegram did it. Absent on a bot without the chat. */
  act?(method: ModerationMethod, body: Readonly<Record<string, unknown>>): Promise<boolean>;
  /** A message whose id is needed (the rules, to pin them): its id, or null. */
  post?(message: OutMessage): Promise<number | null>;
}

type WireButton = Readonly<{ text: string; url: string }> | Readonly<{ text: string; callback_data: string }>;

/** Buttons as Telegram takes them: a link, or a callback of at most 64 bytes. */
export function keyboardOf(buttons: readonly (readonly Button[])[]): WireButton[][] {
  return buttons
    .map((row) =>
      row.map((button): WireButton => ('url' in button ? { text: button.text, url: button.url } : { text: button.text, callback_data: button.data.slice(0, 64) })),
    )
    .filter((row) => row.length > 0);
}

/** The body of `sendMessage` for a message. */
export function sendBody(message: OutMessage): Record<string, unknown> {
  const keyboard = keyboardOf(message.buttons);
  return {
    chat_id: message.chatId,
    text: message.text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    // The person's quiet hours (the Monitor): the message comes, without a sound.
    ...(message.silent ? { disable_notification: true } : {}),
    // An answer in RXN's chat stands under the question it answers; gone question — it still goes.
    ...(message.replyTo ? { reply_parameters: { message_id: message.replyTo, allow_sending_without_reply: true } } : {}),
    ...(keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  };
}

/** Telegram's answer to a send, as a result: 403 and «chat not found» — gone; 429 — wait as long as it says. */
export function sendResultOf(answer: Readonly<{ ok?: boolean; error_code?: number; description?: string; parameters?: Readonly<{ retry_after?: number }> }>): SendResult {
  if (answer.ok) return { kind: 'sent' };
  if (answer.error_code === 403) return { kind: 'gone' };
  if (answer.error_code === 400 && /chat not found|user is deactivated/i.test(answer.description ?? '')) return { kind: 'gone' };
  if (answer.error_code === 429) return { kind: 'retry', afterMs: Math.min(Math.max(answer.parameters?.retry_after ?? 1, 1), 3_600) * 1_000 };
  if (answer.error_code === undefined || answer.error_code >= 500) return { kind: 'later' };
  return { kind: 'failed' };
}

/** Telegram over HTTP with the operator's token. `base` — Telegram itself unless a test stand says otherwise. */
export function telegramApi(token: string, fetchImpl: typeof fetch = fetch, base = 'https://api.telegram.org'): TelegramApi {
  const call = async (method: (typeof TELEGRAM_METHODS)[number], body: Record<string, unknown>) => {
    const response = await fetchImpl(`${base}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    return (await response.json().catch(() => ({ ok: false, error_code: response.status }))) as Parameters<typeof sendResultOf>[0];
  };
  return {
    async send(message) {
      try {
        return sendResultOf(await call('sendMessage', sendBody(message)));
      } catch {
        // A timeout or a dropped connection: it may well go next time.
        return { kind: 'later' };
      }
    },
    async act(method, body) {
      if (!(MODERATION_METHODS as readonly string[]).includes(method)) return false;
      try {
        return (await call(method, { ...body })).ok === true;
      } catch {
        return false;
      }
    },
    async post(message) {
      try {
        const answer = (await call('sendMessage', sendBody(message))) as { ok?: boolean; result?: { message_id?: unknown } };
        return answer.ok && typeof answer.result?.message_id === 'number' ? answer.result.message_id : null;
      } catch {
        return null;
      }
    },
    async answer(callbackId, text) {
      try {
        await call('answerCallbackQuery', { callback_query_id: callbackId, ...(text ? { text } : {}) });
      } catch {
        /* A toast that did not show is no loss. */
      }
    },
  };
}

/**
 * What a long poll brought: updates; «conflict» — the bot has a webhook, or another poller runs; «refused» — Telegram does
 * not know the token; or a failure to wait out.
 */
export type PollResult = Readonly<{ updates: readonly TelegramUpdate[] }> | Readonly<{ conflict: true }> | Readonly<{ refused: true }> | Readonly<{ failed: true }>;

/**
 * The local trial's way in (`npm run trial`): Telegram holds the request up to `waitSeconds` until updates come — no
 * webhook, no public address, no HTTPS. Only for a bot without a webhook: production takes updates by webhook.
 */
export async function pollUpdates(token: string, offset: number, fetchImpl: typeof fetch = fetch, waitSeconds = 50, base = 'https://api.telegram.org'): Promise<PollResult> {
  try {
    const response = await fetchImpl(`${base}/bot${token}/getUpdates`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offset, timeout: waitSeconds, allowed_updates: ALLOWED_UPDATES }),
      signal: AbortSignal.timeout((waitSeconds + 15) * 1_000),
    });
    const body = (await response.json().catch(() => null)) as { ok?: boolean; error_code?: number; result?: unknown } | null;
    if (body?.error_code === 409) return { conflict: true };
    if (body?.error_code === 401 || body?.error_code === 404) return { refused: true };
    if (!body?.ok || !Array.isArray(body.result)) return { failed: true };
    return { updates: body.result as TelegramUpdate[] };
  } catch {
    return { failed: true };
  }
}
