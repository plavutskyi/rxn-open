'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { figure } from '@/lib/bar/display';
import { backtest, FRAME_MS, type BacktestReport, type BotFrame } from '@/engine/backtest';
import { DCA, DCA_VERSION, dcaBudget, dcaHours, dcaProblem, dcaRisk, dcaSimBot, type DcaParams } from '@/engine/bots/dca';
import { TREND, TREND_VERSION, trendProblem, trendSimBot, trendWarmup, type TrendParams } from '@/engine/bots/trend';
import { MIN_ORDER_USD, wirePrice } from '@/engine/market';
import { draftMandate, fundingAllowance, launchProblem, MANDATE, newRunId, paramsHash, trendRisk, type LaunchRisk, type MandateProblem, type MandateV2 } from '@/engine/mandate';
import type { PracticeDca, PracticeTrend } from '@/lib/practice/bot-store';
import { journalWhole } from '@/lib/practice/bot-store';
import { history } from '@/lib/practice/history';
import { Info } from '../Info';
import { money } from '../grid/GridPanel';
import { typedNumber } from '../grid/form';
import { typedShare } from './typed';
import { useBotForm } from './form';
import g from '../grid/grid.module.css';
import s from './bots.module.css';

/**
 * The practice bots' panels: DCA and Trend — the person's own parameters, the limits a live run would sign
 * (mandate v2, counted by the engine), what it may put in, hold and lose before the button, a test on the last 30 days of
 * Hyperliquid («Simulation, not results»), and once it runs its result said whole, its journal and «Stop». What it
 * starts on and how is the caller's: the panel itself trades nothing.
 */

/** Practice has no wallet: the limits are drawn up for stand-in addresses and never signed. */
const PRACTICE_ACCOUNT = '0x0000000000000000000000000000000000000001';
const PRACTICE_AGENT = '0x0000000000000000000000000000000000000002';
const DAY = 86_400_000;

export type Rates = Readonly<{ maker: number; taker: number; venueMaker: number; venueTaker: number; rxnMaker: number; rxnTaker: number }>;

type Common = Readonly<{
  coin: string;
  name: string;
  szDecimals: number;
  price: number | null;
  rates: Rates;
  /** The 30-day average hourly funding (null while read or when it could not be — this hour's rate stands in). */
  funding30: number | null;
  fundingNow: number | null;
  equity: number;
  /** The mandates of the bots running now: a market each, and their losses together. */
  runs: readonly Readonly<{ mandate: MandateV2 }>[];
  bot: PracticeDca | PracticeTrend | null;
  /** What the bot holds now and its result whole (`botTotals`), while there is a bot. */
  totals: Readonly<{ coins: number; entry: number | null; unrealised: number; net: number; used: number }> | null;
  blocked: string | null;
  px: (value: number | null) => string;
  onStart: (start: BotStart) => BotStartAnswer;
  onStop: () => void;
  onDismiss: () => void;
}>;

export type BotStart = Readonly<{ kind: 'dca'; params: DcaParams; mandate: MandateV2; risk: LaunchRisk | null }> | Readonly<{ kind: 'trend'; params: TrendParams; mandate: MandateV2; risk: LaunchRisk | null }>;
export type BotStartAnswer = string | MandateProblem | null;

const percent = (share: number) => `${(share * 100).toFixed(share < 0.001 ? 3 : 3).replace(/0+$/, '').replace(/\.$/, '')}%`;
const coins = (value: number, szDecimals: number) => figure(String(Number(Math.abs(value).toFixed(szDecimals))));

export function Field({ label, value, onChange, unit, placeholder, testId }: { label: string; value: string; onChange: (v: string) => void; unit?: ReactNode; placeholder?: string; testId?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={g.field} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id}>{label}</label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} />
      {unit && <span className={g.unit}>{unit}</span>}
    </div>
  );
}

