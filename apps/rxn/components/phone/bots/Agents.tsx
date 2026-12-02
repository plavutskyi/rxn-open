'use client';

import { useHref, useT } from '@/i18n/client';
import { groupsOf } from '@/lib/bar/groups';
import { itemPaths } from '@/lib/bar/html';
import { ROUTES } from '@/lib/bar/nav';
import s from './bots.module.css';

/** The agents' places a phone's Agents lists: the bar's Agents menu, item for item. */
type AgentPlace = 'myAgents' | 'topAgents' | 'createAgent' | 'versus' | 'connectAi';

/**
 * A phone's Agents, the second segment behind the Bots tab — on the bots' own page where it is served
 *, else in the terminal's Bots: the agents' places as rows — each its glyph, its name, one line, and New
 * where the bar's Agents menu says so — the same list, the same words (`chrome.menu`). A place this build lacks is not
 * listed, as in the menu.
 */
export function AgentsList() {
  const c = useT('chrome');
  const href = useHref();
  const items = groupsOf(ROUTES).agents?.items ?? [];
  return (
    <ul className={s.starts} data-bots-agents="">
      {items.map((item) => {
        const id = item.id as AgentPlace;
        const words = (
          <>
            <svg className={s.startGlyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: itemPaths(id) }} />
            <span className={s.startWords}>
              <b>{c(`menu.items.${id}.name`)}</b>
              <span>{c(`menu.items.${id}.line`)}</span>
            </span>
            {item.badge === 'new' && <span className={`${s.mark} ${s.markNew}`}>{c('menu.new')}</span>}
          </>
        );
        return (
          <li key={id} className={s.start} data-agent-place={id}>
            <a className={s.startHead} href={href(item.href)}>
              {words}
              <svg className={s.go} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 3.5L10.5 8 6 12.5" />
              </svg>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
