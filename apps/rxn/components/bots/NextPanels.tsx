'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { history } from '@/lib/practice/history';
import { EARNINGS_GUARD, EARNINGS_GUARD_VERSION, guardProblem, guardStopAt, guardTest, guardWindow, reportProblem, type GuardParams, type GuardTest } from '@/engine/bots/earnings-guard';
import { LEGS_VERSION, legsBacktest, legsHeld, legsProblem, legsRisk, roundTrip, spreadMove, type LegsParams, type LegsReport } from '@/engine/bots/legs';
import { draftMandate, launchProblem, MANDATE, paramsHash, type MandateProblem, type MandateV2 } from '@/engine/mandate';
import { MIN_ORDER_USD } from '@/engine/market';
import { reduceTo } from '@/engine/playbook';
import { usClosures } from '@/lib/calendar/sessions';
import { reportOf } from '@/lib/practice/report';
import { journalWhole, type PracticeGuard, type PracticeLegs } from '@/lib/practice/bot-store';
import { freshMark, guardLaunchRisk, guardTotals, legRates, legsTotals, prepareLeg, rehearsalOf, takerOn } from '@/lib/practice/bots-next';
import { useMarket } from '@/lib/market/store';
import { figure } from '@/lib/bar/display';
import { Info } from '../Info';
import { money } from '../grid/GridPanel';
import { typedNumber } from '../grid/form';
import { typedShare } from './typed';
import { Field, Notes, Rows, Seg, useRunId } from './BotPanels';
import { useBotForm } from './form';
import g from '../grid/grid.module.css';
import s from './bots.module.css';

/**
 * Practice's Earnings Guard and two legs: the person's own parameters, the limits a live run would sign (mandate
 * v2, counted by the engine), the worst case before the button, a test on history («Simulation, not results») — and, once
 * it runs, its result whole, its journal and «Stop». The panel itself trades nothing: what it starts is the caller's.
 */

/** Practice has no wallet: the limits are drawn up for stand-in addresses and never signed. */
const PRACTICE_ACCOUNT = '0x0000000000000000000000000000000000000001';
const PRACTICE_AGENT = '0x0000000000000000000000000000000000000002';
const DAY = 86_400_000;
const HOUR = 3_600_000;

export type NextAnswer = string | MandateProblem | null;

const pct = (share: number) => figure(`${(share * 100).toFixed(Math.abs(share) < 0.001 ? 3 : Math.abs(share) < 0.01 ? 2 : 1)}%`);
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

function practiceMandate(input: Readonly<{ bot: 'earnings' | 'legs'; params: object; markets: readonly string[]; maxLossUsd: number; maxLeverage: number; days: number; runId: string; maxNotionalUsd?: number }>): MandateV2 | null {
  if (!(input.maxLossUsd > 0)) return null;
  const now = Date.now();
  const days = Math.min(30, Math.max(1, Math.ceil(input.days)));
  return draftMandate({
    account: PRACTICE_ACCOUNT,
    agent: PRACTICE_AGENT,
    network: 'testnet',
    chainId: 1,
    runId: input.runId,
    strategy: { id: input.bot, version: input.bot === 'earnings' ? EARNINGS_GUARD_VERSION : LEGS_VERSION, paramsHash: paramsHash(input.params) },
    maxLossUsd: input.maxLossUsd,
    stopLine: null,
    markets: input.markets,
    now,
    keyValidUntil: now + days * DAY,
    validUntil: now + days * DAY,
    maxLeverage: input.maxLeverage,
    ...(input.maxNotionalUsd !== undefined ? { maxNotionalUsd: Math.min(input.maxNotionalUsd, input.maxLossUsd * MANDATE.notionalPerLoss) } : {}),
  });
}

function useWhy() {
  const t = useT('botsNext');
  return (p: NextAnswer, min = `$${MIN_ORDER_USD}`): string | null => (p === null ? null : t('why', { code: typeof p === 'string' ? p : p.code, min }));
}

