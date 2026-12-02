'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AccountModeRead } from '../../engine/account-mode.ts';
import { useHref, useLocale, useT } from '@/i18n/client';
import { PORTFOLIO_PATH } from '@/lib/places';
import { MODE_READ_MS, modeShort, readModeOf } from '@/lib/portfolio/mode';
import { useTrading } from '@/lib/trading/store';
import { Info } from '../Info';
import s from './trading.module.css';

/**
 * The account's mode at the ticket's foot: «Account mode · Unified account», its one sentence behind the «i»,
 * and the way to the rest on rxn.gg/portfolio. The terminal's store knows only where the margin sits — a portfolio-margin
 * account is unified there — so the line reads the mode itself: once, again when the store's mode changes, and once a
 * minute while the tab is in view. Unread, it says nothing. No button, no advice.
 */
export function ModeLine() {
  const t = useT('mode');
  const locale = useLocale();
  const href = useHref();
  const owner = useTrading((st) => st.owner);
  const margin = useTrading((st) => st.profile?.mode ?? null);
  /* Kept with the wallet it was read for: a mode is said only of that wallet. */
  const [mode, setMode] = useState<Readonly<{ owner: string; read: AccountModeRead }> | null>(null);
  const seen = useRef<string | null>(null);

  useEffect(() => {
    /* Another wallet, or none: the last one's mode is never said of it, not even while its own is read. */
    if (seen.current !== null && !seen.current.startsWith(`${owner}:`)) setMode(null);
    if (!owner || margin === null) {
      seen.current = null;
      return;
    }
    let live = true;
    const key = `${owner}:${margin}`;
    /* The same wallet, its margin elsewhere now: Hyperliquid is asked anew, never the minute's answer. */
    const again = seen.current !== null && seen.current !== key && seen.current.startsWith(`${owner}:`);
    seen.current = key;
    const read = (fresh: boolean) =>
      void readModeOf(owner, fresh).then(
        (m) => live && setMode({ owner, read: m }),
        () => live && setMode(null),
      );
    read(again);
    const tick = setInterval(() => document.visibilityState === 'visible' && read(false), MODE_READ_MS);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [owner, margin]);

  const own = mode !== null && mode.owner === owner ? mode.read : null;
  const short = useMemo(() => (own ? modeShort(own, { t, locale }) : null), [own, t, locale]);
  if (!owner || !short) return null;
  return (
    <p className={s.modeLine} data-testid="ticket-mode">
      <span>{t('title')}</span> <b>{short.name}</b>
      <Info label={t('about')} align="end" wide>
        {short.means}
        {PORTFOLIO_PATH && (
          <>
            {' '}
            <a href={href(PORTFOLIO_PATH)}>{t('more')}</a>
          </>
        )}
      </Info>
    </p>
  );
}
