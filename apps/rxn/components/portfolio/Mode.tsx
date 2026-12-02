'use client';

import { useMemo } from 'react';
import type { AccountModeRead } from '../../engine/account-mode.ts';
import { useLocale, useT } from '@/i18n/client';
import { MODE_DOCS, modeView } from '@/lib/portfolio/mode';
import s from '../account/page.module.css';
import p from './portfolio.module.css';

/**
 * The account's mode, under the account's value and chart: one row — Hyperliquid's name for it; one tap away
 * what it means for the margin, the three modes side by side — this one's facts, what each other one would change — and
 * where the mode lives (the sentence behind the tap, not on the page). Read with the account itself
 * (`readAccountNow`), from the same answer its money is counted by. Only what is: no button, no advice.
 */
export function Mode({ mode }: { mode: AccountModeRead }) {
  const t = useT('mode');
  const locale = useLocale();
  const view = useMemo(() => modeView(mode, { t, locale }), [mode, t, locale]);
  return (
    <section className={`${s.card} ${p.mode}`} data-testid="account-mode" data-mode={view.kind}>
      <details className={p.modeMore}>
        <summary className={p.modeTop}>
          <h2 className={p.halfTitle}>{t('title')}</h2>
          <span className={p.modeName}>{view.name}</span>
          <span className={p.modeHow}>
            {t('others')}
            <span className={p.chev} aria-hidden="true" />
          </span>
        </summary>
        <p className={p.modeMeans}>{view.means}</p>
        <div className={p.modeGrid}>
          {/* A mode RXN does not describe has no facts of its own here: only the three beside it. */}
          {view.rows.length > 0 && (
            <div className={`${p.modeCol} ${p.modeThis}`} data-testid="mode-this">
              <h3>
                {view.name} <span>· {t('this')}</span>
              </h3>
              <dl className={p.modeRows}>
                {view.rows.map((row) => (
                  <div key={row.key}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {view.others.map((other) => (
            <div key={other.kind} className={p.modeCol} data-testid={`mode-${other.kind}`}>
              <h3>{other.name}</h3>
              <ul>
                {other.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className={p.modeSet}>
          {t('set')}{' '}
          <a href={MODE_DOCS} target="_blank" rel="noopener noreferrer">
            {t('docs')} ↗
          </a>
        </p>
      </details>
    </section>
  );
}
