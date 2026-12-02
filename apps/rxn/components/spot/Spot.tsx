'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import type { ChartLevel } from '@/lib/chart/contract';
import { LAST_BASIS } from '@/lib/chart/hyperliquid';
import { decimal, spotLevelOf } from '@/lib/chart/perps-layers';
import { kindHref } from '@/lib/kind/kind';
import { changePct, formatPct, formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { SPOT_PAGE } from '@/lib/network';
import { formatBasisPct, formatBps, rangeOf, referenceOf, SIGNAL, type BasisPoint } from '@/lib/spot/basis';
import type { SpotPair } from '@/lib/spot/pairs';
import { useBasisDay, useLiveBasis, useSpot, useSpotPair, useSpotPrice, type LiveBasis } from '@/lib/spot/store';
import { DeskBook, PhoneBook, Tape, type BookMarket } from '../book/Book';
import { Info } from '../Info';
import s from './spot.module.css';

/**
 * The spot beside the perp: for a perp of Hyperliquid's own list, its pair on Hyperliquid's spot
 * (UBTC/USDC beside BTC) — its price and day in the header, its book and trades in a tab beside the perp's book (and
 * beside the scalper's desk on Scalp), the basis (perp minus spot) in the header, on the chart as a level and over the
 * day as a strip, and the signal when the basis runs away from its usual. A perp with no spot shows none of it — no
 * empty box, no dash. Read only: buying or selling the spot is a later step with its own proof on testnet.
 */

/** A perp's spot as the screen shows it: the pair, its price now and its day's move, and the basis now. */
export type SpotQuote = Readonly<{ pair: SpotPair; price: number; change: number | null; live: LiveBasis | null }>;

/** The chosen market's spot quote (or a given market's); null when it has no spot, or no price yet. */
export function useSpotQuote(coin?: string): SpotQuote | null {
  const chosen = useMarket((st) => coin ?? st.coin);
  const pair = useSpotPair(chosen);
  const price = useSpotPrice(pair);
  const live = useLiveBasis(chosen);
  return useMemo(() => (pair && price !== null ? { pair, price, change: pair.prevDay !== null ? changePct(price, pair.prevDay) : null, live } : null), [pair, price, live]);
}

/** The spot pair as a book and a tape read it in place of the perp. */
function useSpotBook(quote: SpotQuote | null): BookMarket | null {
  const pair = quote?.pair ?? null;
  const price = quote?.price ?? null;
  return useMemo(() => (pair ? { coin: pair.coin, pxSz: pair.pxSz, sz: pair.szDecimals, price, volume: pair.volume24h } : null), [pair, price]);
}

/** A spot price as the venue's spot rule writes it. */
export const spotPrice = (quote: SpotQuote) => formatPrice(quote.price, quote.pair.pxSz);

/** The details of the basis, behind the «i»: what it is, which spot, when it alerts; beside the strip, what the strip is. */
export function BasisNote({ pair, strip = false }: { pair: SpotPair; strip?: boolean }) {
  const t = useT('desk');
  return (
    <>
      {t('spot.noteWhat')}
      <br />
      {t(strip ? 'spot.notePairStrip' : 'spot.notePair', { pair: pair.pair })}
      <br />
      {t('spot.noteAlert', { n: String(SIGNAL.bps) })}
    </>
  );
}

/** The basis's tone: up over spot, down under it, the brand's amber while the signal is on. */
export function basisTone(live: LiveBasis | null): 'up' | 'down' | 'alert' | null {
  if (!live) return null;
  if (live.signal.on) return 'alert';
  return live.basis.bps < 0 ? 'down' : 'up';
}

const W = 160;
const H = 36;
const PAD = 3;

/**
 * The day's basis as a strip: the line of its candles, the band of its usual range (the median ± the signal's
 * threshold), zero dashed, and now as a dot — amber while the signal is on. Nothing until the day is read.
 */
export function BasisStrip({ coin, className }: { coin: string; className?: string }) {
  const t = useT('desk');
  const day = useBasisDay(coin);
  const live = useLiveBasis(coin);
  const points: readonly BasisPoint[] = day?.points ?? [];
  if (points.length < 2) return null;
  const reference = live ? live.reference : referenceOf(points);
  const now = live?.basis.bps ?? null;
  const { low, high } = rangeOf(points, reference, now, SIGNAL.bps);
  const span = high - low || 1;
  const y = (bps: number) => PAD + (1 - (bps - low) / span) * (H - 2 * PAD);
  const t0 = points[0]!.t;
  const t1 = Math.max(points.at(-1)!.t, t0 + 1);
  const end = now === null ? W - PAD : W - PAD - 6;
  const x = (t: number) => PAD + ((t - t0) / (t1 - t0)) * (end - PAD);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.bps).toFixed(1)}`).join('');
  const tail = now === null ? '' : `L${(W - PAD).toFixed(1)},${y(now).toFixed(1)}`;
  const tone = basisTone(live);
  return (
    <svg className={`${s.strip} ${className ?? ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('spot.strip', { now: now === null ? t('spot.unknown') : formatBps(now) })}>
      {reference !== null && <rect className={s.band} x={0} width={W} y={y(reference + SIGNAL.bps)} height={Math.max(1, y(reference - SIGNAL.bps) - y(reference + SIGNAL.bps))} />}
      <line className={s.zero} x1={0} x2={W} y1={y(0)} y2={y(0)} />
      <path className={s.line} d={line + tail} />
      {now !== null && <circle className={`${s.dot} ${tone ? s[tone] : ''}`} cx={W - PAD} cy={y(now)} r={2.6} />}
    </svg>
  );
}

