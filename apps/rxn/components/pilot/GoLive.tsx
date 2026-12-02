'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { dcaRisk, type DcaParams } from '@/engine/bots/dca';
import type { TrendParams } from '@/engine/bots/trend';
import { fundingAllowance, launchProblem, newRunId, trendRisk, type LaunchRisk } from '@/engine/mandate';
import { botRates, hostProblem } from '@/engine/pilot';
import { goLiveDraft, sameTerms } from '@/engine/shadow';
import { HYPERLIQUID_BASE_TAKER_RATE } from '@/engine/market';
import { PILOT } from '@/lib/network';
import { signPilotMandate } from '@/lib/pilot/sign';
import { usePilot } from '@/lib/pilot/store';
import { useShadow, type ShadowView } from '@/lib/pilot/shadow-store';
import { useMarket } from '@/lib/market/store';
import { funding30 } from '@/lib/practice/history';
import { HYPERLIQUID_BASE_MAKER_RATE } from '@/lib/practice/rules';
import { ALGO_PASSIVE_TENTHS } from '@/lib/trading/algo/fee';
import { ORDER_TENTHS } from '@/lib/trading/tools/tools';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { money } from '../grid/GridPanel';
import g from '../grid/grid.module.css';
import s from '../account/page.module.css';
import p from './pilot.module.css';
import h from './shadow.module.css';

const DAY = 86_400_000;

/**
 * «Go live»: a shadow that ran its days without a breach goes live with the same mandate — the engine draws it
 * up again from the shadow's (`goLiveDraft`: every term kept, a new run, its span from today, the RXN key that will sign)
 * and checks it against the account and the live runs as any launch (`launchProblem`). Nothing here signs: the person's
 * wallet does, and the live start then runs every check of its own (`usePilot.start`), behind `RXN_PILOT` — shadow never
 * opens it. A mandate signed that is not the shadow's starts nothing. The shadow's gate is read again from the shadows'
 * own store right before the signature and right after it (`useShadow.gate`): what the panel opened on may be stale —
 * the page just opened, the shadow's stream broke, a breach came while the wallet asked — and a shadow not ready now
 * starts nothing. Where real money does not run — a browser tab (shadow runs there, live only in the desktop app) —
 * nothing is signable: the wallet is never asked for a mandate the live start would refuse (`HOST`).
 */
