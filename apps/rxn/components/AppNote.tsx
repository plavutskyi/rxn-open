'use client';

import { useEffect } from 'react';
import { chosenHere, rememberLocale } from '@/i18n/choice';
import { localePath } from '@/i18n/config';
import { appLanguageOf } from '@/lib/app-language';
import { ANDROID_APP, APP_PARAM, launchedByApp, markApp, rememberApp } from '@/lib/app-shell';

/**
 * RXN for Android opened a page of rxn.gg — the terminal, the landing, the docs, the points from a link: the tab
 * notes the app and the address loses its word, so every page it goes on to is the app's. Mounted once, in the root
 * layout: every page Next draws. The HTML that route handlers write whole (/markets, /news) has no layout and does not
 * note it — a link from the app into one of them opens the terminal after it in the browser's mode. Draws nothing; the
 * page's root is marked (`html[data-app]`) for the styles that are the app's alone.
 *
 * The app's first launch opens in the phone's own language (`lib/app-language.ts`): the server moves the pages it
 * draws per request before they are seen (`middleware.ts`); a page built once, or one the app is only the referrer of,
 * is moved here — the choice kept, the app's word still in the address for the page it opens.
 */
export function AppNote() {
  useEffect(() => {
    try {
      const theirs = appLanguageOf({ app: launchedByApp(location.search, document.referrer), chosen: chosenHere(), pathname: location.pathname, languages: navigator.languages ?? [] });
      if (theirs) {
        // The app first: known only as the referrer, it would be lost with this page. Its word rides on in the address.
        rememberApp(window);
        rememberLocale(theirs);
        const url = new URL(location.href);
        url.searchParams.set(APP_PARAM, ANDROID_APP);
        location.replace(localePath(theirs, url.pathname + url.search + url.hash));
        return;
      }
    } catch {
      /* No cookie to read or write: the page stays as it is. */
    }
    const app = rememberApp(window);
    markApp(document.documentElement, app);
  }, []);
  return null;
}
