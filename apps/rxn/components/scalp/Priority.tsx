'use client';

import { useEffect } from 'react';
import { PRIORITY_MAX_BPS, PRIORITY_MIN_HYPE, PRIORITY_MS_PER_BP, PRIORITY_STEPS_BPS, priorityOfBps, prioritySoonerMs } from '@/engine/priority';
import { useFormat, useT } from '@/i18n/client';
import { usePractice } from '@/lib/practice/store';
import { priorityBlock, priorityVerdict, usePriority } from '@/lib/speed/priority';
import { Info } from '../Info';
import s from './scalp.module.css';

/** The order value the fee is shown on while the ticket has no size: a round thousand dollars. */
const PER_USD = 1_000;

/**
 * The desk's switch for order priority (`RXN_PRIORITY`): Hyperliquid moves an immediate order ahead for a fee —
 * about 45 ms sooner a basis point, up to 8 — paid in HYPE from the account's staking balance that is not delegated, and
 * burned. The person picks a rate (off by default, and again after a reload), and the line beside it says the whole fee on
 * the ticket's order before any order goes: dollars, HYPE, and the time it buys (`engine/priority.ts` counts all three).
 *
 * Where a priority would buy nothing or could not be paid the switch is off and says why in one sentence: in Demo, where
 * nothing leaves the page; before a wallet is connected or its stake and mode are read; on an account not in Standard
 * mode, where Hyperliquid gives no priority in its mempool; short of the 10 HYPE delegated and 10 not delegated RXN asks
 * for while Hyperliquid's «delegatable» is not seen to count only one of them; after Hyperliquid refused the last order's
 * priority — that order went again at once without it — until the balance is read again. A balance whose HYPE not
 * delegated this order's fee would take below 10 is said the same way, before the order: it then goes without priority.
 * While the whole account is not seen quiet — a TWAP running on it, a transfer in the last minute, actions from another
 * tab, a bot or an app, the account not read yet, or Hyperliquid's clock not seen lately, against which alone a
 * transfer's time is weighed — the rates stay to choose, and the line says in one sentence that
 * orders go without priority now and why (`engine/priority-hold.ts`). An order from the book or the chart may be of
 * another size than the ticket's: the fee of the order Hyperliquid took is said beside the line, as it went — or that it
 * went without priority, because another action was on its way. What rides on
 * which order is the trading code's (`lib/trading/priority-feed.ts`), read from the same store and the same verdict this
 * line shows.
 */
