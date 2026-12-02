'use client';

import { useSpotPair } from '@/lib/spot/store';
import { MarketSwitch } from './SpotTicket';

/** «Perp · Spot» over the perp's ticket, for a market whose spot the terminal pairs; nothing for one with none. */
export default function SpotSwitch({ coin }: { coin: string }) {
  const pair = useSpotPair(coin);
  return pair ? <MarketSwitch pair={pair} /> : null;
}
