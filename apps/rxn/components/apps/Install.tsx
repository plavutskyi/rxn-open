'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { useInstall, useInstallWay } from '@/lib/pwa/install';
import s from './apps.module.css';

const SHARE_GLYPH = (
  <svg className={s.glyph} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M8 1.8v8.4M5.4 4.3 8 1.8l2.6 2.5" />
    <path d="M5.5 6.5H4v7.7h8V6.5h-1.5" />
  </svg>
);

/**
 * The web app's action (the store, `lib/pwa/install.ts`): «Install RXN» opens the browser's own dialog where it
 * offers one; where it has not (yet), the same press says where the browser keeps it. On an iPhone or iPad the way
 * through Share; «Installed» once RXN runs as an app.
 */
export function Install({ primary = false }: { primary?: boolean } = {}) {
  const t = useT('apps');
  const way = useInstallWay();
  const installed = useInstall((st) => st.installed);
  const [asked, setAsked] = useState(false);

  if (installed) return <p className={s.state}>{t('install.installed')}</p>;
  if (way === 'share') {
    return (
      <p className={s.state}>{rich(t('install.share'), { icon: () => SHARE_GLYPH, b: (words) => <b>{words}</b> })}</p>
    );
  }
  return (
    <>
      <button type="button" className={`${s.btn} ${primary ? s.go : s.quiet}`} onClick={() => (way === 'prompt' ? void useInstall.getState().install() : setAsked(true))}>
        {t('install.go')}
      </button>
      {asked && way !== 'prompt' && (
        <p className={s.state} role="status">
          {t('install.elsewhere')}
        </p>
      )}
    </>
  );
}

/** The iPhone's way, said once under the card — not where the card itself already says it. */
export function AppleHint() {
  const t = useT('apps');
  const way = useInstallWay();
  const installed = useInstall((st) => st.installed);
  if (installed || way === 'share') return null;
  return <p className={s.fine}>{t('install.apple')}</p>;
}
