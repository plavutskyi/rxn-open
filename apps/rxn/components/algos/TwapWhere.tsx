'use client';

import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { useFormat, useT } from '@/i18n/client';
import { BAND_STEPS, PART_STEPS, useAlgoWhere, type AlgoWhere } from '@/lib/algos/choice';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { Field, Seg } from '../trading/ticket/fields';
import s from '../trading/trading.module.css';
import a from './algos.module.css';

/** RXN's rate on an order that takes, written as the page writes a percent: the same as a market order by hand. */
export function useTakerRate(growth: boolean): string {
  const f = useFormat();
  return f.percent(ryntraTenthsFor('market', 'Ioc', growth) / 100_000, { maximumFractionDigits: 3 });
}

/** «Runs on: RXN · Exchange» — one row in the ticket's own choice style. */
export function WhereRow({ value, onChange, testId }: { value: AlgoWhere; onChange: (v: AlgoWhere) => void; testId: string }) {
  const t = useT('algos');
  return (
    <div className={s.choice}>
      <span>{t('own.runsOn')}</span>
      <Seg<AlgoWhere>
        label={t('own.runsOn')}
        testId={testId}
        items={[
          ['rxn', t('own.rxn')],
          ['exchange', t('own.exchange')],
        ]}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

/**
 * With RXN: the parts, the honest line and — behind «Limits» — the price limit from the middle and the loss it stops at;
 * a start the ticket refused, in its words. `usd` — the TWAP's dollars, for the size of a part.
 */
export function TwapParts({ usd, growth = false }: { usd: number | null; growth?: boolean }) {
  const t = useT('algos');
  const f = useFormat();
  const choice = useAlgoWhere();
  const rate = useTakerRate(growth);
  const part = usd !== null && usd > 0 ? f.usd(usd / choice.parts, { maximumFractionDigits: 2 }) : '—';
  return (
    <>
      <div className={s.choice}>
        <span>{t('own.parts')}</span>
        <Seg<number> label={t('own.parts')} testId="own-twap-parts" items={PART_STEPS.map((n) => [n, String(n)] as const)} value={choice.parts} onChange={(parts) => choice.set({ parts })} />
      </div>
      <p className={a.tab} data-testid="own-twap-line">
        {t('own.twapLine', { n: choice.parts, usd: part, rate })}
      </p>
      <details className={a.limits}>
        <summary>{t('own.limits')}</summary>
        <div className={s.choice}>
          <span>{t('own.band')}</span>
          <Seg<number> label={t('own.band')} testId="own-twap-band" items={BAND_STEPS.map((n) => [n, t('bps', { n: String(n) })] as const)} value={choice.bandBps} onChange={(bandBps) => choice.set({ bandBps })} />
        </div>
        <Field label={t('own.loss')} value={choice.lossUsd} onChange={(lossUsd) => choice.set({ lossUsd })} unit="USDC" placeholder={t('own.none')} testId="own-twap-loss" />
      </details>
      {choice.problem?.kind === 'twap' && (
        <p className={a.why} data-testid="own-twap-why">
          {t(`own.problems.${choice.problem.code}`)}
        </p>
      )}
      <p className={a.tab} data-testid="own-tab-open">
        {t('own.tabOpen')}
      </p>
    </>
  );
}

/**
 * Said before a start with real money: the account's approved ceiling for RXN's fee is under its rate (2 bps), so RXN's
 * orders go without its builder — the engine leaves it off rather than have them refused. Nothing while it is not read.
 */
export function BuilderLine() {
  const t = useT('algos');
  const unapproved = useTrading((st) => {
    const standing = builderStanding(st.config, st.profile);
    return standing !== null && !builderRides(standing);
  });
  if (!unapproved) return null;
  return (
    <p className={a.why} data-testid="own-no-builder">
      {t('own.noBuilder')}
    </p>
  );
}

/** The TWAP's choice under its duration: who runs it, and with RXN its parts and limits. */
export function TwapWhere({ usd, growth = false }: { usd: number | null; growth?: boolean }) {
  const where = useAlgoWhere((st) => st.twap);
  const set = useAlgoWhere((st) => st.set);
  return (
    <div className={a.where} data-testid="own-twap-where">
      <WhereRow value={where} onChange={(twap) => set({ twap, problem: null })} testId="own-twap-runs-on" />
      {where === 'rxn' && <TwapParts usd={usd} growth={growth} />}
      {where === 'rxn' && <BuilderLine />}
    </div>
  );
}
