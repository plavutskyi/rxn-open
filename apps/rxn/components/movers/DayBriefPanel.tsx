'use client';

import type { AiDayBrief } from '@/engine/ai-analyst';
import {
  type DayBrief,
  type FormationKind,
  type TradingLens,
} from '@/engine/workspace-day';
import type { EnrichedJournalFocus } from '@/lib/movers/journal-focus';
import { useHref, useT } from '@/i18n/client';
import { formatPct, formatPrice } from '@/lib/market/hyperliquid';
import { PRO_DESK } from '@/lib/network';
import { Info } from '../Info';
import v from './screener-v2.module.css';

function fmtClock(ms: number): string {
  if (ms <= 0) return '—';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function fmtSignedUsd(n: number): string {
  const abs = Math.abs(n);
  const body = abs >= 1000 ? `${(abs / 1000).toFixed(1)}K` : abs.toFixed(0);
  return `${n >= 0 ? '+' : '−'}$${body}`;
}

function formationTone(kind: FormationKind): string {
  if (kind === 'sweep_low' || kind === 'bos_up' || kind === 'fvg_up') return v.heatUpSoft;
  if (kind === 'sweep_high' || kind === 'bos_down' || kind === 'fvg_down') return v.heatDownSoft;
  if (kind === 'grid_channel') return v.heatViolet;
  return v.heatGold;
}

/**
 * Morning / Live Auto-Scan Day Brief:
 * - Starts as one line — the day's verdict and the markets it names — with «Details» for the cards and catalysts, so
 *   the market list stays the first screen.
 * - Icon-first candidate card footer removes repeated text-button noise, keeping 1 contextual primary CTA per card.
 * - Integrates optional live Claude AI Day Brief (behind `RXN_AI`), real macro/earnings catalysts, and local Journal Focus.
 */
export function DayBriefPanel({
  brief,
  lens,
  compact,
  scanning,
  selectedCoin,
  journalFocus,
  aiOn,
  aiBrief,
  aiLoading,
  aiError,
  onAskAiBrief,
  onScanNow,
  onToggleCompact,
  onSelectCoin,
  onToggleFocus,
  onOpenProChart,
  onSecondMonitor,
  onHide,
}: {
  brief: DayBrief;
  lens: TradingLens;
  compact: boolean;
  scanning: boolean;
  selectedCoin: string | null;
  journalFocus: EnrichedJournalFocus | null;
  aiOn: boolean;
  aiBrief: AiDayBrief | null;
  aiLoading: boolean;
  aiError: string | null;
  onAskAiBrief: () => void;
  onScanNow: () => void;
  onToggleCompact: () => void;
  onSelectCoin: (coin: string) => void;
  onToggleFocus: (coin: string, price: number | null) => void;
  onOpenProChart: (coin: string) => void;
  onSecondMonitor: (coin: string) => void;
  onHide: () => void;
}) {
  const t = useT('movers');
  const href = useHref();

  const verdictClass =
    brief.verdict === 'trend_active'
      ? v.briefVerdictUp
      : brief.verdict === 'range_bots'
        ? v.briefVerdictViolet
        : v.briefVerdictWarn;

  const aiPickByCoin = new Map((aiBrief?.picks ?? []).map((p) => [p.coin.toUpperCase(), p]));

  if (compact) {
    return (
      <section className={`${v.briefCard} ${v.briefCardCompact}`} data-lens={lens} aria-label={t('v2.brief.title')}>
        <div className={v.briefHead}>
          <div className={v.briefHeadLeft}>
            <span className={`${v.briefVerdict} ${verdictClass}`}>
              {t(`v2.brief.verdict.${brief.verdict}`)}
            </span>
            <div className={v.briefCompactPills}>
              {brief.candidates.map(({ row }) => (
                <button
                  key={row.coin}
                  type="button"
                  className={`${v.briefCompactPill} ${row.coin === selectedCoin ? v.briefCompactPillActive : ''}`}
                  onClick={() => onSelectCoin(row.coin)}
                >
                  <b>{row.symbol}</b>
                  {row.change24h !== null && (
                    <span className={row.change24h >= 0 ? v.up : v.down}>{formatPct(row.change24h)}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className={v.briefControls}>
            <button type="button" className={v.briefDetailsBtn} aria-expanded={false} onClick={onToggleCompact} data-testid="screener-brief-details">
              <span>{t('v2.details')}</span>
              <span aria-hidden="true">▾</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={v.briefCard} data-lens={lens} aria-label={t('v2.brief.title')}>
      <div className={v.briefHead}>
        <div className={v.briefHeadLeft}>
          <span className={`${v.briefVerdict} ${verdictClass}`}>
            {t(`v2.brief.verdict.${brief.verdict}`)}
          </span>
          {aiBrief ? (
            <span className={v.aiHeadline}>
              <span className={v.aiBadge}>✦ {t('v2.ai.tag')}</span>
              <span>{aiBrief.headline}</span>
            </span>
          ) : (
            <span className={v.briefSummary}>
              {t(`v2.brief.hint.${brief.verdict}`, {
                trend: String(brief.trendingCount),
                range: String(brief.rangeGridCount),
                setups: String(brief.formationCount),
              })}
            </span>
          )}
          <Info label={t('v2.brief.infoLabel')} align="start">
            <span>{t('v2.brief.infoBody')}</span>
          </Info>
        </div>

        <div className={v.briefControls}>
          {aiOn && (
            <button
              type="button"
              className={`${v.aiBtn} ${aiBrief ? v.aiBtnActive : ''}`}
              onClick={onAskAiBrief}
              disabled={aiLoading}
              title={t('v2.ai.briefTitle')}
            >
              <span aria-hidden="true">✦</span>
              <span>{aiLoading ? t('v2.ai.thinking') : t('v2.ai.briefBtn')}</span>
            </button>
          )}

          <button
            type="button"
            className={v.scanBtn}
            onClick={onScanNow}
            disabled={scanning}
            title={`${t('v2.brief.scanTitle')} · ${fmtClock(brief.scannedAt)}`}
          >
            <span aria-hidden="true">{scanning ? '…' : '↻'}</span>
            <span className={v.hideMobile}>{t('v2.brief.scanNow')}</span>
          </button>

          <button
            type="button"
            className={v.briefHeadBtn}
            title={t('v2.brief.collapse')}
            aria-label={t('v2.brief.collapse')}
            aria-expanded={true}
            onClick={onToggleCompact}
          >
            ▴
          </button>

          <button
            type="button"
            className={v.briefHeadBtn}
            title={t('v2.brief.hide')}
            aria-label={t('v2.brief.hide')}
            onClick={onHide}
          >
            ×
          </button>
        </div>
      </div>

      {aiError && <p className={v.aiErrLine} role="status">{aiError}</p>}

      {(aiBrief?.avoidNote || journalFocus) && (
        <div className={v.briefMetaRow}>
          {aiBrief?.avoidNote && (
            <span className={v.aiAvoidChip}>
              <b>{t('v2.ai.avoidLabel')}:</b> {aiBrief.avoidNote}
            </span>
          )}
          {journalFocus && (
            <a className={v.journalFocusChip} href={href('/journal')} data-testid="screener-journal-focus">
              <span className={v.journalFocusLabel}>{t('v2.journal.focusLabel')}</span>
              <span>
                {t('v2.journal.summary', {
                  n: String(journalFocus.totalTrades),
                  wr: String(journalFocus.winRatePct),
                  net: fmtSignedUsd(journalFocus.netUsd),
                })}
              </span>
              {journalFocus.bestCoin && (
                <b className={v.up}>
                  ↑ {journalFocus.bestCoin.coin} {fmtSignedUsd(journalFocus.bestCoin.netUsd)}
                </b>
              )}
              {journalFocus.weakCoin && (
                <b className={v.down}>
                  ↓ {journalFocus.weakCoin.coin} {fmtSignedUsd(journalFocus.weakCoin.netUsd)}
                </b>
              )}
              {journalFocus.topStrategy && (
                <span className={v.heatViolet} style={{ padding: '1px 6px', borderRadius: 999, fontSize: 11 }}>
                  ⚑{' '}
                  {journalFocus.topStrategy.builtin
                    ? t(`v2.strategy.templates.${journalFocus.topStrategy.name}` as Parameters<typeof t>[0])
                    : journalFocus.topStrategy.name}{' '}
                  {journalFocus.topStrategy.version}
                </span>
              )}
              {journalFocus.currentBlockTone === 'weak' && journalFocus.weakBlock && (
                <b className={v.down} title={t('v2.journal.weakHourNow')}>
                  ⚠ {journalFocus.weakBlock.block}
                </b>
              )}
              {journalFocus.currentBlockTone === 'strong' && journalFocus.bestBlock && (
                <b className={v.up} title={t('v2.journal.bestHourNow')}>
                  ✓ {journalFocus.bestBlock.block}
                </b>
              )}
              {journalFocus.currentBlockTone === 'neutral' && journalFocus.bestBlock && (
                <span className={v.dim}>· {journalFocus.bestBlock.block}</span>
              )}
            </a>
          )}
        </div>
      )}

      {brief.candidates.length > 0 && (
        <div className={v.briefGrid}>
          {brief.candidates.map(({ row, regime, formation, headline }) => {
            const active = row.coin === selectedCoin;
            const isGrid = regime.kind === 'range_grid' && regime.channelLow !== null && regime.channelHigh !== null;
            const aiPick = aiPickByCoin.get(row.coin.toUpperCase()) ?? aiPickByCoin.get(row.symbol.toUpperCase()) ?? null;
            const primaryHref = isGrid
              ? href(`/trade?market=${row.coin}&tab=bots`)
              : lens === 'scalper' && PRO_DESK
                ? href(`/desk?market=${row.coin}`)
                : href(`/trade?market=${row.coin}`);
            const primaryLabel = isGrid
              ? t('v2.brief.openGrid')
              : lens === 'scalper' && PRO_DESK
                ? t('v2.inspect.openDesk')
                : t('v2.inspect.tradeShort');

            return (
              <article
                key={row.coin}
                className={`${v.briefTile} ${active ? v.briefTileActive : ''}`}
                onClick={() => onSelectCoin(row.coin)}
              >
                <div className={v.briefTileTop}>
                  <div className={v.briefTileSym}>
                    <b>{row.symbol}</b>
                    <span
                      className={`${v.regimePill} ${
                        regime.kind === 'trend_up'
                          ? v.heatUpSoft
                          : regime.kind === 'trend_down'
                            ? v.heatDownSoft
                            : regime.kind === 'range_grid'
                              ? v.heatViolet
                              : v.dimPill
                      }`}
                    >
                      {t(`v2.regime.${regime.kind}`)}
                    </span>
                  </div>
                  <span className={row.change24h !== null && row.change24h >= 0 ? v.up : v.down} style={{ fontWeight: 700, fontSize: 12.5 }}>
                    {row.change24h !== null ? formatPct(row.change24h) : '—'}
                  </span>
                </div>

                <div className={v.briefTileMid}>
                  {formation ? (
                    <span className={`${v.heat} ${formationTone(formation.kind)}`}>
                      {t(`v2.formation.${formation.kind}`)} · {formation.frame}
                    </span>
                  ) : (
                    <span className={v.dim} style={{ fontSize: 11.5 }}>
                      {t(`v2.fit.${regime.fit}`)}
                    </span>
                  )}
                  {isGrid && regime.channelPct !== null && (
                    <span className={v.briefRangeMeta}>
                      {formatPrice(regime.channelLow!, row.szDecimals)}–{formatPrice(regime.channelHigh!, row.szDecimals)} ({regime.channelPct.toFixed(1)}%)
                    </span>
                  )}
                  {!isGrid && row.price !== null && (
                    <span className={v.briefRangeMeta}>{formatPrice(row.price, row.szDecimals)}</span>
                  )}
                </div>

                {aiPick ? (
                  <p className={v.briefAiLine} title={aiPick.why}>
                    <span className={v.aiDot} aria-hidden="true">✦</span>
                    <span>{aiPick.why}</span>
                  </p>
                ) : headline ? (
                  <a
                    className={v.briefNewsLink}
                    href={headline.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={headline.title}
                  >
                    <span className={`${v.briefNewsDot} ${headline.kind === 'macro' ? v.dotMacro : headline.kind === 'earnings' ? v.dotEarn : ''}`} aria-hidden="true" />
                    <span>{headline.title}</span>
                  </a>
                ) : null}

                <div className={v.briefTileFoot} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={`${v.briefIconBtn} ${row.pinned ? v.briefIconBtnOn : ''}`}
                    onClick={() => onToggleFocus(row.coin, row.price)}
                    title={row.pinned ? t('v2.plan.unpin') : t('v2.plan.pin')}
                    aria-label={row.pinned ? t('v2.plan.unpin') : t('v2.plan.pin')}
                    aria-pressed={row.pinned}
                  >
                    {row.pinned ? '★' : '☆'}
                  </button>
                  <button
                    type="button"
                    className={v.briefIconBtn}
                    onClick={() => onOpenProChart(row.coin)}
                    title={t('v2.pro.expandTitle')}
                    aria-label={t('v2.pro.expandTitle')}
                  >
                    ⛶
                  </button>
                  <button
                    type="button"
                    className={`${v.briefIconBtn} ${v.hideMobile}`}
                    onClick={() => onSecondMonitor(row.coin)}
                    title={t('v2.pro.secondMonitorTitle')}
                    aria-label={t('v2.pro.secondMonitorTitle')}
                  >
                    ⊞
                  </button>
                  <a className={`${v.briefMiniBtn} ${v.briefMiniAccent}`} href={primaryHref}>
                    {primaryLabel} ↗
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {brief.news.length > 0 && (
        <div className={v.newsStrip}>
          <span className={v.newsStripLabel}>{t('v2.brief.catalystsLabel')}</span>
          <div className={v.newsStripItems}>
            {brief.news.map((item) => (
              <a key={item.id} className={v.newsChip} href={item.href} target="_blank" rel="noreferrer" title={item.title}>
                <span
                  className={`${v.catKind} ${
                    item.kind === 'macro' ? v.catMacro : item.kind === 'earnings' ? v.catEarn : v.catNews
                  }`}
                >
                  {t(`v2.brief.kind.${item.kind ?? 'news'}`)}
                </span>
                {item.market && <b>{item.market}</b>}
                <span>{item.title}</span>
                {item.row?.change24h !== null && item.row?.change24h !== undefined && (
                  <em className={item.row.change24h >= 0 ? v.up : v.down}>{formatPct(item.row.change24h)}</em>
                )}
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