function Start({ problem, label, onClick }: { problem: string | null; label: string; onClick: () => void }) {
  return (
    <>
      {problem && (
        <p className={g.why} data-testid="bot-why">
          {problem}
        </p>
      )}
      <button type="button" className={`${g.act} ${g.actLong}`} disabled={problem !== null} onClick={onClick} data-testid="bot-start">
        {label}
      </button>
    </>
  );
}

function Limits({ mandate, words }: { mandate: MandateV2; words: string }) {
  const t = useT('botsNext');
  return (
    <div className={s.mandate} data-testid="bot-mandate">
      <div className={g.lead}>
        <b>{t('mandate')}</b>
        <Info label={t('mandate')} side="above" align="end" wide>
          {t('mandateNote')}
        </Info>
      </div>
      <p className={g.note}>{words}</p>
    </div>
  );
}

// ---------- Earnings Guard ----------

export type GuardStart = Readonly<{ params: GuardParams; side: 'long' | 'short'; usd: number; leverage: number; mandate: MandateV2 }>;

type GuardProps = Readonly<{
  coin: string;
  szDecimals: number;
  equity: number;
  bot: PracticeGuard | null;
  /** Something else holds the market (a bot, a grid). */
  blocked: string | null;
  px: (value: number | null) => string;
  onStart: (start: GuardStart) => NextAnswer;
  onStop: () => void;
  onDismiss: () => void;
}>;

