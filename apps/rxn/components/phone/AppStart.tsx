'use client';

import { useLayoutEffect } from 'react';
import { useHref } from '@/i18n/client';
import { inAndroidApp, launchedByApp } from '@/lib/app-shell';
import { runsInstalled } from '@/lib/pwa/install';
import { TERMINAL_PATH } from '@/lib/route';

/**
 * RXN as an installed app starts on Trade, never on the landing: a home-screen app (the manifest's
 * `display: standalone`) or RXN for Android (the Trusted Web Activity's word, `lib/app-shell.ts`) that lands on `/` — an old
 * install's start, the mark's «home» — goes on to the terminal in the page's language, the address's words kept. The
 * landing waits unseen meanwhile (`./landing-hidden.ts`): in an app it is never a first screen. Draws nothing.
 */
export function AppStart() {
  const href = useHref();
  useLayoutEffect(() => {
    let app = false;
    try {
      app = runsInstalled(window) || inAndroidApp() || launchedByApp(location.search, document.referrer);
    } catch {
      app = false;
    }
    if (app) location.replace(`${href(TERMINAL_PATH)}${location.search}${location.hash}`);
  }, [href]);
  return null;
}
