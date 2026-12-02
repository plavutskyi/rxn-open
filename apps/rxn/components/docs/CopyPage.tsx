'use client';

import { useEffect, useState } from 'react';
import s from './docs.module.css';

type Words = Readonly<{ copy: string; copied: string; label: string; markdown: string; markdownLabel: string }>;

/**
 * «Copy page» beside a chapter's date: the chapter as Markdown, as its own address answers it (`/docs/<chapter>.md`), put
 * on the clipboard in one tap — for an AI or a note. The Markdown is fetched as the tap is made and handed to the
 * clipboard as a promise, so Safari keeps the tap's permission while it loads. The link beside it opens the same text,
 * and works without a script.
 */
export function CopyPage({ src, words }: { src: string; words: Words }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1_600);
    return () => clearTimeout(timer);
  }, [done]);
  const copy = () => {
    const text = fetch(src).then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))));
    let wrote: Promise<void>;
    try {
      wrote = typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write ? navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]) : text.then((t) => navigator.clipboard.writeText(t));
    } catch {
      wrote = text.then((t) => navigator.clipboard.writeText(t));
    }
    wrote.then(
      () => setDone(true),
      () => undefined,
    );
  };
  return (
    <span className={s.pageTools}>
      <button type="button" className={s.pageTool} onClick={copy} aria-label={words.label} title={words.label}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          {done ? <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M5.5 5.5V3.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M3.5 5.5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />}
        </svg>
        <span aria-live="polite">{done ? words.copied : words.copy}</span>
      </button>
      <a className={s.pageTool} href={src} aria-label={words.markdownLabel} title={words.markdownLabel}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 4.5h12v7H2zM4.5 9.5v-3l1.5 1.8 1.5-1.8v3M11 6.5v3M9.8 8.3l1.2 1.2 1.2-1.2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {words.markdown}
      </a>
    </span>
  );
}
