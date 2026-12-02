'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { usePractice } from '@/lib/practice/store';
import { WIRE_PAGE, ensureWire, itemsNow, lineStateOf, nextOf, useWireOf } from '@/lib/wire/client';
import { useSimpleShown } from '../simple/view';
import { WireFeed } from './WireFeed';
import { agoOf, sayOf, stampOf, symbolOf } from './words';
import w from './wire.module.css';

/** The page's clock for the line's «18 hours ago»: once a minute is enough. */
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** How long the line waits for its style sheet before it shows anyway: a sheet that never comes must not hide the line. */
const STYLE_WAIT_MS = 5_000;

/**
 * Whether the line's own style sheet has applied (`--wire-styled` on `.line`). The line is a client-only chunk whose
 * sheet comes a moment after its script: until it applies, the line is drawn unseen (its slot's room is the page's, so
 * nothing moves) — never a frame of an unstyled line, where the quiet mark is a bare 10 px glyph and the fact a run of text.
 */
function useStyled(root: RefObject<HTMLElement | null>): boolean {
  const [styled, setStyled] = useState(false);
  useLayoutEffect(() => {
    if (styled) return;
    const start = performance.now();
    let frame = 0;
    const check = () => {
      const el = root.current;
      const applied = el !== null && getComputedStyle(el).getPropertyValue('--wire-styled').trim() === '1';
      if (applied || performance.now() - start > STYLE_WAIT_MS) return setStyled(true);
      frame = requestAnimationFrame(check);
    };
    check();
    return () => cancelAnimationFrame(frame);
  }, [root, styled]);
  return styled;
}

/**
 * The market wire's line: beside the chart, the one fact that matters most on this market now — a report due,
 * a release, a listing, a funding record, a big move, a filing, an article — in one line with how long ago (or until),
 * the whole of it a tap to the full feed. It stands in its slot (`door.tsx`), whose room is the page's from the start.
 * The line is always the freshest fact read: a source that did not answer beside it is a quiet mark (its words in the
 * tooltip, read out with the line, counted in the feed), never text in the fact's place. The slot never folds and never
 * stands empty: with nothing fresh the line calmly offers the soonest fact still ahead («in 4 days»); with none ahead —
 * or while the first answer is on its way, or when nothing could be read — it is the feed's door, «News and events» with
 * how many facts the feed holds (and the quiet mark when a source did not answer). Coming up, Latest and All my positions
 * stay a tap away whatever the market's day.
 * Plain for a newcomer (the simple ticket), the type and the exact time for a professional; the same facts.
 */
export function WireLine({ coin, place }: { coin: string; place: 'desk' | 'phone' }) {
  const t = useT('marketWire');
  const f = useFormat();
  const lang = useLocale();
  const now = useMinute();
  const practice = usePractice((st) => st.on);
  const pro = !useSimpleShown(coin, practice);
  const entry = useWireOf(coin, lang);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const styled = useStyled(root);

  /* Read when the market is chosen, then again every few minutes while the page is in sight. */
  useEffect(() => {
    ensureWire(coin, lang);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') ensureWire(coin, lang);
    }, WIRE_PAGE.everyMs);
    const back = () => document.visibilityState === 'visible' && ensureWire(coin, lang);
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [coin, lang]);

  /* A part unread, or the read failed: asked again after `failedMs`, not two minutes later with the regular read. */
  const holed = entry?.status === 'failed' || (entry?.status === 'ready' && (entry.answer?.unread.length ?? 0) > 0);
  useEffect(() => {
    if (!holed) return;
    const timer = setTimeout(() => document.visibilityState === 'visible' && ensureWire(coin, lang), WIRE_PAGE.failedMs + 500);
    return () => clearTimeout(timer);
  }, [holed, coin, lang, entry?.at]);

  /* Another market, the feed of the last one closes. */
  useEffect(() => setOpen(false), [coin]);

  /* The clock of the line is the page's: an answer a while old is read as of now (`lineStateOf`). */
  const at = Math.max(now, entry?.at ?? 0);
  const state = lineStateOf(entry, at);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const market = symbolOf(coin);
  const answer = entry?.answer ?? null;
  /* The fresh fact; else, calmly, the soonest one still ahead; else none — and the line is the feed's door. */
  const fact = state?.kind === 'item' ? state.item : null;
  const next = state?.kind === 'nothing' ? nextOf(answer, at) : null;
  const item = fact ?? next;
  const view = fact ? 'fact' : next ? 'next' : 'door';
  const count = state?.kind === 'unread' ? 0 : itemsNow(answer, at).length;
  const others = item ? Math.max(0, count - 1) : 0;
  /* A source did not answer, yet something was read — or nothing could be read at all: the quiet mark, never the text. */
  const partly = state?.kind === 'unread' || ((state?.kind === 'item' || state?.kind === 'nothing') && state.partly);
  const mark = state?.kind === 'unread' ? t('line.unread', { market }) : partly ? t('line.partly') : '';
  const sentence = item ? sayOf(item, t, f, now) : t('feed.title');
  const aria = item
    ? [t('line.aria', { market, line: sentence }), others > 0 ? t('line.moreAria', { count: others }) : '']
    : [t('line.doorAria', { market }), count > 0 ? t('line.countAria', { count }) : ''];
  return (
    <div ref={root} className={w.line} data-place={place} data-wire-line="" data-state={state?.kind ?? 'reading'} data-view={view} data-partly={partly ? '' : undefined} data-styled={styled ? '' : undefined} style={styled ? undefined : { visibility: 'hidden' }}>
      <button
        ref={button}
        type="button"
        className={w.lineButton}
        data-kind={item?.kind ?? 'door'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={[...aria, mark].filter(Boolean).join(' ')}
        onClick={() => setOpen((v) => !v)}
      >
        {item && pro ? <span className={w.tag}>{t(`kind.${item.kind}`)}</span> : <span className={w.dot} aria-hidden="true" />}
        <span className={w.text}>{sentence}</span>
        {item && (
          <span className={w.when}>
            <span>
              {pro && <span className={w.stamp}>{stampOf(item.at, f)} · </span>}
              {agoOf(item.at, now, f)}
            </span>
          </span>
        )}
        {/* A source did not answer this time (or none did): a small mark, its words in the tooltip and read out with the line; the feed counts the sources. */}
        {partly && (
          <span className={w.partly} title={mark} aria-hidden="true" data-wire-partly="">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <path d="M5 1a4 4 0 0 1 0 8z" fill="currentColor" />
            </svg>
          </span>
        )}
        {/* The feed holds more than this one fact: said on a phone too, beside the chevron that opens it. */}
        {others > 0 && (
          <span className={w.more} data-wire-more="">
            {t('line.more', { count: others })}
          </span>
        )}
        {/* The door: how many facts the feed holds, when it holds any. */}
        {!item && count > 0 && (
          <span className={w.more} data-wire-count="">
            {f.number(count)}
          </span>
        )}
        <svg className={w.chevron} width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && <WireFeed coin={coin} place={place} pro={pro} onClose={close} anchor={button} />}
    </div>
  );
}