export function GoLive({ shadow, onClose }: { shadow: ShadowView; onClose: () => void }) {
  const t = useT('shadow');
  const tp = useT('pilot');
  const tb = useT('bots');
  const f = useFormat();
  const run = shadow.run;
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const accountValue = useTrading((st) => st.accounts?.['']?.accountValue ?? st.account?.accountValue ?? null);
  const live = usePilot((st) => st.runs);
  const host = usePilot((st) => st.host);
  const wallet = useWallet((st) => st.wallet);
  const ctx = useMarket((st) => st.ctx[run.coin]);
  const [runId] = useState(() => newRunId());
  const [now] = useState(() => Date.now());
  const [fundingAvg, setFundingAvg] = useState<number | null>(null);
  const [read, setRead] = useState(false);
  const [signing, setSigning] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void funding30(run.coin).then((rate) => on && setFundingAvg(rate));
    return () => {
      on = false;
    };
  }, [run.coin]);

  const keyed = Boolean(owner && agent);
  /* The shadow's mandate drawn up again for money: for the key that will sign, from today — before a key, for its words alone. */
  const mandate = useMemo(() => goLiveDraft(run.mandate, { runId, agent: agent?.address ?? run.mandate.agent, keyValidUntil: agent?.validUntil ?? now + 30 * DAY, chainId: 1, now }), [run.mandate, agent, runId, now]);
  /* Its worst case now, as the five steps count it: the bot's own entries, every fee, the funding of its horizon. */
  const risk: LaunchRisk | null = useMemo(() => {
    const fees = botRates({ venueMaker: profile?.makerRate ?? HYPERLIQUID_BASE_MAKER_RATE, venueTaker: profile?.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE, makerTenths: ALGO_PASSIVE_TENTHS, takerTenths: ORDER_TENTHS });
    const rate = fundingAvg ?? ctx?.funding ?? 0;
    if (run.bot === 'dca') return dcaRisk(run.params as DcaParams, { entryRate: fees.maker, exitRate: fees.taker, fundingPerHour: rate });
    const params = run.params as TrendParams;
    return trendRisk({ riskPerTradeUsd: params.riskPerTradeUsd, maxNotionalUsd: params.maxNotionalUsd, fundingUsd: fundingAllowance({ side: 'long', ratePerHour: Math.abs(rate), hours: 7 * 24, notional: params.maxNotionalUsd }) });
  }, [run.bot, run.params, profile, fundingAvg, ctx?.funding]);
  const runs = live.filter((r) => r.status !== 'stopped').map((r) => ({ mandate: r.mandate }));
  /* Real money only where live may run: from a tab, nothing to sign — and no live limit to read. */
  const liveHere = hostProblem(run.bot, host, [run.coin]) === null;
  const limit = keyed && liveHere ? launchProblem(mandate, { risk, runs, revoked: new Set(), accountValueUsd: accountValue ?? 0, now }) : null;
  const ready = PILOT && keyed && liveHere && !limit && shadow.gate.ready;
  const net = run.realised + shadow.paper.unrealised;
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short' });

  /* The shadow's gate now, not as the panel opened on it. */
  const readyNow = () => useShadow.getState().gate(run.runId)?.ready === true;
  const go = async () => {
    if (!ready || !owner || !wallet || !read) return;
    setAnswer(null);
    if (!readyNow()) return setAnswer(t('notReady'));
    setSigning(true);
    const { chainId: _, ...draft } = mandate;
    const signed = await signPilotMandate(wallet.provider, owner, draft);
    if (!signed.ok) {
      setSigning(false);
      return setAnswer(tp('refused', { code: signed.reason }));
    }
    if (!readyNow()) {
      setSigning(false);
      return setAnswer(t('notReady'));
    }
    /* What the wallet signed must be the shadow's own mandate: anything else starts nothing. */
    const fields = sameTerms(shadow.run.mandate, signed.signed);
    if (fields.length > 0) {
      setSigning(false);
      return setAnswer(t('different', { fields: fields.join(', ') }));
    }
    const started = await usePilot.getState().start({ bot: run.bot, coin: run.coin, params: run.params, mandate: signed.signed, leverage: run.leverage, risk });
    setSigning(false);
    if (!started.ok) return setAnswer(tp('refused', { code: started.code }));
    setAnswer(tp('started'));
  };

  return (
    <section className={`${s.card} ${h.panel}`} aria-labelledby="shadow-go-live" data-testid="shadow-go-live-panel">
      <h2 id="shadow-go-live">{t('goLiveTitle')}</h2>
      <p className={p.quiet}>{t('goLiveNote')}</p>
      <span className={h.badge}>{t('badge')}</span>
      {/* The days its result covers: from its start to its end, or to now — however long it ran past its gate. */}
      <p className={p.quiet}>{t('goLiveResult', { net: money(net, true), days: f.number(Math.max(0, (run.endedAt ?? now) - run.startedAt) / DAY, { maximumFractionDigits: 1 }) })}</p>
      <p className={p.words} data-testid="shadow-go-live-words">
        {tp('mandateWords', { loss: money(mandate.maxLossUsd), held: money(mandate.maxNotionalUsd), leverage: mandate.maxLeverage, coin: run.coin, until: day(mandate.validUntil) })}
      </p>
      <p className={p.quiet}>{tp('dayLoss', { loss: money(mandate.dailyLossUsd) })}</p>
      {/* Without the autopilot's own switch nothing here is signable: no checkbox, no signature — only why. */}
      {!PILOT ? (
        <p className={g.why} data-testid="shadow-go-live-closed">
          {t('goLiveClosed')}
        </p>
      ) : (
        <>
          <p className={p.quiet}>{tp('closedPage')}</p>
          <p className={g.why}>{tp('safety')}</p>
          {!liveHere ? (
            <p className={g.why} data-testid="shadow-go-live-desktop">
              {tp('liveDesktop')}
            </p>
          ) : !keyed ? (
            <p className={g.why}>{t('goLiveKey')}</p>
          ) : limit ? (
            <p className={g.why}>{tb('limits', { code: limit.code })}</p>
          ) : null}
          <label className={p.check}>
            <input type="checkbox" checked={read} disabled={!ready} onChange={(e) => setRead(e.target.checked)} />
            {tp('read')}
          </label>
        </>
      )}
      <div className={p.nav}>
        <button type="button" className={s.ghost} onClick={onClose}>
          {t('cancel')}
        </button>
        {PILOT && (
          <button type="button" className={s.go} disabled={!ready || !read || signing || !wallet} onClick={() => void go()} data-testid="shadow-go-live-sign">
            {signing ? tp('signing') : tp('sign')}
          </button>
        )}
      </div>
      {answer && (
        <p className={p.said} role="status">
          {answer}
        </p>
      )}
    </section>
  );
}
