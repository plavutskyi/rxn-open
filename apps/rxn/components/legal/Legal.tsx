import type { Metadata } from 'next';
import { Fragment, type ReactNode } from 'react';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { messagesOf } from '@/i18n/messages';
import { rich } from '@/i18n/rich';
import { getFormat, getT } from '@/i18n/server';
import { CONTACT, LEGAL_DOCS, LEGAL_PATHS, LEGAL_UPDATED, type LegalDoc, type LegalPage } from '@/lib/legal/pages';
import { inlineOf, LEGAL_LOCALES, textsOf, type Inline } from '@/lib/legal/text';
import type { Block, Doc } from '@/lib/legal/text/types';
import { legalValues } from '@/lib/legal/values';
import { RestrictedGlance } from '../company/RestrictedGlance';
import { PredictCountries } from './PredictCountries';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from './legal.module.css';

/**
 * rxn.gg's legal pages: the hub (`/legal`) and each document (`/terms`, `/privacy`…), under the site's one
 * header and footer. English is the binding text; Ukrainian is a whole translation for convenience; every other language
 * shows the English text, marked as English, under a notice in the reader's own words. Built once (no request, no
 * script of its own): the contents are anchors, «Contents» on a phone is a `<details>`.
 */

export function legalMetadata(page: LegalPage, locale: Locale): Metadata {
  const t = messagesOf(locale).legal;
  const path = LEGAL_PATHS[page];
  const own = textsOf(locale).own;
  const url = localePath(own ? locale : 'en', path);
  const others = LEGAL_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  const title = `${t.titles[page]} | RXN`;
  const description = t.desc[page];
  return {
    title,
    description,
    alternates: { canonical: url, ...(LEGAL_LOCALES.length > 1 ? { languages: languagesOf(path, LEGAL_LOCALES) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title, description, locale: LOCALE_INFO[own ? locale : 'en'].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}

/** A paragraph's parts, drawn: bold, links (in the page's language) and values. */
function Text({ text, locale }: { text: string; locale: Locale }) {
  const values = legalValues(locale);
  const parts = inlineOf(text);
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>{drawInline(part, locale, values)}</Fragment>
      ))}
    </>
  );
}

function drawInline(part: Inline, locale: Locale, values: Readonly<Record<string, string>>): ReactNode {
  switch (part.kind) {
    case 'text':
      return part.text;
    case 'bold':
      return <b>{part.parts.map((p, i) => <Fragment key={i}>{drawInline(p, locale, values)}</Fragment>)}</b>;
    case 'link': {
      // An address may hold a value: `mailto:{email}`, `{chat}`.
      const given = part.href.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (all, name: string) => values[name] ?? all);
      const internal = given.startsWith('/') || given.startsWith('#');
      const href = given.startsWith('/') ? localePath(locale, given) : given;
      const words = part.parts.map((p, i) => <Fragment key={i}>{drawInline(p, locale, values)}</Fragment>);
      return internal || given.startsWith('mailto:') ? (
        <a href={href}>{words}</a>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {words}
        </a>
      );
    }
    case 'value':
      return values[part.name] ?? `{${part.name}}`;
  }
}

