'use client';

import type { ReactNode } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { changePct, formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { formatBps } from '@/lib/spot/basis';
import { useDayRange } from '@/lib/spot/day';
import { labelOf, type ListedPair } from '@/lib/spot/list';
import { useLiveBasis } from '@/lib/spot/store';
import { Info } from '../../Info';
import { basisTone } from '../Spot';
import { usePairPrice } from './hooks';
import s from './pro.module.css';

/**
 * The pair's head: its name — on a phone the way to every pair — its price and day's move, the day's high,
 * low and volume, the basis to its perp where it has one, and the way to the perps: on a desk Perpetuals · Spot (`tabs`,
 * `components/kind` — the same two tabs the terminal carries at the same place), on a phone «Trade with leverage» on the
 * pair's perp. That a pair's token is Unit's (UBTC for BTC) is said once, behind the name's «i».
 */
export function PairHead({ pair, onList, listOpen = false, phone = false, tabs }: { pair: ListedPair; onList?: (left: number) => void; listOpen?: boolean; phone?: boolean; tabs?: ReactNode }) {
  const t = useT('spot');
  const locale = useLocale();
  const price = usePairPrice(pair);
  const range = useDayRange(pair.coin, price);
  const live = useLiveBasis(pair.perp ?? '');
  const basis = pair.perp && live?.spotCoin === pair.coin ? live : null;
  const change = price !== null && pair.prevDay !== null ? changePct(price, pair.prevDay) : pair.change;
  const label = labelOf(pair);
  const px = (v: number) => formatPrice(v, pair.pxSz);
  const tone = basisTone(basis);

  const name = (
    <span className={s.headName}>
      {onList ? (
        <button type="button" className={s.headPick} aria-haspopup="dialog" aria-expanded={listOpen} aria-label={t('list.open')} onClick={(e) => onList(e.currentTarget.getBoundingClientRect().left)} data-testid="spot-head-pick">
          <svg className={s.headPickIcon} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M2.5 4h11M2.5 8h11M2.5 12h7" />
          </svg>
          <b>{label}</b>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      ) : (
        <b>{label}</b>
      )}
      <Info label={t('head.aboutLabel', { name: pair.name })} align="start" wide>
        {pair.unit ? t('head.unit', { name: pair.name, base: pair.base }) : t('head.own', { name: pair.name, base: pair.base })}
      </Info>
    </span>
  );

  const figures = (
    <>
      <span className={s.headStat}>
        <small>{t('head.change')}</small>
        <b className={change !== null && change < 0 ? s.down : s.up}>{change !== null ? formatPct(change) : '—'}</b>
      </span>
      <span className={s.headStat} data-stat="high">
        <small>{t('head.high')}</small>
        <b>{range ? px(range.high) : '—'}</b>
      </span>
      <span className={s.headStat} data-stat="low">
        <small>{t('head.low')}</small>
        <b>{range ? px(range.low) : '—'}</b>
      </span>
      <span className={s.headStat}>
        <small>{t('head.volume')}</small>
        <b>{pair.volume24h !== null ? formatUsdCompact(pair.volume24h) : '—'}</b>
      </span>
      {pair.perp && (
        <span className={s.headStat}>
          <small>
            {t('head.basis')}{' '}
            <Info label={t('head.basisLabel')} align="end">
              {t('head.basisText', { perp: pair.perp })}
            </Info>
          </small>
          <b className={tone === 'down' ? s.down : tone === 'alert' ? s.alert : tone === 'up' ? s.up : ''}>{basis ? formatBps(basis.basis.bps) : '—'}</b>
        </span>
      )}
    </>
  );

  const leverage = pair.perp ? (
    <a className={s.leverage} href={`${localePath(locale, '/trade')}?market=${encodeURIComponent(pair.perp)}`} data-testid="spot-leverage">
      {t('head.leverage')}
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M5 11l6-6M6 5h5v5" />
      </svg>
    </a>
  ) : null;

  if (phone)
    return (
      <header className={s.headPhone} data-testid="spot-head">
        <div className={s.headPhoneTop}>
          {name}
          <div className={s.headPhonePrice}>
            <b data-testid="spot-price">{price !== null ? px(price) : '—'}</b>
            <span className={change !== null && change < 0 ? s.down : s.up}>{change !== null ? formatPct(change) : ''}</span>
          </div>
        </div>
        <div className={s.headPhoneStats}>{figures}</div>
      </header>
    );

  return (
    <header className={s.head} data-testid="spot-head">
      {name}
      <b className={`${s.headPrice} ${change !== null && change < 0 ? s.down : s.up}`} data-testid="spot-price">
        {price !== null ? px(price) : '—'}
      </b>
      {figures}
      {tabs ? <span className={s.headTabs}>{tabs}</span> : leverage}
    </header>
  );
}
