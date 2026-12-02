import type { T } from '@/i18n/t';
import { linkOf } from '@/lib/apps';
import { TERMINAL } from '@/lib/places';
import s from './way-back.module.css';

/**
 * A page that answers an app rather than a person (rxn.gg/desktop) is never a dead end: opened by hand, it
 * offers the terminal, home, and the desktop app's own download where this deployment names one
 * (`NEXT_PUBLIC_RXN_DESKTOP_URL`, as rxn.gg/apps reads it). One orange action: the terminal. Drawn on the server and in
 * the browser alike, so the words come in as the caller's `t` of `pwa` (`wayBack.*`).
 */
export function WayBack({ t }: { t: T<'pwa'> }) {
  const download = linkOf(process.env.NEXT_PUBLIC_RXN_DESKTOP_URL);
  return (
    <nav className={s.row} aria-label={t('wayBack.label')}>
      <a className={s.go} href={TERMINAL}>
        {t('wayBack.terminal')}
      </a>
      {download && (
        <a className={s.quiet} href={download} rel="noopener">
          {t('wayBack.download')}
        </a>
      )}
      <a className={s.quiet} href="/">
        {t('wayBack.home')}
      </a>
    </nav>
  );
}
