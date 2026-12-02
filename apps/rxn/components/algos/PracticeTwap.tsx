'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { useAlgoWhere } from '@/lib/algos/choice';
import { registerPracticeAlgos } from '@/lib/algos/practice';
import { startPracticeTwap } from '@/lib/algos/start-practice';
import { useOwnAlgos } from '@/lib/algos/store';
import { useTicket } from '@/lib/ticket';
import { Field, Seg } from '../trading/ticket/fields';
import s from '../trading/trading.module.css';
import { OwnRuns } from './OwnRuns';
import { TwapParts, WhereRow } from './TwapWhere';
import a from './algos.module.css';

const MINUTES = [5, 15, 30, 60] as const;
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * Demo's TWAP with the choice of who runs it: RXN — this tab cuts it into parts on the paper account, each paying RXN's
 * rate as a live part does, with its progress as it goes — or Exchange, the paper TWAP as Hyperliquid's own (`exchange`,
 * Demo's own form, unchanged).
 */
export function PracticeTwap({ coin, szDecimals, exchange }: { coin: string; szDecimals: number; exchange: ReactNode }) {
  const t = useT('algos');
  const where = useAlgoWhere((st) => st.twap);
  const set = useAlgoWhere((st) => st.set);
  const side = useTicket((st) => st.side);
  const running = useOwnAlgos((st) => st.runs.some((r) => r.coin === coin && r.place === 'practice' && r.state === 'running'));
  const [usd, setUsd] = useState('');
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>(5);
  const [going, setGoing] = useState(false);
  useEffect(() => registerPracticeAlgos(), []);
  const amount = Number(usd) > 0 ? Number(usd) : null;
  const start = async () => {
    if (!amount || going) return;
    setGoing(true);
    await startPracticeTwap({ coin, side, usd: amount, minutes, szDecimals });
    setGoing(false);
  };
  return (
    <div className={a.where} data-testid="own-practice-twap">
      <WhereRow value={where} onChange={(twap) => set({ twap, problem: null })} testId="own-twap-runs-on" />
      {where === 'exchange' ? (
        exchange
      ) : (
        <>
          <OwnRuns coin={coin} place="practice" trailWord="" />
          {!running && (
            <>
              <Field label={t('paper.size')} value={usd} onChange={setUsd} unit="USDC" testId="own-practice-usd" />
              <div className={s.choice}>
                <span>{t('paper.over')}</span>
                <Seg<(typeof MINUTES)[number]> label={t('paper.over')} items={MINUTES.map((m) => [m, t('minutes', { n: String(m) })] as const)} value={minutes} onChange={setMinutes} testId="own-practice-minutes" />
              </div>
              <TwapParts usd={amount} />
              <button type="button" className={`${s.act} ${side === 'long' ? s.actLong : s.actShort}`} disabled={!amount || going} onClick={() => void start()} data-testid="own-practice-start">
                {t('paper.start', { kind: 'twap', side, coin: coinName(coin) })}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
