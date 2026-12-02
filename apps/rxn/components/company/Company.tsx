import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { messagesOf } from '@/i18n/messages';
import { getT } from '@/i18n/server';
import { COMPANY_PLACES, type CompanyPlace } from '@/lib/bar/nav';
import { COMPANY_ORDER, COMPANY_PATHS, type CompanyPage } from '@/lib/company/pages';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from './company.module.css';

/**
 * The company pages' one frame: the site's bar and footer, a heading — the page's title, one line and its one
 * action — and the row of the company's pages, the one being read lit. Built once: no request, the words from the
 * page's language (`company`, `chrome.company`). What explains a page more waits behind «More» (`MoreFold`).
 */

export function companyMetadata(page: CompanyPage, locale: Locale): Metadata {
  const t = messagesOf(locale).company;
  const path = COMPANY_PATHS[page];
  const url = localePath(locale, path);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  const title = t.titles[page];
  const description = t.desc[page];
  return {
    title,
    description,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(path) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title, description, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}

/** The company's pages in a row, the one being read lit — where a reader goes next without the footer. */
function Pages({ locale, here }: { locale: Locale; here: CompanyPage }) {
  const chrome = getT(locale, 'chrome');
  const t = getT(locale, 'company');
  return (
    <nav className={s.pages} aria-label={t('pages')}>
      {COMPANY_ORDER.map((page) => (
        <a key={page} href={localePath(locale, COMPANY_PATHS[page])} aria-current={page === here ? 'page' : undefined}>
          {chrome(`company.${page}`)}
        </a>
      ))}
    </nav>
  );
}

export function CompanyFrame({ locale, page, title, lead, children, wide, actions }: { locale: Locale; page: CompanyPage; title: string; lead: string; children: ReactNode; wide?: boolean; actions?: ReactNode }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      {/* On a phone the company's pages stand in More: More lights up under them; Brand and Changelog stay the desk's. */}
      <SiteHeader here={(COMPANY_PLACES as readonly string[]).includes(page) ? (page as CompanyPlace) : null} />
      <main id="main">
        <header className={s.hero}>
          <div className={s.field}>
            {/* The title, one line and the page's one action; the company's pages in a row under them. */}
            <div className={s.heroRow}>
              <div>
                <h1 className={s.h1}>{title}</h1>
                <p className={s.lead}>{lead}</p>
              </div>
              {actions ? <div className={s.heroActions}>{actions}</div> : null}
            </div>
            <Pages locale={locale} here={page} />
          </div>
        </header>
        <div className={`${s.field} ${s.body} ${wide ? s.wide : ''}`}>{children}</div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** A section with its heading: the heading names what follows, nothing above it. */
export function Section({ id, title, children, className }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`${s.section} ${className ?? ''}`} aria-labelledby={`${id}-title`}>
      <h2 className={s.h2} id={`${id}-title`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** «More»: the rest of a section — rules, how it works — one tap away. */
export function MoreFold({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = getT(locale, 'company');
  return (
    <details className={s.more}>
      <summary>{t('more')}</summary>
      <div className={s.moreBody}>{children}</div>
    </details>
  );
}

/** A link to another site: a new tab, no referrer's window. */
export function Out({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
