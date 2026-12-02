import type { Metadata } from 'next';
import { Mark } from '@/components/Mark';
import { Retry } from '@/components/pwa/Retry';
import { getT } from '@/i18n/server';
import s from './offline.module.css';

// A service page, in English only until it is translated (`i18n/config.ts` `LOCALIZED_PAGES`).
const t = getT('en', 'pwa');

export const metadata: Metadata = {
  title: `${t('offline.title')} | RXN`,
  robots: { index: false, follow: false },
};

// Drawn per request, with a nonce of its own (middleware.ts); the service worker keeps it with that policy.
export const dynamic = 'force-dynamic';

/**
 * «No connection»: what the installed app shows with no line to the internet — the mark, the words and one
 * way back. The service worker keeps this page with its own files; no price, book or account is ever shown from a
 * kept copy. The line back reloads the page by itself.
 */
export default function Offline() {
  return (
    <main className={s.page}>
      <div className={s.card}>
        <Mark size={64} />
        <h1 className={s.title}>{t('offline.title')}</h1>
        <Retry className={s.retry} />
      </div>
    </main>
  );
}
