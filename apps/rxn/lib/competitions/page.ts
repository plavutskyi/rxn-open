/**
 * rxn.gg/c/<code> on the server: the competition, its table refreshed when it is this page's turn (`read.ts`) —
 * but a team of the Community Cup (`lib/cup/on.ts` `cupHolds`) only as kept: its wallets are the cup's run's to read,
 * and this page writes nothing, even when the cup's own look of it could not be drawn —
 * its words in the page's language (`view.ts`), and the few words its «Join» says in the browser — the `competitions`
 * dictionary stays on the server (`i18n/messages/index.ts` `browserMessages`). Nothing here while the competitions are
 * closed or the code names none: the page is the site's 404.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { localePath, type Locale } from '../../i18n/config.ts';
import { getFormat, getT } from '../../i18n/server.ts';
import { cupHolds } from '../cup/on.ts';
import { codeOf } from '../partners/code.ts';
import { partnerStoreOf } from '../partners/store.ts';
import { partnerFor } from './http.ts';
import { COMPETITION_PATH, type Competition } from './model.ts';
import { tableOf } from './read.ts';
import { openCompetitionStore } from './store.ts';
import { pageView, type PageView } from './view.ts';
import { readersOf } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** What «Join» says: plain strings, each `{name}` filled in the browser. */
export type JoinWords = Readonly<Record<'joinTitle' | 'joinLine' | 'joinPartner' | 'join' | 'connectWith' | 'openTerminal' | 'noWallet' | 'checkWallet' | 'joined' | 'joinedLine' | 'trade' | 'leave' | 'leaveLine' | 'over' | 'lastDay' | 'closedLine' | 'fine' | 'you', string>> &
  Readonly<{ errors: Readonly<Record<string, string>> }>;

async function competitionOf(raw: string, env: Env): Promise<Readonly<{ c: Competition; store: NonNullable<ReturnType<typeof openCompetitionStore>> }> | null> {
  const store = openCompetitionStore(env);
  let code: string | null = null;
  try {
    code = codeOf(decodeURIComponent(raw));
  } catch {
    /* a broken escape is no code */
  }
  if (!store || !code) return null;
  const c = await store.get(code).catch(() => null);
  return c ? { c, store } : null;
}

export async function communityView(raw: string, locale: Locale, wait: (work: Promise<unknown>) => Promise<unknown>, env: Env = process.env, now = Date.now()): Promise<Readonly<{ view: PageView; words: JoinWords; partner: string | null }> | null> {
  const found = await competitionOf(raw, env);
  if (!found) return null;
  const { c, store } = found;
  // A team of the cup: its table as kept, nothing read or written here.
  const writes = !cupHolds(c, env, now);
  const [table, partner] = await Promise.all([tableOf({ store, ...readersOf(store, env), now, writes }, c, wait), partnerFor(partnerStoreOf(env), c, null)]);
  const t = getT(locale, 'competitions');
  const view = pageView(table, partner ? `rxn.gg/r/${partner}` : null, { t, f: getFormat(locale) }, now);
  const say = (key: Exclude<keyof JoinWords, 'errors'>): string => (key === 'joinPartner' ? t('joinPartner', { partner: partner ?? '' }) : key === 'connectWith' ? t('connectWith', { name: '{name}' }) : t(key));
  const keys = ['joinTitle', 'joinLine', 'joinPartner', 'join', 'connectWith', 'openTerminal', 'noWallet', 'checkWallet', 'joined', 'joinedLine', 'trade', 'leave', 'leaveLine', 'over', 'lastDay', 'closedLine', 'fine', 'you'] as const;
  const errors = Object.fromEntries((['closed', 'bad', 'stale', 'signer', 'unknown', 'over', 'full', 'busy', 'empty', 'venue', 'left', 'late', 'declined', 'unsigned', 'noAnswer'] as const).map((k) => [k, t(`errors.${k}`)]));
  return { view, partner, words: { ...(Object.fromEntries(keys.map((k) => [k, say(k)])) as Record<(typeof keys)[number], string>), errors } };
}

/** The page's title and preview: the community's name with RXN's words; never in search (a table of people's wallets). */
export async function communityMetadata(raw: string, locale: Locale, env: Env = process.env): Promise<Metadata> {
  const found = await competitionOf(raw, env).catch(() => null);
  const t = getT(locale, 'competitions');
  if (!found) return { title: 'RXN', robots: { index: false, follow: false } };
  const title = `${found.c.name} · ${t('kicker')}`;
  return {
    title,
    description: t('description'),
    robots: { index: false, follow: true },
    alternates: { canonical: localePath(locale, `${COMPETITION_PATH}/${found.c.code}`) },
    openGraph: { title, description: t('description'), url: localePath(locale, `${COMPETITION_PATH}/${found.c.code}`), siteName: 'RXN' },
  };
}
