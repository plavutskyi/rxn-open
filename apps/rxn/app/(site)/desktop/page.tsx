import type { Metadata } from 'next';
import { Mark } from '@/components/Mark';
import { SiteHeader } from '@/components/site/Chrome';
import { WayBack } from '@/components/WayBack';
import { DesktopDoor } from '@/components/trading/door';
import { getT } from '@/i18n/server';
import s from './desktop.module.css';

// A service page, in English only until it is translated (`i18n/config.ts` `LOCALIZED_PAGES`).
const t = getT('en', 'pwa');

// The desktop app's ask for the person's wallet: never in a search.
export const metadata: Metadata = { title: t('desktop.title'), robots: { index: false, follow: false } };

// Drawn per request, with a nonce of its own (middleware.ts).
export const dynamic = 'force-dynamic';

/**
 * Where RXN desktop asks the wallet in the person's browser to connect or sign (`lib/wallet/desktop.ts`) —
 * behind the door: a build that does not trade answers «Trading opens soon».
 */
export default function DesktopPage() {
  return (
    <>
      {/* RXN's one bar: a way on from here to every place. */}
      <SiteHeader here={null} />
      {/* The build's own switch, not the door's value: on the server a client module's export is a reference, never null. */}
      {process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && DesktopDoor ? (
        <DesktopDoor />
      ) : (
        <main className={s.page}>
          <Mark size={48} />
          <h1 className={s.title}>{t('desktop.soon')}</h1>
          <WayBack t={t} />
        </main>
      )}
    </>
  );
}