export function Priority() {
  const t = useT('scalp');
  const f = useFormat();
  const practice = usePractice((st) => st.on);
  const bps = usePriority((st) => st.bps);
  const owner = usePriority((st) => st.owner);
  const undelegated = usePriority((st) => st.undelegated);
  const delegated = usePriority((st) => st.delegated);
  const mode = usePriority((st) => st.mode);
  const last = usePriority((st) => st.last);
  const readAt = usePriority((st) => st.readAt);
  const spent = usePriority((st) => st.spent);
  const declined = usePriority((st) => st.declined);
  const reads = usePriority((st) => st.reads);
  const hypePx = usePriority((st) => st.hypePx);
  const ticketUsd = usePriority((st) => st.ticketUsd);
  const choose = usePriority((st) => st.choose);
  /* A priority rides only while this switch is on screen. */
  useEffect(() => usePriority.getState().show(), []);

  const usd = (value: number) => f.usd(value, { minimumFractionDigits: 2, maximumFractionDigits: value > 0 && value < 0.1 ? 4 : 2 });
  const hype = (value: number) => f.number(value, { maximumSignificantDigits: 3 });
  const read = { undelegated, delegated, mode, hypePx, readAt, spent, reads };
  /* Why the switch cannot be used at all: the engine's own verdict, in its own order (`priorityBlock`). */
  const blocked = priorityBlock({ owner, ...read, declined }, practice);
  const chosen = blocked ? 0 : bps;
  const verdict = priorityVerdict({ bps: chosen, ...read }, ticketUsd);
  /* The fee of a rate as the line and a rate's hover say it: on the ticket's order, or on a thousand dollars while it has no size. */
  const priceOf = (rate: number): string => {
    const at = priorityVerdict({ bps: rate, ...read }, ticketUsd ?? PER_USD);
    const cost = ticketUsd === null ? t('priority.costPer', { usd: usd(at.usd), per: f.usd(PER_USD, { maximumFractionDigits: 0 }) }) : at.hype === null ? usd(at.usd) : t('priority.cost', { usd: usd(at.usd), hype: hype(at.hype) });
    return `${cost} · ${t('priority.sooner', { ms: f.number(prioritySoonerMs(priorityOfBps(rate))) })}`;
  };

  return (
    <div className={s.priority} data-testid="desk-priority" data-state={blocked ?? (chosen > 0 ? (verdict.ok || verdict.why === 'NO_SIZE' ? 'on' : verdict.why === 'HELD' ? 'held' : 'short') : 'off')}>
      <span className={s.speedLabel}>{t('priority.label')}</span>
      <span className={s.priorityRates} role="radiogroup" aria-label={t('priority.choose')}>
        <button type="button" role="radio" aria-checked={chosen === 0} className={s.priorityRate} disabled={blocked !== null} onClick={() => choose(0)} data-testid="desk-priority-off">
          {t('priority.off')}
        </button>
        {PRIORITY_STEPS_BPS.map((rate) => (
          <button key={rate} type="button" role="radio" aria-checked={chosen === rate} aria-label={t('priority.rate', { n: f.number(rate) })} title={blocked ? undefined : priceOf(rate)} className={s.priorityRate} disabled={blocked !== null} onClick={() => choose(rate)} data-testid={`desk-priority-${rate}`} translate="no">
            {f.number(rate)}
          </button>
        ))}
      </span>
      <span className={s.speedQuiet}>{t('priority.unit')}</span>
      {blocked ? (
        <span className={blocked === 'refused' || blocked === 'mode' || blocked === 'stake' ? s.priorityWarn : s.priorityWhy} data-testid="desk-priority-why">
          {blocked === 'stake'
            ? t('priority.stake', { min: f.number(PRIORITY_MIN_HYPE), delegated: hype(delegated ?? 0), undelegated: hype(undelegated ?? 0) })
            : blocked === 'refused'
              ? t('priority.refused', { min: f.number(PRIORITY_MIN_HYPE) })
              : t(`priority.${blocked}`)}
        </span>
      ) : chosen === 0 ? null : !verdict.ok && verdict.why === 'HELD' ? (
        /* The whole account not seen quiet: the rate stays chosen, and orders go without it until it is. */
        <span className={verdict.hold === 'UNREAD' || verdict.hold === 'CLOCK' ? s.priorityWhy : s.priorityWarn} data-testid="desk-priority-why" data-hold={verdict.hold}>
          {t(`priority.held.${verdict.hold}`)}
        </span>
      ) : !verdict.ok && verdict.why === 'SHORT' && verdict.hype !== null ? (
        <span className={s.priorityWarn} data-testid="desk-priority-why">
          {/* What is not delegated, to the last unit that matters: «10» for 10.000001 would read as enough. */}
          {t('priority.short', { need: hype(verdict.hype), have: f.number(undelegated ?? 0, { maximumSignificantDigits: 8 }), min: f.number(PRIORITY_MIN_HYPE) })}
        </span>
      ) : (
        <span className={s.priorityCost} data-testid="desk-priority-cost">
          {priceOf(chosen)}
        </span>
      )}
      {/* The order that went last: without priority after all, because another action was on its way — or, where its fee is
          not the one the line says, one from the book or the chart, of its own size. */}
      {last && !blocked && last.dropped === 'ACTION' ? (
        <span className={s.priorityWhy} data-testid="desk-priority-last">
          {t('priority.lastAction')}
        </span>
      ) : last && !blocked && !last.dropped && (ticketUsd === null || Math.abs(last.usd - priorityVerdict({ bps: last.bps, ...read }, ticketUsd).usd) > 0.005) ? (
        <span className={s.priorityCost} data-testid="desk-priority-last">
          {t('priority.last', { usd: usd(last.usd), hype: hype(last.hype) })}
        </span>
      ) : null}
      <span className={s.speedInfo}>
        <Info label={t('priority.about')} side="under" align="end" wide>
          <span className={s.speedNote}>{t('priority.aboutText', { ms: f.number(PRIORITY_MS_PER_BP), max: f.number(PRIORITY_MAX_BPS) })}</span>
          <span className={s.speedNote}>{t('priority.aboutNeeds', { min: f.number(PRIORITY_MIN_HYPE) })}</span>
          <span className={s.speedNote}>{t('priority.aboutQuiet')}</span>
          <span className={s.speedNote}>{t('priority.aboutWhich')}</span>
          {!practice && undelegated !== null ? <span className={s.speedNote}>{t('priority.aboutHave', { have: hype(undelegated) })}</span> : null}
        </Info>
      </span>
    </div>
  );
}