function BlockOf({ block, locale }: { block: Block; locale: Locale }) {
  if (typeof block === 'string')
    return (
      <p>
        <Text text={block} locale={locale} />
      </p>
    );
  if ('list' in block)
    return (
      <ul className={s.list}>
        {block.list.map((item, i) => (
          <li key={i}>
            <Text text={item} locale={locale} />
          </li>
        ))}
      </ul>
    );
  if ('important' in block)
    return (
      <p className={s.important}>
        <Text text={block.important} locale={locale} />
      </p>
    );
  // Drawn from code in the reader's language, whichever language the text around it is in.
  if ('drawn' in block) return <PredictCountries locale={locale} />;
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            {block.table.head.map((cell, i) => (
              <th key={i} scope="col">
                <Text text={cell} locale={locale} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i} data-label={block.table.head[i]}>
                  <Text text={cell} locale={locale} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Notices({ locale, page }: { locale: Locale; page: LegalPage }) {
  const t = messagesOf(locale).legal;
  const { own } = textsOf(locale);
  return (
    <>
      {locale !== 'en' && (
        <p className={s.lang} role="note">
          {rich(own ? t.translated : t.englishOnly, { en: (words) => <a href={LEGAL_PATHS[page]} hrefLang="en">{words}</a> })}
        </p>
      )}
    </>
  );
}

function Hero({ locale, page, title, lead, lang }: { locale: Locale; page: LegalPage; title: string; lead: string; lang?: string }) {
  const t = messagesOf(locale).legal;
  const f = getFormat(locale);
  const updated = f.date(`${LEGAL_UPDATED}T12:00:00Z`, { dateStyle: 'long' });
  return (
    <header className={s.hero}>
      <div className={s.heroIn}>
        {page !== 'legal' && (
          <a className={s.eyebrow} href={localePath(locale, LEGAL_PATHS.legal)}>
            {t.eyebrow}
          </a>
        )}
        <h1 className={s.h1}>{title}</h1>
        <p className={s.lead} lang={lang}>
          {lead}
        </p>
        <p className={s.dates}>
          <span>{getT(locale, 'legal')('updated', { date: updated })}</span>
        </p>
        <Notices locale={locale} page={page} />
      </div>
    </header>
  );
}

/** The other documents, at the foot of each: one row of links. */
function Others({ locale, page }: { locale: Locale; page: LegalPage }) {
  const t = messagesOf(locale).legal;
  return (
    <nav className={s.others} aria-label={t.others}>
      <h2>{t.others}</h2>
      <div>
        {LEGAL_DOCS.filter((d) => d !== page).map((d) => (
          <a key={d} href={localePath(locale, LEGAL_PATHS[d])}>
            {t.titles[d]}
          </a>
        ))}
      </div>
    </nav>
  );
}

function Contacts({ locale }: { locale: Locale }) {
  const t = messagesOf(locale).legal;
  const foot = messagesOf(locale).chrome.foot;
  const cards: readonly (readonly [label: string, value: string, href: string, out: boolean])[] = [
    [t.email, CONTACT.email, `mailto:${CONTACT.email}`, false],
    ['X', CONTACT.xName, CONTACT.x, true],
    [foot.channel, CONTACT.channelName, CONTACT.channel, true],
    [foot.chat, CONTACT.chatName, CONTACT.chat, true],
  ];
  return (
    <div className={s.cards}>
      {cards.map(([label, value, href, out]) => (
        <a key={label} className={s.card} href={href} {...(out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          <span>{label}</span>
          <b>{value}</b>
        </a>
      ))}
    </div>
  );
}

function Page({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}'}</style>
      <SiteHeader here="legal" />
      {children}
      <SiteFooter locale={locale} />
    </div>
  );
}

/** rxn.gg/legal: every document, its line, one link each. */
export function LegalHub({ locale }: { locale: Locale }) {
  const t = messagesOf(locale).legal;
  const { texts, own } = textsOf(locale);
  return (
    <Page locale={locale}>
      <main id="main">
        <Hero locale={locale} page="legal" title={t.titles.legal} lead={t.hubLead} />
        <div className={s.hub}>
          {LEGAL_DOCS.map((doc) => (
            <a key={doc} className={s.hubItem} href={localePath(locale, LEGAL_PATHS[doc])}>
              <b>{t.titles[doc]}</b>
              <span lang={own ? undefined : 'en'}>{texts[doc].lead}</span>
            </a>
          ))}
        </div>
      </main>
    </Page>
  );
}

/** One document: its title and dates, its key points, its contents beside the text, the others at its foot. */
export function LegalDocument({ locale, doc }: { locale: Locale; doc: LegalDoc }) {
  const t = messagesOf(locale).legal;
  const { texts, own } = textsOf(locale);
  const text: Doc = texts[doc];
  // The English text in another language's page is marked as English, for a screen reader and a translator.
  const lang = own ? undefined : 'en';
  const toc = (
    <ol>
      {text.sections.map((section, i) => (
        <li key={section.id}>
          <a href={`#${section.id}`}>
            <span className={s.num}>{i + 1}</span>
            <span lang={lang}>{section.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <Page locale={locale}>
      <main id="main">
        <Hero locale={locale} page={doc} title={t.titles[doc]} lead={text.lead} lang={lang} />
        {doc === 'contact' && (
          <div className={s.field}>
            <Contacts locale={locale} />
          </div>
        )}
        {/* Where RXN is closed, read in seconds: the text below binds. */}
        {doc === 'restricted' && (
          <div className={s.field}>
            <RestrictedGlance locale={locale} />
          </div>
        )}
        <div className={s.body}>
          <aside className={s.side}>
            <nav className={s.toc} aria-label={t.contents}>
              <h2>{t.contents}</h2>
              {toc}
            </nav>
            <details className={s.tocPhone}>
              <summary>
                {t.contents}
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                </svg>
              </summary>
              <nav aria-label={t.contents}>{toc}</nav>
            </details>
          </aside>
          <article className={s.text} lang={lang}>
            <section className={s.points} aria-label={t.points}>
              <h2 lang={own ? undefined : locale}>{t.points}</h2>
              <ul>
                {text.points.map((point, i) => (
                  <li key={i}>
                    <Text text={point} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
            {text.sections.map((section, i) => (
              <section key={section.id} id={section.id} className={s.section} aria-labelledby={`${section.id}-title`}>
                {/* An older anchor merged into this section: its links land here. */}
                {section.also?.map((id) => <span key={id} id={id} className={s.also} aria-hidden="true" />)}
                <h2 className={s.h2} id={`${section.id}-title`}>
                  <span className={s.num}>{i + 1}</span>
                  {section.title}
                </h2>
                {section.blocks.map((block, j) => (
                  <BlockOf key={j} block={block} locale={locale} />
                ))}
              </section>
            ))}
            <Others locale={locale} page={doc} />
          </article>
        </div>
      </main>
    </Page>
  );
}
