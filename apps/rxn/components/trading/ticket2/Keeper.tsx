'use client';

import { useTradeT } from '../hooks';
import { useAfterFillKeeper } from './after-fill';

/** What the new ticket's switches set once an order fills: started with the trading screen, draws nothing. */
export function AfterFillKeeper() {
  useAfterFillKeeper(useTradeT());
  return null;
}
