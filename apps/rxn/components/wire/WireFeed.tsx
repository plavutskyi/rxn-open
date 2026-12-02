'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useFormat, useLocale, useT } from '@/i18n/client';
import type { WireItem } from '@/lib/calendar/wire';
import { ensureWire, feedOfMany, missedOf, readHeld, useWire } from '@/lib/wire/client';
import { linkOf } from '@/lib/wire/line';
import { agoOf, sayOf, stampOf, symbolOf } from './words';
import w from './wire.module.css';

type Scope = 'mine' | 'all';
type View = 'plain' | 'detailed';

/** One fact of the feed: its sentence and time; a tap opens its source and, where it says more, the source's own words. */
function Row({ item, view, now, many }: { item: WireItem; view: View; now: number; many: boolean }) {
  const t = useT('marketWire');
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const sentence = sayOf(item, t, f, now);
  const link = linkOf(item.source.url);
  return (
    <li className={w.row} data-kind={item.kind} data-view={view}>
      <button type="button" className={w.rowHead} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {view === 'detailed' ? (
          <>
            <span className={w.rowStamp}>{stampOf(item.at, f)}</span>
            <span className={w.tag}>{t(`kind.${item.kind}`)}</span>
          </>
        ) : (
          <span className={w.dot} aria-hidden="true" />
        )}
        <span className={w.rowText}>
          {many && <b className={w.coin}>{symbolOf(item.coin)}</b>}
          {sentence}
        </span>
        <span className={w.rowAgo}>{agoOf(item.at, now, f)}</span>
      </button>
      {open && (
        <div className={w.rowMore}>
          <p>
            <span className={w.dim}>{t('feed.source')}: </span>
            {link ? (
              <a href={link.href} {...(link.internal ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
                {item.source.name}
              </a>
            ) : (
              item.source.name
            )}
            {item.timed === 'read' && <span className={w.dim}> · {t('feed.read')}</span>}
          </p>
          {(item.kind === 'filing' || view === 'detailed') && item.title !== sentence && (
            <p lang="en">
              <span className={w.dim}>{t('feed.original')}: </span>
              {item.title}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/** What can take the keyboard inside the feed: its buttons and links, in order. */
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** The page's Long and Short on a phone: the feed's sheet rests on them, never over them. */
const TICKET = '[data-phone-actions]';

/**
 * Where the feed stands, from the line it opens from — drawn over the page (a portal), so no block around the chart
 * clips it. On a desk, a panel under the line, as tall as the window leaves below it. On a phone, a sheet whose foot is
 * the top of Long and Short (or of the bar's tabs, where those are not shown): the ticket stays in sight and a tap away.
 */
function useGeometry(anchor: RefObject<HTMLElement | null>, place: 'desk' | 'phone'): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const line = anchor.current?.getBoundingClientRect();
      const height = window.innerHeight;
      if (place === 'desk') {
        if (!line) return setStyle(null);
        const top = Math.round(line.bottom + 4);
        setStyle({ top, left: Math.round(line.left + 8), width: Math.round(Math.min(560, line.width - 16)), maxHeight: Math.max(160, Math.min(460, height - top - 12)) });
        return;
      }
      const ticket = document.querySelector(TICKET)?.getBoundingClientRect();
      const foot = ticket && ticket.height > 0 ? ticket.top : height - 60;
      const bottom = Math.max(0, Math.round(height - foot));
      setStyle({ bottom, maxHeight: Math.max(200, Math.round(foot - 56)) });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [anchor, place]);
  return style;
}

/**
 * The full feed: this market's facts of the last days and the days ahead — or those of every position held —
 * coming soonest first, then newest first; plain sentences or a dense list with the time and the type. On a desk a
 * panel under the line over the chart; on a phone a sheet that rests on Long and Short. Escape, the close button or a
 * tap outside closes it — a tap on Long or Short closes it and trades, as it would without it. On a phone the sheet
 * holds the keyboard while it is open (Tab and Shift+Tab go round inside it); the line takes it back when it closes.
 */
export function WireFeed({ coin, place, pro, onClose, anchor }: { coin: string; place: 'desk' | 'phone'; pro: boolean; onClose: () => void; anchor: RefObject<HTMLElement | null> }) {
  const t = useT('marketWire');
  const lang = useLocale();
  const [scope, setScope] = useState<Scope>('mine');
  const [view, setView] = useState<View>(pro ? 'detailed' : 'plain');
  const [now, setNow] = useState(() => Date.now());
  const panel = useRef<HTMLDivElement>(null);
  const geometry = useGeometry(anchor, place);
  const held = useWire((st) => st.held);
  const coins = useMemo(() => (scope === 'all' && held && held.coins.length ? held.coins : [coin]), [scope, held, coin]);
  const entries = useWire((st) => st.entries);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (scope === 'all') void readHeld();
  }, [scope]);
  useEffect(() => {
    for (const c of coins) ensureWire(c, lang);
  }, [coins, lang]);

  /* The keyboard goes into the feed once, as it opens; Escape and a tap outside it close it. */
  const closing = useRef(onClose);
  closing.current = onClose;
  /* Closing — by Escape, the close button or a tap away: the sheet lets the keyboard go to the line (or to Long and Short). */
  const leaving = useRef(false);
  const leave = () => {
    leaving.current = true;
    closing.current();
  };
  /* Once it stands where it belongs (a hidden element takes no focus). */
  const focused = useRef(false);
  useEffect(() => {
    if (!geometry || focused.current) return;
    focused.current = true;
    panel.current?.focus();
  }, [geometry]);
  useEffect(() => {
    const onClose = leave;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      /* The phone's sheet is modal: the keyboard goes round inside it. */
      if (event.key !== 'Tab' || place !== 'phone' || !panel.current) return;
      const all = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!all.length) return;
      const first = all[0]!;
      const last = all[all.length - 1]!;
      const inside = panel.current.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    /* Focus that leaves the sheet some other way (a screen reader's own move) is brought back to it. */
    const held = (event: FocusEvent) => {
      if (leaving.current || place !== 'phone' || !panel.current) return;
      const target = event.target as Node | null;
      if (target && !panel.current.contains(target)) panel.current.focus();
    };
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target)) return;
      /* The line itself toggles the feed: its own click closes it. */
      if ((target as Element).closest?.('[data-wire-line]') && place === 'desk') return;
      onClose();
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', held);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', held);
    };
  }, [place]);

  const items = feedOfMany(entries, coins, lang, now);
  const ahead = items.filter((i) => i.at > now);
  const past = items.filter((i) => i.at <= now);
  const states = coins.map((c) => entries[`${lang}|${c}`]);
  const reading = states.some((e) => !e || (e.status === 'loading' && !e.answer));
  const failed = !reading && states.every((e) => e?.status === 'failed' && !e.answer);
  const unread = states.reduce((n, e) => n + (e?.answer?.unread.length ?? 0), 0);
  /* The page's last read failed and the feed shows the answer before it: said, as the line's mark says it. */
  const missed = states.some((e) => missedOf(e ?? null));
  const many = coins.length > 1;
  const noneHeld = scope === 'all' && held !== null && held.coins.length === 0;

  const body = (
    <div
      ref={panel}
      className={w.feed}
      data-place={place}
      data-wire-feed=""
      role="dialog"
      aria-modal={place === 'phone' ? true : undefined}
      aria-label={t('feed.title')}
      tabIndex={-1}
      style={geometry ?? { visibility: 'hidden' }}
    >
      {place === 'phone' && <span className={w.grip} aria-hidden="true" />}
      <div className={w.feedHead}>
        <p className={w.feedTitle}>
          {t('feed.title')} <span className={w.dim}>· {many ? t('feed.all') : symbolOf(coin)}</span>
        </p>
        <button type="button" className={w.close} aria-label={t('feed.close')} onClick={leave}>
          <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
          </svg>
        </button>
      </div>
      <div className={w.controls}>
        <div className={w.seg} role="radiogroup" aria-label={t('feed.scope')}>
          {(['mine', 'all'] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={scope === s} className={w.segButton} onClick={() => setScope(s)}>
              {t(`feed.${s}`)}
            </button>
          ))}
        </div>
        <div className={w.seg} role="radiogroup" aria-label={t('feed.view')}>
          {(['plain', 'detailed'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className={w.segButton} onClick={() => setView(v)}>
              {t(`feed.${v}`)}
            </button>
          ))}
        </div>
      </div>
      <div className={w.feedBody}>
        {noneHeld && <p className={w.notice}>{t('feed.allNone')}</p>}
        {reading && !items.length && <p className={w.notice}>{t('feed.reading')}</p>}
        {failed && <p className={w.notice}>{t('feed.failed')}</p>}
        {!reading && !failed && !items.length && <p className={w.notice}>{t('feed.empty')}</p>}
        {ahead.length > 0 && (
          <section>
            <h3 className={w.group}>{t('feed.next')}</h3>
            <ul className={w.list}>
              {ahead.map((item) => (
                <Row key={item.id} item={item} view={view} now={now} many={many} />
              ))}
            </ul>
          </section>
        )}
        {past.length > 0 && (
          <section>
            <h3 className={w.group}>{t('feed.latest')}</h3>
            <ul className={w.list}>
              {past.map((item) => (
                <Row key={item.id} item={item} view={view} now={now} many={many} />
              ))}
            </ul>
          </section>
        )}
        {unread > 0 && <p className={w.note}>{t('feed.unread', { count: unread })}</p>}
        {missed && <p className={w.note}>{t('line.partly')}</p>}
      </div>
      <p className={w.foot}>{t('feed.note')}</p>
    </div>
  );

  /* Over the page, so no block around the chart clips it; on a phone a backdrop over all but Long and Short. */
  if (place === 'desk') return createPortal(body, document.body);
  return createPortal(
    <div className={w.sheetLayer}>
      <div className={w.backdrop} aria-hidden="true" style={geometry ? { bottom: geometry.bottom } : undefined} />
      {body}
    </div>,
    document.body,
  );
}
