import type { ReactNode } from 'react';
import { localePath, type Locale } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { getT } from '@/i18n/server';
import type { T } from '@/i18n/t';
import { actionOf, type Ship } from '@/lib/apps';
import { buildingOf, type Building } from '@/lib/apps-building';
import { flagsOf } from '@/lib/docs/facts';
import { AGENTS_DOCS, TERMINAL } from '@/lib/places';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { AppleHint, Install } from './Install';
import s from './apps.module.css';

const GLYPHS: Readonly<Record<'web' | Ship['id'], ReactNode>> = {
  web: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M3 8.5h18M6 6.5h.01M8.5 6.5h.01" strokeLinecap="round" />
    </svg>
  ),
  desktop: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="2.5" y="4" width="19" height="12.5" rx="1.5" />
      <path d="M8.5 20h7M12 16.5V20" />
    </svg>
  ),
  android: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2" />
      <path d="M10.5 18.5h3" />
    </svg>
  ),
  bot: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M21 4 3 11l6 2.2M21 4l-3.2 15.5L9 13.2M21 4 9 13.2v5.6l3-3.3" strokeLinejoin="round" />
    </svg>
  ),
};

/** A card that ships apart from the site, once the deployment names its address: its button. */
function ShipCard({ ship, t, primary = false }: { ship: Ship; t: T<'apps'>; primary?: boolean }) {
  const action = actionOf(ship);
  return (
    <li className={`${s.card} ${primary ? s.hero : ''}`}>
      <div className={s.cardHead}>
        <span className={s.icon}>{GLYPHS[ship.id]}</span>
        <h2 className={s.h2}>{ship.title}</h2>
        {primary ? <span className={`${s.tag} ${s.ready}`}>{t('ready')}</span> : null}
      </div>
      <p className={s.line}>{t(`ships.${ship.id}.line`)}</p>
      <div className={s.actions}>
        <a className={`${s.btn} ${primary ? s.go : s.quiet}`} href={ship.href} rel="noopener">
          {t(action.key, action.values)}
        </a>
      </div>
    </li>
  );
}

/**
 * An app being built: its name, what it will be in a line, and its state as the product map says it — no button,
 * no date, no promise. The tag's word is the docs' own (`docs.states`), so /apps, /docs/map and /roadmap say one thing.
 */
function BuildingCard({ app, t, states }: { app: Building; t: T<'apps'>; states: T<'docs'> }) {
  const isLive = app.state === 'live';
  return (
    <li className={`${s.card} ${isLive ? '' : s.building}`} data-state={app.state}>
      <div className={s.cardHead}>
        <span className={s.icon}>{GLYPHS[app.id]}</span>
        <h2 className={s.h2}>{app.title}</h2>
        <span className={`${s.tag} ${isLive ? s.ready : ''}`}>{isLive ? t('ready') : states(`states.${app.state}`)}</span>
      </div>
      <p className={s.line}>{t(`ships.${app.id}.line`)}</p>
    </li>
  );
}

/**
 * rxn.gg/apps — «Get RXN»: native apps FIRST (Windows desktop + Android / Solana Seeker side-by-side on wide
 * screens), followed by a quiet, clearly-explained browser shortcut option for iOS / Mac users.
 */
export function Apps({ ships, locale }: { ships: readonly Ship[]; locale: Locale }) {
  const t = getT(locale, 'apps');
  const states = getT(locale, 'docs');
  const building = buildingOf(ships, flagsOf(process.env));
  const primaryDesktop = ships.find((ship) => ship.id === 'desktop') ?? null;
  const otherShips = primaryDesktop ? ships.filter((ship) => ship.id !== 'desktop') : ships;
  const nativeCount = (primaryDesktop ? 1 : 0) + otherShips.length + building.length;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="apps" quiet />
      <main className={s.main}>
        <h1 className={s.h1}>{t('title')}</h1>
        <p className={s.sub}>{t('sub')}</p>

        {nativeCount > 0 && (
          <ul className={`${s.grid} ${nativeCount === 2 ? s.pair : nativeCount === 1 ? s.single : ''}`}>
            {primaryDesktop && <ShipCard ship={primaryDesktop} t={t} primary />}
            {otherShips.map((ship) => (
              <ShipCard key={ship.id} ship={ship} t={t} />
            ))}
            {building.map((app) => (
              <BuildingCard key={app.id} app={app} t={t} states={states} />
            ))}
          </ul>
        )}

        <section className={`${s.card} ${s.shortcut}`} aria-labelledby="web-title">
          <div className={s.cardHead}>
            <span className={s.icon}>{GLYPHS.web}</span>
            <h2 className={s.h2} id="web-title">
              {t('web.title')}
            </h2>
          </div>
          <p className={s.line}>{t('web.line')}</p>
          <div className={s.actions}>
            <Install primary={!primaryDesktop} />
          </div>
          <AppleHint />
        </section>

        <p className={s.more}>
          {rich(t('more'), {
            docs: (words) => <a href={localePath(locale, AGENTS_DOCS)}>{words}</a>,
            terminal: (words) => <a href={localePath(locale, TERMINAL)}>{words}</a>,
          })}
        </p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