/**
 * The spot's row over its book: the pair and its price with the day's move; the basis in bps and percent with its «i»,
 * and the day's strip.
 */
export function SpotRow({ quote, coin, phone = false }: { quote: SpotQuote; coin: string; phone?: boolean }) {
  const t = useT('desk');
  const live = quote.live;
  const tone = basisTone(live);
  return (
    <div className={`${s.row} ${phone ? s.rowPhone : ''}`}>
      <div className={s.cell}>
        <span className={s.label}>{quote.pair.pair}</span>
        <span className={s.figure}>
          {spotPrice(quote)}
          {quote.change !== null && <span className={`${s.change} ${quote.change < 0 ? s.down : s.up}`}>{formatPct(quote.change)}</span>}
        </span>
      </div>
      <BasisStrip coin={coin} className={s.rowStrip} />
      <div className={`${s.cell} ${s.end}`}>
        <span className={s.label}>
          {t('spot.basis')}
          <Info label={t('spot.about')} align="end" wide>
            <BasisNote pair={quote.pair} strip />
          </Info>
        </span>
        <span className={`${s.figure} ${tone ? s[tone] : ''}`}>
          {live ? formatBps(live.basis.bps) : '—'}
          {live && <span className={s.per}>{formatBasisPct(live.basis.pct)}</span>}
        </span>
      </div>
    </div>
  );
}

/**
 * The Spot tab beside the perp's book: the spot's row, its book over its trades. On a phone, the row over its book, and
 * under the row «Trade on spot» — the way to this market on rxn.gg/spot, where the deployment serves it: the phone's twin
 * of the desk's Perpetuals · Spot (`components/kind`), as the spot page's «Trade with leverage» leads back here.
 */
