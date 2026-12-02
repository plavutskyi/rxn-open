'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { useAlgoWhere } from '@/lib/algos/choice';
import { registerLiveAlgos } from '@/lib/algos/live';
import { startLiveTrail } from '@/lib/algos/start';
import type { TrailingRequest } from '@/lib/trading/tools/types';
import { useTrading } from '@/lib/trading/store';
import { coinWord } from '@/lib/trading/words';
import { useTradeT } from '../trading/hooks';
import s from '../trading/trading.module.css';
import { OwnRuns } from './OwnRuns';
import { BuilderLine, useTakerRate, WhereRow } from './TwapWhere';
import a from './algos.module.css';

/**
 * The live ticket's part of RXN's own TWAP and trailing stop (Hyperliquid's door registered on the first look, so a
 * reload finds its runs): the runs on this market, and for a trailing stop the choice, its line and its button.
 */

/** This tab's runs on the market: progress, and Stop. */
export function LiveRuns({ coin }: { coin: string }) {
  const t = useTradeT();
  useEffect(() => registerLiveAlgos(), []);
  return <OwnRuns coin={coin} place="live" trailWord={t('ticket2.kind.trailing')} />;
}

/** «Runs on: RXN · Exchange» above the trailing stop's form. */
export function TrailWhere() {
  const where = useAlgoWhere((st) => st.trailing);
  const set = useAlgoWhere((st) => st.set);
  return <WhereRow value={where} onChange={(trailing) => set({ trailing })} testId="own-trail-runs-on" />;
}

/** In place of the exchange's line under the trailing stop: RXN's rate on its fill, and that it runs while the tab is open. */
export function TrailHonest({ growth = false }: { growth?: boolean }) {
  const t = useT('algos');
  const rate = useTakerRate(growth);
  return (
    <span className={a.tab} data-testid="own-trail-line">
      {t('own.rxn')} {rate} · {t('own.tabOpen')}
    </span>
  );
}

/** The trailing stop's button with RXN: starts the run on the position held; a refusal is said under it. */
export function TrailSend({ coin, trail, side, szDecimals, maxLeverage }: { coin: string; trail: TrailingRequest | null; side: 'long' | 'short' | null; szDecimals: number; maxLeverage: number }) {
  const t = useTradeT();
  const w = useT('algos');
  const busy = useTrading((st) => st.busy);
  const [why, setWhy] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const go = async () => {
    if (!trail || going) return;
    setGoing(true);
    const problem = await startLiveTrail(trail, { coin, szDecimals, maxLeverage }).catch(() => 'NO_PRICE' as const);
    setGoing(false);
    setWhy(problem ? w(`own.problems.${problem}` as Parameters<typeof w>[0]) : null);
  };
  return (
    <>
      <BuilderLine />
      {why && (
        <p className={a.why} data-testid="own-trail-why">
          {why}
        </p>
      )}
      <button type="button" className={`${s.act} ${side === 'short' ? s.actLong : s.actShort}`} disabled={busy !== null || going || !side || !trail} onClick={() => void go()} data-testid="own-trail-send">
        {side ? t('ticket.button.trail', { coin: coinWord(coin), side }) : t('ticket.button.noPosition')}
      </button>
    </>
  );
}
