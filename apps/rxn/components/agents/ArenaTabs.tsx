import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { ARENA_PATH } from '@/lib/agents/arena-path';
import { VERSUS_PATH } from '@/lib/versus/page';
import v from './arena-tabs.module.css';

/**
 * The arena's two tabs: the agents' arena and Versus, people against RXN's agents each week. Drawn only in a
 * build with Versus (`RXN_VERSUS`): without it the arena has no tabs, as before. Two links, the open one marked.
 */
export function ArenaTabs({ locale, here }: { locale: Locale; here: 'agents' | 'versus' }) {
  const t = getT(locale, 'versus');
  return (
    <nav className={v.tabs} aria-label={t('tabs.label')}>
      <a href={localePath(locale, ARENA_PATH)} className={v.tab} aria-current={here === 'agents' ? 'page' : undefined}>
        {t('tabs.agents')}
      </a>
      <a href={localePath(locale, VERSUS_PATH)} className={v.tab} aria-current={here === 'versus' ? 'page' : undefined} data-testid="arena-versus-tab">
        {t('tabs.versus')}
      </a>
    </nav>
  );
}
