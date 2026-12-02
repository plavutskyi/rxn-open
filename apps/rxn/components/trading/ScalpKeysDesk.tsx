'use client';

import { ScalpKeys, useBookAge } from '@ryntra/core/chart/scalp';
import { useTrading } from '@/lib/trading/store';
import { useChartLang } from '../chart/lang';
import { useDeskChart } from '../scalp/desk';
import { ScalpDesk } from '../scalp/ScalpDesk';
import scalp from '../scalp/scalp.module.css';
import { useTradeT } from './hooks';

/**
 * The scalper's desk with its keys (`ScalpKeys` of `@ryntra/core/chart/scalp`), on a build that trades. A key drafts
 * through the Scalp chart's own trading layer — the same checks as a click on the chart, the same Review (unless
 * one-click is on), the same trade tools underneath (`TradingChart` → `lib/trading/store`): Shift B / Shift S an order at
 * the market of the ticket's size, refused while the desk's book is older than a second; Shift C closes the position at
 * the market; Shift X cancels each of the market's orders, never refused. The keys act while the desk has the focus.
 *
 * One-click stays the ticket's: Shift A only says where it is, and Esc twice turns it off — a key never turns it on.
 *
 * With the desk's trading ladders (`RXN_DOM`) the ladders' hand stands once for the desk, outside every ladder's window
 * (`ScalpDomDoor`, mounted by the desk's host in `../scalp/DomDesk.tsx`): its clicks go the chart's way, reviewed unless
 * one-click is on.
 */
export default function ScalpKeysDesk() {
  const t = useTradeT();
  /* The keys' own words in the page's language (`../chart/lang.ts`); they show on a key, long after the page's words are in. */
  const lang = useChartLang() ?? 'en';
  const age = useBookAge();
  const chart = useDeskChart((st) => st.chart);
  const onArm = (on: boolean) => {
    if (on) useTrading.getState().tell(t('hotkeys.scalpOneClick'));
    else useTrading.getState().setArmed(false);
  };
  return (
    <ScalpKeys className={scalp.keys} chart={chart} book={age} onArm={onArm} lang={lang}>
      <ScalpDesk ageOut={age} />
    </ScalpKeys>
  );
}
