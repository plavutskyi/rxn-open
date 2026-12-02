'use client';

import { useEffect, useState } from 'react';
import s from './docs.module.css';

/** The address's copy button; without a script the address stays plain text to select. */
export function CopyAddress({ value, words }: { value: string; words: Readonly<{ copy: string; copied: string; label: string }> }) {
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
      {done ? words.copied : words.copy}
    </button>
  );
}
