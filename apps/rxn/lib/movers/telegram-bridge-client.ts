'use client';

import type { TelegramBridgeEvent } from '@/engine/telegram-bridge';
import { telegramSettings } from '@/lib/monitor/connect';
import { useRoutes } from '@/lib/pwa/routes';
import { deskCloudKeyOf, useDeskCloud } from '@/lib/workspace/cloud-client';

export type TelegramBridgeStatus = 'linked' | 'unlinked' | 'need_auth' | 'offline';

function authHeadersFor(address: string | null): Record<string, string> | null {
  const headers: Record<string, string> = {};
  const acc = address ?? useDeskCloud.getState().account;
  const deskKey = acc ? deskCloudKeyOf(acc) : null;
  if (deskKey) headers['X-Desk-Key'] = deskKey;
  const tgKey = useRoutes.getState().telegram?.key ?? null;
  if (tgKey) headers['X-Telegram-Key'] = tgKey;
  return Object.keys(headers).length > 0 ? headers : null;
}

/** Checks whether the trader's verified wallet has a linked `@rxn_gg_bot` Telegram chat ready for alerts. */
export async function checkTelegramBridgeStatus(address: string | null): Promise<TelegramBridgeStatus> {
  const headers = authHeadersFor(address);
  if (!headers) return 'need_auth';
  try {
    const res = await fetch('/api/movers/telegram-alert', {
      method: 'GET',
      headers,
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (res.status === 401) return 'need_auth';
    if (res.status === 404 || res.status === 503) return 'offline';
    const data = (await res.json().catch(() => null)) as { linked?: boolean } | null;
    return data?.linked ? 'linked' : 'unlinked';
  } catch {
    return 'offline';
  }
}

/** Sends a Screener alert or Personal Rule Reminder directly to the trader's linked `@rxn_gg_bot` Telegram chat. */
export async function sendTelegramBridgeAlert(address: string | null, event: TelegramBridgeEvent): Promise<boolean> {
  const headers = authHeadersFor(address);
  if (!headers) return false;
  try {
    const res = await fetch('/api/movers/telegram-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(event),
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return data?.ok === true;
  } catch {
    return false;
  }
}

/**
 * Mirrors a Screener price-cross rule into `@rxn_gg_bot`'s native alert list when the trader has a signed
 * Telegram settings key, so price crosses fire 24/7 even with every browser tab closed.
 */
export async function mirrorPriceAlertToTelegram(alert: Readonly<{ id: string; coin: string; op: 'above' | 'below'; level: number }>): Promise<boolean> {
  const tg = useRoutes.getState().telegram;
  if (!tg?.key || !tg.manage) return false;
  try {
    const res = await telegramSettings({ key: tg.key, add: [alert] });
    return res.ok && res.linked;
  } catch {
    return false;
  }
}
