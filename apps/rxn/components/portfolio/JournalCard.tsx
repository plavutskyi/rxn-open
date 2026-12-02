'use client';

import { drawingsKey, localKeyOf, readDrawingsFile } from '@ryntra/core/chart';
import type { ReplayClock, ReplaySpeed, ReplayState } from '@ryntra/core/chart/replay';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { afterExit, bookPath, breakEven, centsThatSum, fillRows, keptShare, listCents, planFacts, rOf, SECONDS_TRADE_MS, type BookBar, type BookFactCode, type BookFill, type BookPath } from '@/engine/journal-book';
import { DEFAULT_STRATEGIES } from '@/engine/strategies';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { useSettings } from '@/lib/bar/use-settings';
import { LAST_BASIS } from '@/lib/chart/hyperliquid';
import { useStrategies } from '@/lib/movers/strategies';
import { TERMINAL } from '@/lib/places';
import { barsFor, barsInView, chartEndOf, drawnBy, FRAME_MS, framesOf, openingFrame, outsideWord, viewRange, type CardFrame, type LineWords } from '@/lib/portfolio/journal-chart';
import { finestOf, useJournalBook, type JournalTradeRow, type NoteSaved } from '@/lib/portfolio/journal-client';
import { compressImageFile, DEFAULT_PLAYBOOKS, EMOTION_TAGS, EMPTY_EXTRA, renderShareCard, useJournalExtra, type TradeExtra } from '@/lib/portfolio/journal-extra';
import { EMPTY_NOTE, ENTER_TAGS, EXIT_TAGS, OWN_TAG_LENGTH, type DrawnLine, type JournalKept, type JournalNote } from '@/lib/portfolio/journal-kept';
import { coinWord, priceWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import { JournalDomReplay } from './JournalDomReplay';
import j from './journal-page.module.css';
import v from './journal-v2.module.css';
import { localDate, tookWord } from './journal-words';

const JournalChart = dynamic(() => import('./JournalChart'), { ssr: false });

type Tr = T<'traderJournal'>;
type StudioTab = 'review' | 'numbers' | 'plan' | 'fills';

const SPEEDS: readonly ReplaySpeed[] = [1, 2, 5, 10, 30];
const BUILTIN_PB_IDS = new Set(DEFAULT_PLAYBOOKS.map((p) => p.id));
const BUILTIN_STRAT_NAMES = new Set(DEFAULT_STRATEGIES.map((st) => st.name));

const tone = (n: number) => (n > 0.004 ? s.up : n < -0.004 ? s.down : '');
const time = (f: ReturnType<typeof useFormat>, at: number, seconds = false) => localDate(f, at, { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });

/** Interactive floating-PnL strip under the chart: pointer crosshair + Replay playhead sync. */
function RunStrip({
  path,
  bars,
  openedAt,
  closedAt,
  riskUsd,
  replayAt,
  t,
  f,
  seconds,
}: {
  path: BookPath;
  bars: readonly BookBar[];
  openedAt: number;
  closedAt: number;
  riskUsd?: number | null;
  replayAt: number | null;
  t: Tr;
  f: ReturnType<typeof useFormat>;
  seconds: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const idx = useMemo(() => bars.map((b, i) => [b[0], i] as const).filter(([at]) => at >= openedAt - 60_000 && at <= closedAt), [bars, openedAt, closedAt]);
  if (idx.length < 2) return null;

  const w = 1000;
  const h = 92;
  const vals = idx.map(([, i]) => path.frames[i] ?? 0);
  const lo = Math.min(0, ...vals, path.worst?.usd ?? 0);
  const hi = Math.max(0, ...vals, path.best?.usd ?? 0);
  const pad = (hi - lo) * 0.14 || 1;
  const y = (val: number) => 10 + ((hi + pad - val) / (hi - lo + 2 * pad)) * (h - 20);
  const t0 = idx[0]![0];
  const t1 = idx[idx.length - 1]![0];
  const x = (at: number) => 8 + ((at - t0) / Math.max(1, t1 - t0)) * (w - 16);
  const d = idx.map(([at], k) => `${k ? 'L' : 'M'}${x(at).toFixed(1)} ${y(vals[k]!).toFixed(1)}`).join(' ');
  const area = `${d} L${x(t1).toFixed(1)} ${y(0).toFixed(1)} L${x(t0).toFixed(1)} ${y(0).toFixed(1)} Z`;

  const hovered = hoverIdx !== null && idx[hoverIdx] ? { at: idx[hoverIdx]![0], usd: vals[hoverIdx] ?? 0, xPx: x(idx[hoverIdx]![0]) } : null;
  const hoverR = hovered && riskUsd && riskUsd > 0 ? rOf(hovered.usd, riskUsd) : null;
  const playX = replayAt !== null && replayAt >= t0 && replayAt <= t1 ? x(replayAt) : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setHoverIdx(Math.max(0, Math.min(idx.length - 1, Math.round(ratio * (idx.length - 1)))));
  };

  return (
    <div className={v.runWrap}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px 2px', fontSize: 11.5 }}>
        <span className={s.dim} style={{ fontWeight: 600 }}>
          {t('card.run')}
        </span>
        <div style={{ display: 'flex', gap: 14, fontVariantNumeric: 'tabular-nums' }}>
          <span className={s.up} data-pnl="">
            {t('card.best')}: <b>{path.best ? usdWord(path.best.usd, { sign: true }) : '—'}</b>
            {path.best ? ` · ${time(f, path.best.at, seconds)}` : ''}
          </span>
          <span className={s.down} data-pnl="">
            {t('card.worst')}: <b>{path.worst ? usdWord(path.worst.usd, { sign: true }) : '—'}</b>
            {path.worst ? ` · ${time(f, path.worst.at, seconds)}` : ''}
          </span>
        </div>
      </div>

      <svg
        className={j.run}
        style={{ cursor: 'crosshair' }}
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t('card.run')}
        data-testid="journal-run"
        onPointerMove={onMove}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <clipPath id={`rxn-run-up-${uid}`}>
            <rect x={0} y={0} width={w} height={y(0)} />
          </clipPath>
          <clipPath id={`rxn-run-down-${uid}`}>
            <rect x={0} y={y(0)} width={w} height={h} />
          </clipPath>
        </defs>
        <path d={area} fill="rgba(20,241,149,.22)" clipPath={`url(#rxn-run-up-${uid})`} />
        <path d={area} fill="rgba(255,75,58,.24)" clipPath={`url(#rxn-run-down-${uid})`} />
        <line x1={8} x2={w - 8} y1={y(0)} y2={y(0)} stroke="rgba(238,241,255,.2)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="var(--text)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
        {path.best && <circle cx={x(Math.max(t0, Math.min(t1, path.best.at)))} cy={y(path.best.usd)} r={4} fill="var(--long)" />}
        {path.worst && <circle cx={x(Math.max(t0, Math.min(t1, path.worst.at)))} cy={y(path.worst.usd)} r={4} fill="var(--short)" />}
        {playX !== null && <line x1={playX} x2={playX} y1={4} y2={h - 4} stroke="#c9a2ff" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
        {hovered && (
          <>
            <line x1={hovered.xPx} x2={hovered.xPx} y1={4} y2={h - 4} stroke="rgba(238,241,255,.45)" strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <circle cx={hovered.xPx} cy={y(hovered.usd)} r={4.5} fill={hovered.usd >= 0 ? 'var(--long)' : 'var(--short)'} stroke="#06050c" strokeWidth={1.5} />
          </>
        )}
      </svg>

      {hovered && (
        <div
          className={v.runTip}
          style={{ left: `${Math.max(4, Math.min(78, (hovered.xPx / w) * 100))}%` }}
        >
          <span className={s.dim}>{time(f, hovered.at, seconds)}</span> ·{' '}
          <span className={tone(hovered.usd)} data-pnl="">
            {usdWord(hovered.usd, { sign: true })}
          </span>
          {hoverR !== null ? ` (${hoverR > 0 ? '+' : ''}${hoverR}R)` : ''}
        </div>
      )}
    </div>
  );
}

const FACT_TONE: Readonly<Record<BookFactCode, 'good' | 'warn' | 'bad' | 'plain'>> = {
  NO_PLAN: 'plain',
  ADDED: 'warn',
  STOP_NEARER: 'good',
  STOP_BREAKEVEN: 'good',
  STOP_FURTHER: 'bad',
  EXIT_STOP: 'plain',
  EXIT_TARGET: 'good',
  EXIT_LIQUIDATION: 'bad',
  EXIT_EARLY: 'warn',
  EXIT_HAND: 'plain',
  LOSS_OVER_RISK: 'bad',
};

function rateWord(rate: number): string {
  const pct = Number((rate * 100).toFixed(4));
  return pct === 0 ? '0.0000%' : `${pct < 0 ? '−' : ''}${Math.abs(pct).toFixed(4)}%`;
}

function terminalLines(coin: string, closedAt: number): readonly DrawnLine[] {
  try {
    const series = drawingsKey(coin, LAST_BASIS);
    const text = localStorage.getItem(localKeyOf(null, series));
    return text ? drawnBy(readDrawingsFile(series, text).drawings, closedAt) : [];
  } catch {
    return [];
  }
}

function ReviewInspector({
  row,
  note,
  meta,
  own,
  onSave,
  t,
}: {
  row: JournalTradeRow;
  note: JournalNote;
  meta: TradeExtra;
  own: boolean;
  onSave: (n: JournalNote) => Promise<NoteSaved>;
  t: Tr;
}) {
  const [draft, setDraft] = useState<JournalNote>(note);
  const [added, setAdded] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | NoteSaved>('idle');
  const [lightbox, setLightbox] = useState<string | null>(null);
  const saved = useJournalBook((st) => st.saved);
  const playbooks = useJournalExtra((st) => st.playbooks);
  const saveMeta = useJournalExtra((st) => st.saveMeta);
  const tm = useT('movers');
  const strategies = useStrategies((st) => st.strategies);
  const tradeTags = useStrategies((st) => st.tradeTags);
  const tagTrade = useStrategies((st) => st.tagTrade);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    useStrategies.getState().load();
  }, []);

  const stratTag = tradeTags[row.id] ?? null;
  const stratTitle = (st: (typeof strategies)[number]) =>
    st.builtin && BUILTIN_STRAT_NAMES.has(st.name)
      ? tm(`v2.strategy.templates.${st.name}` as Parameters<typeof tm>[0])
      : st.name;

  useEffect(() => setDraft((d) => ({ ...d, own: note.own })), [note.own]);

  const commit = useCallback(
    async (next: JournalNote) => {
      if (!own) return;
      setState('saving');
      setState(await onSave(next));
    },
    [own, onSave],
  );

  /* Global Ctrl+V paste handler for chart screenshots directly into the trade review */
  useEffect(() => {
    if (!own) return;
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const url = await compressImageFile(blob);
          if (url) saveMeta(row.id, { images: [...meta.images, url] });
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [own, row.id, meta.images, saveMeta]);

  const toggle = (list: 'enter' | 'exit', tag: string) => {
    const has = draft[list].includes(tag);
    const next = { ...draft, [list]: has ? draft[list].filter((x) => x !== tag) : [...draft[list], tag] };
    setDraft(next);
    void commit(next);
  };

  const addOwn = (list: 'enter' | 'exit') => {
    const tag = added.trim().slice(0, OWN_TAG_LENGTH);
    if (!tag || draft[list].includes(tag)) return;
    const next = { ...draft, [list]: [...draft[list], tag] };
    setDraft(next);
    setAdded('');
    void commit(next);
  };

  const toggleEmotion = (emo: string) => {
    const has = meta.emotions.includes(emo);
    saveMeta(row.id, { emotions: has ? meta.emotions.filter((x) => x !== emo) : [...meta.emotions, emo] });
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await compressImageFile(file);
    if (url) saveMeta(row.id, { images: [...meta.images, url] });
    e.target.value = '';
  };

  const pbTitle = (pb: (typeof playbooks)[number]) => (BUILTIN_PB_IDS.has(pb.id) ? t(`v2.playbooks.starters.${pb.name}.name` as Parameters<Tr>[0]) : pb.name);

  const tagRow = (list: 'enter' | 'exit', known: readonly string[]) => (
    <div className={j.tags}>
      {[...known, ...draft[list].filter((x) => !known.includes(x))].map((tag) => (
        <button key={tag} type="button" className={j.tag} aria-pressed={draft[list].includes(tag)} disabled={!own} onClick={() => toggle(list, tag)}>
          {known.includes(tag) ? t(`card.${list === 'enter' ? 'enterTags' : 'exitTags'}.${tag}` as Parameters<Tr>[0]) : tag}
        </button>
      ))}
      {own && (
        <input
          className={j.tagAdd}
          value={added}
          maxLength={OWN_TAG_LENGTH}
          placeholder={t('card.reasons.add')}
          aria-label={t('card.reasons.addLabel')}
          onChange={(e) => setAdded(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addOwn(list);
            }
          }}
        />
      )}
    </div>
  );

  return (
    <div data-testid="journal-notes" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Playbook & Process Rating */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, alignItems: 'end' }}>
        <div>
          <p className={j.sub} style={{ marginTop: 0 }}>
            {t('v2.studio.playbook')}
          </p>
          <select
            className={v.searchInput}
            style={{ width: '100%', height: 34 }}
            value={meta.playbookId ?? ''}
            disabled={!own}
            onChange={(e) => saveMeta(row.id, { playbookId: e.target.value || null })}
          >
            <option value="">{t('v2.studio.noPlaybook')}</option>
            {playbooks.map((pb) => (
              <option key={pb.id} value={pb.id}>
                {pbTitle(pb)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className={j.sub} style={{ marginTop: 0 }}>
            {t('card.reasons.rating')}
          </p>
          <div className={j.stars} role="group" aria-label={t('card.reasons.rating')}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={j.star}
                style={{ width: 28, height: 32, fontSize: 16 }}
                aria-pressed={(draft.rating ?? 0) >= n}
                aria-label={t('card.reasons.ratingOf', { n })}
                disabled={!own}
                onClick={() => {
                  const next = { ...draft, rating: draft.rating === n ? null : n };
                  setDraft(next);
                  void commit(next);
                }}
              >
                ★
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Screener Strategy & Adherence (On-Strategy vs Off-Strategy + Version) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div>
          <p className={j.sub} style={{ marginTop: 0 }}>
            ⚑ {t('v2.strategies.tradeLabel')}
          </p>
          <select
            className={v.searchInput}
            style={{ width: '100%', height: 34 }}
            value={stratTag?.strategyId ?? ''}
            disabled={!own}
            data-testid="journal-strategy-select"
            onChange={(e) => {
              const id = e.target.value;
              if (!id) {
                tagTrade(row.id, null);
                return;
              }
              const picked = strategies.find((st) => st.id === id);
              tagTrade(row.id, {
                strategyId: id,
                version: picked?.version ?? 'v1.0',
                adherence: stratTag?.adherence ?? 'on',
              });
            }}
          >
            <option value="">{t('v2.strategies.none')}</option>
            {strategies.map((st) => (
              <option key={st.id} value={st.id}>
                {stratTitle(st)} ({st.version})
              </option>
            ))}
          </select>
        </div>
        {stratTag && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className={j.tag}
              aria-pressed={stratTag.adherence === 'on'}
              disabled={!own}
              onClick={() => tagTrade(row.id, { ...stratTag, adherence: 'on' })}
            >
              ✓ {t('v2.strategies.onShort')}
            </button>
            <button
              type="button"
              className={j.tag}
              aria-pressed={stratTag.adherence === 'off'}
              disabled={!own}
              onClick={() => tagTrade(row.id, { ...stratTag, adherence: 'off' })}
            >
              ✕ {t('v2.strategies.offShort')}
            </button>
          </div>
        )}
      </div>

      {/* Entry & Exit Reasons */}
      <div>
        <p className={j.sub} style={{ marginTop: 2 }}>
          {t('card.reasons.enter')}
        </p>
        {tagRow('enter', ENTER_TAGS)}
        <p className={j.sub}>{t('card.reasons.exit')}</p>
        {tagRow('exit', EXIT_TAGS)}
      </div>

      {/* Emotion Chips */}
      <div>
        <p className={j.sub} style={{ marginTop: 2 }}>
          {t('v2.studio.emotionsLabel')}
        </p>
        <div className={j.tags}>
          {EMOTION_TAGS.map((emo) => (
            <button key={emo} type="button" className={j.tag} aria-pressed={meta.emotions.includes(emo)} disabled={!own} onClick={() => toggleEmotion(emo)}>
              {t(`v2.emotions.${emo}` as Parameters<Tr>[0])}
            </button>
          ))}
        </div>
      </div>

      {/* Why & Memo */}
      <div>
        <p className={j.sub} style={{ marginTop: 2 }}>
          {t('card.reasons.why')}
        </p>
        <input
          className={j.field}
          value={draft.why ?? ''}
          maxLength={140}
          placeholder={t('card.reasons.whyHint')}
          disabled={!own}
          onChange={(e) => (setDraft({ ...draft, why: e.target.value }), setState('idle'))}
          onBlur={() => void commit(draft)}
          data-testid="journal-why"
        />
        <p className={j.sub}>{t('card.reasons.memo')}</p>
        <input
          className={j.field}
          value={draft.memo ?? ''}
          maxLength={280}
          placeholder={t('card.reasons.memoHint')}
          disabled={!own}
          onChange={(e) => (setDraft({ ...draft, memo: e.target.value }), setState('idle'))}
          onBlur={() => void commit(draft)}
          data-testid="journal-memo"
        />
      </div>

      {/* Screenshots (Ctrl+V or File) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p className={j.sub} style={{ margin: 0 }}>
            {t('v2.studio.shots')}
          </p>
          {own && meta.images.length < 3 && (
            <>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e)} />
              <button type="button" className={v.leakGhost} style={{ height: 24, fontSize: 11 }} onClick={() => fileRef.current?.click()}>
                + {t('v2.studio.addShot')}
              </button>
            </>
          )}
        </div>
        {meta.images.length > 0 && (
          <div className={v.shotGrid}>
            {meta.images.map((src, i) => (
              <div key={i} className={v.shotThumb}>
                <img src={src} alt="" onClick={() => setLightbox(src)} style={{ cursor: 'zoom-in' }} />
                {own && (
                  <button
                    type="button"
                    className={v.shotDel}
                    aria-label="×"
                    onClick={() => saveMeta(row.id, { images: meta.images.filter((_, idx) => idx !== i) })}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {own && (
        <div className={j.actions} style={{ marginTop: 2 }}>
          <button
            type="button"
            className={j.save}
            disabled={state === 'saving'}
            data-testid="journal-save"
            onClick={() => void commit(draft)}
          >
            {state === 'saving' ? t('card.reasons.saving') : state === 'saved' || state === 'here' || state === 'full' ? t('card.reasons.saved') : t('card.reasons.save')}
          </button>
          {state === 'here' && (
            <span className={j.hint} data-testid="journal-save-here">
              {t('card.reasons.savedHere')}
            </span>
          )}
          {state === 'full' && (
            <span className={j.hint} data-testid="journal-save-full">
              {t('card.reasons.full')}
            </span>
          )}
          {(!saved || state === 'none') && <span className={j.hint}>{t('card.reasons.notSaved')}</span>}
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(6,5,12,0.88)', backdropFilter: 'blur(10px)', display: 'grid', placeItems: 'center', padding: 24, cursor: 'zoom-out' }}
        >
          <img src={lightbox} alt="" style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 12, boxShadow: '0 24px 80px rgba(0,0,0,0.8)' }} />
        </div>
      )}
    </div>
  );
}

/**
 * Split Trade Studio:
 * 68/32 desktop layout — Terminal Chart + Live Bar-by-Bar Replay Bar + Interactive RunStrip on the left,
 * sticky 4-tab Inspector (`Розбір · Цифри · План · Філи`) on the right, Privacy-aware Share Card PNG export,
 * and fast keyboard navigation (`J`/`K` next/prev, `Space` play/pause replay, `Esc` back).
 */
export default function JournalCard({
  row,
  own,
  prev,
  next,
  onGo,
  sample = false,
  sampleKept = null,
  sampleNote = null,
  sampleMeta = null,
}: {
  row: JournalTradeRow;
  own: boolean;
  prev: JournalTradeRow | null;
  next: JournalTradeRow | null;
  onGo: (row: JournalTradeRow | null) => void;
  sample?: boolean;
  sampleKept?: JournalKept | null;
  sampleNote?: JournalNote | null;
  sampleMeta?: TradeExtra | null;
}) {
  const t = useT('traderJournal');
  const f = useFormat();
  const href = useHref();
  const showPnl = useSettings((st) => st.showPnl);
  const openTrade = useJournalBook((st) => st.openTrade);
  const keepDrawn = useJournalBook((st) => st.keepDrawn);
  const writeNote = useJournalBook((st) => st.writeNote);
  const notes = useJournalBook((st) => (row.place === 'demo' ? st.demoNotes : st.notes));
  const full = useJournalBook((st) => st.full[row.id] ?? null);
  const orders = useJournalBook((st) => st.orders);
  const waiting = useJournalBook((st) => st.waiting);
  const reading = useJournalBook((st) => !!st.marketReading[row.id]);
  const storedMeta = useJournalExtra((st) => st.meta[row.id]);
  const strategies = useStrategies((st) => st.strategies);
  const tradeTag = useStrategies((st) => st.tradeTags[row.id] ?? null);
  const tm = useT('movers');
  const [copiedCard, setCopiedCard] = useState(false);

  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<CardFrame | null>(null);
  const [tab, setTab] = useState<StudioTab>('review');
  const [localSampleNote, setLocalSampleNote] = useState<JournalNote | null>(sampleNote);

  /* Interactive Replay state */
  const clockRef = useRef<ReplayClock | null>(null);
  const [replayStart, setReplayStart] = useState<number | null>(null);
  const [replaySeq, setReplaySeq] = useState(0);
  const [replayAutoPlay, setReplayAutoPlay] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(2);
  const [replayState, setReplayState] = useState<ReplayState | null>(null);

  const note = sample ? (localSampleNote ?? sampleNote ?? EMPTY_NOTE) : (notes[row.id] ?? EMPTY_NOTE);
  const meta = storedMeta ?? sampleMeta ?? EMPTY_EXTRA;

  const [chartPx, setChartPx] = useState<number | null>(null);
  const watch = useRef<ResizeObserver | null>(null);
  const chartBox = useCallback((el: HTMLDivElement | null) => {
    watch.current?.disconnect();
    watch.current = null;
    if (!el) return;
    const read = () => setChartPx((was) => (was !== null && Math.abs(was - el.clientWidth) < 20 ? was : el.clientWidth));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    watch.current = new ResizeObserver(read);
    watch.current.observe(el);
  }, []);

  useEffect(() => {
    if (sample) return;
    let live = true;
    void openTrade(row).then((k) => {
      if (!live) return;
      if (!k) setFailed(true);
      else if (k.drawn === null) keepDrawn(row, terminalLines(row.coin, row.closedAt));
    });
    return () => {
      live = false;
    };
  }, [row, openTrade, keepDrawn, sample]);

  const kept: JournalKept | null = sample ? sampleKept : full;
  const chosen = frame ?? (kept ? openingFrame(kept, typeof window !== 'undefined' && window.innerWidth < 900 ? 40 : 120) : 'm1');
  const frameMs = FRAME_MS[chosen];
  const replayMin = row.openedAt - 6 * frameMs;
  const replayMax = chartEndOf(row.openedAt, row.closedAt, frameMs, Date.now());

  const finest = kept && !row.cut ? finestOf(kept) : null;
  const path = useMemo(() => bookPath({ fills: row.cut ? [] : row.fills, funding: row.funding, bars: finest?.bars ?? [], grain: finest?.grain ?? 60_000 }), [row, finest]);
  const after = useMemo(
    () => (kept?.minutes?.bars.length && row.exit !== null ? afterExit({ side: row.side, closedAt: row.closedAt, exit: row.fills[row.fills.length - 1]!.px, lastClose: path.lastClose, bars: kept.minutes.bars, grain: kept.minutes.grain, levels: kept.levels }) : null),
    [kept, row, path.lastClose],
  );
  const be = breakEven({ fees: row.fees, funding: row.funding$, peak: row.peak, entry: row.entry });
  const R = rOf(row.net, row.plan?.riskUsd);
  const rWord = (n: number | null) => (n === null ? '—' : `${n > 0 ? '+' : ''}${n}R`);
  const exitKnown = sample || row.place === 'demo' || (kept?.levelsKnown ?? row.levelsKnown) || row.end !== 'close';
  const facts = planFacts({
    side: row.side,
    entry: row.entry,
    plan: row.plan ? { stop: row.plan.stop, target: row.plan.target, size: row.plan.size, lot: row.plan.lot, riskUsd: row.plan.riskUsd } : null,
    peak: row.peak,
    net: row.net,
    end: row.end,
    closedAt: row.closedAt,
    addedAt: path.addedAt,
    levels: kept?.levels ?? row.levels,
  });
  const share = keptShare(row.net, path.best);
  const short = row.closedAt - row.openedAt < SECONDS_TRADE_MS;
  const seconds = !!kept?.seconds?.bars.length;
  const planTarget = row.plan?.rewardUsd ?? null;
  const fundingWord = (usdc: number) => `${t('card.market.funding')} ${usdWord(usdc, { sign: true })}`;
  const fillWord = (x: BookFill) => t('card.fillHint', { side: t(x.side === 'buy' ? 'card.legend.buy' : 'card.legend.sell'), size: Number(x.sz.toPrecision(6)), px: priceWord(x.px), time: time(f, x.t, true), fee: usdWord(x.fee) });
  const lineWords: LineWords = {
    entry: (px) => t('card.lineLabels.entry', { px }),
    exit: (px) => t('card.lineLabels.exit', { px }),
    stop: (px) => t('card.lineLabels.stop', { px }),
    stopMoved: (from, px) => t('card.lineLabels.stopMoved', { from, px }),
    target: (px) => t('card.lineLabels.target', { px }),
    price: (px) => priceWord(px),
    below: (label) => t('card.lineLabels.below', { label }),
    above: (label) => t('card.lineLabels.above', { label }),
  };

  const levels = kept?.levels ?? row.levels;
  const stops = levels.filter((l) => l.kind === 'stop').sort((a, b) => a.from - b.from);
  const target = levels.filter((l) => l.kind === 'take-profit').sort((a, b) => b.to - a.to)[0] ?? null;
  const market = kept?.market ?? row.market;
  const range = kept && chartPx ? viewRange(barsFor(kept, chosen) ?? kept.minutes?.bars ?? [], replayMax, barsInView(chartPx), frameMs) : null;

  const money = centsThatSum(row.feeRxn === null ? [row.price, -row.fees, row.funding$] : [row.price, -(row.fees - row.feeRxn), -row.feeRxn, row.funding$], row.net);
  const rows = fillRows(row.fills);
  const cut = row.fillCount > rows.length;
  const rowFees = listCents(rows.map((x) => -x.fee), row.feeRxn === null ? money[1]! : money[1]! + money[2]!, !cut);
  const rowResults = listCents(rows.map((x) => (x.kind === 'open' || x.kind === 'add' ? 0 : x.realised)), money[0]!, !cut);
  const rowPays = listCents(row.funding.map((p) => p.usdc), money[money.length - 1]!, row.funded && !row.cut);

  /* Live Replay Actions */
  const jumpReplay = useCallback((at: number | null, autoPlay = false) => {
    setReplayStart(at);
    setReplayAutoPlay(autoPlay);
    setReplaySeq((n) => n + 1);
  }, []);

  const togglePlay = useCallback(() => {
    const ck = clockRef.current;
    if (!ck) return;
    if (ck.state.playing) {
      ck.pause();
    } else if (ck.state.ended || ck.state.at >= replayMax - frameMs) {
      jumpReplay(replayMin, true);
    } else {
      ck.play();
    }
  }, [jumpReplay, replayMin, replayMax, frameMs]);

  const changeSpeed = (sp: ReplaySpeed) => {
    setSpeed(sp);
    clockRef.current?.setSpeed(sp);
  };

  /* Keyboard shortcuts: J/Right next, K/Left prev, Space play/pause replay, Esc back */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el as HTMLElement).isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onGo(null);
      } else if ((e.key === 'j' || e.key === 'J' || e.key === 'ArrowRight') && next) {
        e.preventDefault();
        onGo(next);
      } else if ((e.key === 'k' || e.key === 'K' || e.key === 'ArrowLeft') && prev) {
        e.preventDefault();
        onGo(prev);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGo, next, prev, togglePlay]);

  /* Live floating PnL at the active replay timestamp */
  const activeReplayAt = replayState ? replayState.at : replayMax;
  const isReplaying = replayStart !== null && activeReplayAt < replayMax - 1;
  const replayProgPct = Math.max(0, Math.min(100, ((activeReplayAt - replayMin) / Math.max(1, replayMax - replayMin)) * 100));
  const replayFloatingUsd = useMemo(() => {
    if (!finest || !isReplaying) return null;
    const bars = finest.bars;
    let bestIdx = -1;
    for (let i = 0; i < bars.length; i++) {
      if (bars[i]![0] <= activeReplayAt) bestIdx = i;
      else break;
    }
    return bestIdx >= 0 ? (path.frames[bestIdx] ?? 0) : 0;
  }, [finest, isReplaying, activeReplayAt, path.frames]);

  /* Share Card PNG builder (Download or Copy to Clipboard for X) */
  const buildSharePng = () => {
    const curveVals = finest ? path.frames.filter((_, i) => finest.bars[i]![0] >= row.openedAt - 60_000 && finest.bars[i]![0] <= row.closedAt) : [0, row.net];
    const pctMove = row.entry && row.exit ? (((row.exit - row.entry) / row.entry) * (row.side === 'long' ? 100 : -100)) : null;
    const tags = [...note.enter, ...note.exit].map((tg) =>
      (ENTER_TAGS as readonly string[]).includes(tg)
        ? t(`card.enterTags.${tg}` as Parameters<Tr>[0])
        : (EXIT_TAGS as readonly string[]).includes(tg)
          ? t(`card.exitTags.${tg}` as Parameters<Tr>[0])
          : tg,
    );
    const matchedStrat = tradeTag ? strategies.find((st) => st.id === tradeTag.strategyId) ?? null : null;
    const strategyLabel = matchedStrat
      ? `${matchedStrat.builtin && BUILTIN_STRAT_NAMES.has(matchedStrat.name) ? tm(`v2.strategy.templates.${matchedStrat.name}` as Parameters<typeof tm>[0]) : matchedStrat.name} ${tradeTag?.version ?? matchedStrat.version}`
      : null;
    const feesText = row.fees > 0 ? `${t('cols.costs')} ${usdWord(-row.fees, { sign: true })}` : null;
    return renderShareCard({
      coin: coinWord(row.coin),
      side: row.side,
      sideLabel: t(row.side),
      netText: usdWord(row.net, { sign: true }),
      rText: R !== null ? rWord(R) : null,
      pctText: pctMove !== null ? `${pctMove >= 0 ? '+' : ''}${pctMove.toFixed(2)}%` : null,
      entryText: priceWord(row.entry),
      exitText: priceWord(row.exit),
      durationText: tookWord(row.closedAt - row.openedAt, t),
      tags,
      curve: curveVals,
      hideUsd: !showPnl,
      strategyLabel,
      feesText,
      bidSharePct: kept?.books?.entry?.bidSharePct ?? null,
    });
  };

  const downloadShareCard = () => {
    const png = buildSharePng();
    if (!png) return;
    const a = document.createElement('a');
    a.href = png;
    a.download = `rxn-${coinWord(row.coin).toLowerCase()}-${row.side}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const copyShareCard = async () => {
    const png = buildSharePng();
    if (!png) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = await (await fetch(png)).blob();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedCard(true);
        setTimeout(() => setCopiedCard(false), 1800);
        return;
      }
    } catch {
      /* Fallback to download if clipboard image write is blocked. */
    }
    downloadShareCard();
  };

  const handleSaveNote = async (nextNote: JournalNote): Promise<NoteSaved> => {
    if (sample) {
      setLocalSampleNote(nextNote);
      return 'saved';
    }
    return writeNote(row, { ...nextNote, own: note.own });
  };

  return (
    <div className={v.shell} data-testid="journal-card" data-trade={row.id} data-place={sample ? 'sample' : row.place}>
      {/* Sticky Top Studio Header */}
      <div className={v.cmdBar}>
        <div className={v.cmdLeft}>
          <button type="button" className={v.iconBtn} onClick={() => onGo(null)} data-testid="journal-back">
            ← {t('card.back')} · {sample ? t('v2.tabs.sample') : t(`tabs.${row.place}`)}
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h1 className={v.cmdTitle} style={{ fontSize: 18 }}>
              {coinWord(row.coin)}
            </h1>
            <span className={`${v.sidePill} ${row.side === 'long' ? v.sideLong : v.sideShort}`}>{t(row.side)}</span>
            <span className={s.dim} style={{ fontSize: 12 }}>
              {localDate(f, row.openedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...(short ? { second: '2-digit' } : {}) })} → {time(f, row.closedAt, short)} · {tookWord(row.closedAt - row.openedAt, t)}
            </span>
          </div>
        </div>

        <div className={v.cmdRight}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginRight: 6 }}>
            <span className={`${v.kpiVal} ${tone(row.net)}`} style={{ fontSize: 22 }} data-testid="journal-net" data-pnl="">
              {usdWord(row.net, { sign: true })}
            </span>
            {R !== null && <span className={v.deltaBadge}>{rWord(R)}</span>}
          </div>

          <button type="button" className={v.iconBtn} onClick={downloadShareCard} data-testid="journal-share-card" title={t('v2.studio.shareCard')}>
            ↗ {t('v2.studio.share')}
          </button>
          <button type="button" className={v.iconBtn} onClick={() => void copyShareCard()} data-testid="journal-copy-card" title={t('v2.studio.shareCard')}>
            {copiedCard ? '✓ PNG' : '⎘ PNG'}
          </button>
          <a className={v.iconBtn} href={href(`${TERMINAL}?practice=1&market=${encodeURIComponent(row.coin)}`)}>
            {t('card.demoAgain')}
          </a>
          <div className={v.pillGroup}>
            <button type="button" className={v.pillBtn} disabled={!prev} onClick={() => prev && onGo(prev)} aria-label={t('card.prev')} title={`${t('card.prev')} (K)`}>
              ‹
            </button>
            <button type="button" className={v.pillBtn} disabled={!next} onClick={() => next && onGo(next)} aria-label={t('card.next')} title={`${t('card.next')} (J)`}>
              ›
            </button>
          </div>
        </div>
      </div>

      {/* 68 / 32 Split Trade Studio */}
      <div className={v.studioGrid}>
        {/* LEFT: Chart + Live Replay Bar + Interactive RunStrip */}
        <div className={v.studioLeft}>
          <div className={j.frames} style={{ marginTop: 0 }}>
            <div className={v.pillGroup} role="group" aria-label={t('card.framesLabel')}>
              {(kept ? framesOf(kept) : []).map((fr) => (
                <button key={fr} type="button" className={v.pillBtn} aria-pressed={chosen === fr} onClick={() => setFrame(fr)} data-testid={`journal-frame-${fr}`}>
                  {t(`card.frames.${fr}`)}
                </button>
              ))}
            </div>
            <div className={j.legend} data-testid="journal-lines">
              <span className={j.lgBuy}>▲ {t('card.legend.buy')}</span>
              <span className={j.lgSell}>▼ {t('card.legend.sell')}</span>
              {row.entry !== null && (
                <span>
                  <i />
                  {lineWords.entry(priceWord(row.entry))}
                </span>
              )}
              {stops.length > 0 && (
                <span className={j.lgStop}>
                  <i />
                  {outsideWord(
                    stops.length > 1
                      ? lineWords.stopMoved(priceWord(stops[0]!.px), stops.slice(1).map((l) => priceWord(l.px)).join(' → '))
                      : lineWords.stop(priceWord(stops[0]!.px)),
                    Math.min(...stops.map((l) => l.px)),
                    row.side === 'long' ? range : null,
                    lineWords,
                  )}
                </span>
              )}
              {target && (
                <span className={j.lgTarget}>
                  <i />
                  {outsideWord(lineWords.target(priceWord(target.px)), target.px, range, lineWords)}
                </span>
              )}
              {row.exit !== null && <span>{lineWords.exit(priceWord(row.exit))}</span>}
              {row.funding.length > 0 && <span className={j.lgFunding}>● {t('card.market.funding')}</span>}
            </div>
          </div>

          <div className={`${v.glass} ${j.chartBox}`} style={{ padding: 0 }}>
            <div className={j.chart} style={{ height: 'clamp(360px, 54vh, 540px)' }} data-testid="journal-chart" ref={chartBox}>
              {kept && chartPx !== null && (kept.minutes?.bars.length || kept.seconds?.bars.length || barsFor(kept, chosen) === null) ? (
                <JournalChart
                  kept={kept}
                  frame={chosen}
                  entry={row.entry}
                  exit={row.exit}
                  own={note.own}
                  label={`${coinWord(row.coin)} ${t(row.side)}`}
                  fundingWord={fundingWord}
                  fillWord={fillWord}
                  words={lineWords}
                  range={range}
                  offline={sample}
                  replayStart={replayStart}
                  replaySeq={replaySeq}
                  replaySpeed={speed}
                  autoPlay={replayAutoPlay}
                  onClock={(ck) => (clockRef.current = ck)}
                  onReplay={setReplayState}
                  onOwn={(lines) => !sample && void writeNote(row, { ...note, own: lines })}
                />
              ) : (
                <div className={j.wait}>
                  <span>
                    {failed ? t('card.noChart') : t('card.loading')}
                    {!failed && waiting && <small data-testid="journal-card-waiting">{t('states.waiting')}</small>}
                  </span>
                </div>
              )}
            </div>

            {/* Live Interactive Replay Bar */}
            {kept && (
              <div className={v.replayBar} data-testid="journal-replay">
                <button type="button" className={v.replayPlay} onClick={togglePlay} data-testid="journal-replay-play">
                  {replayState?.playing ? `⏸ ${t('v2.replay.pause')}` : `▶ ${t('v2.replay.play')}`}
                </button>
                <button type="button" className={v.replayBtn} onClick={() => jumpReplay(replayMin, false)} title={t('v2.replay.fromEntry')}>
                  ⏮ {t('v2.replay.entry')}
                </button>
                <button
                  type="button"
                  className={v.replayBtn}
                  onClick={() => {
                    if (!isReplaying) jumpReplay(replayMin, false);
                    else clockRef.current?.stepOnce();
                  }}
                  title={t('v2.replay.step')}
                >
                  ⏭ +1
                </button>

                <div className={v.pillGroup}>
                  {SPEEDS.map((sp) => (
                    <button key={sp} type="button" className={v.pillBtn} aria-pressed={speed === sp} onClick={() => changeSpeed(sp)}>
                      {sp}×
                    </button>
                  ))}
                </div>

                {/* Clickable seek bar */}
                <div
                  className={v.replayProg}
                  role="slider"
                  aria-label={t('v2.replay.play')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(replayProgPct)}
                  tabIndex={0}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    jumpReplay(Math.round(replayMin + ratio * (replayMax - replayMin)), false);
                  }}
                >
                  <div className={v.replayFill} style={{ width: `${replayProgPct}%` }} />
                </div>

                <span className={v.replayReadout}>
                  {time(f, activeReplayAt, short)}
                  {replayFloatingUsd !== null && (
                    <>
                      {' · '}
                      <span className={tone(replayFloatingUsd)} data-pnl="">
                        {usdWord(replayFloatingUsd, { sign: true })}
                      </span>
                    </>
                  )}
                </span>

                {isReplaying && (
                  <button type="button" className={v.replayBtn} onClick={() => jumpReplay(null, false)}>
                    {t('v2.replay.full')}
                  </button>
                )}
              </div>
            )}

            {finest && (
              <RunStrip
                path={path}
                bars={finest.bars}
                openedAt={row.openedAt}
                closedAt={row.closedAt}
                riskUsd={row.plan?.riskUsd}
                replayAt={isReplaying ? activeReplayAt : null}
                t={t}
                f={f}
                seconds={seconds}
              />
            )}
          </div>

          {kept?.books && (kept.books.entry || kept.books.exit) && (
            <JournalDomReplay
              books={kept.books}
              openedAt={row.openedAt}
              closedAt={row.closedAt}
              replayAt={activeReplayAt}
              isReplaying={isReplaying}
              entryPx={row.entry}
              exitPx={row.exit}
            />
          )}
        </div>

        {/* RIGHT: Sticky 4-Tab Inspector */}
        <aside className={`${v.glass} ${v.studioRight}`}>
          <div className={v.navTabs} role="tablist" style={{ width: '100%', justifyContent: 'space-between' }}>
            {(['review', 'numbers', 'plan', 'fills'] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                role="tab"
                className={v.navTab}
                style={{ flex: 1, justifyContent: 'center', padding: '0 6px', fontSize: 12 }}
                aria-selected={tab === tb}
                onClick={() => setTab(tb)}
                data-testid={`journal-studio-tab-${tb}`}
              >
                {t(`v2.studio.tabs.${tb}` as Parameters<Tr>[0])}
              </button>
            ))}
          </div>

          {tab === 'review' && (
            <ReviewInspector key={row.id} row={row} note={note} meta={meta} own={own || sample} onSave={handleSaveNote} t={t} />
          )}

          {tab === 'numbers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div data-testid="journal-money">
                <p className={j.paneTitle}>{t('card.money.title')}</p>
                <div className={j.kv}>
                  <span>{t('card.money.price')}</span>
                  <span className={tone(money[0]!)} data-pnl="">
                    {usdWord(money[0]!, { sign: true })}
                  </span>
                </div>
                {row.feeRxn === null ? (
                  <div className={j.kv}>
                    <span>{t('card.money.fees')}</span>
                    <span data-pnl="">{usdWord(money[1]!, { sign: true })}</span>
                  </div>
                ) : (
                  <>
                    <div className={j.kv}>
                      <span>{t('card.money.hl')}</span>
                      <span data-pnl="">{usdWord(money[1]!, { sign: true })}</span>
                    </div>
                    <div className={j.kv}>
                      <span>{t('card.money.app')}</span>
                      <span data-pnl="">{usdWord(money[2]!, { sign: true })}</span>
                    </div>
                  </>
                )}
                <div className={j.kv}>
                  <span>{t('card.money.funding', { count: row.funding.length })}</span>
                  <span data-pnl="">{row.funded ? usdWord(money[money.length - 1]!, { sign: true }) : '—'}</span>
                </div>
                <div className={j.kvTotal}>
                  <span>{t('card.money.net')}</span>
                  <span className={tone(row.net)} data-pnl="">
                    {usdWord(money.reduce((x, y) => x + y, 0), { sign: true })}
                  </span>
                </div>
                {!row.funded && (
                  <p className={j.fine} data-testid="journal-card-unfunded" data-why={row.unfunded ?? 'unread'}>
                    {t(`card.money.unfunded.${row.unfunded ?? 'unread'}`)}
                  </p>
                )}
                <p className={j.fine}>{row.slippageUsd !== null ? t('card.money.slip', { usd: usdWord(row.slippageUsd, { sign: true }) }) : t('card.money.noSlip')}</p>
                {be && <p className={j.fine}>{t('card.money.breakEven', { move: usdWord(be.move), pct: `${be.pct}%` })}</p>}
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }} data-testid="journal-after">
                <p className={j.paneTitle}>{t('card.after.title')}</p>
                <div className={j.kv}>
                  <span>{t('card.best')}</span>
                  <span className={s.up} data-pnl="">
                    {path.best ? `${usdWord(path.best.usd, { sign: true })}${rOf(path.best.usd, row.plan?.riskUsd) !== null ? ` · ${rWord(rOf(path.best.usd, row.plan?.riskUsd))}` : ''}` : '—'}
                  </span>
                </div>
                <div className={j.kv}>
                  <span>{t('card.worst')}</span>
                  <span className={s.down} data-pnl="">
                    {path.worst ? `${usdWord(path.worst.usd, { sign: true })}${rOf(path.worst.usd, row.plan?.riskUsd) !== null ? ` · ${rWord(rOf(path.worst.usd, row.plan?.riskUsd))}` : ''}` : '—'}
                  </span>
                </div>
                <div className={j.kv}>
                  <span>{t('card.kept')}</span>
                  <span>{share === null ? '—' : `${Math.round(share * 100)}%`}</span>
                </div>
                <p className={j.fine}>
                  {!after
                    ? t('card.after.none')
                    : after.stopFirst
                      ? t('card.after.stopFirst')
                      : after.target
                        ? t('card.after.target', { px: priceWord(after.target.px), time: time(f, after.target.at), usd: usdWord(after.target.usd, { sign: true }) })
                        : after.furtherUsd !== null && after.furtherUsd > 0 && after.furthest
                          ? t('card.after.further', { px: priceWord(after.furthest.px), usd: usdWord(after.furtherUsd, { sign: true }) })
                          : after.furthest
                            ? t('card.after.turned')
                            : t('card.after.none')}
                </p>
              </div>
            </div>
          )}

          {tab === 'plan' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div data-testid="journal-plan">
                <p className={j.paneTitle}>{t('card.plan.title')}</p>
                {row.plan ? (
                  <>
                    <div className={j.kv}>
                      <span>{t('card.plan.why')}</span>
                      <span>{t(`card.plan.whys.${row.plan.why as 'trend'}`)}</span>
                    </div>
                    <div className={j.kv}>
                      <span>{t('card.plan.stops')}</span>
                      <span>
                        {priceWord(row.plan.stop)} · {priceWord(row.plan.target)}
                      </span>
                    </div>
                    <div className={j.kv}>
                      <span>{t('card.plan.risk')}</span>
                      <span data-pnl="">{usdWord(row.plan.riskUsd)}</span>
                    </div>
                    {planTarget !== null && (
                      <div className={j.kv}>
                        <span>{t('card.plan.toTarget')}</span>
                        <span>{rWord(rOf(planTarget, row.plan.riskUsd))}</span>
                      </div>
                    )}
                    <div className={j.kvTotal}>
                      <span>{t('card.plan.came')}</span>
                      <span className={tone(row.net)}>{rWord(R)}</span>
                    </div>
                  </>
                ) : (
                  <p className={j.fine} style={{ marginTop: 0 }}>
                    {t('card.plan.none')}
                  </p>
                )}
                {facts
                  .filter((x) => x.code !== 'NO_PLAN' && (exitKnown || x.code !== 'EXIT_HAND'))
                  .map((x, i) => (
                    <p
                      key={`${x.code}${i}`}
                      className={`${j.fact} ${FACT_TONE[x.code] === 'good' ? j.factGood : FACT_TONE[x.code] === 'warn' ? j.factWarn : FACT_TONE[x.code] === 'bad' ? j.factBad : ''}`}
                      data-fact={x.code}
                    >
                      {x.at !== null && <b>{time(f, x.at, short)}</b>}
                      <span>
                        {t(`card.facts.${x.code}`)}
                        {x.px !== null && x.from !== null ? ` · ${priceWord(x.from)} → ${priceWord(x.px)}` : ''}
                      </span>
                    </p>
                  ))}
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }} data-testid="journal-entry-market">
                <p className={j.paneTitle}>{t('card.market.title')}</p>
                {market ? (
                  <>
                    <div className={j.kv}>
                      <span>{t('card.market.trend')}</span>
                      <span>
                        {(Object.entries(market.trend) as [string, 'up' | 'down' | 'flat' | null][])
                          .map(([fr, way]) => `${fr} ${way ? t(`card.market.ways.${way}`) : '—'}`)
                          .join(' · ')}
                      </span>
                    </div>
                    <div className={j.kv}>
                      <span>{t('card.market.funding')}</span>
                      <span>{market.fundingHourly === null ? '—' : rateWord(market.fundingHourly)}</span>
                    </div>
                    <div className={j.kv}>
                      <span>{t('card.market.news')}</span>
                      <span>{market.news === null ? '—' : t('card.market.newsCount', { count: market.news })}</span>
                    </div>
                  </>
                ) : (
                  <p className={j.fine} style={{ marginTop: 0 }}>
                    {reading ? t('card.market.reading') : t('card.market.unread')}
                  </p>
                )}
              </div>

              {kept && (
                <p className={j.fine} style={{ margin: 0 }} data-testid="journal-chart-note">
                  {short ? (seconds ? t('card.secondsHeard') : t('card.secondsNot')) : ''}{' '}
                  {kept.levelsKnown ? (kept.levels.length ? '' : t('card.levelsNone')) : sample || row.place === 'demo' ? '' : t(orders === 'reading' ? 'card.levelsReading' : orders === 'unread' ? 'card.levelsUnread' : 'card.levelsUnknown')}
                </p>
              )}
            </div>
          )}

          {tab === 'fills' && (
            <div data-testid="journal-fills" style={{ overflowX: 'auto' }}>
              {cut && <p className={j.fine}>{t('card.fills.cut', { shown: rows.length, count: row.fillCount })}</p>}
              <table className={j.fillsTable} style={{ marginTop: 0 }}>
                <thead>
                  <tr>
                    <th>{t('card.fills.time')}</th>
                    <th>{t('card.fills.what')}</th>
                    <th>{t('card.fills.price')}</th>
                    <th>{t('card.fills.result')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows.map((x, k) => ({ at: x.t, k, fill: x, pay: null })), ...row.funding.map((p, k) => ({ at: p.t, k, fill: null, pay: p }))]
                    .sort((x, y) => x.at - y.at)
                    .map((e, i) =>
                      e.fill ? (
                        <tr
                          key={`f${i}`}
                          style={{ cursor: 'pointer' }}
                          title={t('v2.replay.jumpFill')}
                          onClick={() => jumpReplay(e.fill!.t, false)}
                        >
                          <td>{time(f, e.fill.t, true)}</td>
                          <td className={e.fill.side === 'buy' ? s.up : s.down}>{t(`card.fills.kinds.${e.fill.kind}`)}</td>
                          <td>{priceWord(e.fill.px)}</td>
                          <td className={tone(rowResults[e.k]!)} data-pnl="">
                            {e.fill.kind === 'open' || e.fill.kind === 'add' ? '—' : usdWord(rowResults[e.k]!, { sign: true })}
                          </td>
                        </tr>
                      ) : e.pay ? (
                        <tr key={`p${i}`}>
                          <td>{time(f, e.pay.t)}</td>
                          <td>{t('card.fills.funding')}</td>
                          <td>—</td>
                          <td className={tone(rowPays[e.k]!)} data-pnl="">
                            {usdWord(rowPays[e.k]!, { sign: true })}
                          </td>
                        </tr>
                      ) : null,
                    )}
                </tbody>
              </table>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
