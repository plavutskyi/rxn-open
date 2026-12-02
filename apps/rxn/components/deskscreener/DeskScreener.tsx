'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { BURST_WINDOWS, DEFAULT_RULES, MOVE_MINUTES, SIGNAL_KINDS, type BurstWindow, type DensityChange, type ScreenRules, type Signal, type SignalKind } from '@/engine/screen';
import { deskBus } from '@/lib/desklink/bus';
import { instrumentOfQuote, quoteOf } from '@/lib/desklink/link';
import type { WindowProps } from '@/lib/workspace/contract';
import { BroomGlyph, FlashGlyph, GearGlyph, SoundGlyph } from '../quotes/glyphs';
import { KindTag, linkStyle, moveClass, useDismiss, useFigures } from '../quotes/parts';
import { useQuotes } from '../quotes/useQuotes';
import { useSignalLine } from './lines';
import { useSignals } from './useSignals';
import s from '../quotes/desk.module.css';

/**
 * The desk's screener window: signals by the person's rules — a burst of volume over 1, 5 and 15 minutes
 * against the market's usual, a move of the price over N minutes, funding over a bar, a new listing, a big print over a
 * sum — each rule a chip that turns it on or off, the bars behind the gear. Newest first; a line holds while its
 * condition does. A new signal sounds and lights up, each of the two turned off by its own button. A line clicked goes
 * to every window of the window's link group. A new listing is what the market screener knows of when each market came
 * (kept on this device) and a market the venue lists while the desk looks; the desk asks the venue nothing more for it —
 * reading every market's history would spend half of the page's share of Hyperliquid's weight.
 */

export type ScreenerSettings = Readonly<{ rules?: ScreenRules; sound?: boolean; flash?: boolean; watch?: number; view?: SignalKind | 'all' }>;

const BURSTS = [2, 3, 5, 10];
const DAY_FLOORS = [100_000, 1_000_000, 10_000_000];
const MOVES = [1, 2, 3, 5, 10];
const FUNDINGS = [25, 50, 100, 200];
const LISTING_DAYS = [1, 3, 7, 30];
const PRINTS = [100_000, 250_000, 500_000, 1_000_000, 5_000_000];
const WATCH = [5, 10, 20];
const FRESH_MS = 2_400;
const ROW = 24;

const pickOf = <T,>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

/** A window's settings as kept, checked: anything off falls back to the default. */
export function screenerSettingsOf(raw: unknown): Readonly<{ rules: ScreenRules; sound: boolean; flash: boolean; watch: number; view: SignalKind | 'all' }> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const k = (r.rules && typeof r.rules === 'object' ? r.rules : {}) as Record<string, Record<string, unknown> | undefined>;
  const on = (rule: keyof ScreenRules) => (typeof k[rule]?.on === 'boolean' ? (k[rule]!.on as boolean) : DEFAULT_RULES[rule].on);
  const d = DEFAULT_RULES;
  const windows = Array.isArray(k.volume?.windows) ? BURST_WINDOWS.filter((w) => (k.volume!.windows as unknown[]).includes(w)) : d.volume.windows;
  return {
    rules: {
      volume: {
        on: on('volume'),
        windows: windows.length ? windows : d.volume.windows,
        burst: pickOf(k.volume?.burst, BURSTS, d.volume.burst),
        minDayUsd: pickOf(k.volume?.minDayUsd, DAY_FLOORS, d.volume.minDayUsd),
      },
      move: {
        on: on('move'),
        minutes: pickOf(k.move?.minutes, MOVE_MINUTES, d.move.minutes),
        pct: pickOf(k.move?.pct, MOVES, d.move.pct),
        minDayUsd: pickOf(k.move?.minDayUsd, DAY_FLOORS, d.move.minDayUsd),
      },
      funding: { on: on('funding'), yearPct: pickOf(k.funding?.yearPct, FUNDINGS, d.funding.yearPct) },
      listing: { on: on('listing'), days: pickOf(k.listing?.days, LISTING_DAYS, d.listing.days) },
      trade: { on: on('trade'), usd: pickOf(k.trade?.usd, PRINTS, d.trade.usd) },
    },
    sound: r.sound !== false,
    flash: r.flash !== false,
    watch: pickOf(r.watch, WATCH, 10),
    view: pickOf<SignalKind | 'all'>(r.view, ['all', ...SIGNAL_KINDS], 'all'),
  };
}

