import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppNote } from '@/components/AppNote';
import { JournalEar } from '@/components/portfolio/JournalEar';
import { Pwa } from '@/components/pwa/Pwa';
import { RefMark } from '@/components/RefMark';
import { Visit } from '@/components/Visit';
import { I18nProvider, MoreWords } from '@/i18n/client';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { LanguageHint } from '@/i18n/LanguageHint';
import { browserMessages, messagesOf, wordsOf, type Messages } from '@/i18n/messages';
import { PAGE_WORDS, ROOT_WORDS, type WordsAt } from '@/i18n/page-words';
import { BRIDGE, HL, JOURNAL, NEWCOMER_PATH, PLAN, PREDICTIONS_BOTS, PRIVY, PRO_DESK, SEASON_START, SEEKER_CONNECT, SENTENCE, SPOT_TRADE, JOURNAL_PAGE, JOURNAL_INSIGHT } from '@/lib/network';
import { APP_NAME, THEME_COLOR } from '@/lib/pwa/app';
import { DESCRIPTION, SITE, TITLE } from '@/lib/site';
import { fontsOf } from '@/styles/fonts';
import '@/app/globals.css';

/**
 * The root every page of the site shares, in its language: English's at the root (`app/(site)/layout.tsx`),
 * every other language's under its prefix (`app/<lang>/layout.tsx`, scripts/locales.mjs). Two roots, one drawing: only `<html lang>`, the
 * words and the dictionary handed to the browser differ.
 */

// What a page says of itself and its address are its own (`pageMetadata`, lib/site.ts; `localizedMetadata`, i18n/meta.ts);
// this is what they all share. The preview's picture is `opengraph-image.png` and `twitter-image.png` beside the page or
// at the root of `app/` (scripts/og.mjs).
export function rootMetadata(locale: Locale): Metadata {
  const { title, description } = messagesOf(locale).meta.home;
  // English keeps the site's own slogan for the tab of a page that names none; another language its home page's words.
  const [line, about] = locale === 'en' ? [TITLE, DESCRIPTION] : [title, description];
  return {
    metadataBase: new URL(SITE),
    title: line,
    description: about,
    applicationName: 'RXN',
    openGraph: { type: 'website', siteName: 'RXN', title: line, description: about, locale: LOCALE_INFO[locale].og },
    twitter: { card: 'summary_large_image', title: line, description: about },
    // A large picture in results and Discover, a whole snippet; a page out of search says its own `robots`.
    robots: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
    // Installed on an iPhone: the whole screen under its own name, the status bar black over the ink — the page
    // starts below it, so nothing stands under the clock; prices are never read as phone numbers.
    appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'black' },
    formatDetection: { telephone: false },
  };
}

export const rootViewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const SITE_MESSAGES = new Map<Locale, Messages>();

/** A language's words as this build hands them to the browser: without the words of the features it leaves out. */
export function siteMessages(locale: Locale): Messages {
  let messages = SITE_MESSAGES.get(locale);
  if (!messages) SITE_MESSAGES.set(locale, (messages = browserMessages(locale, HL.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT)));
  return messages;
}

export function Root({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    // Scripts that run before the page wakes mark `<html>` on purpose — the language a page will suggest (`lib/bar/script.ts`),
    // the desk's layout (`lib/window/store.ts`), the terminal's theme (`lib/theme/early.ts`) — so the first frame is already
    // right. Those marks are the browser's, not the server's: React is told not to mind them on this one element.
    <html lang={LOCALE_INFO[locale].tag} className={fontsOf(locale).className} style={fontsOf(locale).style} suppressHydrationWarning>
      <body>
        {/* Every page's words — the root's parts' and the site's bar's; a section adds its own (`Words`). */}
        <I18nProvider locale={locale} messages={wordsOf(siteMessages(locale), ROOT_WORDS)}>
          {/* Over the page, in its flow: the suggestion of a language pushes the page down, never covers it. */}
          <LanguageHint locale={locale} />
          {children}
          <Pwa />
          <RefMark />
          <Visit />
          <AppNote />
          {/* The trader journal's ear on the pages that trade: only where the build has the journal's page. */}
          {JOURNAL_PAGE && <JournalEar />}
        </I18nProvider>
      </body>
    </html>
  );
}

/**
 * A section's own words, around its pages: its folder's `layout.tsx` (or the page) draws
 * `<Words locale="en" at="/docs">`, and its parts read them beside the root's. What each section adds is read from the
 * code (`i18n/page-words.ts`, `node scripts/page-words.mjs`): the root hands the browser only what every page says.
 */
export function Words({ locale, at, children }: { locale: Locale; at: WordsAt; children: ReactNode }) {
  return <MoreWords messages={wordsOf(siteMessages(locale), PAGE_WORDS[at])}>{children}</MoreWords>;
}
