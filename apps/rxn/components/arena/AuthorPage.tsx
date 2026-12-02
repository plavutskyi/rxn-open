import type { Metadata } from 'next';
import { localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { getT } from '@/i18n/server';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import s from '../account/page.module.css';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { AuthorDoor } from './Author';
import { ArenaWordsProvider } from './words';
import a from './arena.module.css';

/**
 * rxn.gg/bots/<id>/author: the author's door to their bot's page. The same page for every id — nothing of a listing,
 * not even whether there is one: the author connects the wallet that runs the bot, and the server hands that wallet
 * alone the words to publish the page or take it down (`AuthorDoor`).
 */
export function AuthorPage({ locale, id }: { locale: Locale; id: string }) {
  const t = getT(locale, 'arenaBots');
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" back={BOTS_PAGE_PATH} wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <ArenaWordsProvider words={messagesOf(locale).arenaBots}>
        <main className={a.main} data-author-page="">
          <p className={a.crumbs}>
            <a href={localePath(locale, BOTS_PAGE_PATH)}>{t('eyebrow')}</a> / {t('authorTitle')}
          </p>
          <header className={a.head}>
            <div className={a.title}>
              <h1 className={a.h1}>{t('doorTitle')}</h1>
              <p className={a.byline}>{t('doorLine', { path: `/bots/${id}` })}</p>
            </div>
          </header>
          <div className={a.rest}>
            <AuthorDoor id={id} folded={false} />
          </div>
        </main>
      </ArenaWordsProvider>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** Never in a search: the door says nothing of a bot. */
export function authorMetadata(locale: Locale): Metadata {
  return { title: getT(locale, 'arenaBots')('doorTitle'), robots: { index: false, follow: false } };
}
