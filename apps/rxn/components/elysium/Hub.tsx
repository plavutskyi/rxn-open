'use client';

import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import type { Messages } from '@/i18n/messages';
import { ELYSIUM_TABS, SOON_TABS, type ElysiumTab } from '@/lib/elysium/switch';
import { useAccount } from '../account/useAccount';
import { BalanceStrip } from './Balance';
import { Board } from './Board';
import { Discover } from './Discover';
import { Soon } from './Soon';
import { Swap } from './Swap';
import type { Balance, Board as BoardData, Move, Radar, RadarToken } from './types';
import { useRead } from './useRead';
import { ElysiumWords, useWords } from './words';
import s from './hub.module.css';

/**
 * The section's live half: the tabs, the wallet's Elysium balance beside them, and each tab's body. The radar
 * is read while Discover or Swap is open and again every half-minute; the board only once its tab is opened; the
 * balance once the wallet is known, and again only when asked or after a swap. A tab is
 * kept in the link (`?tab=`) so it can be shared.
 */
export function Hub({ words, tab, token, move }: { words: Messages['elysium']; tab: ElysiumTab; token: string | null; move: Move }) {
  return (
    <ElysiumWords words={words}>
      <HubBody first={tab} token={token} move={move} />
    </ElysiumWords>
  );
}

function HubBody({ first, token, move }: { first: ElysiumTab; token: string | null; move: Move }) {
  const t = useWords();
  const account = useAccount();
  const [tab, setTab] = useState<ElysiumTab>(first);
  const [picked, setPicked] = useState<string | null>(token);
  const [boardOpened, setBoardOpened] = useState(first === 'leaderboard');
  const radar = useRead<Radar>('radar', tab === 'discover' || tab === 'swap' ? '' : null, 30_000);
  const board = useRead<BoardData>('board', boardOpened ? '' : null, 60_000);
  /* The wallet's balance: read once it is known and again when asked — never on a timer (`Balance.tsx`). */
  const address = account.whose?.address ?? null;
  const balance = useRead<Balance>('balance', address ? `address=${address}` : null, null);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const go = useCallback((next: ElysiumTab) => {
    setTab(next);
    if (next === 'leaderboard') setBoardOpened(true);
    try {
      const url = new URL(window.location.href);
      if (next === 'discover') url.searchParams.delete('tab');
      else url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url);
    } catch {
      /* The tab still changes. */
    }
  }, []);

  const onCheck = (row: RadarToken) => {
    setPicked(row.address);
    go('swap');
  };

  /* Arrows move between the tabs, as a tab list should. */
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = ELYSIUM_TABS.indexOf(tab);
    const next = event.key === 'ArrowRight' ? ELYSIUM_TABS[(at + 1) % ELYSIUM_TABS.length] : event.key === 'ArrowLeft' ? ELYSIUM_TABS[(at - 1 + ELYSIUM_TABS.length) % ELYSIUM_TABS.length] : null;
    if (!next) return;
    event.preventDefault();
    go(next);
    tabs.current[next]?.focus();
  };

  return (
    <>
      <div className={s.bar}>
        <div className={s.tabs} role="tablist" aria-label={t('tabs.label')} onKeyDown={onKey}>
          {ELYSIUM_TABS.map((id) => (
            <button
              key={id}
              ref={(el) => {
                tabs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`ely-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="ely-panel"
              tabIndex={tab === id ? 0 : -1}
              className={s.tab}
              onClick={() => go(id)}
            >
              {t(`tabs.${id}`)}
              {SOON_TABS.includes(id) && <span className={s.soon}>{t('tabs.soon')}</span>}
            </button>
          ))}
        </div>
        <BalanceStrip move={move} account={account} read={balance} />
      </div>
      <div id="ely-panel" role="tabpanel" aria-labelledby={`ely-tab-${tab}`}>
        {tab === 'discover' && <Discover radar={radar} move={move} onCheck={onCheck} onSwap={() => go('swap')} />}
        {tab === 'swap' && <Swap account={account} move={move} tokens={radar.data?.tokens ?? []} picked={picked} balance={balance} />}
        {(tab === 'vaults' || tab === 'agents' || tab === 'perps') && <Soon kind={tab} />}
        {tab === 'leaderboard' && <Board board={board} />}
      </div>
    </>
  );
}
