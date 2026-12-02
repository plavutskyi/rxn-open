'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { searchDocs, type SearchEntry } from '@/lib/docs/search';
import s from './docs.module.css';

/**
 * The docs' search: every part of every chapter in the page's language, found as you type, opened with «/» or
 * Ctrl K / ⌘ K; ↑ ↓ and Enter pick, Escape closes. The index is the server's (`lib/docs/search.ts`), handed down whole:
 * nothing is asked of the network. Without a script the field stays and the menu beside it does the work.
 */
export function DocsSearch({ entries }: { entries: readonly SearchEntry[] }) {
  const t = useT('docs');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const results = useMemo(() => searchDocs(entries, query), [entries, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((event.key === '/' && !typing) || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
        event.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setActive(0), [query]);

  const go = (href: string) => {
    window.location.assign(href);
  };

  const shown = open && query.trim().length > 0;
  return (
    <div className={s.search} role="search">
      <label className={s.searchField}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
        </svg>
        <span className={s.visuallyHidden}>{t('search.label')}</span>
        <input
          ref={input}
          type="search"
          value={query}
          placeholder={t('search.placeholder')}
          aria-keyshortcuts="/ Control+K Meta+K"
          aria-controls={list}
          aria-expanded={shown}
          aria-autocomplete="list"
          role="combobox"
          aria-activedescendant={shown && results[active] ? `${list}-${active}` : undefined}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false);
              input.current?.blur();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (event.key === 'Enter' && results[active]) {
              event.preventDefault();
              go(results[active].href);
            }
          }}
        />
        <kbd aria-hidden="true">/</kbd>
      </label>
      {shown && (
        <div className={s.results}>
          <p className={s.visuallyHidden} aria-live="polite">
            {t('search.count', { n: results.length })}
          </p>
          {results.length === 0 ? (
            <p className={s.resultsEmpty}>{t('search.empty', { query: query.trim() })}</p>
          ) : (
            <ul id={list} role="listbox" aria-label={t('search.label')}>
              {results.map((r, i) => (
                <li key={r.href} id={`${list}-${i}`} role="option" aria-selected={i === active}>
                  <a
                    href={r.href}
                    className={i === active ? s.resultOn : undefined}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    <span className={s.resultWhere}>
                      {r.chapter}
                      {r.heading !== r.chapter && <> · {r.heading}</>}
                    </span>
                    <span className={s.resultText}>{r.snippet}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
