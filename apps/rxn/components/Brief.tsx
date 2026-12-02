'use client';

import { useEffect, useState } from 'react';
import { formatCountdown, nextFundingAt } from '@/lib/market/hyperliquid';

/** The time to the next funding payment, ticking: Hyperliquid pays on the hour. */
export function NextFunding() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{formatCountdown(nextFundingAt(now) - now)}</>;
}
