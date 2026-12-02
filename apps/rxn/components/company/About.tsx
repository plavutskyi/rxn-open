import type { ReactNode } from 'react';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { getFormat, getT } from '@/i18n/server';
import { CONTACT } from '@/lib/legal/pages';
import { COMPANY_PATHS, TRADING_SINCE } from '@/lib/company/pages';
import { FEE_PERCENT, FEE_TENTHS } from '@/lib/landing';
import { TERMINAL } from '@/lib/places';
import { jsonLd, SITE } from '@/lib/site';
import { CompanyFrame, Section } from './Company';
import s from './company.module.css';

const PROMISES = ['see', 'cost', 'limits', 'money', 'fills'] as const;

/**
 * rxn.gg/about: who RXN is in one line, the facts that are plainly true (the operator, the venue, the
 * languages served, the day trading opened, the contact), the five promises, how RXN earns — and the
 * one action: the terminal.
 */
export function About({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const f = getFormat(locale);
  const fee = f.percent(FEE_TENTHS.standard / 100_000, FEE_PERCENT);
  const facts: readonly (readonly [label: string, value: ReactNode])[] = [
    [t('about.facts.operator'), 'RXN'],
    [t('about.facts.built'), 'Hyperliquid'],
    [t('about.facts.languages'), f.number(LIVE_LOCALES.length)],
    [t('about.facts.since'), f.date(`${TRADING_SINCE}T12:00:00Z`, { dateStyle: 'long' })],
    [t('about.facts.contact'), <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>],
  ];
  // Who RXN is, for search (schema.org): the site's one organization, with only what is plainly true of it.
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    url: `${SITE}${localePath(locale, COMPANY_PATHS.about)}`,
    name: t('titles.about'),
    description: t('desc.about'),
    inLanguage: LOCALE_INFO[locale].tag,
    mainEntity: { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'RXN', url: `${SITE}/`, logo: `${SITE}/icons/icon-512.png`, email: CONTACT.email, sameAs: [CONTACT.x] },
  };
  return (
    <CompanyFrame
      locale={locale}
      page="about"
      title={t('about.title')}
      lead={t('about.lead')}
      actions={
        <a className={s.action} href={localePath(locale, TERMINAL)}>
          {t('about.cta')}
        </a>
      }
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <dl className={s.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <Section id="promises" title={t('about.promisesTitle')}>
        <ul className={s.promises}>
          {PROMISES.map((id) => (
            <li key={id}>
              <b>{t(`about.promises.${id}.title`)}</b>
              <span>{t(`about.promises.${id}.text`)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="earn" title={t('about.earnTitle')}>
        <p className={s.text}>{rich(t('about.earn', { fee }), { docs: (words) => <a href={localePath(locale, '/docs/fees')}>{words}</a> })}</p>
      </Section>

    </CompanyFrame>
  );
}
