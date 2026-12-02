'use client';

import { chartWords, resolutionKey, resolutionLabel, resolutionName, type ChartLang, type ChartWords } from '@ryntra/core/chart';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useT } from '@/i18n/client';
import type { Resolution } from '@/lib/chart/contract';
import { changeSetting, useSettings } from '@/lib/bar/use-settings';
import { hiddenCount, LAYER_KINDS, SHOW_ALL, type LayerKind } from '@/lib/chart/layers';
import { CANDLE_COLORS, CANDLE_STYLES, SCALE_STYLES, ZONES, useChartPrefs, type CandleColors, type CandleStyle, type ChartLook, type ScaleStyle } from '@/lib/chart/prefs';
import { useChartLang } from './lang';
import s from './chart.module.css';

/**
 * An interval's chip: the core's label (`1m`, `1 год`), but in a language a pack teaches the chart, its short unit stands
 * close to the number, as exchanges write it — `15分`, `4ч`, `1시간` — where the core puts a space before every unit that
 * is not one Latin letter.
 */
export function chipOf(r: Resolution, words: ChartWords, lang: ChartLang | null, locale: string): string {
  if (r.kind !== 'time' || lang === 'uk' || locale === 'en') return resolutionLabel(r, words);
  return `${r.span}${words.units[r.unit]}`;
}

/**
 * A pop-up's way out: a press elsewhere or Escape closes it — in the document it stands in, as a block on another monitor
 * runs in the main window's code.
 */
export function useDismiss(open: boolean, box: RefObject<HTMLElement | null>, close: (byKey: boolean) => void) {
  const closing = useRef(close);
  closing.current = close;
  useEffect(() => {
    if (!open) return;
    const page = box.current?.ownerDocument ?? document;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) closing.current(false);
    };
    // A press the whole screen took (`WindowLayer`) gave the screen back: a pop-up left open would stand at a place that is gone.
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const taken = event.defaultPrevented;
      event.preventDefault();
      closing.current(!taken);
    };
    page.addEventListener('pointerdown', away, true);
    page.addEventListener('keydown', key);
    return () => {
      page.removeEventListener('pointerdown', away, true);
      page.removeEventListener('keydown', key);
    };
  }, [open, box]);
}

/** A pop-up of the bar never runs past its block, which clips it: on a short chart it scrolls inside the room there is. */
export function useFitsBlock(open: boolean, pop: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const menu = pop.current;
    if (!open || !menu) return;
    const block = menu.closest<HTMLElement>('[data-window]') ?? menu.closest<HTMLElement>('[data-place]');
    if (block) menu.style.maxHeight = `${Math.max(120, block.getBoundingClientRect().bottom - menu.getBoundingClientRect().top - 8)}px`;
  }, [open, pop]);
}

/** The intervals by what they count, in the order a trader reads them; each group by its name's key (`chart.intervals`). */
const GROUPS: readonly (readonly ['seconds' | 'minutes' | 'hours' | 'days' | 'trades', (r: Resolution) => boolean])[] = [
  ['seconds', (r) => r.kind === 'time' && r.unit === 'second'],
  ['minutes', (r) => r.kind === 'time' && r.unit === 'minute'],
  ['hours', (r) => r.kind === 'time' && r.unit === 'hour'],
  ['days', (r) => r.kind === 'time' && (r.unit === 'day' || r.unit === 'week' || r.unit === 'month')],
  ['trades', (r) => r.kind === 'tick'],
];

const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M3 4.5 6 7.5l3-3" />
  </svg>
);

