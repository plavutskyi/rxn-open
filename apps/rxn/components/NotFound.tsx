'use client';

import { useHref, useT } from '@/i18n/client';
import { TERMINAL_PATH } from '@/lib/route';
import s from './not-found.module.css';

/** «Page not found» in the page's language (`app/(site)/not-found.tsx` and its copy in each language): the words and the ways on. */
export function NotFoundWords() {
  const t = useT('common');
  const href = useHref();
  return (
    <main className={s.page}>
      <p className={s.code}>404</p>
      <h1 className={s.title}>{t('notFound.heading')}</h1>
      <p className={s.line}>{t('notFound.line')}</p>
      <div className={s.ways}>
        <a className={s.go} href={href(TERMINAL_PATH)}>
          {t('notFound.terminal')}
        </a>
        <a className={s.quiet} href="/markets">
          {t('notFound.markets')}
        </a>
        <a className={s.quiet} href={href('/docs')}>
          {t('notFound.docs')}
        </a>
        <a className={s.quiet} href={href('/')}>
          {t('notFound.home')}
        </a>
      </div>
    </main>
  );
}
