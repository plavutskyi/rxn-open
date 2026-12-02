'use client';

import { useMemo } from 'react';
import { useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { isListed, preIpoOf, symbolOf } from '@/lib/market/classes';
import { dexOf, formatFunding, fundingYear } from '@/lib/market/hyperliquid';
import { nameOf, venueOf } from '@/lib/market/names';
import { useMarket } from '@/lib/market/store';
import { Info } from '../Info';
import s from './preipo.module.css';

/**
 * A pre-IPO contract in the terminal: one line beside the order (both tickets; the simple one's passport) — «Pre-IPO contract · not a share» — and behind
 * its «i» what it is, the same paragraph the market's page shows (`lib/markets/pages.ts`): no share, a price the venue's
 * oracle sets in a unit of its own, funding that can run very high (this market's, a year at the rate now), a thin book,
 * a venue that can close or move the market. «Before it lists» only where no exchange lists the company yet.
 */

export type PreIpo = Readonly<{ venue: string; company: string; listed: boolean }>;

/** What a market is as a pre-IPO contract — its venue, its company, whether the company trades on an exchange now; null for any other market. */
export function usePreIpo(coin: string): PreIpo | null {
  const notes = useMarket((st) => st.notes);
  const dexList = useMarket((st) => st.dexList);
  return useMemo(() => (preIpoOf(coin, notes) ? { venue: venueOf(dexOf(coin), dexList), company: nameOf(coin) ?? symbolOf(coin), listed: isListed(coin, notes) } : null), [coin, notes, dexList]);
}

/** The paragraph behind the «i»: what the contract is, its funding a year at the rate now (none until read), its risks. */
export function preIpoWords(t: T<'desk'>, p: PreIpo, funding: number | null): string {
  return [
    t(p.listed ? 'preipo.whatListed' : 'preipo.what', { venue: p.venue, company: p.company }),
    funding === null ? t('preipo.fundingAny') : t('preipo.funding', { rate: formatFunding(fundingYear(funding), 1) }),
    t('preipo.risk'),
  ].join(' ');
}

/** The line with its «i», for a ticket; nothing for a market that is no pre-IPO contract. */
export function PreIpoLine({ coin }: { coin: string }) {
  const t = useT('desk');
  const p = usePreIpo(coin);
  const funding = useMarket((st) => st.ctx[coin]?.funding ?? null);
  if (!p) return null;
  return (
    <p className={s.preipo} data-testid="preipo-line">
      <span>{t('preipo.line')}</span>
      <Info label={t('preipo.about')} side="above" wide>
        {preIpoWords(t, p, funding)}
      </Info>
    </p>
  );
}