export function GuardPanel(props: GuardProps) {
  const { coin, szDecimals, px } = props;
  const t = useT('botsNext');
  const f = useFormat();
  const form = useBotForm((st) => st.guard);
  const set = useBotForm.getState().setGuard;
  const runId = useRunId(coin, props.bot);
  const why = useWhy();
  const [refused, setRefused] = useState<NextAnswer>(null);
  const mark = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  useEffect(() => useBotForm.getState().on(coin), [coin]);
  useEffect(() => setRefused(null), [form, coin]);
  if (props.bot) return <GuardRun {...props} bot={props.bot} />;

  const name = coinName(coin);
  const params: GuardParams = { coin, szDecimals, action: form.action, cap: form.cap, stopShare: (typedShare(form.stopShare) ?? 0) / 100, leadHours: form.leadHours };
  const usd = typedNumber(form.usd) ?? 0;
  const now = Date.now();
  const report = reportOf(coin, now);
  const dateProblem = reportProblem(report, now);
  const own = guardProblem(params) ?? (!coin.includes(':') ? 'MARKET' : usd < MIN_ORDER_USD ? 'AMOUNT' : null);
  const rehearsal = mark && usd > 0 ? rehearsalOf({ side: form.side, usd, leverage: form.leverage, mark, szDecimals }) : null;
  const risk = rehearsal && mark ? guardLaunchRisk(coin, rehearsal, mark) : null;
  const maxLoss = typedNumber(form.maxLoss) ?? (risk ? Math.max(1, Math.ceil(risk.usd)) : 0);
  const window = report ? guardWindow(params, report) : null;
  const days = window ? (window.until - now) / DAY + 1 : 7;
  const mandate = own ? null : practiceMandate({ bot: 'earnings', params, markets: [coin], maxLossUsd: maxLoss, maxLeverage: 1, days, runId });
  /* The limits' word before the button, as the start will give it (the other runs are counted at the start). */
  const limit = mandate && risk ? launchProblem(mandate, { risk, runs: [], revoked: new Set(), accountValueUsd: props.equity, now, personOnMarket: true }) : null;
  const problem = why(props.blocked ?? own ?? (report === null ? 'NO_DATE' : null) ?? (mark === null ? 'NO_PRICE' : null) ?? limit ?? refused);
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (report) {
    rows.push([t('report'), t('reportValue', { symbol: report.symbol, date: day(report.at) })]);
    rows.push([t('source'), t('sourceValue', { date: f.date(report.readAt, { day: 'numeric', month: 'short' }) })]);
    if (dateProblem) rows.push([t('acts'), t('dateWhy', { why: dateProblem }), 'bad']);
    else if (window) rows.push([t('acts'), t('windowValue', { from: day(window.from), until: day(window.until) })]);
  }
  if (rehearsal && mark) {
    const cut = form.action === 'reduce' ? reduceTo({ size: rehearsal.size, mark, backing: rehearsal.backing, cap: form.cap, szDecimals }) : null;
    /* The trigger the guard itself would place on this mark (`guardStep`): the engine's, rounded as Hyperliquid takes it — once the share is one it takes. */
    const stopAt = form.action === 'protect' && guardProblem(params) === null ? guardStopAt(form.side, mark, params.stopShare, szDecimals) : null;
    const does =
      form.action === 'close'
        ? t('doesClose', { size: figure(String(rehearsal.size)), coin: name })
        : form.action === 'protect'
          ? t('doesStop', { price: px(stopAt) })
          : cut
            ? t('doesReduce', { size: figure(cut.closeSize), coin: name, cap: String(form.cap) })
            : t('within', { cap: String(form.cap) });
    rows.push([t('does'), does]);
    if (risk) rows.push([t('worst'), t('worstValue', { loss: money(-risk.usd) }), 'bad']);
    rows.push([t('fees'), t('feesValue', { rate: pct(takerOn(coin)) })]);
  }
  const start = () => {
    if (problem || !mandate) return;
    setRefused(props.onStart({ params, side: form.side, usd, leverage: form.leverage, mandate }));
  };
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="guard-panel">
      <div className={g.lead}>
        <span>{t('guardLead')}</span>
        <Info label={t('guardAbout')} side="above" align="end" wide>
          {t('guardAboutText')}
        </Info>
      </div>
      <div className={g.line}>
        <span className={g.label}>{t('action')}</span>
        <Seg<GuardParams['action']> label={t('action')} items={EARNINGS_GUARD.actions.map((a) => [a, t('actionValue', { action: a })] as const)} value={form.action} onChange={(action) => set({ action })} />
      </div>
      {form.action === 'reduce' && (
        <div className={g.line}>
          <span className={g.label}>{t('cap')}</span>
          <Seg<number> label={t('cap')} items={[1, 2, 3].map((c) => [c, `${c}×`] as const)} value={form.cap} onChange={(cap) => set({ cap })} />
        </div>
      )}
      {form.action === 'protect' && <Field label={t('stopShare')} value={form.stopShare} onChange={(v) => set({ stopShare: v })} unit="%" placeholder="3" testId="guard-stop" />}
      <div className={g.line}>
        <span className={g.label}>{t('lead')}</span>
        <Seg<number> label={t('lead')} items={EARNINGS_GUARD.leadHours.map((h) => [h, t('leadValue', { hours: String(h) })] as const)} value={form.leadHours} onChange={(leadHours) => set({ leadHours })} />
      </div>
      <details className={g.stops} open>
        <summary>{t('rehearsal')}</summary>
        <div className={g.line}>
          <Seg<'long' | 'short'> label={t('side')} items={[['long', t('sideValue', { side: 'long' })], ['short', t('sideValue', { side: 'short' })]]} value={form.side} onChange={(side) => set({ side })} />
        </div>
        <Field label={t('size')} value={form.usd} onChange={(v) => set({ usd: v })} unit="USDC" placeholder="200" testId="guard-usd" />
        <div className={g.line}>
          <span className={g.label}>{t('leverage')}</span>
          <Seg<number> label={t('leverage')} items={[1, 3, 5, 10].map((l) => [l, `${l}×`] as const)} value={form.leverage} onChange={(leverage) => set({ leverage })} />
        </div>
      </details>
      <Field label={t('maxLoss')} value={form.maxLoss} onChange={(v) => set({ maxLoss: v })} unit="USDC" placeholder={risk ? String(Math.max(1, Math.ceil(risk.usd))) : ''} testId="guard-max-loss" />
      {rows.length > 0 && <Rows rows={rows} testId="guard-preview" />}
      <Notes line={t('guardLine')} testId="guard-notes">
        {mandate && <Limits mandate={mandate} words={t('guardLimits', { loss: money(mandate.maxLossUsd), coin: name, until: f.date(mandate.validUntil, { day: 'numeric', month: 'short' }) })} />}
        <p className={g.note}>{t('rehearsalNote')}</p>
        <p className={g.note}>{t('gapNote')}</p>
        <p className={g.note}>{t('guardLive')}</p>
      </Notes>
      <Start problem={problem} label={t('start', { bot: 'earnings' })} onClick={start} />
      {!own && <GuardHistory coin={coin} params={params} side={form.side} usd={usd} leverage={form.leverage} />}
    </div>
  );
}

