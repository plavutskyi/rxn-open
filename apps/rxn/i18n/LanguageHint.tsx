'use client';

import { useEffect, useState } from 'react';
import { chooseLocale, chosenHere, rememberLocale } from './choice.ts';
import { HINT_ATTR, hintOn, splitLocale, type Locale } from './config.ts';
import { HINT } from './words-hint.ts';
import s from './language-hint.module.css';

/**
 * The one suggestion of a language: a person whose browser reads a language the site speaks, on an English
 * page (never the terminal, never a page already in a language — `hintOn`), is offered theirs once, in their own words. Never a move by itself: a crawler, or anyone who says no, reads
 * the page at its address. Either answer is kept (`choice.ts`), so it is never asked again. A strip over the page, in
 * its flow (`Root.tsx`): it covers nothing. Its place is kept from the first paint where the bar's script has marked the
 * page (`HINT_ATTR`), so it pushes nothing down when it comes; a mark this reading does not confirm is taken off.
 */
export function LanguageHint({ locale }: { locale: Locale }) {
  const [offer, setOffer] = useState<Locale | null>(null);
  useEffect(() => {
    const next = hintOn(locale, splitLocale(location.pathname).path, navigator.languages?.length ? navigator.languages : [navigator.language], chosenHere());
    setOffer(next);
    if (!next) document.documentElement.removeAttribute(HINT_ATTR);
  }, [locale]);
  if (!offer) return <div className={s.slot} />;
  const words = HINT[offer];
  return (
    <div className={s.slot}>
    <div className={s.hint} role="region" aria-label={words.line} lang={offer}>
      <span className={s.line}>{words.line}</span>
      <button type="button" className={s.go} onClick={() => chooseLocale(offer)}>
        {words.go}
      </button>
      <button
        type="button"
        className={s.close}
        aria-label={words.close}
        onClick={() => {
          rememberLocale(locale);
          document.documentElement.removeAttribute(HINT_ATTR);
          setOffer(null);
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
    </div>
    </div>
  );
}
