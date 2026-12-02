import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { dayOf, monthNameOf, pctOf, priceOf, signedPct } from '@/components/score/format';
import { DISCIPLINE, monthWindow, NOT_ENOUGH, type Discipline, type TradeReceipt } from '@/engine/discipline';
import { getFormat, getT } from '@/i18n/server';
import { shortAddress } from './paths';

/**
 * The trader score's cards for X and Telegram: 1200 × 630, drawn on request from the engine's numbers. The
 * score's: four figures of one size. A receipt's: the market and side, the result after fees and funding in one size and
 * one weight whether it gained or lost — green or red only by its sign — with the stop and the deepest point against the
 * entry beside it on every card. English, as one picture serves every reader; the words are the score dictionary's.
 * Server only.
 */

const W = 1200;
const H = 630;
const UP = '#14F195';
const DOWN = '#FF4B3A';
const DIM = 'rgba(238,241,255,.66)';

/** Hubot Sans 900 at width 125 and Mona Sans 600 and 900: static cuts of the site's own faces (assets/og, OFL-1.1). */
async function fonts() {
  const file = (name: string) => readFile(join(process.cwd(), 'assets/og', name));
  const [hubot, mona, monaWide] = await Promise.all([file('hubot-sans-900-125.ttf'), file('mona-sans-600.ttf'), file('mona-sans-900-125.ttf')]);
  return [
    { name: 'Hubot', data: hubot, weight: 900 as const },
    { name: 'Mona', data: mona, weight: 600 as const },
    { name: 'MonaWide', data: monaWide, weight: 900 as const },
  ];
}

function Frame({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: '#06050C', color: '#EEF1FF', fontFamily: 'Mona' }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', backgroundImage: 'radial-gradient(circle at 92% -10%, rgba(153,69,255,.32), transparent 55%), radial-gradient(circle at -5% 110%, rgba(255,104,28,.16), transparent 50%), linear-gradient(165deg, #161228 0%, #09080F 70%)' }} />
      <div style={{ position: 'absolute', inset: 28, display: 'flex', borderRadius: 6, border: '1px solid rgba(153,69,255,.24)' }} />
      <div style={{ position: 'absolute', left: 72, top: 60, right: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="44" height="44" viewBox="-4 -4 72 72">
            <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
            <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
            <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
          </svg>
          <span style={{ fontFamily: 'Hubot', fontSize: 32, letterSpacing: 3 }}>RXN</span>
        </div>
        <span style={{ fontSize: 22, color: DIM }}>{kicker}</span>
      </div>
      {/* Room for the eyebrow, the 64px title and two rows of figures, so a figure never rides up over the title. */}
      <div style={{ position: 'absolute', left: 72, top: 124, right: 72, bottom: 52, display: 'flex', flexDirection: 'column' }}>{children}</div>
    </div>
  );
}

function Figure({ label, value, line, words = false }: { label: string; value: string; line: string; words?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 500, padding: '14px 22px', borderRadius: 18, border: '1px solid rgba(153,69,255,.28)', background: 'rgba(22,18,40,.6)' }}>
      <span style={{ fontSize: 22, color: DIM }}>{label}</span>
      <span style={{ marginTop: 4, fontFamily: 'MonaWide', fontSize: words ? 36 : 58, lineHeight: 1.05 }}>{value}</span>
      <span style={{ marginTop: 4, fontSize: 20, color: DIM }}>{line}</span>
    </div>
  );
}

export async function scoreCard(d: Discipline, cache: string): Promise<ImageResponse> {
  const t = getT('en', 'score');
  const f = getFormat('en');
  const w = d.window.month ? monthWindow(d.window.month) : null;
  const share = d.stops.share !== NOT_ENOUGH ? pctOf(f, d.stops.share) : null;
  const card = (
    <Frame kicker={`rxn.gg/score · ${w ? monthNameOf(f, w.from) : t('tabs.all')}`}>
      <span style={{ fontSize: 22, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A2FF' }}>{t('eyebrow')}</span>
      <span style={{ marginTop: 8, fontFamily: 'MonaWide', fontSize: 64, lineHeight: 1, flexShrink: 0 }}>{shortAddress(d.address)}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 'auto', paddingTop: 16 }}>
        <Figure label={t('figures.stops')} value={share ?? t('figures.notEnough')} words={share === null} line={share !== null ? t('figures.stopsOf', { n: d.stops.fromOpen, of: d.stops.known }) : t('figures.notEnoughLine', { n: d.stops.known, min: DISCIPLINE.minTrades })} />
        <Figure label={t('figures.drawdown')} value={d.drawdown ? (d.drawdown.pct !== null ? pctOf(f, d.drawdown.pct) : f.usd(d.drawdown.usd, { maximumFractionDigits: 0 })) : '—'} line={d.drawdown ? t('figures.drawdownUsd', { usd: f.usd(d.drawdown.usd, { maximumFractionDigits: 0 }) }) : t('figures.drawdownNone')} />
        <Figure label={t('figures.liquidations')} value={f.number(d.liquidations)} line={t('figures.liquidationsOf', { n: d.trades })} />
        <Figure label={t('figures.trades')} value={f.number(d.trades)} line={d.period ? t('figures.period', { from: dayOf(f, d.period.first), to: dayOf(f, d.period.last) }) : t('figures.noTrades')} />
      </div>
    </Frame>
  );
  return new ImageResponse(card, { width: W, height: H, fonts: await fonts(), headers: { 'Cache-Control': cache } });
}

export async function receiptCard(r: TradeReceipt, cache: string): Promise<ImageResponse> {
  const t = getT('en', 'score');
  const f = getFormat('en');
  const side = t(r.side === 'long' ? 'trades.long' : 'trades.short');
  const stop = r.stop.kind === 'from-open' && r.stop.first !== null ? t('receipt.stopAt', { px: priceOf(f, r.stop.first) }) : t(`trades.stop.${r.stop.kind}`);
  const depth = r.drawdown ? pctOf(f, r.drawdown.pct) : '—';
  const card = (
    <Frame kicker={`${t('receipt.eyebrow')} · ${shortAddress(r.address)}`}>
      <span style={{ fontSize: 22, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A2FF' }}>{`${t(`trades.end.${r.end}`)} · ${dayOf(f, r.closedAt)}`}</span>
      <span style={{ marginTop: 8, fontFamily: 'MonaWide', fontSize: 64, lineHeight: 1 }}>{`${r.coin} ${side}`}</span>
      <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 14, marginBottom: 20 }}>
        <span style={{ fontFamily: 'MonaWide', fontSize: 104, lineHeight: 1, color: r.net > 0 ? UP : r.net < 0 ? DOWN : '#EEF1FF' }}>{signedPct(f, r.netPct)}</span>
        <span style={{ marginLeft: 20, marginBottom: 12, fontSize: 22, color: DIM }}>{t('receipt.net')}</span>
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 'auto' }}>
        <Figure label={t('receipt.stop')} value={stop} words line={`${t('receipt.entry')} ${priceOf(f, r.entry)} · ${t('receipt.exit')} ${priceOf(f, r.exit)}`} />
        <Figure label={t('receipt.drawdown')} value={depth} line={r.drawdown ? `${priceOf(f, r.drawdown.px)} · ${r.drawdown.interval}` : t('receipt.drawdownNone')} />
      </div>
    </Frame>
  );
  return new ImageResponse(card, { width: W, height: H, fonts: await fonts(), headers: { 'Cache-Control': cache } });
}
