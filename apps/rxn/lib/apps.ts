/**
 * rxn.gg/apps — «Get RXN»: every way to have RXN besides this tab, each honest about where it stands. The web
 * app installs from the browser now; the desktop app for Windows, the Android and Seeker app
 * and the Telegram bot are built and wait for the operator's signature or switch — each card stands on the page as a
 * button once the deployment names its address (`NEXT_PUBLIC_RXN_DESKTOP_URL`, `NEXT_PUBLIC_RXN_ANDROID_URL`,
 * `NEXT_PUBLIC_RXN_BOT_URL`). Until then Windows and Seeker stand as cards with their state from the feature registry —
 * «Building», no button, no date, no promise (`apps-building.ts`). Never a link to a file that is not there. The
 * words are the dictionary's (`i18n/messages/en/apps.ts`). Pure; tested by `apps.test.mjs`. Relative imports only.
 */

/** An address a card may send a person to: whole, https, no one's password in it; anything else is none. */
export function linkOf(raw: string | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** The bot's name as Telegram shows it — `@rxn_gg_bot` of `https://t.me/rxn_gg_bot` — or null for another address. */
export function botNameOf(link: string | null): string | null {
  if (!link) return null;
  const match = /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31}bot)\/?(?:\?.*)?$/i.exec(link);
  return match ? `@${match[1]}` : null;
}

/**
 * A card that ships apart from the site: its name (a system or an app, never translated), its address and, for the bot,
 * the name Telegram shows. Its line and its button are `ships.<id>` in the dictionary (`actionOf`).
 */
export type Ship = Readonly<{ id: 'desktop' | 'android' | 'bot'; title: string; href: string; bot: string | null }>;

/** Those of the three that ship apart from the site which this deployment has an address for, each a button; the rest are not shown. */
export function shipsOf(env: Readonly<Record<string, string | undefined>>): readonly Ship[] {
  const desktop = linkOf(env.NEXT_PUBLIC_RXN_DESKTOP_URL);
  const android = linkOf(env.NEXT_PUBLIC_RXN_ANDROID_URL);
  const bot = linkOf(env.NEXT_PUBLIC_RXN_BOT_URL);
  const all: readonly (Omit<Ship, 'href'> & Readonly<{ href: string | null }>)[] = [
    { id: 'desktop', title: 'Windows', href: desktop, bot: null },
    { id: 'android', title: 'Android', href: android, bot: null },
    { id: 'bot', title: 'Telegram', href: bot, bot: botNameOf(bot) },
  ];
  return all.flatMap((ship) => (ship.href ? [{ ...ship, href: ship.href }] : []));
}

/** A card's button, as a key of the `apps` dictionary and its values: the bot by its own name where Telegram gives one. */
export function actionOf(ship: Ship): Readonly<{ key: `ships.${Ship['id']}.action` | 'ships.bot.actionNamed'; values?: Readonly<Record<string, string>> }> {
  if (ship.id === 'bot' && ship.bot) return { key: 'ships.bot.actionNamed', values: { bot: ship.bot } };
  return { key: `ships.${ship.id}.action` };
}
