'use client';

import { useState } from 'react';
import { formatOf } from '@/i18n/format';
import { useT } from '@/i18n/client';
import { CALC_SIZE, CALC_SIZES, FEE_PERCENT, FEES, feeTenthsOf, type FeeKey } from '@/lib/landing';
import h from './home.module.css';

/**
 * «What would RXN charge?» — a position's size and the kind of order, and RXN's fee on it as the engine charges it
 * (`lib/landing.ts` `FEES`, held to the engine by `lib/trading/landing-fees.test.mjs`). A chase or a scale on a market in
 * growth mode pays the growth rate (`feeTenthsOf`).
 */
export function FeeCalc() {
  const t = useT('landing');
  // Dollars and percents as RXN's terminal writes them in every language (`$2.00`, `0.02%`).
  const f = formatOf('en');
  const [size, setSize] = useState<number>(CALC_SIZE);
  const [kind, setKind] = useState<FeeKey>('standard');
  const tenths = feeTenthsOf(kind, kind === 'growth');
  const share = tenths / 100_000;
  const dollars = (n: number, digits = 0) => f.usd(n, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <span className={h.small}>{t('calc.size')}</span>
        <div role="group" aria-label={t('calc.size')} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {CALC_SIZES.map((n) => (
            <button key={n} type="button" className={n === size ? `${h.tab} ${h.on}` : h.tab} aria-pressed={n === size} onClick={() => setSize(n)} style={{ flex: '1 1 90px' }}>
              {dollars(n)}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <span className={h.small}>{t('calc.kind')}</span>
        <div role="group" aria-label={t('calc.kind')} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
          {FEES.map(([, key]) => (
            <button key={key} type="button" className={key === kind ? `${h.tab} ${h.on}` : h.tab} aria-pressed={key === kind} onClick={() => setKind(key)}>
              {t(`calc.kinds.${key}`)}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" style={{ padding: '24px', borderRadius: '18px', background: 'rgba(255,104,28,.07)', border: '1px solid rgba(255,138,71,.35)', display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <div className={h.small}>{t('calc.fee')}</div>
          <div className={`${h.dsp} ${h.num}`} style={{ fontSize: '56px', color: '#ffb23f' }}>
            {dollars(size * share, 2)}
          </div>
        </div>
        <div className={`${h.small} ${h.mono}`} style={{ textAlign: 'right' }}>
          {t('calc.of', { rate: f.percent(share, FEE_PERCENT), size: dollars(size) })}
        </div>
      </div>
    </>
  );
}
