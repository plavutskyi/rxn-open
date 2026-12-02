'use client';

import { useT } from '@/i18n/client';
import type { Signal } from '@/engine/screen';
import { useFigures } from '../quotes/parts';

/** A signal as one line, in the person's language: what the screener lists and what the alerts say it fired. */
export function useSignalLine(): (sig: Pick<Signal, 'kind' | 'value' | 'minutes' | 'side'>) => string {
  const t = useT('quotes');
  const fig = useFigures();
  return (sig) => {
    switch (sig.kind) {
      case 'volume':
        return t('screener.signal.volume', { x: fig.number(sig.value, { maximumFractionDigits: 1, minimumFractionDigits: 1 }), m: sig.minutes ?? 0 });
      case 'move':
        return t('screener.signal.move', { pct: fig.pct(sig.value), m: sig.minutes ?? 0 });
      case 'funding':
        return t(sig.value > 0 ? 'screener.signal.fundingLongs' : 'screener.signal.fundingShorts', { pct: fig.pct(sig.value * 100, 0) });
      case 'listing':
        return t('screener.signal.listing', { ago: fig.ago(sig.value) });
      case 'trade':
        return t(sig.side === 'sell' ? 'screener.signal.sold' : 'screener.signal.bought', { usd: fig.usd(sig.value) });
    }
  };
}