/** A short soft tick for a new signal: quieter than an alert. */
function signalSound(): void {
  try {
    const holder = signalSound as { ctx?: AudioContext };
    const ctx = holder.ctx ?? new AudioContext();
    holder.ctx = ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1175;
    const at = ctx.currentTime;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.05, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.14);
  } catch {
    // No sound in this browser: the line lights up all the same.
  }
}

export function DeskScreener({ instrument, link, settings, onSettings, onInstrument }: WindowProps) {
  const t = useT('quotes');
  const fig = useFigures();
  const st = useMemo(() => screenerSettingsOf(settings), [settings]);
  const set = (patch: Partial<ScreenerSettings>) => onSettings({ ...st, ...patch } as Record<string, unknown>);
  const setRule = <K extends keyof ScreenRules>(rule: K, patch: Partial<ScreenRules[K]>) => set({ rules: { ...st.rules, [rule]: { ...st.rules[rule], ...patch } } });
  const [gear, setGear] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useDismiss(gear, () => setGear(false), bar, panel);
  const { catalog, quotes } = useQuotes();
  const [walls, setWalls] = useState<readonly DensityChange[]>([]);
  useEffect(
    () =>
      deskBus.on('density', (ev) => {
        if (ev.state !== 'appear') return;
        setWalls((prev) => [ev, ...prev.filter((x) => !(x.coin === ev.coin && x.side === ev.side && x.price === ev.price))].slice(0, 6));
      }),
    [],
  );
  const hotMovers = useMemo(
    () =>
      quotes
        .filter((q) => q.kind === 'perp' && q.volume >= 1_000_000 && q.change1h !== null)
        .sort((a, b) => Math.abs(b.change1h!) - Math.abs(a.change1h!))
        .slice(0, 6),
    [quotes],
  );
  const flags = useRef(st);
  flags.current = st;

  const onNew = useCallback((added: readonly Signal[]) => {
    if (flags.current.sound) signalSound();
    if (!flags.current.flash) return;
    const keys = added.map((a) => `${a.key}@${a.at}`);
    setFresh((was) => new Set([...was, ...keys]));
    setTimeout(() => setFresh((was) => new Set([...was].filter((k) => !keys.includes(k)))), FRESH_MS);
  }, []);
  const { log, warming, clear } = useSignals(st.rules, st.watch, onNew);

  const chip = (kind: SignalKind) => {
    const r = st.rules;
    switch (kind) {
      case 'volume':
        return t('screener.chips.volume', { x: fig.number(r.volume.burst) });
      case 'move':
        return t('screener.chips.move', { pct: `${fig.number(r.move.pct)}%`, m: r.move.minutes });
      case 'funding':
        return t('screener.chips.funding', { pct: `${fig.number(r.funding.yearPct)}%` });
      case 'listing':
        return t('screener.chips.listing', { n: r.listing.days });
      case 'trade':
        return t('screener.chips.trade', { usd: fig.usd(r.trade.usd) });
    }
  };

  const lineOf = useSignalLine();

  const counts = useMemo(() => {
    const out: Record<SignalKind, number> = { volume: 0, move: 0, funding: 0, listing: 0, trade: 0 };
    for (const sig of log.signals) out[sig.kind] += 1;
    return out;
  }, [log.signals]);
  const shown = st.view === 'all' ? log.signals : log.signals.filter((sig) => sig.kind === st.view);

  const tone = (sig: Signal): string => {
    if (sig.kind === 'move') return moveClass(sig.value);
    if (sig.kind === 'trade') return sig.side === 'sell' ? s.sell : s.buy;
    return '';
  };

  /* A signal's market to the window's group, by the desk's one name of a market (the window contract). */
  const pick = (sig: Signal) => {
    const q = catalog.byCoin.get(sig.coin);
    if (q) onInstrument(instrumentOfQuote(q));
  };
  const shownCoin = quoteOf(instrument, catalog)?.coin ?? null;

  const choose = <T extends number>(values: readonly T[], now: T, onPick: (v: T) => void, say: (v: T) => string) => (
    <span className={s.chips}>
      {values.map((v) => (
        <button key={v} type="button" className={s.chip} aria-pressed={v === now} onClick={() => onPick(v)}>
          {say(v)}
        </button>
      ))}
    </span>
  );

  return (
    <div className={s.win} style={linkStyle(link)}>
      <div className={s.bar} ref={bar}>
        <div className={s.tabs} style={{ overflow: 'hidden', flex: '1 1 auto' }} role="group" aria-label={t('windows.screener')}>
          {SIGNAL_KINDS.map((kind) => (
            <button key={kind} type="button" className={s.tab} aria-pressed={st.rules[kind].on} title={t(`screener.rules.${kind}`)} onClick={() => setRule(kind, { on: !st.rules[kind].on })}>
              {chip(kind)}
            </button>
          ))}
        </div>
        <button type="button" className={s.icon} aria-pressed={st.sound} aria-label={t('screener.sound')} title={t('screener.sound')} onClick={() => set({ sound: !st.sound })}>
          <SoundGlyph on={st.sound} />
        </button>
        <button type="button" className={s.icon} aria-pressed={st.flash} aria-label={t('screener.flash')} title={t('screener.flash')} onClick={() => set({ flash: !st.flash })}>
          <FlashGlyph />
        </button>
        <button type="button" className={s.icon} aria-label={t('screener.clear')} title={t('screener.clear')} disabled={!log.signals.length} onClick={clear}>
          <BroomGlyph />
        </button>
        <button type="button" className={s.icon} aria-expanded={gear} aria-label={t('settings')} title={t('settings')} onClick={() => setGear(!gear)}>
          <GearGlyph />
        </button>
      </div>
      {gear && (
        <div className={s.panel} ref={panel}>
          <div className={s.line}>
            <span className={s.label}>{t('screener.burst')}</span>
            {choose(
              BURSTS,
              st.rules.volume.burst,
              (burst) => setRule('volume', { burst }),
              (v) => `×${fig.number(v)}`,
            )}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.burstWindows')}</span>
            <span className={s.chips}>
              {BURST_WINDOWS.map((w: BurstWindow) => {
                const on = st.rules.volume.windows.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    className={s.chip}
                    aria-pressed={on}
                    onClick={() => setRule('volume', { windows: on ? st.rules.volume.windows.filter((x) => x !== w) : [...st.rules.volume.windows, w].sort((a, b) => a - b) })}
                  >
                    {t('screener.minutes', { n: w })}
                  </button>
                );
              })}
            </span>
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.minDay')}</span>
            {choose(DAY_FLOORS, st.rules.volume.minDayUsd, (minDayUsd) => set({ rules: { ...st.rules, volume: { ...st.rules.volume, minDayUsd }, move: { ...st.rules.move, minDayUsd } } }), fig.usd)}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.movePct')}</span>
            {choose(
              MOVES,
              st.rules.move.pct,
              (pct) => setRule('move', { pct }),
              (v) => `${fig.number(v)}%`,
            )}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.moveMinutes')}</span>
            {choose(
              MOVE_MINUTES,
              st.rules.move.minutes,
              (minutes) => setRule('move', { minutes }),
              (v) => t('screener.minutes', { n: v }),
            )}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.fundingYear')}</span>
            {choose(
              FUNDINGS,
              st.rules.funding.yearPct,
              (yearPct) => setRule('funding', { yearPct }),
              (v) => `${fig.number(v)}%`,
            )}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.listingDays')}</span>
            {choose(
              LISTING_DAYS,
              st.rules.listing.days,
              (days) => setRule('listing', { days }),
              (v) => fig.number(v),
            )}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.tradeUsd')}</span>
            {choose(PRINTS, st.rules.trade.usd, (usd) => setRule('trade', { usd }), fig.usd)}
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('screener.watch')}</span>
            {choose(
              WATCH,
              st.watch,
              (watch) => set({ watch }),
              (v) => fig.number(v),
            )}
          </div>
        </div>
      )}
      {(hotMovers.length > 0 || walls.length > 0) && (
        <div className={s.radarStrip} data-testid="screener-radar">
          {walls.map((w) => {
            const q = catalog.byCoin.get(w.coin);
            if (!q) return null;
            return (
              <button
                key={`wall:${w.coin}:${w.side}:${w.price}`}
                type="button"
                className={`${s.radarChip} ${w.side === 'bid' ? s.radarBid : s.radarAsk}`}
                onClick={() => onInstrument(instrumentOfQuote(q))}
                title={`${q.base} ${w.side.toUpperCase()} ${fig.usd(w.usd)} @ ${w.price}`}
              >
                <strong>{q.base}</strong>
                <span>{fig.usd(w.usd)}</span>
              </button>
            );
          })}
          {hotMovers.map((q) => {
            const ch = q.change1h ?? 0;
            return (
              <button
                key={`hot:${q.coin}`}
                type="button"
                className={`${s.radarChip} ${shownCoin === q.coin ? s.radarActive : ''}`}
                onClick={() => onInstrument(instrumentOfQuote(q))}
                title={`${q.base} 1h ${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% · 24h ${fig.usd(q.volume)}`}
              >
                <strong>{q.base}</strong>
                <span className={ch >= 0 ? s.buy : s.sell}>
                  {ch >= 0 ? '+' : ''}
                  {ch.toFixed(1)}%
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className={s.list} role="list" aria-label={t('windows.screener')}>
        {!shown.length ? (
          <div className={s.empty}>{warming ? `${t('screener.empty')} ${t('screener.warming')}` : t('screener.empty')}</div>
        ) : (
          shown.map((sig) => {
            const q = catalog.byCoin.get(sig.coin);
            return (
              <div
                key={sig.key}
                role="listitem"
                tabIndex={0}
                className={`${s.row} ${fresh.has(`${sig.key}@${sig.at}`) ? s.fresh : ''}`}
                aria-current={shownCoin === sig.coin ? 'true' : undefined}
                style={{ gridTemplateColumns: '62px minmax(84px, auto) minmax(0, 1fr)', height: ROW }}
                onClick={() => pick(sig)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') pick(sig);
                }}
              >
                <span className={`${s.cell} ${s.faint}`}>{fig.time(sig.at)}</span>
                <span className={s.cell}>
                  <span className={s.coin}>
                    <span className={s.base}>{sig.base}</span>
                    {q && <KindTag quote={q} />}
                  </span>
                </span>
                <span className={`${s.cell} ${tone(sig)}`} title={sig.exact ? undefined : t('screener.estimate')}>
                  {sig.exact ? '' : '≈ '}
                  {lineOf(sig)}
                </span>
              </div>
            );
          })
        )}
      </div>
      <div className={s.foot} role="group" aria-label={t('screener.view')}>
        {(['all', ...SIGNAL_KINDS] as const).map((v) => {
          const n = v === 'all' ? log.signals.length : counts[v];
          return (
            <button
              key={v}
              type="button"
              className={s.tab}
              style={{ height: 20, padding: '0 6px', fontSize: 11 }}
              aria-pressed={st.view === v}
              disabled={v !== 'all' && !n && st.view !== v}
              onClick={() => set({ view: v })}
            >
              {v === 'all' ? t('screener.all') : t(`screener.views.${v}`)} <span className={s.faint}>{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
