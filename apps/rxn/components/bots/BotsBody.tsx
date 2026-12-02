'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import type { ServerMode } from '@/lib/bots/server';
import { NAV_GROUPS } from '@/lib/network';
import { usePractice } from '@/lib/practice/store';
import { AgentsList } from '../phone/bots/Agents';
import { BotsRuntime, enterPractice, leaveDemo, useBotsShown, usePhoneWidth } from './runtime';
import { useServerMode } from './ServerParts';
import s from './page.module.css';

/**
 * The board and the starts are the browser's: what runs is kept in this browser, its figures counted at live marks, and
 * the ready grids tested on history read here. While they come, a still outline of the summary holds their place.
 */
const Board = dynamic(() => import('./Board'), { ssr: false, loading: () => <div className={s.boardWait} aria-hidden="true" /> });

/**
 * The head: the page in one line, Demo's way in (or its state) — and, once bots run, the one orange action: a new bot.
 * On an empty page that action is the grid's own start below.
 */
function Head({ agents }: { agents: boolean }) {
  const t = useT('bots');
  const c = useT('chrome');
  const ready = usePractice((st) => st.ready);
  const on = usePractice((st) => st.on && !st.elsewhere);
  const count = useBotsShown((st) => st.count);
  return (
    <header className={s.head}>
      <div className={s.headWords}>
        <h1 className={s.h1}>{agents ? c('nav.agents') : t('page.title')}</h1>
        <p className={s.sub}>{agents ? c('menu.tags.agents') : t('page.sub')}</p>
      </div>
      <div className={s.headActs} hidden={agents}>
        {on ? (
          <span className={s.demoOn} data-demo-on="">
            <i aria-hidden="true" />
            <span>
              <b>{t('page.demo')}</b> <span className={s.demoLine}>{t('page.demoLine')}</span>
            </span>
            <button type="button" className={s.leave} onClick={leaveDemo}>
              {t('page.leaveDemo')}
            </button>
          </span>
        ) : (
          <button type="button" className={s.tryDemo} disabled={!ready} onClick={enterPractice}>
            {t('page.tryDemo')}
          </button>
        )}
        {count !== null && count > 0 && (
          <a className={s.newBot} href="#start">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 3v10M3 8h10" />
            </svg>
            {t('page.newBot')}
          </a>
        )}
      </div>
    </header>
  );
}

/**
 * Bots | Agents on a phone: a phone's Bots tab opens this page, and the agents — a section of their own on a
 * desk's bar (`RXN_NAV_GROUPS`) — stand behind its second segment, as they stood in the terminal's Bots.
 */
function Segments({ segment, onPick }: { segment: 'bots' | 'agents'; onPick: (segment: 'bots' | 'agents') => void }): ReactNode {
  const t = useT('bots');
  const c = useT('chrome');
  return (
    <div className={s.segs} role="tablist" aria-label={c('menu.segments')} data-bots-segments="">
      {(['bots', 'agents'] as const).map((id) => (
        <button key={id} type="button" role="tab" className={s.seg} aria-selected={segment === id} data-segment={id} onClick={() => onPick(id)}>
          {id === 'bots' ? t('page.title') : c('nav.agents')}
        </button>
      ))}
    </div>
  );
}

/**
 * The page's body in the browser: Demo's runtime, the head, the board with the starts under it; `server` — RXN's server's
 * mode here. On a phone with the bar by sections, Bots | Agents under the head: the agents' places in the second.
 */
export function BotsBody({ server = 'off', mm = false }: { server?: ServerMode; mm?: boolean }) {
  useServerMode(server, mm);
  const phone = usePhoneWidth();
  const [segment, setSegment] = useState<'bots' | 'agents'>('bots');
  const segments = NAV_GROUPS && phone;
  const agents = segments && segment === 'agents';
  return (
    <main className={s.main} data-bots-page="">
      <BotsRuntime />
      <Head agents={agents} />
      {segments && <Segments segment={segment} onPick={setSegment} />}
      {agents && (
        <div className={s.agents}>
          <AgentsList />
        </div>
      )}
      {/* The board stays drawn behind Agents: a stop asked or a ready grid read is not lost by a look at the agents. */}
      <div style={{ display: agents ? 'none' : 'contents' }}>
        <Board />
      </div>
    </main>
  );
}
