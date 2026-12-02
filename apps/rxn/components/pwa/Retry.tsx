'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { OFFLINE_PATH, START_URL } from '@/lib/pwa/app';

/** How often the page asks whether the line is back while it says «No connection». */
const PROBE_MS = 5_000;

/** Back to the page asked for — the one «No connection» stands in for; opened at its own address, the terminal. */
function back() {
  if (location.pathname === OFFLINE_PATH) location.replace(START_URL);
  else location.reload();
}

/** Whether this site answers: a plain request the service worker leaves to the network, never a kept copy. */
async function siteAnswers(): Promise<boolean> {
  try {
    const response = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
    return response.status < 500;
  } catch {
    return false;
  }
}

/**
 * «Try again» on «No connection»: the page asked for once more — and by itself as soon as the site answers again. The
 * browser's «online» can come before the line truly works, so the page reloads only once a request has gone through.
 */
export function Retry({ className }: { className?: string }) {
  const t = useT('pwa');
  useEffect(() => {
    let busy = false;
    const probe = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      if (await siteAnswers()) back();
      busy = false;
    };
    const timer = setInterval(probe, PROBE_MS);
    window.addEventListener('online', probe);
    document.addEventListener('visibilitychange', probe);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', probe);
      document.removeEventListener('visibilitychange', probe);
    };
  }, []);
  return (
    <button type="button" className={className} onClick={back}>
      {t('offline.retry')}
    </button>
  );
}
