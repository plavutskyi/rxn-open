'use client';

import { useEffect, type ReactNode } from 'react';
import { useDeposit } from '@/lib/deposit/store';
import { HL } from '@/lib/network';
import { anyNetwork, START_STEPS, startMarks, startShown, startStepOf, type ShownStep } from '@/lib/trading/start-steps';
import { useTrading, type Access } from '@/lib/trading/store';
import { useTradeT } from './hooks';
import { HlReferralStep } from './HlReferral';
import { PartnerStep } from './PartnerJoin';
import s from './trading.module.css';
import k from './start-steps.module.css';

/** The accounts this page saw with no money: their steps stay on through the next one. Forgotten with the page. */
const sawEmpty = new Set<string>();

/**
 * The steps the ticket draws in its place now (`startShown`), or null: the money step while the account has none, and
 * turning trading on right after it for the account this page saw with none.
 */
export function useStartShown(access: Access): ShownStep | null {
  const owner = useTrading((st) => st.owner)?.toLowerCase() ?? null;
  const at = startStepOf(access);
  useEffect(() => {
    if (at === 'fund' && owner) sawEmpty.add(owner);
  }, [at, owner]);
  return startShown(at, owner !== null && sawEmpty.has(owner));
}

/** A step behind the person. */
const TICK = (
  <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

/**
 * The money step: one plain line — from any network where a way in takes it, and where the money goes — and its one
 * button, the deposit window this account's ways open (`useDeposit`). A build with no way in sends the person to
 * Hyperliquid's own page (its faucet on testnet).
 */
function Fund() {
  const t = useTradeT();
  const ways = useDeposit((st) => st.ways);
  return (
    <>
      <p className={k.line}>{t('panel.unfunded', { any: anyNetwork(ways) ? 'yes' : 'no' })}</p>
      {ways.length > 0 ? (
        <button type="button" className={s.act} onClick={() => useDeposit.getState().show()}>
          {t('panel.deposit')}
        </button>
      ) : (
        <a className={s.actLink} href={HL.network === 'testnet' ? `${HL.app}/drip` : HL.app} target="_blank" rel="noopener noreferrer">
          {HL.network === 'testnet' ? t('panel.testUsdc') : t('panel.depositOnHyperliquid')}
        </a>
      )}
    </>
  );
}

/**
 * The way to a first trade where the ticket would stand: connect, add money, turn trading on, trade — the steps
 * behind the person ticked, the one they are on with its words and its one button, the rest waiting with their numbers.
 * The money step says where money comes from and where it stays, and opens the deposit window; turning trading on holds
 * what the ticket asks for it (`children`). A partner link's ask, when this wallet has one, is a line under «Connect».
 */
export function StartSteps({ step, children }: { step: ShownStep; children?: ReactNode }) {
  const t = useTradeT();
  return (
    <ol className={k.steps} aria-label={t('panel.steps.label')} data-testid="start-steps" data-step={step}>
      {startMarks(step).map(([id, mark], i) => (
        <li key={id} className={k.step} data-mark={mark} aria-current={mark === 'now' ? 'step' : undefined}>
          <span className={k.dot} aria-hidden="true">
            {mark === 'done' ? TICK : i + 1}
          </span>
          <div className={k.body}>
            <p className={k.name}>
              <span className="sr-only">{t('panel.steps.step', { n: i + 1, total: START_STEPS.length })} · </span>
              {t(`panel.steps.${id}`)}
              {mark === 'done' && <span className="sr-only"> · {t('panel.steps.done')}</span>}
            </p>
            {id === 'connect' && <PartnerStep />}
            {id === 'enable' && <HlReferralStep />}
            {mark === 'now' && (id === 'fund' ? <Fund /> : children)}
          </div>
        </li>
      ))}
    </ol>
  );
}
