'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { SignedCopyable } from '@/engine/copyable';
import { useFormat, useT } from '@/i18n/client';
import type { FollowRates } from '@/lib/follow/config';
import { readLeader } from '@/lib/follow/read';
import { windowOf, windowStart, WINDOW_DAYS, WINDOW_LEVERAGE, type LeaderRead } from '@/lib/follow/window';
import { Info } from '../Info';
import { shortAddress } from './Wallet';
import { FollowSignSlot } from './FollowSlots';
import s from './agents.module.css';
import w from './follow.module.css';

/**
 * The window of «Follow», read in five seconds: **who** is followed, **the budget**, **the loss limit** — and one
 * button. Under them one sentence of what will happen in the person's own numbers, and one line of what a month of fees
 * costs at the leader's pace (`lib/follow/window.ts`) — the number to know before signing. Everything else is one tap
 * away: how following works and what the fees are made of behind an «i», the leader's numbers and the settings (leverage,
 * days, markets — each with a default) behind «Details». The signature itself is trading code, through the door
 * (`FollowSignSlot`). Every word — `i18n/messages/en/follow.ts`; every number — the engine's.
 */
export function FollowWindow({ copyable, name, rates, onClose }: { copyable: SignedCopyable; name: string | null; rates: FollowRates; onClose: () => void }) {
  const t = useT('follow');
  const f = useFormat();
  const detailsId = useId();
  const [read, setRead] = useState<LeaderRead | null | 'reading'>('reading');
  const [now] = useState(() => Date.now());
  const start = windowStart(null);
  const [budget, setBudget] = useState(String(start.budgetUsd));
  const [loss, setLoss] = useState(String(start.maxLossUsd));
  const [leverage, setLeverage] = useState<number>(start.leverage);
  const [days, setDays] = useState<number>(start.days);
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    void readLeader(copyable.leader, copyable.agent, now, abort.signal).then((r) => {
      if (!abort.signal.aborted) setRead(r);
    });
    return () => abort.abort();
  }, [copyable.leader, copyable.agent, now]);
  useEffect(() => {
    /* An «i» open inside the window takes Escape first (`Info`): the window closes on the next. */
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const leader = read === 'reading' ? null : read;
  const offered = leader?.markets.slice(0, 10) ?? [];
  const markets = picked ?? offered.slice(0, 3);
  const view = useMemo(
    () => windowOf({ leader: copyable.leader, agent: copyable.agent, read: leader, budgetUsd: Number(budget) || 0, maxLossUsd: Number(loss) || 0, leverage, markets, days, rates, now }),
    [copyable.leader, copyable.agent, leader, budget, loss, leverage, markets, days, rates, now],
  );
  const address = shortAddress(copyable.leader);
  const who = name ?? address;
  const kind = copyable.agent > 0 ? t('runsAgent') : t('trader');
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: n >= 100 ? 0 : 2 });
  const share = (pct: number) => f.percent(pct / 100, { maximumFractionDigits: 2 });
  /* Why it cannot be signed, in words — a code the window does not name gets a plain sentence, never the code. */
  const problemWords = view.problem ? (['BUDGET', 'LOSS', 'NOTIONAL', 'STOP', 'MARKETS', 'LEVERAGE', 'MONEY', 'KEY'].includes(view.problem.code) ? t(`problem.${view.problem.code}` as 'problem.BUDGET') : t('problem.other')) : null;
  const fees = read === 'reading' ? t('reading') : read === null ? t('unread') : view.drag ? t('drag', { pct: share(view.drag.totalPct) }) : leader && leader.month.fills === 0 ? t('dragNone') : t('dragUnread');

  return (
    <div className={w.backdrop} role="presentation" onClick={onClose}>
      <section className={`${s.card} ${w.window}`} role="dialog" aria-modal="true" aria-label={t('windowTitle', { who })} onClick={(e) => e.stopPropagation()} data-testid="follow-window">
        <header className={w.head}>
          <div className={w.who}>
            <span className={w.eyebrow}>{t('eyebrow')}</span>
            <h2 className={`${s.h2} ${w.name}`} data-testid="follow-who">
              {who}
            </h2>
            <span className={w.sub}>{name ? `${address} · ${kind}` : kind}</span>
          </div>
          <button type="button" className={w.x} onClick={onClose} aria-label={t('close')}>
            ×
          </button>
        </header>

        <div className={w.fields}>
          <label className={w.field}>
            <span>{t('budget')}</span>
            <span className={w.money}>
              <i aria-hidden="true">$</i>
              <input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ''))} data-testid="follow-budget" />
            </span>
          </label>
          <label className={w.field}>
            <span>{t('maxLoss')}</span>
            <span className={w.money}>
              <i aria-hidden="true">$</i>
              <input inputMode="decimal" value={loss} onChange={(e) => setLoss(e.target.value.replace(/[^\d.]/g, ''))} data-testid="follow-loss" />
            </span>
          </label>
        </div>

        {/* What will happen, in the person's own numbers — and the truth beside it: a limit the exchange does not hold, losses copied too. */}
        <div className={w.sum} data-testid="follow-terms">
          <p>
            {t('sum', { budget: usd(view.params.budgetUsd), loss: usd(view.mandate.maxLossUsd) })}{' '}
            <Info label={t('about')} side="above" wide>
              <span className={w.lines}>
                <span>{t('stops')}</span>
                <span>{t('money')}</span>
                <span>{t('losses')}</span>
                <span>{t('holds', { notional: usd(view.mandate.maxNotionalUsd), day: f.date(view.mandate.validUntil, { day: 'numeric', month: 'long' }) })}</span>
                <span>{view.authorPct > 0 ? t('shareSome', { pct: share(view.authorPct) }) : t('shareNone')}</span>
              </span>
            </Info>
          </p>
          <p className={w.risk}>{t('sumRisk')}</p>
        </div>

        {/* The number to know before signing: a month of fees as a share of the budget; what it is made of — behind the «i». */}
        <div className={`${w.drag} ${view.drag ? '' : w.dragQuiet}`} data-testid="follow-drag">
          <strong>{fees}</strong>
          {view.drag ? (
            <Info label={t('dragAbout')} side="above" align="end" wide>
              <span className={w.lines}>
                <span>{t('dragNote', { exchange: usd(view.drag.exchangeUsd), rxn: usd(view.drag.rxnUsd) })}</span>
                <span>{t('rate', { pct: f.percent(view.rateBps / 10_000, { maximumFractionDigits: 3 }) })}</span>
              </span>
            </Info>
          ) : null}
        </div>

        {problemWords ? (
          <p className={w.problem} role="alert">
            {problemWords}
          </p>
        ) : null}
        <FollowSignSlot ready={!view.problem && markets.length > 0 && leader !== null} name={name} copyable={copyable} rates={rates} input={{ budgetUsd: Number(budget) || 0, maxLossUsd: Number(loss) || 0, leverage, markets, days }} />

        {/* One tap away: the leader's numbers and the settings — each already set to its default. */}
        <button type="button" className={w.more} aria-expanded={more} aria-controls={detailsId} onClick={() => setMore((v) => !v)} data-testid="follow-more">
          <span>{t('details')}</span>
          <span className={w.moreSum}>{`${leverage}× · ${t('daysN', { n: days })}${markets.length ? ` · ${markets.join(', ')}` : ''}`}</span>
          <span className={w.chev} aria-hidden="true" />
        </button>
        {more ? (
          <div id={detailsId} className={w.details} data-testid="follow-details">
            {leader ? (
              <dl className={w.facts}>
                <div>
                  <dt>{t('capital')}</dt>
                  <dd>{leader.capitalUsd === null ? '—' : usd(leader.capitalUsd)}</dd>
                </div>
                <div>
                  <dt>{t('trades')}</dt>
                  <dd>{f.number(leader.trades)}</dd>
                </div>
                <div>
                  <dt>{t('volume')}</dt>
                  <dd>{usd(leader.month.volumeUsd)}</dd>
                </div>
              </dl>
            ) : null}
            <div className={w.pick} role="group" aria-label={t('leverage')}>
              <span>{t('leverage')}</span>
              <div className={w.chips}>
                {WINDOW_LEVERAGE.map((x) => (
                  <button key={x} type="button" className={w.chip} aria-pressed={leverage === x} onClick={() => setLeverage(x)}>
                    {x}×
                  </button>
                ))}
              </div>
            </div>
            <div className={w.pick} role="group" aria-label={t('days')}>
              <span>{t('days')}</span>
              <div className={w.chips}>
                {WINDOW_DAYS.map((x) => (
                  <button key={x} type="button" className={w.chip} aria-pressed={days === x} onClick={() => setDays(x)}>
                    {t('daysN', { n: x })}
                  </button>
                ))}
              </div>
            </div>
            <div className={w.pick} role="group" aria-label={t('markets')}>
              <span>{t('markets')}</span>
              {leader && offered.length === 0 ? <p className={w.note}>{t('marketsNone')}</p> : null}
              <div className={w.chips}>
                {offered.map((coin) => (
                  <button key={coin} type="button" className={w.chip} aria-pressed={markets.includes(coin)} onClick={() => setPicked(markets.includes(coin) ? markets.filter((c) => c !== coin) : [...markets, coin])}>
                    {coin}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
