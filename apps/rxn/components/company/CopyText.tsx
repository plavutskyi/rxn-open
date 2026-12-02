'use client';

import { useEffect, useState } from 'react';
import s from './company.module.css';

/**
 * A copy button for a value shown beside it; without a script the value stays plain text to select. With `short`, a phone
 * shows the value short on the button itself: the whole button copies the whole value.
 */
export function CopyText({ value, words, short }: { value: string; words: Readonly<{ copy: string; copied: string; label: string }>; short?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1_600);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <button
      type="button"
      className={s.copy}
      aria-label={words.label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => setDone(true),
          () => undefined,
        );
      }}
    >
      {short && (
        <code className={s.addressShort} aria-hidden="true">
          {short}
        </code>
      )}
      <span aria-live="polite">{done ? words.copied : words.copy}</span>
    </button>
  );
}