export function Seg<T extends string | number | boolean>({ label, items, value, onChange }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  /* A choice wraps inside the panel: the words of a language («1 тиждень», «1 semaine») never push it past the edge. */
  return (
    <div className={`${g.seg} ${s.seg}`} role="group" aria-label={label}>
      {items.map(([id, name]) => (
        <button key={String(id)} type="button" aria-pressed={value === id} className={g.segItem} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function Rows({ rows, testId }: { rows: readonly (readonly [string, ReactNode, string?])[]; testId?: string }) {
  return (
    <dl className={g.rows} data-testid={testId}>
      {rows.map(([k, v, tone]) => (
        <div key={k} className={tone === 'bad' ? g.bad : tone === 'good' ? g.good : tone === 'total' ? g.total : undefined}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * What a panel says before its start: one line in sight — the bot in plain words, at most a sentence — and the
 * rest one press deeper, behind Details: the limits a live run would sign, RXN's fee, what Demo does and does not. Said
 * whole, never dropped: only out of the way of the one action.
 */
export function Notes({ line, children, testId }: { line: ReactNode; children: ReactNode; testId?: string }) {
  const t = useT('bots');
  return (
    <div className={s.notes} data-testid={testId}>
      <p className={g.note} data-testid="bot-line">
        {line}
      </p>
      <details className={`${g.details} ${s.notesMore}`} data-testid="bot-notes">
        <summary>{t('notesMore')}</summary>
        {children}
      </details>
    </div>
  );
}

/** The limits a live run would sign, for practice: stand-in addresses, a new run id, the bot's parameters by their hash. */
function practiceMandate(input: Readonly<{ bot: 'dca' | 'trend'; params: object; coin: string; maxLossUsd: number; stopLine: number | null; riskPerTradeUsd?: number; maxNotionalUsd?: number; maxLeverage: number; days: number; runId: string }>): MandateV2 | null {
  if (!(input.maxLossUsd > 0)) return null;
  const now = Date.now();
  const days = Math.min(30, Math.max(1, Math.ceil(input.days)));
  return draftMandate({
    account: PRACTICE_ACCOUNT,
    agent: PRACTICE_AGENT,
    network: 'testnet',
    chainId: 1,
    runId: input.runId,
    strategy: { id: input.bot, version: input.bot === 'dca' ? DCA_VERSION : TREND_VERSION, paramsHash: paramsHash(input.params) },
    maxLossUsd: input.maxLossUsd,
    stopLine: input.stopLine,
    markets: [input.coin],
    now,
    keyValidUntil: now + days * DAY,
    validUntil: now + days * DAY,
    ...(input.riskPerTradeUsd !== undefined ? { riskPerTradeUsd: Math.min(input.riskPerTradeUsd, input.maxLossUsd) } : {}),
    ...(input.maxNotionalUsd !== undefined ? { maxNotionalUsd: Math.min(input.maxNotionalUsd, input.maxLossUsd * MANDATE.notionalPerLoss) } : {}),
    maxLeverage: input.maxLeverage,
  });
}

/** A DCA's limits for Demo (the new DCA's screen): the same the panel draws up, what it may hold its ceiling. */
export function practiceDcaMandate(input: Readonly<{ params: DcaParams; coin: string; maxLossUsd: number; holds: number; days: number; runId: string }>): MandateV2 | null {
  return practiceMandate({ bot: 'dca', params: input.params, coin: input.coin, maxLossUsd: input.maxLossUsd, stopLine: input.params.stopLine, maxNotionalUsd: input.holds, maxLeverage: 1, days: input.days, runId: input.runId });
}

/** A run's id: new for the panel's market, and new again after each start — never two runs under one id. */
export function useRunId(coin: string, bot: Readonly<{ runId: string }> | null): string {
  const [run, setRun] = useState(() => newRunId());
  useEffect(() => setRun(newRunId()), [coin, bot?.runId]);
  return run;
}

function MandateLine({ mandate, name }: { mandate: MandateV2; name: string }) {
  const t = useT('bots');
  const f = useFormat();
  return (
    <div className={s.mandate} data-testid="bot-mandate">
      <div className={g.lead}>
        <b>{t('mandate')}</b>
        <Info label={t('mandate')} side="above" align="end" wide>
          {t('mandateNote')}
        </Info>
      </div>
      <p className={g.note}>{t('mandateWords', { loss: money(mandate.maxLossUsd), held: money(mandate.maxNotionalUsd), leverage: String(mandate.maxLeverage), coin: name, until: f.date(mandate.validUntil, { day: 'numeric', month: 'short' }) })}</p>
      <p className={g.note}>{t('dayLoss', { loss: money(mandate.dailyLossUsd) })}</p>
      {/* One trade's risk is the engine's check of a trend's entries; a DCA's buys are counted to its stop line in the loss limit. */}
      {mandate.strategy.id === 'trend' && <p className={g.note}>{t('perTradeLine', { perTrade: money(mandate.riskPerTradeUsd) })}</p>}
    </div>
  );
}

/** The test on the last 30 days: the same bot on Hyperliquid's hourly candles and funding, every fee and slippage paid. */
function HistoryTest({ coin, makeBot, warm, frame = '1h', maxLoss, anchored = false }: { anchored?: boolean; coin: string; makeBot: (firstPrice: number) => Parameters<typeof backtest>[0]['bot'] | null; warm: number; frame?: BotFrame; maxLoss: number }) {
  const t = useT('bots');
  const f = useFormat();
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'reading' } | { kind: 'failed' } | { kind: 'done'; report: BacktestReport; from: number }>({ kind: 'idle' });
  useEffect(() => setState({ kind: 'idle' }), [coin, frame]);
  const run = async () => {
    setState({ kind: 'reading' });
    try {
      const h = await history(coin, 30, warm, frame);
      const first = h.bars.find((b) => b.t >= h.from) ?? h.bars[0]!;
      const bot = makeBot(first.o);
      if (!bot) return setState({ kind: 'failed' });
      const inside = { onBar: (ctx: Parameters<typeof bot.onBar>[0]) => ctx.t >= h.from && bot.onBar(ctx), onFill: bot.onFill };
      setState({ kind: 'done', report: backtest({ bars: h.bars, funding: h.funding, bot: inside, step: FRAME_MS[frame], from: h.from }), from: h.from });
    } catch {
      setState({ kind: 'failed' });
    }
  };
  if (state.kind !== 'done')
    return (
      <div className={s.test}>
        <button type="button" className={g.ghost} disabled={state.kind === 'reading'} onClick={() => void run()} data-testid="bot-test">
          {state.kind === 'reading' ? t('testing') : t('test')}
        </button>
        {state.kind === 'failed' && <p className={g.why}>{t('testFailed')}</p>}
      </div>
    );
  const r = state.report;
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short' });
  /* A live run stops at its loss limit: when the test would have reached it, and the result then. */
  const stopped = maxLoss > 0 ? (r.equity.find(([, v]) => v <= -maxLoss) ?? null) : null;
  return (
    <div className={s.test} data-testid="bot-test-result">
      <p className={s.sim}>{t('testHead', { from: day(state.from), to: day(r.to) })}</p>
      <Rows
        rows={[
          [t('testNet'), money(r.net, true), 'total'],
          [t('testMarket'), figure(`${r.marketMove >= 0 ? '+' : '−'}${Math.abs(r.marketMove * 100).toFixed(1)}%`)],
          [t('testFees'), t('testFeesValue', { venue: money(-r.fees.hyperliquid, true), rxn: money(-r.fees.rxn, true) })],
          [t('testFunding'), money(r.funding, true)],
          [t('testSlippage'), money(-r.slippage, true)],
          [t('testDrawdown'), money(-r.maxDrawdown, true), 'bad'],
          [t('testTrades'), `${r.fills} · ${r.roundTrips}`],
        ]}
      />
      {stopped && <p className={g.why}>{t('testLimit', { date: day(stopped[0]), loss: money(stopped[1], true) })}</p>}
      {anchored && <p className={g.note}>{t('testAnchor')}</p>}
      <p className={g.note}>{t('testNote')}</p>
    </div>
  );
}

function StartButton({ kind, problem, onClick }: { kind: 'dca' | 'trend'; problem: ReactNode | null; onClick: () => void }) {
  const t = useT('bots');
  return (
    <>
      {problem && (
        <p className={g.why} data-testid="bot-why">
          {problem}
        </p>
      )}
      <button type="button" className={`${g.act} ${g.actLong}`} disabled={problem !== null} onClick={onClick} data-testid="bot-start">
        {t('start', { bot: kind })}
      </button>
    </>
  );
}

function useLimitWords() {
  const t = useT('bots');
  return (p: MandateProblem | string | null): string | null => {
    if (p === null) return null;
    if (typeof p === 'string') return t(`problems.${p}` as 'problems.AMOUNT', { min: `$${MIN_ORDER_USD}` });
    return t('limits', { code: p.code });
  };
}

export function DcaPanel(props: Common) {
  const { coin, name, szDecimals, price, rates, px } = props;
  const t = useT('bots');
  const form = useBotForm((st) => st.dca);
  const set = useBotForm.getState().setDca;
  const runId = useRunId(coin, props.bot);
  const words = useLimitWords();
  const [refused, setRefused] = useState<BotStartAnswer>(null);
  useEffect(() => useBotForm.getState().on(coin), [coin]);
  useEffect(() => setRefused(null), [form, coin]);
  if (props.bot) return <BotRun {...props} bot={props.bot} />;

  const round = (v: number) => Number(wirePrice(v, szDecimals));
  const cap = typedNumber(form.cap) ?? (price ? round(price * 1.1) : 0);
  const stopLine = typedNumber(form.stopLine) ?? (price ? round(price * 0.85) : 0);
  const params: DcaParams = {
    coin,
    szDecimals,
    amountUsd: typedNumber(form.amount) ?? 0,
    everyHours: form.everyHours,
    buys: Math.round(typedNumber(form.buys) ?? 0),
    dipSteps: form.dips ? form.dipSteps : 0,
    dipShare: (typedShare(form.dipShare) ?? 0) / 100,
    dipMultiplier: typedShare(form.dipMultiplier) ?? 1,
    priceCap: cap,
    stopLine,
  };
  const own = dcaProblem(params, price);
  const basis = props.funding30 !== null ? 'avg' : 'now';
  const fundingRate = props.funding30 ?? props.fundingNow ?? 0;
  const risk = own ? null : dcaRisk(params, { entryRate: rates.maker, exitRate: rates.taker, fundingPerHour: fundingRate });
  const days = dcaHours(params) / 24;
  const maxLoss = typedNumber(form.maxLoss) ?? (risk ? Math.ceil(risk.usd) : 0);
  /* What a DCA may hold is what it may put in — each buy raised to the lot at most, the $10 minimum — not 20 × its loss. */
  const holds = own ? 0 : Math.ceil(dcaBudget(params) * 1.02 + MIN_ORDER_USD);
  const mandate = own ? null : practiceMandate({ bot: 'dca', params, coin, maxLossUsd: maxLoss, stopLine, maxNotionalUsd: holds, maxLeverage: 1, days: days + 1, runId });
  const limit = mandate ? launchProblem(mandate, { risk, runs: props.runs, revoked: new Set(), accountValueUsd: props.equity, now: Date.now() }) : null;
  const problem = words(props.blocked ?? own ?? limit ?? refused);
  const budget = own ? null : dcaBudget(params);
  /* A DCA builds its position evenly: on average it holds half of what it puts in over the horizon. */
  const fundingUsd = budget === null ? 0 : -fundingRate * dcaHours(params) * (budget / 2);

  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (!own && risk && budget !== null) {
    rows.push(
      [t('plan'), t('planValue', { buys: String(params.buys), amount: money(params.amountUsd), every: t('everyValue', { hours: String(params.everyHours) }), days: Math.round(days) })],
      [t('budget'), money(budget)],
      [t('worst'), t('worstValue', { loss: money(-risk.usd), price: px(stopLine) }), 'bad'],
      [t('fundingEst'), t('fundingEstValue', { funding: money(fundingUsd, true), days: Math.round(days), basis })],
      [t('fees'), t('feesMaker', { rate: percent(rates.maker), venue: percent(rates.venueMaker), rxn: percent(rates.rxnMaker) })],
    );
  }
  const start = () => {
    if (problem || !mandate) return;
    setRefused(props.onStart({ kind: 'dca', params, mandate, risk }));
  };

  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="dca-panel">
      <div className={g.lead}>
        <span>{t('dcaLead')}</span>
        <Info label={t('dcaAbout')} side="above" align="end" wide>
          {t('dcaAboutText')}
        </Info>
      </div>
      <Field label={t('amount')} value={form.amount} onChange={(v) => set({ amount: v })} unit="USDC" placeholder="20" testId="dca-amount" />
      <div className={g.line}>
        <span className={g.label}>{t('every')}</span>
        <Seg<number> label={t('every')} items={DCA.everyHours.map((h) => [h, t('everyValue', { hours: String(h) })] as const)} value={form.everyHours} onChange={(everyHours) => set({ everyHours })} />
      </div>
      <div className={g.pair}>
        <Field label={t('buys')} value={form.buys} onChange={(v) => set({ buys: v })} placeholder="30" testId="dca-buys" />
        <Field label={t('priceCap')} value={form.cap} onChange={(v) => set({ cap: v })} placeholder={price ? px(round(price * 1.1)) : ''} testId="dca-cap" />
      </div>
      <Field label={t('stopLine')} value={form.stopLine} onChange={(v) => set({ stopLine: v })} placeholder={price ? px(round(price * 0.85)) : ''} testId="dca-stop" />
      <details className={g.stops} open={form.dips} onToggle={(e) => set({ dips: (e.target as HTMLDetailsElement).open })}>
        <summary>{t('dips')}</summary>
        <div className={g.line}>
          <span className={g.label}>{t('dipSteps')}</span>
          <Seg<number> label={t('dipSteps')} items={[1, 2, 3, 4, 5].map((n) => [n, String(n)] as const)} value={form.dipSteps} onChange={(dipSteps) => set({ dipSteps })} />
        </div>
        <div className={g.pair}>
          <Field label={t('dipShare')} value={form.dipShare} onChange={(v) => set({ dipShare: v })} unit="%" placeholder="5" />
          <Field label={t('dipMultiplier')} value={form.dipMultiplier} onChange={(v) => set({ dipMultiplier: v })} placeholder="1" />
        </div>
      </details>
      <Field label={t('maxLoss')} value={form.maxLoss} onChange={(v) => set({ maxLoss: v })} unit="USDC" placeholder={risk ? String(Math.ceil(risk.usd)) : ''} testId="dca-max-loss" />
      {rows.length > 0 && <Rows rows={rows} testId="dca-preview" />}
      <Notes line={t('notesLine', { loss: mandate ? money(mandate.maxLossUsd) : 'none' })} testId="dca-notes">
        {mandate && <MandateLine mandate={mandate} name={name} />}
        <p className={g.note}>{t('rxnEarns')}</p>
        <p className={g.note}>{t('practiceNote')}</p>
      </Notes>
      <StartButton kind="dca" problem={problem} onClick={start} />
      {!own && price && (
        <HistoryTest
          coin={coin}
          warm={0}
          anchored
          maxLoss={maxLoss}
          /* The cap and the stop line at the same distance from the price 30 days ago as from the price now. */
          makeBot={(first) => dcaSimBot({ ...params, priceCap: Number(wirePrice((first * params.priceCap) / price, szDecimals)), stopLine: Number(wirePrice((first * params.stopLine) / price, szDecimals)) })}
        />
      )}
    </div>
  );
}

export function TrendPanel(props: Common) {
  const { coin, name, szDecimals, rates } = props;
  const t = useT('bots');
  const form = useBotForm((st) => st.trend);
  const set = useBotForm.getState().setTrend;
  const runId = useRunId(coin, props.bot);
  const words = useLimitWords();
  const [refused, setRefused] = useState<BotStartAnswer>(null);
  useEffect(() => useBotForm.getState().on(coin), [coin]);
  useEffect(() => setRefused(null), [form, coin]);
  if (props.bot) return <BotRun {...props} bot={props.bot} />;

  const maxLoss = typedNumber(form.maxLoss) ?? 0;
  const params: TrendParams = {
    coin,
    szDecimals,
    frame: form.frame,
    mode: form.mode,
    lookback: Math.round(typedNumber(form.lookback) ?? 0),
    atrStop: typedShare(form.atrStop) ?? 0,
    trail: form.trail,
    sides: form.sides,
    riskPerTradeUsd: typedNumber(form.perTrade) ?? 0,
    leverage: form.leverage,
    maxNotionalUsd: maxLoss * MANDATE.notionalPerLoss,
    takerRate: rates.taker,
  };
  const own = trendProblem(params);
  const days = 7;
  const fundingRate = Math.abs(props.funding30 ?? props.fundingNow ?? 0);
  const risk = own ? null : trendRisk({ riskPerTradeUsd: params.riskPerTradeUsd, maxNotionalUsd: params.maxNotionalUsd, fundingUsd: fundingAllowance({ side: 'long', ratePerHour: fundingRate, hours: days * 24, notional: params.maxNotionalUsd }) });
  const mandate = own ? null : practiceMandate({ bot: 'trend', params, coin, maxLossUsd: maxLoss, stopLine: null, riskPerTradeUsd: params.riskPerTradeUsd, maxLeverage: params.leverage, days, runId });
  const limit = mandate ? launchProblem(mandate, { risk, runs: props.runs, revoked: new Set(), accountValueUsd: props.equity, now: Date.now() }) : null;
  const problem = words(props.blocked ?? own ?? limit ?? refused);
  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (risk && mandate) {
    rows.push(
      [t('perTrade'), money(-mandate.riskPerTradeUsd)],
      [t('held'), money(mandate.maxNotionalUsd)],
      [t('worst'), t('worstTrend', { loss: money(-risk.usd), limit: money(-mandate.maxLossUsd) }), 'bad'],
      [t('fees'), t('feesTaker', { rate: percent(rates.taker), venue: percent(rates.venueTaker), rxn: percent(rates.rxnTaker) })],
    );
  }
  const start = () => {
    if (problem || !mandate) return;
    setRefused(props.onStart({ kind: 'trend', params, mandate, risk }));
  };

  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="trend-panel">
      <div className={g.lead}>
        <span>{t('trendLead')}</span>
        <Info label={t('trendAbout')} side="above" align="end" wide>
          {t('trendAboutText')}
        </Info>
      </div>
      <div className={g.line}>
        <Seg<'breakout' | 'cross'> label={t('signal')} items={[['breakout', t('breakout')], ['cross', t('cross')]]} value={form.mode} onChange={(mode) => set({ mode })} />
        <Seg<'15m' | '1h' | '4h'> label={t('frame')} items={TREND.frames.map((fr) => [fr, fr] as const)} value={form.frame} onChange={(frame) => set({ frame })} />
      </div>
      <div className={g.pair}>
        <Field label={t('lookback')} value={form.lookback} onChange={(v) => set({ lookback: v })} placeholder="20" testId="trend-lookback" />
        <Field label={t('atrStop')} value={form.atrStop} onChange={(v) => set({ atrStop: v })} placeholder="2" testId="trend-atr" />
      </div>
      <div className={g.line}>
        <Seg<'long' | 'short' | 'both'> label={t('sides')} items={[['long', t('long')], ['short', t('short')], ['both', t('both')]]} value={form.sides} onChange={(sides) => set({ sides })} />
        <Seg<boolean> label={t('trail')} items={[[true, t('trail')]]} value={form.trail} onChange={() => set({ trail: !form.trail })} />
      </div>
      <Field label={t('perTrade')} value={form.perTrade} onChange={(v) => set({ perTrade: v })} unit="USDC" placeholder="5" testId="trend-risk" />
      <Field label={t('maxLoss')} value={form.maxLoss} onChange={(v) => set({ maxLoss: v })} unit="USDC" placeholder="50" testId="trend-max-loss" />
      <div className={g.line}>
        <span className={g.label}>{t('leverage')}</span>
        <Seg<number> label={t('leverage')} items={[1, 2, 3].map((l) => [l, `${l}×`] as const)} value={form.leverage} onChange={(leverage) => set({ leverage })} />
        <span className={g.label}>{t('isolated')}</span>
      </div>
      {rows.length > 0 && <Rows rows={rows} testId="trend-preview" />}
      <Notes line={t('notesLine', { loss: mandate ? money(mandate.maxLossUsd) : 'none' })} testId="trend-notes">
        {mandate && <MandateLine mandate={mandate} name={name} />}
        <p className={g.note}>{t('rxnEarns')}</p>
        <p className={g.note}>{t('practiceNote')}</p>
      </Notes>
      <StartButton kind="trend" problem={problem} onClick={start} />
      {!own && <HistoryTest coin={coin} frame={params.frame} maxLoss={maxLoss} warm={trendWarmup(params) + 2} makeBot={() => trendSimBot(params, Math.min(props.equity, params.maxNotionalUsd))} />}
    </div>
  );
}

/** A bot that runs, or ran: what it is, its result whole, the limits used, its journal and «Stop» — or, over, what stays. */
function BotRun(props: Common & { bot: PracticeDca | PracticeTrend }) {
  const { bot, name, szDecimals, px } = props;
  const t = useT('bots');
  const f = useFormat();
  const over = bot.status === 'stopped';
  const totals = props.totals ?? { coins: 0, entry: null, unrealised: 0, net: bot.realised + bot.funding - bot.fees, used: 0 };
  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (bot.kind === 'dca') {
    const st = bot.state;
    rows.push([t('bought'), t('boughtValue', { done: String(st.bought), buys: String(bot.params.buys), skipped: st.skipped })]);
    if (!over && st.done < bot.params.buys) rows.push([t('nextBuy'), st.resting ? t('resting', { price: px(st.resting.price) }) : f.date(st.nextAt, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })]);
  } else {
    rows.push([t('trades'), t('tradesValue', { n: String(bot.state.trades), wins: String(bot.state.wins) })]);
    if (!over) rows.push([t('stop'), bot.state.position ? px(bot.state.position.stop) : t('flat')]);
  }
  rows.push(
    [t('position'), totals.coins !== 0 ? t('positionValue', { size: coins(totals.coins, szDecimals), coin: name, entry: px(totals.entry) }) : t('flat')],
    [t('realised'), money(bot.realised, true)],
    [t('open'), money(totals.unrealised, true)],
    [t('funding'), money(bot.funding, true)],
    [t('feesPaid'), money(-bot.fees, true)],
    [t('net'), money(totals.net, true), 'total'],
    /* As the mandate counts it: lost from the run's high-water mark, and what stands at risk to its stop now. */
    [t('lossUsed'), t('lossUsedValue', { used: money(totals.used), limit: money(bot.mandate.maxLossUsd) }), totals.used >= bot.mandate.maxLossUsd * 0.8 ? 'bad' : undefined],
  );
  const head =
    bot.kind === 'dca'
      ? t('dcaHead', { coin: name, amount: money(bot.params.amountUsd), every: t('everyValue', { hours: String(bot.params.everyHours) }), stop: px(bot.params.stopLine) })
      : t('trendHead', { coin: name, signal: bot.params.mode, lookback: String(bot.params.lookback), frame: bot.params.frame, leverage: String(bot.leverage) });
  const whole = journalWhole(bot);
  const lines = [...bot.journal].slice(-8).reverse();
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="bot-run">
      <div className={g.lead}>
        <span className={g.head}>{head}</span>
        <span className={`${g.chip} ${over ? g.chipOver : g.chipOn}`} data-testid="bot-state">
          {bot.status === 'running' ? t('running') : bot.status === 'paused' ? t('paused') : bot.status === 'stopping' ? t('stopping') : t('stopped')}
        </span>
      </div>
      {over && bot.end && <p className={bot.end === 'HAND' || bot.end === 'DONE' ? g.note : g.why}>{t('ended', { why: bot.end })}</p>}
      <div className={g.lead}>
        <span className={g.label}>{t('net')}</span>
        <Info label={t('netAbout')} side="above" align="end" wide>
          {t('netAbout')}
        </Info>
      </div>
      <Rows rows={rows} testId="bot-result" />
      <MandateLine mandate={bot.mandate} name={name} />
      <details className={g.stops}>
        <summary>
          {t('journal')} · <span className={whole ? s.whole : s.broken}>{whole ? t('journalWhole') : t('journalBroken')}</span>
        </summary>
        <p className={g.note}>{t('journalAbout')}</p>
        <ol className={s.journal} data-testid="bot-journal">
          {lines.map((l) => (
            <li key={l.hash}>
              <time>{f.date(l.t, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
              <span>{lineWords(t, l.what, l.detail, px)}</span>
              <code title={l.hash}>{l.hash.slice(2, 8)}</code>
            </li>
          ))}
        </ol>
      </details>
      {over ? (
        <button type="button" className={g.ghost} onClick={props.onDismiss} data-testid="bot-dismiss">
          {t('dismiss')}
        </button>
      ) : (
        <button type="button" className={g.stop} disabled={bot.status === 'stopping'} onClick={props.onStop} data-testid="bot-stop">
          {t('stopBot', { bot: bot.kind })}
        </button>
      )}
    </div>
  );
}

type T = ReturnType<typeof useT<'bots'>>;
const LINES = ['start', 'place', 'cancel', 'fill', 'skip', 'missed', 'stop_line', 'close', 'end', 'enter', 'move_stop', 'exit', 'unfilled', 'mandate', 'resume', 'refused', 'rejected', 'stopped'] as const;

function lineWords(t: T, what: string, d: Readonly<Record<string, string | number | null>>, px: (v: number | null) => string): string {
  if (!(LINES as readonly string[]).includes(what)) return what;
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : null);
  return t(`lines.${what as (typeof LINES)[number]}`, {
    price: px(num(d.price)),
    stop: px(num(d.stop)),
    size: String(d.size ?? ''),
    side: String(d.side ?? ''),
    buys: num(d.buys) ?? 0,
    code: t('limitCode', { code: String(d.code ?? '') }),
  });
}
