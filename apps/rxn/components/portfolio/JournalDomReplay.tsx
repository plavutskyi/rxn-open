'use client';

import { useState } from 'react';
import type { BookSnapshot, TradeBookSnapshots } from '@/engine/dom-snapshot';
import { useT } from '@/i18n/client';
import { priceWord } from '@/lib/portfolio/view';
import v from './journal-v2.module.css';

function fmtSize(sz: number): string {
  if (sz >= 1_000_000) return `${(sz / 1_000_000).toFixed(1)}M`;
  if (sz >= 1_000) return `${(sz / 1_000).toFixed(1)}K`;
  if (sz >= 10) return sz.toFixed(1);
  return sz.toFixed(3);
}

/**
 * Interactive L2 Order-Book Snapshot & DOM Replay panel inside Trade Studio (`JournalCard`):
 * - Displays top-8 Bids & Asks captured at trade entry and exit, highlighting largest liquidity walls and Bid/Ask imbalance;
 * - Auto-tracks the chart's Replay playhead (Entry DOM during first half -> Exit DOM toward close) with instant manual override.
 */
export function JournalDomReplay({
  books,
  openedAt,
  closedAt,
  replayAt,
  isReplaying,
  entryPx,
  exitPx,
}: {
  books: TradeBookSnapshots;
  openedAt: number;
  closedAt: number;
  replayAt: number;
  isReplaying: boolean;
  entryPx: number | null;
  exitPx: number | null;
}) {
  const t = useT('traderJournal');
  const [manualPhase, setManualPhase] = useState<'entry' | 'exit' | null>(null);

  const midTime = openedAt + (closedAt - openedAt) * 0.55;
  const autoPhase: 'entry' | 'exit' = isReplaying && replayAt >= midTime ? 'exit' : 'entry';
  const wantedPhase = manualPhase ?? autoPhase;
  const phase: 'entry' | 'exit' =
    wantedPhase === 'exit' ? (books.exit ? 'exit' : 'entry') : books.entry ? 'entry' : 'exit';
  const snap: BookSnapshot | null = phase === 'exit' ? books.exit : books.entry;
  if (!snap) return null;

  const maxSz = Math.max(
    1e-9,
    ...snap.bids.map((b) => b[1]),
    ...snap.asks.map((a) => a[1]),
  );
  const refPx = phase === 'exit' ? exitPx : entryPx;

  return (
    <section
      className={`${v.glass}`}
      style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}
      data-testid="journal-dom-replay"
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 12.5, color: 'var(--text)' }}>▤ {t('v2.dom.title')}</strong>
          <span className={v.classTag}>
            {t('v2.dom.spread')} {snap.spreadBps.toFixed(1)} bps
          </span>
          <span
            className={v.classTag}
            style={{
              color: snap.bidSharePct >= 52 ? '#9bf7d1' : snap.bidSharePct <= 48 ? '#ff968a' : 'var(--text-dim)',
            }}
          >
            {t('v2.dom.bids')} {snap.bidSharePct}% · {t('v2.dom.asks')} {100 - snap.bidSharePct}%
          </span>
        </div>

        <div className={v.pillGroup} role="tablist" aria-label={t('v2.dom.title')}>
          {books.entry && (
            <button
              type="button"
              role="tab"
              className={v.pillBtn}
              aria-selected={phase === 'entry'}
              onClick={() => setManualPhase('entry')}
              data-testid="dom-phase-entry"
            >
              {t('v2.dom.atEntry')}
            </button>
          )}
          {books.exit && (
            <button
              type="button"
              role="tab"
              className={v.pillBtn}
              aria-selected={phase === 'exit'}
              onClick={() => setManualPhase('exit')}
              data-testid="dom-phase-exit"
            >
              {t('v2.dom.atExit')}
            </button>
          )}
        </div>
      </div>

      {/* Imbalance Bar */}
      <div style={{ height: 5, borderRadius: 99, overflow: 'hidden', background: 'rgba(255, 75, 58, 0.35)', display: 'flex' }}>
        <div style={{ width: `${snap.bidSharePct}%`, background: '#14f195', transition: 'width 180ms ease' }} />
      </div>

      {/* Side-by-side Bids & Asks depth ladder */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, fontSize: 11.5 }}>
        {/* Bids */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-dim)', fontSize: 10.5, fontWeight: 700, padding: '0 4px' }}>
            <span>{t('v2.dom.bids')}</span>
            <span>{t('v2.dom.size')}</span>
          </div>
          {snap.bids.slice(0, 6).map(([px, sz]) => {
            const pct = Math.max(6, Math.round((sz / maxSz) * 100));
            const isWall = snap.topBidWallPx === px;
            const nearFill = refPx !== null && Math.abs(px - refPx) / Math.max(1e-9, refPx) < 0.0012;
            return (
              <div
                key={`b-${px}`}
                style={{
                  position: 'relative',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '3px 6px',
                  borderRadius: 5,
                  overflow: 'hidden',
                  border: nearFill ? '1px solid rgba(153, 69, 255, 0.65)' : '1px solid rgba(255,255,255,0.04)',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: `${pct}%`,
                    background: isWall ? 'rgba(20, 241, 149, 0.24)' : 'rgba(20, 241, 149, 0.1)',
                    pointerEvents: 'none',
                  }}
                />
                <span style={{ position: 'relative', color: '#9bf7d1', fontWeight: isWall ? 800 : 600 }}>
                  {priceWord(px)}
                  {isWall && <small style={{ marginLeft: 4, color: '#ffc55c' }}>★</small>}
                </span>
                <span style={{ position: 'relative', color: 'var(--text)' }}>{fmtSize(sz)}</span>
              </div>
            );
          })}
        </div>

        {/* Asks */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-dim)', fontSize: 10.5, fontWeight: 700, padding: '0 4px' }}>
            <span>{t('v2.dom.asks')}</span>
            <span>{t('v2.dom.size')}</span>
          </div>
          {snap.asks.slice(0, 6).map(([px, sz]) => {
            const pct = Math.max(6, Math.round((sz / maxSz) * 100));
            const isWall = snap.topAskWallPx === px;
            const nearFill = refPx !== null && Math.abs(px - refPx) / Math.max(1e-9, refPx) < 0.0012;
            return (
              <div
                key={`a-${px}`}
                style={{
                  position: 'relative',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '3px 6px',
                  borderRadius: 5,
                  overflow: 'hidden',
                  border: nearFill ? '1px solid rgba(153, 69, 255, 0.65)' : '1px solid rgba(255,255,255,0.04)',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: `${pct}%`,
                    background: isWall ? 'rgba(255, 75, 58, 0.24)' : 'rgba(255, 75, 58, 0.1)',
                    pointerEvents: 'none',
                  }}
                />
                <span style={{ position: 'relative', color: '#ff968a', fontWeight: isWall ? 800 : 600 }}>
                  {priceWord(px)}
                  {isWall && <small style={{ marginLeft: 4, color: '#ffc55c' }}>★</small>}
                </span>
                <span style={{ position: 'relative', color: 'var(--text)' }}>{fmtSize(sz)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
