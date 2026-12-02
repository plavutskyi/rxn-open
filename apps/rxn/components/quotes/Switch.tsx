'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useT } from '@/i18n/client';
import { searchQuotes, type Quote } from '@/engine/screen';
import { ChevronGlyph } from './glyphs';
import { KindTag, moveClass, useDismiss, useFigures } from './parts';
import { useQuotes } from './useQuotes';
import s from './desk.module.css';

/**
 * A market picker with the quotes' search, for what makes a rule on a market (the alerts). The desk's own ways
 * to a coin — a ticker typed anywhere, a window's market on its tab, the lock of its kind, its colour — are the desk's
 * (`components/workspace`), one of each for every window.
 */

const MOST_OPTIONS = 40;

/** The search's results as options: the best first, each market once. */
function useOptions(text: string, filter?: (q: Quote) => boolean): readonly Quote[] {
  const { quotes } = useQuotes();
  return useMemo(() => searchQuotes(filter ? quotes.filter(filter) : quotes, text).slice(0, MOST_OPTIONS), [quotes, text, filter]);
}

/** One list of options under a field, the one under the arrows lit. */
function Options({ id, options, at, onPick, empty }: { id: string; options: readonly Quote[]; at: number; onPick: (q: Quote) => void; empty: string }) {
  const fig = useFigures();
  if (!options.length) return <div className={s.popNote}>{empty}</div>;
  return (
    <div className={s.popList} role="listbox" id={id}>
      {options.map((q, i) => (
        <button key={q.coin} type="button" role="option" id={`${id}-${i}`} aria-selected={i === at} className={s.option} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(q)}>
          <span className={s.coin}>
            <span className={s.base}>{q.base}</span>
            <KindTag quote={q} />
            {q.name !== q.base && <span className={`${s.faint} ${s.cell}`}>{q.name}</span>}
          </span>
          <span className={s.num}>{fig.price(q)}</span>
          <span className={`${s.num} ${moveClass(q.change24h)}`} style={{ minWidth: 52 }}>
            {fig.pct(q.change24h)}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Arrows move along the options, Enter picks the lit one, Escape gives up. */
function useArrows(count: number, onEnter: (at: number) => void, onEscape: () => void) {
  const [at, setAt] = useState(0);
  useEffect(() => setAt(0), [count]);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (count) setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : count - 1)) % count);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onEnter(at);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onEscape();
    }
  };
  return { at, onKeyDown };
}

/**
 * A market picker: the market picked, and — pressed — the same search as the quotes; `kind` keeps the options to one
 * type. The alerts make a rule on the market it holds; a window's own market is switched from its tab (the desk's one
 * search), never here.
 */
export function CoinSwitch({ quote, onPick, kind }: { quote: Quote | null; onPick: (quote: Quote) => void; kind?: 'perp' | 'spot' }) {
  const t = useT('quotes');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const filter = useMemo(() => (kind ? (q: Quote) => q.kind === kind : undefined), [kind]);
  const options = useOptions(text, filter);
  const current = quote ?? undefined;
  const pick = (q: Quote) => {
    onPick(q);
    setOpen(false);
    setText('');
  };
  const arrows = useArrows(
    options.length,
    (at) => options[at] && pick(options[at]!),
    () => setOpen(false),
  );
  useDismiss(open, () => setOpen(false), boxRef);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  const name = current?.base ?? '—';
  return (
    <div ref={boxRef} style={{ position: 'relative' }} data-keys>
      <button type="button" className={s.switch} aria-haspopup="listbox" aria-expanded={open} aria-label={t('coinSwitch.label', { coin: name })} onClick={() => setOpen(!open)}>
        {name}
        {current && <KindTag quote={current} />}
        <ChevronGlyph />
      </button>
      {open && (
        <div className={s.pop} style={{ top: 30, left: 0 }}>
          <div style={{ padding: 8 }}>
            <input
              ref={field}
              className={s.field}
              value={text}
              placeholder={t('coinSwitch.search')}
              aria-label={t('coinSwitch.search')}
              role="combobox"
              aria-expanded
              aria-controls={id}
              aria-activedescendant={options.length ? `${id}-${arrows.at}` : undefined}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={arrows.onKeyDown}
            />
          </div>
          <Options id={id} options={options} at={arrows.at} onPick={pick} empty={t('ticker.none')} />
        </div>
      )}
    </div>
  );
}
