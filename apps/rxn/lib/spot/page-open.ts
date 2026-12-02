'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { SPOT_PATH, spotPageAnswered } from './switch';

/**
 * Whether this deployment serves rxn.gg/spot: its switch is the server's (`RXN_SPOT_PAGE`), read where the
 * page is drawn, so the terminal asks the page once a visit — a page that is off answers from the terminal's address
 * instead (a redirect), and the terminal then offers no way to a page that would only send it back here.
 *
 * Asked at the page's address in the visitor's own language and judged by where the answer came from (`spotPageAnswered`):
 * a visitor who chose a language is sent from `/spot` to `/uk/spot` (`lib/route.ts` `languageDoorOf`), and that
 * redirect is the page answering, not the page being off. An ask that fails — a line dropped, a deployment mid-change —
 * says nothing either way: the terminal keeps what it showed and asks again on its next visit.
 */
const asked = new Map<string, Promise<boolean | null>>();

function ask(path: string): Promise<boolean | null> {
  let answer = asked.get(path);
  if (!answer) {
    answer = fetch(path, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' })
      .then((response) => spotPageAnswered(response.ok, response.url))
      .catch(() => {
        asked.delete(path);
        return null;
      });
    asked.set(path, answer);
  }
  return answer;
}

/** True — the page answers; false — it does not (or `on` is false); null while it is asked, and when the ask failed. */
export function useSpotPageOpen(on: boolean): boolean | null {
  const locale = useLocale();
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void ask(localePath(locale, SPOT_PATH)).then((answer) => live && setOpen(answer));
    return () => {
      live = false;
    };
  }, [on, locale]);
  return on ? open : false;
}