const Pin = ({ on }: { on: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <path d="m7 1.8 1.6 3.3 3.6.5-2.6 2.5.6 3.6L7 10l-3.2 1.7.6-3.6L1.8 5.6l3.6-.5z" strokeLinejoin="round" />
  </svg>
);

/**
 * The one choice of interval: the intervals the person pinned as chips — and the one on screen, pinned or not — and a
 * chevron to every interval there is, each with its star. The tick line stands first, the finest interval.
 */
export function IntervalPicker({
  frames,
  current,
  pinned,
  tick,
  onPick,
  onPin,
}: {
  frames: readonly Resolution[];
  /** The interval on screen; null on the tick line. */
  current: string | null;
  pinned: readonly string[];
  /** The tick line's chip and its way there; none where a chart has no tick line (a replay). */
  tick?: { on: boolean; onPick: () => void } | null;
  onPick: (frame: Resolution) => void;
  onPin: (key: string) => void;
}) {
  const t = useT('chart');
  const lang = useChartLang();
  const locale = useLocale();
  const WORDS = chartWords(lang ?? 'en');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useDismiss(open, box, (byKey) => {
    setOpen(false);
    if (byKey) toggle.current?.focus();
  });
  useFitsBlock(open, pop);
  const known = new Map(frames.map((r) => [resolutionKey(r), r]));
  const keys = [...pinned.filter((key) => known.has(key)), ...(current && known.has(current) && !pinned.includes(current) ? [current] : [])];
  const ordered = frames.filter((r) => keys.includes(resolutionKey(r)));
  const step = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!by || ordered.length === 0) return;
    event.preventDefault();
    const next = ordered[(at + by + ordered.length) % ordered.length]!;
    onPick(next);
    (event.currentTarget.parentElement?.querySelector(`[data-frame="${resolutionKey(next)}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div ref={box} className={s.picker}>
      <div className={s.pins} role="radiogroup" aria-label={WORDS.timeframe} data-many={ordered.length > 4 ? '' : undefined} data-crowded={ordered.length > 6 ? '' : undefined}>
        {tick && (
          <button type="button" role="radio" aria-checked={tick.on} aria-label={t('intervals.tickLabel')} className={`ryntra-chart__chip ${s.tickChip}`} onClick={tick.onPick}>
            {t('intervals.tick')}
          </button>
        )}
        {ordered.map((r, at) => {
          const key = resolutionKey(r);
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={key === current}
              aria-label={resolutionName(r, WORDS)}
              tabIndex={key === current || (current === null && at === 0) ? 0 : -1}
              className="ryntra-chart__chip"
              data-frame={key}
              data-unpinned={pinned.includes(key) ? undefined : ''}
              onClick={() => onPick(r)}
              onKeyDown={(event) => step(event, at)}
            >
              {chipOf(r, WORDS, lang, locale)}
            </button>
          );
        })}
      </div>
      <button ref={toggle} type="button" className={s.barIcon} aria-label={t('intervals.all')} title={t('intervals.all')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Chevron />
      </button>
      {open && (
        <div ref={pop} className={s.pop} role="group" aria-label={t('intervals.all')}>
          {GROUPS.map(([name, holds]) => {
            const rows = frames.filter(holds);
            if (rows.length === 0) return null;
            return (
              <section key={name} className={s.popGroup}>
                <h3 className={s.popHead}>{t(`intervals.${name}`)}</h3>
                <div className={s.popGrid}>
                  {rows.map((r) => {
                    const key = resolutionKey(r);
                    const on = pinned.includes(key);
                    return (
                      <span key={key} className={s.popFrame} data-on={key === current ? '' : undefined}>
                        <button
                          type="button"
                          className={s.popPick}
                          aria-pressed={key === current}
                          aria-label={resolutionName(r, WORDS)}
                          onClick={() => {
                            onPick(r);
                            setOpen(false);
                          }}
                        >
                          {chipOf(r, WORDS, lang, locale)}
                        </button>
                        <button type="button" className={s.popPin} data-on={on ? '' : undefined} aria-pressed={on} aria-label={t(on ? 'intervals.unpin' : 'intervals.pin', { interval: resolutionName(r, WORDS) })} onClick={() => onPin(key)}>
                          <Pin on={on} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Toggle({ label, on, onChange, disabled = false }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" className={s.setRow} role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span>{label}</span>
      <span className={s.switch} aria-hidden="true" />
    </button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.setRow} role="group" aria-label={label}>
      <span>{label}</span>
      {children}
    </div>
  );
}

function Choose<T extends string>({ items, value, onChange }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <span className={s.choose}>
      {items.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </span>
  );
}

/**
 * The chart's one quiet menu: what stands under the candles and how they are drawn, all kept on this device. Funding and
 * open interest only where the chart has room for them (`panels`).
 */
export function ChartSettings({ panels }: { panels: boolean }) {
  const t = useT('chart');
  const look = useChartPrefs((st) => st.look);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useDismiss(open, box, (byKey) => {
    setOpen(false);
    if (byKey) toggle.current?.focus();
  });
  useFitsBlock(open, pop);
  // Opened, the keyboard goes into the menu.
  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLElement>('button, select')?.focus({ preventScroll: true });
  }, [open]);
  const set = (change: Partial<ChartLook>) => useChartPrefs.getState().setLook(change);
  return (
    <div ref={box} className={s.settings}>
      <button ref={toggle} type="button" className={s.barIcon} aria-label={t('settings.label')} title={t('settings.label')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M2 4.5h6.5M12.5 4.5H14M2 11.5h1.5M7.5 11.5H14" strokeLinecap="round" />
          <circle cx="10.5" cy="4.5" r="2" />
          <circle cx="5.5" cy="11.5" r="2" />
        </svg>
      </button>
      {open && (
        <div ref={pop} className={`${s.pop} ${s.popSettings}`} role="dialog" aria-label={t('settings.label')}>
          <Toggle label={t('settings.volume')} on={look.volume} onChange={(volume) => set({ volume })} />
          {panels && <Toggle label={t('settings.funding')} on={look.funding} onChange={(funding) => set({ funding })} />}
          {panels && <Toggle label={t('settings.interest')} on={look.interest} onChange={(interest) => set({ interest })} />}
          <Toggle label={t('settings.grid')} on={look.grid} onChange={(grid) => set({ grid })} />
          <Toggle label={t('settings.spot')} on={look.spot} onChange={(spot) => set({ spot })} />
          <Row label={t('settings.candles')}>
            <Choose items={CANDLE_STYLES.map((id: CandleStyle) => [id, t(`settings.styles.${id}`)] as const)} value={look.candle} onChange={(candle) => set({ candle })} />
          </Row>
          <Row label={t('settings.scale')}>
            <Choose items={SCALE_STYLES.map((id: ScaleStyle) => [id, t(`settings.scales.${id}`)] as const)} value={look.scale} onChange={(scale) => set({ scale })} />
          </Row>
          <Row label={t('settings.colours')}>
            <span className={s.swatches}>
              {CANDLE_COLORS.map((id: CandleColors) => (
                <button key={id} type="button" className={s.swatch} data-colors={id} aria-pressed={look.colors === id} aria-label={t(`settings.colors.${id}`)} title={t(`settings.colors.${id}`)} onClick={() => set({ colors: id })}>
                  <i />
                  <i />
                </button>
              ))}
            </span>
          </Row>
          <label className={s.setRow}>
            <span>{t('settings.zone')}</span>
            <select className={s.zone} value={look.zone ?? ''} onChange={(event) => set({ zone: event.target.value || null })}>
              <option value="">{t('settings.device')}</option>
              {ZONES.map(([zone, name]) => (
                <option key={zone} value={zone}>
                  {t(`settings.zones.${name}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

const Eye = ({ off }: { off: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
    {off && <path d="M2.5 13.5 13.5 2.5" />}
  </svg>
);

/**
 * The chart's eye: what of the account stands over the candles — the position with its PnL, its liquidation,
 * the orders, the Guard and the person's own fills — each on or off, and the lines' tags full or compact; kept on this
 * device with the chart's look. The eye is crossed while anything is hidden, and says how many.
 */
export function ChartLayers() {
  const t = useT('chart');
  const look = useChartPrefs((st) => st.look);
  const fills = useSettings((st) => st.chartFills);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useDismiss(open, box, (byKey) => {
    setOpen(false);
    if (byKey) toggle.current?.focus();
  });
  useFitsBlock(open, pop);
  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [open]);
  const hidden = hiddenCount(look.show);
  const set = (kind: LayerKind, on: boolean) => useChartPrefs.getState().setLook({ show: { ...look.show, [kind]: on } });
  const label = hidden ? t('layers.labelHidden', { n: hidden }) : t('layers.label');
  return (
    <div ref={box} className={s.settings}>
      <button ref={toggle} type="button" className={`${s.barIcon} ${hidden ? s.barIconOff : ''}`} aria-label={label} title={label} aria-expanded={open} data-layers="" onClick={() => setOpen((v) => !v)}>
        <Eye off={hidden > 0} />
        {hidden > 0 && <span className={s.barCount}>{hidden}</span>}
      </button>
      {open && (
        <div ref={pop} className={`${s.pop} ${s.popSettings}`} role="dialog" aria-label={t('layers.label')}>
          <p className={s.popNote}>{t('layers.head')}</p>
          {LAYER_KINDS.map((kind) => (
            <Toggle key={kind} label={t(`layers.kinds.${kind}`)} on={look.show[kind] && (kind !== 'liquidation' || look.show.position)} disabled={kind === 'liquidation' && !look.show.position} onChange={(on) => set(kind, on)} />
          ))}
          <Toggle label={t('layers.fills')} on={fills} onChange={(on) => changeSetting({ chartFills: on })} />
          <Row label={t('layers.tags')}>
            <Choose items={[['compact', t('layers.tagStyles.compact')] as const, ['full', t('layers.tagStyles.full')] as const]} value={look.tags} onChange={(tags) => useChartPrefs.getState().setLook({ tags })} />
          </Row>
          <div className={s.popFoot}>
            <button type="button" className={s.textLink} disabled={hidden === 0} onClick={() => useChartPrefs.getState().setLook({ show: SHOW_ALL })}>
              {t('layers.showAll')}
            </button>
            <button type="button" className={s.textLink} disabled={hidden === LAYER_KINDS.length} onClick={() => useChartPrefs.getState().setLook({ show: { position: false, orders: false, liquidation: false, guard: false } })}>
              {t('layers.hideAll')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type PriceMenuRow = Readonly<{
  id: string;
  label: string;
  /** Answers true when the row's words should say `done` for a moment before the menu closes. */
  onPick: () => void | Promise<boolean>;
  /** Why the row is off now; off, it says so under its label. */
  why?: string | null;
  done?: string;
  sep?: boolean;
}>;

/**
 * The menu of a right click on the candles, at the pointer and kept on the screen; the arrows walk it, Escape closes it.
 * It stands over every block, on the page the chart stands on (`page`): a block on another monitor has a page of its own.
 */
export function PriceMenu({ x, y, rows, page, onClose }: { x: number; y: number; rows: readonly PriceMenuRow[]; page: Document; onClose: () => void }) {
  const t = useT('chart');
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: x, top: y });
  const [done, setDone] = useState<string | null>(null);
  useDismiss(true, box, onClose);
  // The keyboard comes back where it was: the chart's keys and the desk's act only while they have it. Read before the menu takes it below.
  useLayoutEffect(() => {
    const before = page.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, [page]);
  // The chart moves under a wheel, and the menu's price would stand for nothing on it.
  useEffect(() => {
    page.addEventListener('wheel', onClose, { capture: true, passive: true });
    return () => page.removeEventListener('wheel', onClose, { capture: true });
  }, [page, onClose]);
  useLayoutEffect(() => {
    const menu = box.current;
    const view = page.defaultView;
    if (!menu || !view) return;
    const { width, height } = menu.getBoundingClientRect();
    setAt({ left: Math.max(8, Math.min(x, view.innerWidth - width - 8)), top: Math.max(8, Math.min(y, view.innerHeight - height - 8)) });
    menu.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }, [x, y, page]);
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
    const now = items.indexOf(page.activeElement as HTMLElement);
    items[(now + by + items.length) % items.length]?.focus();
  };
  return createPortal(
    <div ref={box} className={s.priceMenu} style={at} role="menu" aria-label={t('menu.label')} onKeyDown={walk} onContextMenu={(event) => event.preventDefault()}>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          role="menuitem"
          className={s.priceRow}
          data-sep={row.sep ? '' : undefined}
          disabled={Boolean(row.why)}
          onClick={() => {
            const said = row.onPick();
            if (!said) return onClose();
            void said.then((ok) => {
              if (!ok || !row.done) return onClose();
              setDone(row.id);
              setTimeout(onClose, 500);
            });
          }}
        >
          <span>{done === row.id ? row.done : row.label}</span>
          {row.why && <small className={s.priceWhy}>{row.why}</small>}
        </button>
      ))}
    </div>,
    page.body,
  );
}