export function SpotPane({ phone = false }: { phone?: boolean }) {
  const t = useT('desk');
  const c = useT('chrome');
  const locale = useLocale();
  const coin = useMarket((st) => st.coin);
  const quote = useSpotQuote();
  const market = useSpotBook(quote);
  if (!quote || !market) return null;
  return (
    <div className={`${s.pane} ${phone ? s.panePhone : ''}`} aria-label={t('spot.pane', { pair: quote.pair.pair })} role="group">
      <SpotRow quote={quote} coin={coin} phone={phone} />
      {phone && SPOT_PAGE && (
        <a className={s.tradeSpot} href={localePath(locale, kindHref('spot', '', coin))} data-testid="phone-trade-spot">
          {c('kind.tradeSpot')}
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M5 11l6-6M6 5h5v5" />
          </svg>
        </a>
      )}
      {phone ? (
        <div className={s.phoneBook}>
          <PhoneBook key={market.coin} market={market} />
        </div>
      ) : (
        <>
          <div className={s.book}>
            <DeskBook key={market.coin} market={market} />
          </div>
          <div className={s.tape}>
            <Tape key={market.coin} market={market} />
          </div>
        </>
      )}
    </div>
  );
}

/** The basis now, as a tab row's end says it beside the scalper's desk: one figure, its tone. */
export function BasisChip() {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const live = useLiveBasis(coin);
  if (!live) return null;
  const tone = basisTone(live);
  return (
    <span className={`${s.chip} ${tone ? s[tone] : ''}`} aria-label={t('spot.chip', { bps: formatBps(live.basis.bps) })}>
      {tone === 'alert' && <i className={s.alertDot} aria-hidden="true" />}
      {formatBps(live.basis.bps)}
    </span>
  );
}

/** The signal in the Alerts tab: the market, the basis now and how far it stands from its usual. */
export function BasisAlert() {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const live = useLiveBasis(coin);
  const pair = useSpotPair(coin);
  if (!live?.signal.on || live.delta === null || !pair) return null;
  return (
    <div className={s.alertBox} role="group" aria-label={t('spot.alertLabel')}>
      <i className={s.alertDot} aria-hidden="true" />
      <div className={s.alertText}>
        <b>{t('spot.alertTitle', { coin: live.coin, bps: formatBps(live.basis.bps) })}</b>
        <span>{t(live.delta >= 0 ? 'spot.alertAbove' : 'spot.alertBelow', { n: Math.abs(live.delta).toFixed(0), pair: pair.pair })}</span>
      </div>
    </div>
  );
}

/** How often the spot's level on the chart is drawn again, at most. */
const LEVEL_EVERY_MS = 1_000;

/**
 * The spot on the perp's chart (through the seam `lib/chart/perps-layers.ts`): its price now as a level labelled with
 * the basis, drawn again at most once a second; null for a perp with no spot.
 */
export function useSpotLevel(coin: string): ChartLevel | null {
  const t = useT('desk');
  const pair = useSpotPair(coin);
  const [drawn, setDrawn] = useState<{ key: string; level: ChartLevel | null } | null>(null);
  const pairCoin = pair?.coin ?? null;
  const key = `${coin}|${pairCoin}`;
  useEffect(() => {
    if (!pairCoin) return;
    const draw = () => {
      // A hidden page draws nothing on the clock.
      if (document.hidden) return;
      const spot = useSpot.getState();
      const now = spot.pairs.get(coin);
      const px = now?.coin === pairCoin ? (spot.mids[pairCoin] ?? now.mid) : null;
      const live = spot.live?.coin === coin && spot.live.spotCoin === pairCoin ? spot.live : null;
      const label = live ? t('spot.levelWithBasis', { bps: formatBps(live.basis.bps) }) : t('spot.level');
      setDrawn((prev) => (prev?.key === key && px !== null && prev.level?.price === decimal(px) && prev.level.label === label ? prev : { key, level: spotLevelOf(px, LAST_BASIS, label) }));
    };
    draw();
    const timer = setInterval(draw, LEVEL_EVERY_MS);
    return () => clearInterval(timer);
  }, [coin, pairCoin, key, t]);
  // Another market's level is never handed to this market's chart, not even for the one draw before the effect.
  return pairCoin && drawn?.key === key ? drawn.level : null;
}