function GuardHistory({ coin, params, side, usd, leverage }: { coin: string; params: GuardParams; side: 'long' | 'short'; usd: number; leverage: number }) {
  const t = useT('botsNext');
  const f = useFormat();
  const [state, setState] = useState<{ kind: 'idle' | 'reading' | 'failed' } | { kind: 'done'; test: GuardTest; from: number; to: number }>({ kind: 'idle' });
  const key = JSON.stringify([coin, params, side, usd, leverage]);
  useEffect(() => setState({ kind: 'idle' }), [key]);
  const run = async () => {
    setState({ kind: 'reading' });
    try {
      const h = await history(coin, 30, 0, '1h');
      const nights = usClosures(h.from, h.to).map((c) => ({ close: c.from, open: c.until }));
      const test = guardTest({ p: params, bars: h.bars, nights, side, usd, leverage, takerRate: takerOn(coin), slippageBps: 3 });
      setState(test.nights.length ? { kind: 'done', test, from: h.from, to: h.to } : { kind: 'failed' });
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
  const r = state.test;
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short' });
  return (
    <div className={s.test} data-testid="bot-test-result">
      <p className={s.sim}>{t('testHead', { from: day(state.from), to: day(state.to) })}</p>
      <Rows
        rows={[
          [t('testNights'), String(r.nights.length)],
          [t('testHeldWorst'), money(r.heldWorst, true), 'bad'],
          [t('testGuardedWorst'), money(r.guardedWorst, true), 'total'],
          [t('testHeldTotal'), money(r.heldTotal, true)],
          [t('testGuardedTotal'), money(r.guardedTotal, true)],
          [t('testCost'), money(-r.cost, true)],
        ]}
      />
      <p className={g.note}>{t('testNote')}</p>
    </div>
  );
}

function Journal({ bot }: { bot: PracticeGuard | PracticeLegs }) {
  const t = useT('botsNext');
  const tb = useT('bots');
  const f = useFormat();
  const whole = journalWhole(bot);
  const lines = [...bot.journal].slice(-8).reverse();
  return (
    <details className={g.stops}>
      <summary>
        {tb('journal')} · <span className={whole ? s.whole : s.broken}>{whole ? tb('journalWhole') : tb('journalBroken')}</span>
      </summary>
      <p className={g.note}>{tb('journalAbout')}</p>
      <ol className={s.journal} data-testid="bot-journal">
        {lines.map((l) => (
          <li key={l.hash}>
            <time>{f.date(l.t, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
            <span>{t('line', { what: LINES.includes(l.what as (typeof LINES)[number]) ? l.what : 'other', why: String(l.detail.why ?? l.detail.code ?? l.detail.cause ?? ''), coin: coinName(String(l.detail.coin ?? bot.coin)), side: String(l.detail.side ?? ''), size: String(l.detail.size ?? ''), price: figure(String(l.detail.price ?? l.detail.stop ?? '')) })}</span>
            <code title={l.hash}>{l.hash.slice(2, 8)}</code>
          </li>
        ))}
      </ol>
    </details>
  );
}
const LINES = ['start', 'idle', 'wait', 'within', 'passed', 'guard_stop', 'fill', 'place', 'enter', 'exit', 'cancel', 'unwind', 'close', 'mandate', 'resume', 'rejected', 'stopped'] as const;

function RunFoot({ over, stopping, onStop, onDismiss, bot }: { over: boolean; stopping: boolean; onStop: () => void; onDismiss: () => void; bot: 'earnings' | 'legs' }) {
  const t = useT('botsNext');
  return over ? (
    <button type="button" className={g.ghost} onClick={onDismiss} data-testid="bot-dismiss">
      {t('dismiss')}
    </button>
  ) : (
    <button type="button" className={g.stop} disabled={stopping} onClick={onStop} data-testid="bot-stop">
      {t('stop', { bot })}
    </button>
  );
}

function State({ bot }: { bot: PracticeGuard | PracticeLegs }) {
  const tb = useT('bots');
  const over = bot.status === 'stopped';
  return (
    <span className={`${g.chip} ${over ? g.chipOver : g.chipOn}`} data-testid="bot-state">
      {bot.status === 'running' ? tb('running') : bot.status === 'paused' ? tb('paused') : bot.status === 'stopping' ? tb('stopping') : tb('stopped')}
    </span>
  );
}

function GuardRun(props: GuardProps & { bot: PracticeGuard }) {
  const { bot, px } = props;
  const t = useT('botsNext');
  const tb = useT('bots');
  const f = useFormat();
  const over = bot.status === 'stopped';
  const name = coinName(bot.coin);
  const r = bot.rehearsal;
  const totals = guardTotals(bot);
  const report = reportOf(bot.coin, Date.now());
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const window = report ? guardWindow(bot.params, report) : null;
  const rows: (readonly [string, ReactNode, string?])[] = [
    [t('report'), report ? t('reportValue', { symbol: report.symbol, date: day(report.at) }) : t('dateWhy', { why: 'NO_DATE' })],
    [t('status'), t('statusValue', { status: bot.state.status }) + (bot.state.status === 'waiting' && window ? ` · ${t('windowValue', { from: day(window.from), until: day(window.until) })}` : '')],
    [t('rehearsal'), r.size > 0 ? t('positionValue', { side: r.side, size: figure(String(r.size)), coin: name, entry: px(r.entry), mark: px(r.mark) }) : tb('flat')],
  ];
  if (r.stop !== null) rows.push([t('stopAt'), px(r.stop)]);
  rows.push(
    [tb('realised'), money(bot.realised, true)],
    [tb('open'), money(totals.unrealised, true)],
    [tb('feesPaid'), money(-bot.fees, true)],
    [tb('net'), money(totals.net, true), 'total'],
    [tb('lossUsed'), tb('lossUsedValue', { used: money(totals.used), limit: money(bot.mandate.maxLossUsd) }), totals.used >= bot.mandate.maxLossUsd * 0.8 ? 'bad' : undefined],
  );
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="bot-run">
      <div className={g.lead}>
        <span className={g.head}>{t('guardHead', { coin: name, action: bot.params.action, cap: String(bot.params.cap), share: pct(bot.params.stopShare) })}</span>
        <State bot={bot} />
      </div>
      {over && bot.end && <p className={bot.end === 'DONE' || bot.end === 'HAND' ? g.note : g.why}>{t('ended', { why: bot.end })}</p>}
      <Rows rows={rows} testId="bot-result" />
      <p className={g.note}>{t('rehearsalNote')}</p>
      <Limits mandate={bot.mandate} words={t('guardLimits', { loss: money(bot.mandate.maxLossUsd), coin: name, until: f.date(bot.mandate.validUntil, { day: 'numeric', month: 'short' }) })} />
      <Journal bot={bot} />
      <RunFoot over={over} stopping={bot.status === 'stopping'} onStop={props.onStop} onDismiss={props.onDismiss} bot="earnings" />
    </div>
  );
}

// ---------- Two legs ----------

export type LegsStart = Readonly<{ params: LegsParams; mandate: MandateV2; risk: ReturnType<typeof legsRisk> }>;

type LegsProps = Readonly<{
  coin: string;
  szDecimals: number;
  equity: number;
  bot: PracticeLegs | null;
  blocked: string | null;
  px: (value: number | null, coin?: string) => string;
  onStart: (start: LegsStart) => NextAnswer;
  onStop: () => void;
  onDismiss: () => void;
}>;

/** Hyperliquid's own perps by the day's volume: the second leg's choices in practice. */
function useOwnPerps(coin: string): readonly Readonly<{ coin: string; szDecimals: number }>[] {
  const known = useMarket((st) => st.known);
  const ctx = useMarket((st) => st.ctx);
  return useMemo(
    () =>
      Object.values(known)
        .filter((a) => !a.coin.includes(':') && a.coin !== coin)
        .sort((x, y) => (ctx[y.coin]?.dayNtlVlm ?? 0) - (ctx[x.coin]?.dayNtlVlm ?? 0))
        .slice(0, 12)
        .map((a) => ({ coin: a.coin, szDecimals: a.szDecimals })),
    [known, ctx, coin],
  );
}

export function LegsPanel(props: LegsProps) {
  const { coin, szDecimals } = props;
  const t = useT('botsNext');
  const f = useFormat();
  const form = useBotForm((st) => st.legs);
  const set = useBotForm.getState().setLegs;
  const runId = useRunId(coin, props.bot);
  const why = useWhy();
  const [refused, setRefused] = useState<NextAnswer>(null);
  const choices = useOwnPerps(coin);
  useEffect(() => useBotForm.getState().on(coin), [coin]);
  useEffect(() => setRefused(null), [form, coin]);
  const other = form.other && choices.some((c) => c.coin === form.other) ? form.other : (choices[0]?.coin ?? '');
  useEffect(() => {
    if (other && !props.bot) prepareLeg(other);
  }, [other, props.bot]);
  if (props.bot) return <LegsRun {...props} bot={props.bot} />;

  const b = choices.find((c) => c.coin === other) ?? null;
  const usd = typedNumber(form.usd) ?? 0;
  const params: LegsParams = {
    mode: 'pair',
    a: { coin, szDecimals, growth: false },
    b: { coin: other, szDecimals: b?.szDecimals ?? 0, growth: false },
    sideA: form.sideA,
    usd,
    leverage: form.leverage,
    thin: form.thin,
    slipBps: Math.round((typedShare(form.slip) ?? 0) * 100),
    spreadStopBps: Math.round((typedShare(form.spreadStop) ?? 0) * 100),
    horizonHours: Math.round(typedNumber(form.hours) ?? 0),
  };
  const own = !b ? 'SAME' : coin.includes(':') ? 'MARKET' : legsProblem(params);
  const rates = legRates();
  const risk = own ? null : legsRisk(params, rates, 0);
  /* What the pair may hold (both legs raised to their lots), and a loss limit that holds it — 20 × itself at most: by default, its worst case or a twentieth of that, the more. */
  const held = legsHeld(params);
  const floor = risk ? Math.max(Math.ceil(risk.usd), Math.ceil(held / MANDATE.notionalPerLoss)) : 0;
  const maxLoss = typedNumber(form.maxLoss) ?? floor;
  const mandate = own ? null : practiceMandate({ bot: 'legs', params, markets: [coin, other], maxLossUsd: maxLoss, maxLeverage: params.leverage, days: params.horizonHours / 24 + 1, runId, maxNotionalUsd: held });
  const limit = mandate && risk ? launchProblem(mandate, { risk, runs: [], revoked: new Set(), accountValueUsd: props.equity, now: Date.now() }) : null;
  const problem = why(props.blocked ?? own ?? limit ?? refused);
  const rows: (readonly [string, ReactNode, string?])[] = [];
  if (risk && !own) {
    rows.push(
      [t('legs'), t('legsValue', { side: form.sideA, a: coinName(coin), b: coinName(other), usd: money(usd) })],
      [t('trip'), money(-roundTrip(params, rates))],
      [t('held'), money(risk.notional)],
      [t('worst'), t('worstLegs', { loss: money(-risk.usd), stop: pct(params.spreadStopBps / 10_000) }), 'bad'],
    );
  }
  const start = () => {
    if (problem || !mandate || !risk) return;
    setRefused(props.onStart({ params, mandate, risk }));
  };
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="legs-panel">
      <div className={g.lead}>
        <span>{t('legsLead')}</span>
        <Info label={t('legsAbout')} side="above" align="end" wide>
          {t('legsAboutText')}
        </Info>
      </div>
      <div className={g.field}>
        <label htmlFor="legs-other">{t('other')}</label>
        <select id="legs-other" value={other} onChange={(e) => set({ other: e.target.value })} data-testid="legs-other">
          {choices.map((c) => (
            <option key={c.coin} value={c.coin}>
              {c.coin}
            </option>
          ))}
        </select>
      </div>
      <div className={g.line}>
        <Seg<'long' | 'short'> label={t('sideA')} items={[['long', t('pairValue', { side: 'long', a: coinName(coin), b: coinName(other) })], ['short', t('pairValue', { side: 'short', a: coinName(coin), b: coinName(other) })]]} value={form.sideA} onChange={(sideA) => set({ sideA })} />
      </div>
      <Field label={t('each')} value={form.usd} onChange={(v) => set({ usd: v })} unit="USDC" placeholder="100" testId="legs-usd" />
      <div className={g.line}>
        <span className={g.label}>{t('leverage')}</span>
        <Seg<number> label={t('leverage')} items={[1, 2].map((l) => [l, `${l}×`] as const)} value={form.leverage} onChange={(leverage) => set({ leverage })} />
        <span className={g.label}>{t('first')}</span>
        <Seg<'a' | 'b'> label={t('first')} items={[['a', coinName(coin)], ['b', coinName(other)]]} value={form.thin} onChange={(thin) => set({ thin })} />
      </div>
      <div className={g.pair}>
        <Field label={t('spreadStop')} value={form.spreadStop} onChange={(v) => set({ spreadStop: v })} unit="%" placeholder="3" testId="legs-stop" />
        <Field label={t('slip')} value={form.slip} onChange={(v) => set({ slip: v })} unit="%" placeholder="0.1" testId="legs-slip" />
      </div>
      <div className={g.pair}>
        <Field label={t('hours')} value={form.hours} onChange={(v) => set({ hours: v })} unit={t('hoursUnit')} placeholder="72" testId="legs-hours" />
        <Field label={t('maxLoss')} value={form.maxLoss} onChange={(v) => set({ maxLoss: v })} unit="USDC" placeholder={risk ? String(floor) : ''} testId="legs-max-loss" />
      </div>
      {rows.length > 0 && <Rows rows={rows} testId="legs-preview" />}
      <Notes line={t('legsLine')} testId="legs-notes">
        {mandate && <Limits mandate={mandate} words={t('legsLimits', { loss: money(mandate.maxLossUsd), held: money(mandate.maxNotionalUsd), leverage: String(mandate.maxLeverage), a: coinName(coin), b: coinName(other), until: f.date(mandate.validUntil, { day: 'numeric', month: 'short' }) })} />}
        <p className={g.note}>{t('legsRule')}</p>
        <p className={g.note}>{t('legsPractice')}</p>
        <p className={g.note}>{t('legsLive')}</p>
      </Notes>
      <Start problem={problem} label={t('start', { bot: 'legs' })} onClick={start} />
      {!own && <LegsHistory params={params} />}
    </div>
  );
}

function LegsHistory({ params }: { params: LegsParams }) {
  const t = useT('botsNext');
  const tb = useT('bots');
  const f = useFormat();
  const [state, setState] = useState<{ kind: 'idle' | 'reading' | 'failed' } | { kind: 'done'; report: LegsReport; from: number }>({ kind: 'idle' });
  const key = JSON.stringify(params);
  useEffect(() => setState({ kind: 'idle' }), [key]);
  const run = async () => {
    setState({ kind: 'reading' });
    try {
      const [a, b] = await Promise.all([history(params.a.coin, 30, 0, '1h'), history(params.b.coin, 30, 0, '1h')]);
      const report = legsBacktest({ p: params, a: a.bars, b: b.bars, fundingA: a.funding, fundingB: b.funding, rates: legRates(), step: HOUR, from: Math.max(a.from, b.from) });
      setState({ kind: 'done', report, from: Math.max(a.from, b.from) });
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
  return (
    <div className={s.test} data-testid="bot-test-result">
      <p className={s.sim}>{t('legsTestHead', { from: day(state.from), to: day(r.to) })}</p>
      <Rows
        rows={[
          [tb('testNet'), money(r.net, true), 'total'],
          [tb('testFunding'), money(r.funding, true)],
          [t('fees'), money(-r.fees, true)],
          [tb('testSlippage'), money(-r.slippage, true)],
          [tb('testDrawdown'), money(-r.maxDrawdown, true), 'bad'],
          [t('testUnits'), `${r.units} · ${r.unwinds}`],
        ]}
      />
      <p className={g.note}>{t('legsTestNote')}</p>
    </div>
  );
}

function LegsRun(props: LegsProps & { bot: PracticeLegs }) {
  const { bot } = props;
  const t = useT('botsNext');
  const tb = useT('bots');
  const f = useFormat();
  const over = bot.status === 'stopped';
  const totals = legsTotals(bot);
  const st = bot.state;
  const a = coinName(bot.coin);
  const b = coinName(bot.other);
  const markA = freshMark(bot.coin);
  const markB = freshMark(bot.other);
  const move = st.entry.a && st.entry.b && markA && markB && st.phase === 'open' ? spreadMove(bot.params, { a: st.entry.a, b: st.entry.b }, { a: markA, b: markB }) : null;
  const rows: (readonly [string, ReactNode, string?])[] = [
    [t('status'), t('phaseValue', { phase: st.phase })],
    [a, st.held.a > 0 ? t('legValue', { side: bot.params.sideA, size: figure(String(st.held.a)), entry: props.px(st.entry.a, bot.coin) }) : tb('flat')],
    [b, st.held.b > 0 ? t('legValue', { side: bot.params.sideA === 'long' ? 'short' : 'long', size: figure(String(st.held.b)), entry: props.px(st.entry.b, bot.other) }) : tb('flat')],
  ];
  if (move !== null) rows.push([t('spread'), t('spreadValue', { move: pct(move), stop: pct(bot.params.spreadStopBps / 10_000) }), move <= -bot.params.spreadStopBps / 20_000 ? 'bad' : undefined]);
  rows.push(
    [t('units'), `${st.units} · ${st.unwinds}`],
    [tb('realised'), money(bot.realised, true)],
    [tb('open'), money(totals.unrealised, true)],
    [tb('funding'), money(bot.funding, true)],
    [tb('feesPaid'), money(-bot.fees, true)],
    [tb('net'), money(totals.net, true), 'total'],
    [tb('lossUsed'), tb('lossUsedValue', { used: money(totals.used), limit: money(bot.mandate.maxLossUsd) }), totals.used >= bot.mandate.maxLossUsd * 0.8 ? 'bad' : undefined],
  );
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="bot-run">
      <div className={g.lead}>
        <span className={g.head}>{t('legsHead', { a, b, side: bot.params.sideA, stop: pct(bot.params.spreadStopBps / 10_000) })}</span>
        <State bot={bot} />
      </div>
      {over && bot.end && <p className={bot.end === 'HAND' || bot.end === 'HORIZON' ? g.note : g.why}>{t('ended', { why: bot.end })}</p>}
      <Rows rows={rows} testId="bot-result" />
      <Limits mandate={bot.mandate} words={t('legsLimits', { loss: money(bot.mandate.maxLossUsd), held: money(bot.mandate.maxNotionalUsd), leverage: String(bot.mandate.maxLeverage), a, b, until: f.date(bot.mandate.validUntil, { day: 'numeric', month: 'short' }) })} />
      <Journal bot={bot} />
      <RunFoot over={over} stopping={bot.status === 'stopping'} onStop={props.onStop} onDismiss={props.onDismiss} bot="legs" />
    </div>
  );
}
