'use client';

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { MARKET_REFUSALS, marketDayRefusal, marketRefusal, refusalMeasure, type MarketRefusal } from '@/engine/allow';
import { backtest, FRAME_MS, type BacktestReport } from '@/engine/backtest';
import { DCA, DCA_VERSION, dcaBudget, dcaHours, dcaProblem, dcaRisk, dcaSimBot, type DcaParams } from '@/engine/bots/dca';
import { TREND, TREND_VERSION, trendProblem, trendSimBot, trendWarmup, type TrendParams } from '@/engine/bots/trend';
import { MIN_ORDER_USD, wirePrice } from '@/engine/market';
import { draftMandate, fundingAllowance, launchProblem, MANDATE, newRunId, paramsHash, trendRisk, type LaunchRisk, type MandateV2 } from '@/engine/mandate';
import { actionDays, bookDepthUsd, botRates, dcaDefaults, dcaHeld, hostProblem, launchStep, launchStepOpen, LAUNCH_STEPS, trendNotional, type LaunchStep } from '@/engine/pilot';
import { ALGO_PASSIVE_TENTHS } from '@/lib/trading/algo/fee';
import { ORDER_TENTHS } from '@/lib/trading/tools/tools';
import { openInterestUsd } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { GRID, NETWORK, PILOT, SHADOW } from '@/lib/network';
import { runStillOn } from '@/lib/pilot/runner';
import { signPilotMandate } from '@/lib/pilot/sign';
import { usePilot } from '@/lib/pilot/store';
import { useShadow } from '@/lib/pilot/shadow-store';
import { funding30, history } from '@/lib/practice/history';
import { HYPERLIQUID_BASE_MAKER_RATE } from '@/lib/practice/rules';
import { chartFeed } from '@/lib/chart/feed';
import { requestsLeft } from '@/lib/trading/algo/budget';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { launchCoin, useBotForm } from '../bots/form';
import { money } from '../grid/GridPanel';
import { typedNumber } from '../grid/form';
import g from '../grid/grid.module.css';
import s from '../account/page.module.css';
import p from './pilot.module.css';
import h from './shadow.module.css';

/**
 * The five steps that start a bot on the person's account: the bot → its parameters, with the market's
 * facts beside them → a test on the last 30 days of these very parameters («Simulation, not results») → the mandate in
 * words, checked by the engine against the account and every bot already running, and how long Hyperliquid's request
 * budget lasts → the signature in the person's wallet, then the start. Each step opens only when the one before is done
 * (`engine/pilot.ts`, `launchStep`); other parameters after the test — the test again. No presets: the parameters are
 * the person's own. The market is picked from those whose day passes the bots' list (`engine/allow.ts`): a market the list
 * would refuse at once is not offered, and a refusal says what the market lacks, in dollars. With shadow (`RXN_SHADOW`) the last step offers it first: the same bot and mandate on live prices, filled on paper — unsigned, nothing sent;
 * it needs the wallet's account, not the RXN key. Without `RXN_PILOT` the signature is not offered: real money waits for
 * the autopilot's own switch.
 */

type Bot = 'dca' | 'trend';
const DAY = 86_400_000;
/** Before a wallet: the limits drawn up for stand-ins, to be read — the run is signed for the person's own account and key. */
const STAND_IN_ACCOUNT = '0x0000000000000000000000000000000000000001';
const STAND_IN_AGENT = '0x0000000000000000000000000000000000000002';
/** What the bots' market list may answer — the engine's codes, and a market not read yet: each has its own words (`pilot.offList`). */
const OFF_LIST: ReadonlySet<string> = new Set([...MARKET_REFUSALS, 'UNREAD']);

function Field({ label, value, onChange, unit, testId }: { label: string; value: string; onChange: (v: string) => void; unit?: ReactNode; testId?: string }) {
  const id = useId();
  return (
    <div className={g.field}>
      <label htmlFor={id}>{label}</label>
      <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} />
      {unit && <span className={g.unit}>{unit}</span>}
    </div>
  );
}

