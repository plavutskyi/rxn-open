import type { Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { PublicFund } from '@/engine/prize-fund';
import { fundNow, fundReadersOf } from '@/lib/hl-referral/fund';
import { HL } from '@/lib/network';
import a from '../account/page.module.css';
import s from './prize-fund.module.css';

/**
 * The prize fund now, for the page that draws it — or null: the flag is off, there is no code owner's address, the read
 * failed, the address owns another code, or less than a whole dollar is in (`lib/hl-referral/fund.ts`). The page reads
 * it first, so what it says beside the fund — where each reward comes from — matches what it shows.
 */
export async function prizeFundNow(): Promise<PublicFund | null> {
  const readers = fundReadersOf(process.env, HL.info);
  return readers.referrer ? fundNow(readers) : null;
}

/**
 * The prize fund of RXN's Hyperliquid referral code on the Rewards page: what the code brought in, what was paid
 * out of it and what is left, in whole dollars, with the count of traders who set the code — read from Hyperliquid's
 * public answer a few minutes at a time (`prizeFundNow`). The page draws it only when there is a fund to show.
 */
export function PrizeFund({ locale, fund }: { locale: Locale; fund: PublicFund }) {
  const t = getT(locale, 'hlReferral');
  const f = getFormat(locale);
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: 0 });
  const shown = (n: number) => (fund.atLeast ? t('fund.atLeast', { amount: usd(n) }) : usd(n));
  return (
    <section className={`${a.card} ${s.fund}`} aria-labelledby="prize-fund" data-testid="prize-fund">
      <div className={s.words}>
        <h2 id="prize-fund" className={s.name}>
          {t('fund.title')}
        </h2>
        <p className={s.line}>{t('fund.line', { traders: fund.traders, code: fund.code })}</p>
      </div>
      <dl className={s.figures}>
        <div>
          <dt>{t('fund.in')}</dt>
          <dd>{shown(fund.inUsd)}</dd>
        </div>
        <div>
          <dt>{t('fund.paid')}</dt>
          <dd>{usd(fund.paidUsd)}</dd>
        </div>
        <div>
          <dt>{t('fund.left')}</dt>
          <dd>{shown(fund.leftUsd)}</dd>
        </div>
      </dl>
      <p className={s.fine}>{t('fund.fine')}</p>
    </section>
  );
}
