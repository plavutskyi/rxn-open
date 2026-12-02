'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import { shareLinksOf } from '@/lib/partners/share';
import s from '../account/page.module.css';
import r from './referrals.module.css';

/**
 * «Share on X», Telegram, LinkedIn and the post to copy — each link tagged with the place it goes (`lib/partners/share.ts`),
 * so the partner's table of places counts it. The board's link card and the desk both show it.
 */
export function ShareLinks({ link }: { link: string }) {
  const t = useT('referrals');
  const [done, setDone] = useState(false);
  const to = shareLinksOf(link, t('postX'));
  return (
    <div className={r.share}>
      <a className={s.go} href={to.x} target="_blank" rel="noopener noreferrer">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.7H5.57l11.1 14.5Z" />
        </svg>
        {t('shareX')}
      </a>
      <a className={s.ghost} href={to.tg} target="_blank" rel="noopener noreferrer">
        {t('shareTg')}
      </a>
      <a className={s.ghost} href={to.li} target="_blank" rel="noopener noreferrer">
        LinkedIn
      </a>
      <button
        type="button"
        className={s.ghost}
        aria-label={t('copyPostLabel')}
        onClick={() => {
          void navigator.clipboard
            ?.writeText(`${t('postLi')} ${to.liLink}`)
            .then(() => {
              setDone(true);
              setTimeout(() => setDone(false), 1_600);
            })
            .catch(() => {});
        }}
      >
        {done ? t('copied') : t('copyPost')}
      </button>
    </div>
  );
}