function Seg<T extends string | number>({ label, items, value, onChange }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={g.line}>
      <span className={g.label}>{label}</span>
      <div className={g.seg} role="group" aria-label={label}>
        {items.map(([id, name]) => (
          <button key={String(id)} type="button" aria-pressed={value === id} className={g.segItem} onClick={() => onChange(id)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Launch() {
  const t = useT('pilot');
  const tb = useT('bots');
  const ts = useT('shadow');
  const f = useFormat();
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const accountValue = useTrading((st) => st.accounts?.['']?.accountValue ?? st.account?.accountValue ?? null);
  const markets = useTrading((st) => st.markets);
  const host = usePilot((st) => st.host);
  const runs = usePilot((st) => st.runs);
  const shadows = useShadow((st) => st.shadows);
  const shadowValue = useShadow((st) => st.accountValue);
  const wallet = useWallet((st) => st.wallet);
  const deskCoin = useMarket((st) => st.coin);
  const preset = useBotForm((st) => st.preset);
  const dcaForm = useBotForm((st) => st.dca);
  const trendForm = useBotForm((st) => st.trend);
  const form = useBotForm.getState();

  const [bot, setBot] = useState<Bot | null>(null);
  const [opened, setOpened] = useState<LaunchStep>('bot');
  const own = useMemo(() => (markets ?? []).filter((m) => !m.coin.includes(':')).map((m) => m.coin), [markets]);
  /* A bot handed over from a sentence opens on its own market at once: opened on another first, the forms would forget its stop line and loss limit as they do for any change of market (`launchCoin`). */
  const [coin, setCoin] = useState<string>(() => launchCoin(useBotForm.getState().preset, deskCoin));
  /* The picker offers the markets whose day passes the bots' list — the engine's word on each day already read, its book
     read once it is chosen. A day not read yet says nothing: the market stays. The one chosen stays, with the list's word. */
  const dayOf = useMarket((st) => st.ctx);
  const { listed, dayRead } = useMemo(() => {
    const read = own.filter((c) => dayOf[c]);
    const passes = new Set(read.filter((c) => marketDayRefusal({ coin: c, openInterestUsd: openInterestUsd(dayOf[c]!), dayVolumeUsd: dayOf[c]!.dayNtlVlm }) === null));
    return { listed: own.filter((c) => !dayOf[c] || passes.has(c)), dayRead: read.length > 0 ? passes.size : null };
  }, [own, dayOf]);
  const offered = listed.includes(coin) ? listed : [coin, ...listed];
  const market = markets?.find((m) => m.coin === coin) ?? null;
  const ctx = useMarket((st) => st.ctx[coin]);
  const price = ctx?.markPx ?? null;
  const [runId, setRunId] = useState(() => newRunId());
  const [fundingAvg, setFundingAvg] = useState<number | null>(null);
  const [tested, setTested] = useState<{ hash: string; report: BacktestReport; from: number } | null>(null);
  const [testing, setTesting] = useState<'idle' | 'reading' | 'failed'>('idle');
  const [read, setRead] = useState(false);
  const [signing, setSigning] = useState(false);
  const [shadowing, setShadowing] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  /* The run this page just started: «Started» is said while it goes, and leaves with it. */
  const [begun, setBegun] = useState<Readonly<{ runId: string; shadow: boolean }> | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [depth, setDepth] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void funding30(coin).then((rate) => live && setFundingAvg(rate));
    const release = chartFeed().holdBook(coin, 'full', (view) => setDepth(bookDepthUsd(view.book.bids, view.book.asks)));
    useBotForm.getState().on(coin);
    return () => {
      live = false;
      release();
    };
  }, [coin]);
  /* A bot made from a sentence (`components/sentence/Sentence.tsx`): its numbers stand in the forms already; the steps
     open at its parameters on its market — the test, the mandate and the signature are still the person's to walk. Where
     the bot may not run here (a tab), the first step says so, as for any bot. */
  useEffect(() => {
    if (!preset) return;
    useBotForm.getState().hand(null);
    setCoin(preset.coin);
    setTested(null);
    if (hostProblem(preset.bot, host, [preset.coin]) !== null) return setOpened('bot');
    setBot(preset.bot);
    setOpened('params');
  }, [preset, host]);
  useEffect(() => {
    const tools = useTrading.getState().tools();
    void tools?.rateLimit().then((limit) => setLeft(limit ? requestsLeft(limit) : null));
    /* The venue's list of markets for the picker, with or without a key — as the ticket reads it. */
    if (!useTrading.getState().markets) useTrading.getState().list();
  }, [owner, agent]);

  const venueTaker = profile?.takerRate ?? 0.00045;
  const venueMaker = profile?.makerRate ?? HYPERLIQUID_BASE_MAKER_RATE;
  const szDecimals = market?.szDecimals ?? 5;
  const fundingRate = fundingAvg ?? ctx?.funding ?? 0;
  /* RXN's rates from their one source: the algorithm's post-only and the taker's. */
  const fees = botRates({ venueMaker, venueTaker, makerTenths: ALGO_PASSIVE_TENTHS, takerTenths: ORDER_TENTHS });

  /* The parameters, the run's worst case and the mandate as the engine draws them up. */
  const built = useMemo(() => {
    if (!bot || !price) return null;
    if (bot === 'dca') {
      const fm = dcaForm;
      /* The cap and the stop line until the person sets their own (`engine/pilot.ts`). */
      const preset = dcaDefaults(price, szDecimals);
      const params: DcaParams = {
        coin,
        szDecimals,
        amountUsd: typedNumber(fm.amount) ?? 0,
        everyHours: fm.everyHours,
        buys: Math.round(typedNumber(fm.buys) ?? 0),
        dipSteps: 0,
        dipShare: 0.05,
        dipMultiplier: 1,
        priceCap: typedNumber(fm.cap) ?? preset.priceCap,
        stopLine: typedNumber(fm.stopLine) ?? preset.stopLine,
      };
      const problem = dcaProblem(params, price);
      const risk: LaunchRisk | null = problem ? null : dcaRisk(params, { entryRate: fees.maker, exitRate: fees.taker, fundingPerHour: fundingRate });
      const maxLoss = typedNumber(fm.maxLoss) ?? (risk ? Math.ceil(risk.usd) : 0);
      const holds = problem ? 0 : dcaHeld(params);
      return { kind: 'dca' as const, params, problem, risk, maxLoss, stopLine: params.stopLine, leverage: 1, days: dcaHours(params) / 24 + 1, perTrade: undefined, holds };
    }
    const fm = trendForm;
    const maxLoss = typedNumber(fm.maxLoss) ?? 0;
    const params: TrendParams = {
      coin,
      szDecimals,
      frame: fm.frame,
      mode: fm.mode,
      lookback: Math.round(typedNumber(fm.lookback) ?? 0),
      atrStop: typedNumber(fm.atrStop) ?? 0,
      trail: fm.trail,
      sides: fm.sides,
      riskPerTradeUsd: typedNumber(fm.perTrade) ?? 0,
      leverage: fm.leverage,
      maxNotionalUsd: trendNotional(maxLoss),
      takerRate: fees.taker,
    };
    const problem = trendProblem(params);
    const days = 7;
    const risk = problem ? null : trendRisk({ riskPerTradeUsd: params.riskPerTradeUsd, maxNotionalUsd: params.maxNotionalUsd, fundingUsd: fundingAllowance({ side: 'long', ratePerHour: Math.abs(fundingRate), hours: days * 24, notional: params.maxNotionalUsd }) });
    return { kind: 'trend' as const, params, problem, risk, maxLoss, stopLine: null, leverage: fm.leverage, days, perTrade: params.riskPerTradeUsd, holds: undefined };
  }, [bot, price, dcaForm, trendForm, coin, szDecimals, venueMaker, venueTaker, fundingRate]); // eslint-disable-line react-hooks/exhaustive-deps

  const hash = built && !built.problem ? paramsHash(built.params) : null;
  const facts = ctx && depth !== null ? { coin, openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm, depthUsd: depth } : null;
  const offList = facts ? marketRefusal(facts) : null;
  const usdShort = (n: number) => f.usd(n, { notation: 'compact', maximumFractionDigits: 1 });
  /* The list's refusal in its own words: what the market holds against what the list asks. */
  const offWords = (code: string) => {
    const measure = facts ? refusalMeasure(code as MarketRefusal, facts) : null;
    return t('offList', { code, coin, have: measure ? usdShort(measure.have) : '', need: measure ? usdShort(measure.need) : '' });
  };

  /* Before a wallet and a key the limits are drawn up for stand-in addresses — to be read, never signed. */
  const keyed = Boolean(owner && agent);
  const mandate: MandateV2 | null = useMemo(() => {
    if (!built || built.problem || !(built.maxLoss > 0)) return null;
    const now = Date.now();
    const days = Math.min(30, Math.max(1, Math.ceil(built.days)));
    return draftMandate({
      account: owner ?? STAND_IN_ACCOUNT,
      agent: agent?.address ?? STAND_IN_AGENT,
      network: NETWORK,
      chainId: 1,
      runId,
      strategy: { id: built.kind, version: built.kind === 'dca' ? DCA_VERSION : TREND_VERSION, paramsHash: paramsHash(built.params) },
      maxLossUsd: built.maxLoss,
      stopLine: built.stopLine,
      markets: [coin],
      now,
      keyValidUntil: agent?.validUntil ?? now + 30 * DAY,
      validUntil: now + days * DAY,
      ...(built.perTrade !== undefined ? { riskPerTradeUsd: Math.min(built.perTrade, built.maxLoss) } : {}),
      ...(built.holds !== undefined ? { maxNotionalUsd: Math.min(built.holds, trendNotional(built.maxLoss)) } : {}),
      maxLeverage: built.leverage,
    });
  }, [built, owner, agent, runId, coin]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = mandate && left !== null ? actionDays(left, mandate.ordersPerHour) : null;
  const active = runs.filter((r) => r.status !== 'stopped').map((r) => ({ mandate: r.mandate }));
  /* Where each bot runs here: in shadow from a tab too; real money only where live may run — the desktop app. */
  const liveHere = (id: Bot) => PILOT && hostProblem(id, host, [coin]) === null;
  /* The live limits only where live may run: a tab never shows real money's refusal on the mandate step. */
  const limit = mandate && keyed && bot !== null && liveHere(bot) ? launchProblem(mandate, { risk: built?.risk ?? null, runs: active, revoked: new Set(), accountValueUsd: accountValue ?? 0, now: Date.now(), actionDays: days }) : null;
  /* Shadow: the same engine's launch check against the account it stands beside and the shadows already running — no key, nothing signed. */
  const shadowRuns = shadows.filter((v) => v.run.status !== 'stopped').map((v) => ({ mandate: v.run.mandate }));
  const shadowLimit = SHADOW && mandate && owner ? launchProblem(mandate, { risk: built?.risk ?? null, runs: shadowRuns, revoked: new Set(), accountValueUsd: accountValue ?? shadowValue ?? 0, now: Date.now() }) : null;
  const liveOk = PILOT && keyed && !limit && bot !== null && liveHere(bot);
  const shadowOk = SHADOW && Boolean(owner) && !shadowLimit;
  const blocked = (PILOT && keyed ? limit : null) ?? shadowLimit ?? limit;

  const progress = { bot, paramsHash: hash && !offList ? hash : null, testedHash: tested?.hash ?? null, mandateProblem: !mandate ? 'NO_MANDATE' : liveOk || shadowOk ? null : (blocked?.code ?? (owner ? 'NO_KEY' : 'NO_WALLET')), mandateRead: read, signed: false };
  const at = launchStep(progress);
  const step = launchStepOpen(opened, progress) ? opened : at;
  useEffect(() => setRead(false), [hash]);

  const runTest = async () => {
    if (!built || built.problem || !hash || !price) return;
    setTesting('reading');
    try {
      const frame = built.kind === 'trend' ? built.params.frame : '1h';
      const h = await history(coin, 30, built.kind === 'trend' ? trendWarmup(built.params) : 0, frame);
      const first = h.bars.find((b) => b.t >= h.from) ?? h.bars[0]!;
      const simBot =
        built.kind === 'dca'
          ? dcaSimBot({ ...built.params, priceCap: Number(wirePrice((first.o * built.params.priceCap) / price, szDecimals)), stopLine: Number(wirePrice((first.o * built.params.stopLine) / price, szDecimals)) })
          : trendSimBot(built.params, Math.min(accountValue ?? 1000, built.params.maxNotionalUsd));
      const inside = { onBar: (c: Parameters<typeof simBot.onBar>[0]) => c.t >= h.from && simBot.onBar(c), onFill: simBot.onFill };
      setTested({ hash, report: backtest({ bars: h.bars, funding: h.funding, bot: inside, step: FRAME_MS[frame], from: h.from }), from: h.from });
      setTesting('idle');
      setOpened('mandate');
    } catch {
      setTesting('failed');
    }
  };

  const signAndStart = async () => {
    /* The signature asks the live checks of its own: the switch, the key, the launch — reaching this step through shadow opens none of them. */
    if (!mandate || !built || !owner || !wallet || at !== 'sign' || !liveOk) return;
    setSigning(true);
    setAnswer(null);
    setBegun(null);
    const { chainId: _, ...draft } = mandate;
    const signed = await signPilotMandate(wallet.provider, owner, draft);
    if (!signed.ok) {
      setSigning(false);
      return setAnswer(t('refused', { code: signed.reason }));
    }
    const started = await usePilot.getState().start({ bot: built.kind, coin, params: built.params, mandate: signed.signed, leverage: built.leverage, risk: built.risk });
    setSigning(false);
    if (!started.ok) return setAnswer(OFF_LIST.has(started.code) ? offWords(started.code) : t('refused', { code: started.code }));
    setBegun({ runId: started.runId, shadow: false });
    setRunId(newRunId());
    setTested(null);
    setOpened('bot');
    setBot(null);
  };

  /* Shadow: the very mandate drawn up above, unsigned, on a paper executor — nothing sent to Hyperliquid. */
  const startShadow = async () => {
    if (!mandate || !built || !owner || at !== 'sign' || !shadowOk) return;
    setShadowing(true);
    setAnswer(null);
    setBegun(null);
    const started = await useShadow.getState().start({ bot: built.kind, coin, params: built.params, mandate, leverage: built.leverage, risk: built.risk });
    setShadowing(false);
    if (!started.ok) return setAnswer(ts('refused', { code: started.code }));
    setBegun({ runId: started.runId, shadow: true });
    setRunId(newRunId());
    setTested(null);
    setOpened('bot');
    setBot(null);
  };

  const r = tested?.report;
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short' });
  const go = (to: LaunchStep) => launchStepOpen(to, progress) && setOpened(to);
  const begunOn = begun !== null && runStillOn(begun.shadow ? shadows.map((v) => v.run) : runs, begun.runId);

  return (
    <div data-testid="pilot-launch">
      <ol className={p.steps}>
        {LAUNCH_STEPS.map((id, i) => (
          <li key={id} aria-current={id === step ? 'step' : undefined} className={LAUNCH_STEPS.indexOf(at) > i ? p.done : undefined}>
            <button type="button" className={g.segItem} style={{ all: 'unset', cursor: launchStepOpen(id, progress) ? 'pointer' : 'default' }} disabled={!launchStepOpen(id, progress)} onClick={() => go(id)}>
              {i + 1}. {t('step', { step: id })}
            </button>
          </li>
        ))}
      </ol>

      {step === 'bot' && (
        <div className={p.bots} data-testid="pilot-bots">
          {(['dca', 'trend'] as const).map((id) => {
            const away = !liveHere(id) && !(SHADOW && hostProblem(id, host, [coin], 'paper') === null);
            return (
              <button
                key={id}
                type="button"
                className={p.bot}
                aria-pressed={bot === id}
                disabled={away}
                onClick={() => {
                  setBot(id);
                  setOpened('params');
                }}
              >
                <b>{tb(id)}</b>
                <span>{t(id === 'dca' ? 'dcaAbout' : 'trendAbout')}</span>
                {away && <em>{t('hostDesktop')}</em>}
              </button>
            );
          })}
        </div>
      )}

      {step === 'params' && built && (
        <div className={p.form} data-testid="pilot-params">
          <div className={g.line}>
            <label className={g.label} htmlFor="pilot-market">
              {t('market')}
            </label>
            <select id="pilot-market" className={p.select} value={coin} onChange={(e) => setCoin(e.target.value)}>
              {offered.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {dayRead !== null && (
            <p className={p.quiet} data-testid="pilot-markets-note">
              {t('marketsListed', { n: dayRead })}
            </p>
          )}
          {offList && (
            <p className={g.why} data-testid="pilot-off-list">
              {offWords(offList)}
            </p>
          )}
          {built.kind === 'dca' ? (
            <>
              <Field label={tb('amount')} value={dcaForm.amount} onChange={(v) => form.setDca({ amount: v })} unit="USDC" testId="pilot-dca-amount" />
              <Seg<number> label={tb('every')} items={DCA.everyHours.map((h) => [h, tb('everyValue', { hours: String(h) })] as const)} value={dcaForm.everyHours} onChange={(everyHours) => form.setDca({ everyHours })} />
              <div className={g.pair}>
                <Field label={tb('buys')} value={dcaForm.buys} onChange={(v) => form.setDca({ buys: v })} />
                <Field label={tb('priceCap')} value={dcaForm.cap || String(built.params.priceCap)} onChange={(v) => form.setDca({ cap: v })} />
              </div>
              <Field label={tb('stopLine')} value={dcaForm.stopLine || String(built.stopLine)} onChange={(v) => form.setDca({ stopLine: v })} testId="pilot-dca-stop" />
              <Field label={tb('maxLoss')} value={dcaForm.maxLoss || (built.risk ? String(Math.ceil(built.risk.usd)) : '')} onChange={(v) => form.setDca({ maxLoss: v })} unit="USDC" testId="pilot-max-loss" />
            </>
          ) : (
            <>
              <Seg<'breakout' | 'cross'> label={tb('signal')} items={[['breakout', tb('breakout')], ['cross', tb('cross')]]} value={trendForm.mode} onChange={(mode) => form.setTrend({ mode })} />
              <Seg<'15m' | '1h' | '4h'> label={tb('frame')} items={TREND.frames.map((fr) => [fr, fr] as const)} value={trendForm.frame} onChange={(frame) => form.setTrend({ frame })} />
              <div className={g.pair}>
                <Field label={tb('lookback')} value={trendForm.lookback} onChange={(v) => form.setTrend({ lookback: v })} />
                <Field label={tb('atrStop')} value={trendForm.atrStop} onChange={(v) => form.setTrend({ atrStop: v })} />
              </div>
              <Field label={tb('perTrade')} value={trendForm.perTrade} onChange={(v) => form.setTrend({ perTrade: v })} unit="USDC" />
              <Field label={tb('maxLoss')} value={trendForm.maxLoss} onChange={(v) => form.setTrend({ maxLoss: v })} unit="USDC" testId="pilot-max-loss" />
              <Seg<number> label={tb('leverage')} items={[1, 2, 3].map((l) => [l, `${l}×`] as const)} value={trendForm.leverage} onChange={(leverage) => form.setTrend({ leverage })} />
            </>
          )}
          {built.risk && (
            <dl className={g.rows}>
              <div>
                <dt>{tb('worst')}</dt>
                <dd>{money(-built.risk.usd)}</dd>
              </div>
              <div>
                <dt>{tb('fees')}</dt>
                <dd>{`${((built.kind === 'dca' ? fees.maker : fees.taker) * 100).toFixed(3)}%`}</dd>
              </div>
            </dl>
          )}
          {built.problem && <p className={g.why}>{tb(`problems.${built.problem}` as 'problems.AMOUNT', { min: `$${MIN_ORDER_USD}` })}</p>}
          <p className={p.quiet}>{tb('rxnEarns')}</p>
          <div className={p.nav}>
            <button type="button" className={s.ghost} onClick={() => setOpened('bot')}>
              {t('back')}
            </button>
            <button type="button" className={s.go} disabled={!progress.paramsHash} onClick={() => setOpened('test')} data-testid="pilot-next">
              {t('next')}
            </button>
          </div>
        </div>
      )}

      {step === 'test' && built && (
        <div className={p.form} data-testid="pilot-test">
          {tested && tested.hash !== hash && <p className={g.why}>{t('testAgain')}</p>}
          <button type="button" className={s.go} disabled={testing === 'reading'} onClick={() => void runTest()} data-testid="pilot-run-test">
            {testing === 'reading' ? tb('testing') : t('testRun')}
          </button>
          {testing === 'failed' && <p className={g.why}>{tb('testFailed')}</p>}
        </div>
      )}

      {step === 'mandate' && mandate && (
        <div className={p.form} data-testid="pilot-mandate">
          {r && tested && (
            <dl className={g.rows} data-testid="pilot-test-result">
              <div>
                <dt>{tb('testHead', { from: day(tested.from), to: day(r.to) })}</dt>
                <dd />
              </div>
              <div className={g.total}>
                <dt>{tb('testNet')}</dt>
                <dd>{money(r.net, true)}</dd>
              </div>
              <div className={g.bad}>
                <dt>{tb('testDrawdown')}</dt>
                <dd>{money(-r.maxDrawdown, true)}</dd>
              </div>
              <div>
                <dt>{tb('testFunding')}</dt>
                <dd>{money(r.funding, true)}</dd>
              </div>
            </dl>
          )}
          {/* The limits the person signs, as rows to be read at a glance — never a paragraph; what explains them waits behind «How it works». */}
          <dl className={g.rows} data-testid="pilot-mandate-words">
            <div>
              <dt>{t('limitsHead')}</dt>
              <dd />
            </div>
            <div className={g.total}>
              <dt>{tb('maxLoss')}</dt>
              <dd>{money(mandate.maxLossUsd)}</dd>
            </div>
            <div>
              <dt>{t('limitDay')}</dt>
              <dd>{money(mandate.dailyLossUsd)}</dd>
            </div>
            <div>
              <dt>{tb('held')}</dt>
              <dd>
                {money(mandate.maxNotionalUsd)} · {mandate.maxLeverage}× · {coin}
              </dd>
            </div>
            <div>
              <dt>{t('limitUntil')}</dt>
              <dd>{day(mandate.validUntil)}</dd>
            </div>
          </dl>
          <div className={p.caution}>
            <p>{t('limitGap')}</p>
            <p>{t('safety')}</p>
          </div>
          <details className={p.more} data-testid="pilot-more">
            <summary>{t('more')}</summary>
            <p className={p.quiet}>{tb('testNote')}</p>
            {days !== null && <p className={p.quiet}>{t('actionDays', { days: Math.floor(days) })}</p>}
            <p className={p.quiet}>{t('closedPage')}</p>
          </details>
          {blocked && <p className={g.why}>{tb('limits', { code: blocked.code })}</p>}
          {!owner ? <p className={g.why}>{t('noWallet')}</p> : PILOT && !keyed && !shadowOk ? <p className={g.why}>{t('refused', { code: 'KEY' })}</p> : null}
          <label className={p.check}>
            <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} data-testid="pilot-read" />
            {t('read')}
          </label>
          <div className={p.nav}>
            <button type="button" className={s.ghost} onClick={() => setOpened('params')}>
              {t('back')}
            </button>
            <button type="button" className={s.go} disabled={at !== 'sign'} onClick={() => setOpened('sign')}>
              {t('next')}
            </button>
          </div>
        </div>
      )}

      {step === 'sign' && (
        <div className={p.form} data-testid="pilot-sign">
          {mandate && <p className={p.words}>{t('mandateWords', { loss: money(mandate.maxLossUsd), held: money(mandate.maxNotionalUsd), leverage: mandate.maxLeverage, coin, until: day(mandate.validUntil) })}</p>}
          {SHADOW && (
            <div className={h.choice} data-testid="shadow-choice">
              <p className={p.quiet}>{ts('choose')}</p>
              <button type="button" className={s.go} disabled={shadowing || !shadowOk || at !== 'sign'} onClick={() => void startShadow()} data-testid="shadow-start">
                {shadowing ? ts('starting') : ts('start')}
              </button>
              <p className={p.quiet}>{ts('startNote')}</p>
            </div>
          )}
          <p className={p.quiet}>{tb('rxnEarns')}</p>
          {PILOT ? (
            <button type="button" className={SHADOW ? s.ghost : s.go} disabled={signing || !wallet || !liveOk || at !== 'sign'} onClick={() => void signAndStart()} data-testid="pilot-sign-start">
              {signing ? t('signing') : t('sign')}
            </button>
          ) : (
            <p className={p.quiet} data-testid="shadow-live-closed">
              {ts('liveClosed')}
            </p>
          )}
          {/* Real money from a tab: not here — the desktop app's; shadow above runs here. */}
          {PILOT && bot && !liveHere(bot) && (
            <p className={p.quiet} data-testid="pilot-live-desktop">
              {t('liveDesktop')}
            </p>
          )}
        </div>
      )}
      {begunOn ? (
        <p className={p.said} role="status" data-testid="pilot-started">
          {begun.shadow ? ts('started') : t('started')}
        </p>
      ) : (
        answer && (
          <p className={p.said} role="status">
            {answer}
          </p>
        )
      )}
    </div>
  );
}
