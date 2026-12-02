/**
 * rxn.gg/rewards/missions on the server: the missions for everyone — their groups, what each is worth and how
 * often it counts, the levels and what they would unlock — and the raw words the board says in the browser (the
 * `missions` dictionary stays on the server: `i18n/messages/index.ts` `browserMessages`). A wallet's own XP is the
 * browser's to ask (`client.ts`): nothing of anyone's is drawn here, and nothing is read from Hyperliquid. Nothing here
 * while missions are off: the page is the site's 404.
 *
 * The right answers of the lessons never leave the server (`lessons.ts`): the page gets the questions' words only.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { GROUPS, LEVELS, UNLOCKS, type Group, type Repeat } from '../../engine/missions.ts';
import { localePath, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { getT } from '../../i18n/server.ts';
import { messagesOf, type Messages } from '../../i18n/messages/index.ts';
import { DAILY_PATH } from '../daily/page.ts';
import { telegramOf } from './flag.ts';
import { boardOf } from './http.ts';
import { depsOf, missionsStoreOf } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const MISSIONS_PATH = '/rewards/missions';

/** The raw words of the board, each `{name}` filled in the browser (`i18n/icu.ts`). */
export type BoardWords = Messages['missions'];

export type MissionView = Readonly<{
  id: string;
  group: Group;
  xp: number;
  repeat: Repeat;
  /** The server can check it: Demo's cannot. */
  checkable: boolean;
  /** The lesson to read first, on this site in the page's language. */
  lesson: string | null;
  /** A lesson's questions: three, of three answers each — without which is right. */
  questions: number;
  /** A link to open for it: Daily Call. */
  link: string | null;
}>;

export type PageView = Readonly<{
  locale: Locale;
  intl: string;
  groups: readonly Readonly<{ id: Group; missions: readonly MissionView[] }>[];
  levels: readonly Readonly<{ n: number; from: number }>[];
  /** What levels unlock; `on` — whether the unlock works yet (none does: the page marks each «Soon»). */
  unlocks: readonly Readonly<{ id: string; level: number; on: boolean }>[];
  /** Telegram's login, when the mission is shown: the bot's id and the channel. */
  telegram: Readonly<{ botId: string; channel: string }> | null;
  /** An invitation in the address (`?invite=<code>`). */
  invite: string | null;
}>;

export async function missionsPage(locale: Locale, query: Readonly<Record<string, string | string[] | undefined>>, env: Env = process.env): Promise<Readonly<{ view: PageView; words: BoardWords }> | null> {
  if (!missionsStoreOf(env)) return null;
  const deps = depsOf(env);
  const shown = await boardOf(deps);
  const at = (path: string) => localePath(locale, path);
  const tg = telegramOf(env);
  const groups = GROUPS.map((id) => ({
    id,
    missions: shown
      .filter((m) => m.group === id)
      .map((m) => ({
        id: m.id,
        group: m.group,
        xp: m.xp,
        repeat: m.repeat,
        checkable: m.check !== 'device',
        lesson: m.lesson ? at(`/news/${m.lesson}`) : null,
        questions: m.check === 'lesson' ? 3 : 0,
        link: m.check === 'daily-today' || m.check === 'daily-streak' ? at(DAILY_PATH) : null,
      })),
  })).filter((g) => g.missions.length > 0);
  const view: PageView = {
    locale,
    intl: LOCALE_INFO[locale].intl,
    groups,
    levels: LEVELS.map((l) => ({ n: l.n, from: l.from })),
    unlocks: UNLOCKS.map((u) => ({ id: u.id, level: u.level, on: u.on })),
    telegram: tg && shown.some((m) => m.id === 'telegram') ? { botId: tg.botId, channel: tg.channel } : null,
    invite: typeof query.invite === 'string' && /^[A-Za-z0-9_-]{12}$/.test(query.invite) ? query.invite : null,
  };
  return { view, words: messagesOf(locale).missions };
}

/** The page's title and preview; in search only once it is on. */
export function missionsMetadata(locale: Locale, env: Env = process.env): Metadata {
  const t = getT(locale, 'missions');
  const title = `${t('kicker')} · ${t('title')}`;
  return {
    title,
    description: t('description'),
    robots: missionsStoreOf(env) ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, MISSIONS_PATH) },
    openGraph: { title, description: t('description'), url: localePath(locale, MISSIONS_PATH), siteName: 'RXN' },
  };
}
