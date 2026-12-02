import { telegramAlertGetRoute, telegramAlertPostRoute, type TelegramBridgeDeps } from '@/lib/movers/telegram-serve';
import { configFromEnv as botConfigOf } from '@/lib/vendor/rxn-bot/src/config';
import { botIdOf, storeFromEnv } from '@/lib/vendor/rxn-bot/src/runtime';
import { telegramApi } from '@/lib/vendor/rxn-bot/src/telegram';
import { deskStoreOf } from '@/lib/workspace/cloud-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function depsOf(request: Request): TelegramBridgeDeps {
  const env = process.env;
  const origin = new URL(request.url).origin || 'https://rxn.gg';
  const token = env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const deskStore = deskStoreOf(env);
  if (!botIdOf(token)) {
    return { on: true, deskStore, botStore: null, telegram: null, baseUrl: origin, now: Date.now() };
  }
  const config = botConfigOf(env);
  const chosen = storeFromEnv(env, config.network, token, false, fetch);
  return {
    on: true,
    deskStore,
    botStore: chosen?.store ?? null,
    telegram: telegramApi(token, fetch),
    baseUrl: origin,
    now: Date.now(),
  };
}

export async function GET(request: Request) {
  return telegramAlertGetRoute(depsOf(request), request);
}

export async function POST(request: Request) {
  return telegramAlertPostRoute(depsOf(request), request);
}
