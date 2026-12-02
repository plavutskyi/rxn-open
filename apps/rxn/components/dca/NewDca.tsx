'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { FRAME_MS, type Bar, type FundingRow } from '@/engine/backtest';
import { parseStrategyBotParams } from '@/engine/strategy-bot-bridge';
import { SERVER_AGENT_DAY_CHOICES, SERVER_AGENT_END_MARGIN_MS, SERVER_MARKETS, isServerMarket, type ServerDcaTerms } from '@/engine/server-bots';
import { serverDcaCheck } from '@/engine/server-dca';
import { marketName } from '@/lib/bots/board';
import { liveCoinTaken } from '@/lib/bots/live-board';
import type { LiveStartDca } from '@/lib/bots/live-start';
import { useBotsLive } from '@/lib/bots/live-state';
import { DCA_EVERY, DCA_PRESET_IDS, dcaLossLimit, dcaTest, fieldsOfPreset, NEW_DCA, newDcaOf, type DcaPresetId, type DcaTested, type NewDcaFields } from '@/lib/bots/dca-new';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { serverOffered, type ServerMode } from '@/lib/bots/server';
import { useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { PILOT } from '@/lib/network';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { history } from '@/lib/practice/history';
import { practiceFees, practiceOpens } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { practiceDcaMandate, useRunId } from '../bots/BotPanels';
import { BotsRuntime, enterPractice } from '../bots/runtime';
import { useServerMode, useServerRead } from '../bots/ServerParts';
import { StartDialog } from '../grid/Run247';
import { Info } from '../Info';
import { BotsLiveDoor } from '../trading/door';
import { DcaChart } from './DcaChart';
import s from '../grid/new-grid.module.css';
import d from './dca.module.css';

const MarketSearch = dynamic(() => import('../desk/MarketSearch').then((m) => m.MarketSearch), { ssr: false });

const DAY = 86_400_000;
const TEST_DAYS = 30;
/** The chart's candles: six hours put together, about 120 over the 30 days. */
const CANDLE_HOURS = 6;

type History = Readonly<{ coin: string; bars: readonly Bar[]; funding: readonly FundingRow[] }> | 'failed' | null;

/** The market's last 30 days of hourly candles and funding: what the ready DCAs are tested on and the chart draws. */
function useHistory(coin: string): History {
  const [h, setH] = useState<History>(null);
  useEffect(() => {
    let live = true;
    setH(null);
    const read = async () => {
      for (let at = 0; ; at += 1) {
        try {
          return await history(coin, TEST_DAYS);
        } catch (error) {
          if (!live || at >= 2) throw error;
          await new Promise((done) => setTimeout(done, 4_000));
        }
      }
    };
    read().then(
      (got) => live && setH({ coin, bars: got.bars, funding: got.funding }),
      () => live && setH('failed'),
    );
    return () => {
      live = false;
    };
  }, [coin]);
  return h;
}

/** Hours put together into one candle. */
function barsEvery(bars: readonly Bar[], hours: number): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < bars.length; i += hours) {
    const part = bars.slice(i, i + hours);
    if (part.length === 0) continue;
    out.push({ t: part[0]!.t, o: part[0]!.o, h: Math.max(...part.map((b) => b.h)), l: Math.min(...part.map((b) => b.l)), c: part[part.length - 1]!.c });
  }
  return out;
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className={s.tg}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className={s.sw} aria-hidden="true" />
      <span className={s.tgWords}>{children}</span>
    </label>
  );
}

function Label({ children, about, label, end }: { children: ReactNode; about?: ReactNode; label?: string; end?: ReactNode }) {
  return (
    <div className={s.lbl}>
      <span className={s.lblWords}>
        {children}
        {about && (
          <Info label={label ?? ''} wide>
            {about}
          </Info>
        )}
      </span>
      {end}
    </div>
  );
}

function NewDca() {
  const t = useT('bots');
  const f = useFormat();
  const href = useHref();
  const params = useSearchParams();
  const parsedStrategy = useMemo(() => parseStrategyBotParams(params), [params]);
  const [fields, setFields] = useState<NewDcaFields>(() => {
    const base = parsedStrategy.dcaPreset ? fieldsOfPreset(parsedStrategy.dcaPreset) : NEW_DCA;
    if (parsedStrategy.dcaAmount && parsedStrategy.dcaAmount !== base.amount) {
      return { ...base, preset: null, amount: parsedStrategy.dcaAmount };
    }
    return base;
  });
  const set = (patch: Partial<NewDcaFields>) => setFields((was) => ({ ...was, ...patch, preset: 'preset' in patch ? (patch.preset ?? null) : null }));
  const [custom, setCustom] = useState(() => Boolean(parsedStrategy.dcaAmount));
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [asking, setAsking] = useState<ServerDcaTerms | null>(null);
  const [liveStart, setLiveStart] = useState<LiveStartDca | null>(null);
  const liveGrids = useBotsLive((st) => st.grids);
  const liveRuns = useBotsLive((st) => st.runs);
  const liveCopies = useBotsLive((st) => st.copies);

  useEffect(() => {
    const asked = params?.get('coin');
    if (asked && useMarket.getState().coin !== asked) useMarket.getState().select(asked);
  }, [params]);
  const coin = useMarket((st) => st.coin);
  const known = useMarket((st) => st.known[coin]);
  const price = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  const dayAgo = useMarket((st) => st.ctx[coin]?.prevDayPx ?? null);
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const elsewhere = usePractice((st) => st.on && st.elsewhere);
  const bots = usePracticeBots((st) => st.bots);
  const runId = useRunId(coin, null);
  const serverMode = useServerBots((st) => st.mode);
  const read = useServerBots((st) => st.read);
  useServerRead();
  const h = useHistory(coin);
  const hist = h && h !== 'failed' && h.coin === coin ? h : null;

  const szDecimals = known?.szDecimals ?? 5;
  const fees = practiceFees();
  /* Funding a long pays, from the 30 days' own average: what the worst case and the test count with. */
  const fundingPerHour = hist && hist.funding.length ? hist.funding.reduce((n, r) => n + r.rate, 0) / hist.funding.length : 0;
  const rates = useMemo(() => ({ entryRate: fees.maker, exitRate: fees.taker, fundingPerHour }), [fees.maker, fees.taker, fundingPerHour]);
  const terms = useMemo(() => ({ coin, price, szDecimals, rates }), [coin, price, szDecimals, rates]);
  const dca = useMemo(() => newDcaOf(fields, terms), [fields, terms]);
  const loss = dcaLossLimit(dca.worst, dca.holds);

  /* Each ready DCA and one's own, tested on the 30 days once the form rests. */
  const rested = useDeferredValue({ fields, terms, hist });
  const tests = useMemo(() => {
    const out: Partial<Record<DcaPresetId | 'own', DcaTested | null>> = {};
    if (!rested.hist || !rested.terms.price) return out;
    for (const id of DCA_PRESET_IDS) {
      const n = newDcaOf(fieldsOfPreset(id), rested.terms);
      out[id] = n.params ? dcaTest(n.params, rested.terms.price, rested.hist, TEST_DAYS) : null;
    }
    if (rested.fields.preset === null) {
      const n = newDcaOf(rested.fields, rested.terms);
      out.own = n.params ? dcaTest(n.params, rested.terms.price, rested.hist, TEST_DAYS) : null;
    }
    return out;
  }, [rested]);
  const testing = h === null || rested.hist !== hist || rested.fields !== fields || rested.terms !== terms;
  const shownTest = fields.preset ? (tests[fields.preset] ?? null) : (tests.own ?? null);

  const chartBars = useMemo(() => {
    if (!hist || hist.bars.length === 0) return [];
    const to = hist.bars[hist.bars.length - 1]!.t + FRAME_MS['1h'];
    return barsEvery(
      hist.bars.filter((b) => b.t >= to - TEST_DAYS * DAY),
      CANDLE_HOURS,
    );
  }, [hist]);

  /* 24/7 on RXN's server: where it takes starts, the account is in its beta, and the market is on its list. */
  const onList = isServerMarket(coin);
  const offered = serverOffered(serverMode, read, demo) && onList;
  const now = Date.now();
  const horizonMs = dca.params ? Math.max(0, (dca.params.buys - 1) * dca.params.everyHours) * 3_600_000 : 0;
  /* The key «RXN 24/7» lasts its days: a DCA past a week's key asks for the month's. */
  const keyDays = horizonMs > SERVER_AGENT_DAY_CHOICES[0] * DAY - SERVER_AGENT_END_MARGIN_MS - 3_600_000 ? SERVER_AGENT_DAY_CHOICES[1] : SERVER_AGENT_DAY_CHOICES[0];
  const serverTerms: ServerDcaTerms | null =
    dca.params && loss !== null
      ? { coin, amountUsd: dca.params.amountUsd, everyHours: dca.params.everyHours, buys: dca.params.buys, dipSteps: dca.params.dipSteps, dipShare: dca.params.dipShare, dipMultiplier: dca.params.dipMultiplier, priceCap: dca.params.priceCap, stopLine: dca.params.stopLine, maxLossUsd: loss }
      : null;
  const keyUntil = read?.key?.validUntil && read.key.validUntil - now > horizonMs + SERVER_AGENT_END_MARGIN_MS ? read.key.validUntil : now + keyDays * DAY;
  const check = serverTerms ? serverDcaCheck(serverTerms, { price, szDecimals, rates, keyUntil, now }) : null;
  const serverProblem = check && !check.ok ? check.problem : null;

  const problem = dca.problem ? t(`newDca.problem.${dca.problem}`) : serverProblem && offered ? t(`newDca.problem.${serverProblem}`) : null;
  const ready = dca.params !== null && loss !== null && !testing;
  const openDemo = practiceOpens(coin);
  const liveAvailable = !demo && !offered && PILOT && Boolean(BotsLiveDoor) && !coin.includes(':');
  const taken = demo
    ? Object.values(bots).some((b) => b.coin === coin && b.status !== 'stopped')
    : liveCoinTaken(coin, { grids: liveGrids, runs: liveRuns, copies: liveCopies, servers: read?.bots ?? [] });
  const liveDraft: LiveStartDca | null =
    liveAvailable && dca.params && loss !== null && dca.budget !== null && dca.holds !== null && dca.days !== null
      ? { coin, name: marketName(coin), params: dca.params, budget: dca.budget, holds: dca.holds, days: dca.days, maxLoss: loss, risk: dca.risk }
      : null;

  const usd = (v: number, cents = false) => f.usd(v, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const pct = (v: number, digits = 1) => f.percent(v, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (v: number) => (Math.abs(v) < 0.0005 ? pct(0) : `${v > 0 ? '+' : '−'}${pct(Math.abs(v))}`);
  const tone = (v: number) => (Math.abs(v) < 0.0005 ? s.flat : v > 0 ? s.up : s.down);
  const about = (what: string) => t('newDca.about', { what });
  const change = price !== null && dayAgo ? price / dayAgo - 1 : null;
  const every = (hours: number) => t('newDca.every', { hours: String(hours) });

  const testWords = (test: DcaTested | null | undefined) =>
    test ? (
      <>
        <b className={tone(test.result)}>{signed(test.result)}</b>
        <small className={d.hold}>{t('newDca.vsHold', { share: signed(test.hold) })}</small>
        <small>{t('newDca.days', { count: test.days })}</small>
      </>
    ) : (
      <small className={s.cardWait}>{testing ? t('newDca.testing') : t('newDca.noTest')}</small>
    );

  /** Starts the DCA on Demo's paper book: Demo on in this tab, the market's book standing, then the practice bots' own start. */
  const startDemo = async () => {
    if (!dca.params || loss === null) return;
    setBusy(true);
    setSaid(null);
    const refuse = (code: string) => {
      setBusy(false);
      setSaid(t('newDca.refused', { code, coin: marketName(coin) }));
    };
    if (!usePractice.getState().on || usePractice.getState().elsewhere) enterPractice();
    const [eng, b] = await Promise.all([import('@/lib/practice/engine'), import('@/lib/practice/bots')]);
    b.runBots();
    const began = Date.now();
    for (;;) {
      const p = usePractice.getState();
      if (p.on && !p.elsewhere) {
        void eng.ensureBook(coin);
        if (eng.liveBook(coin) && !eng.bookSettling(coin)) break;
      }
      if (Date.now() - began > 25_000) return refuse(p.on && p.elsewhere ? 'ELSEWHERE' : 'TIMEOUT');
      await new Promise((done) => setTimeout(done, 300));
    }
    const mandate = practiceDcaMandate({ params: dca.params, coin, maxLossUsd: loss, holds: dca.holds ?? 0, days: (dca.days ?? 1) + 1, runId });
    if (!mandate) return refuse('OTHER');
    const answer = b.startPracticeBot({ kind: 'dca', params: dca.params, mandate, risk: dca.risk });
    if (answer) return refuse(typeof answer === 'string' ? answer : answer.code);
    location.assign(href(BOTS_PAGE_PATH));
  };

  const pick = (id: DcaPresetId) => setFields((was) => ({ ...fieldsOfPreset(id), cap: was.cap, stopLine: was.stopLine }));

  return (
    <main className={s.main} data-new-dca="">
      <BotsRuntime />
      {BotsLiveDoor && !demo && (
        <div hidden aria-hidden="true">
          <BotsLiveDoor part="mine" />
        </div>
      )}
      <nav className={s.crumbs}>
        <a href={href(BOTS_PAGE_PATH)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" />
          </svg>
          {t('newDca.back')}
        </a>
        {demo && (
          <span className={s.demoTag}>
            <b>{t('page.demo')}</b>
            {t('page.demoLine')}
          </span>
        )}
      </nav>
      {parsedStrategy.fromStrategy && (
        <div
          data-testid="bot-from-strategy"
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid rgba(153, 69, 255, 0.42)',
            background: 'rgba(153, 69, 255, 0.12)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
            color: '#e5dcff',
          }}
        >
          <strong style={{ color: '#fff' }}>⚑ {parsedStrategy.fromStrategy}</strong>
          <span style={{ opacity: 0.85 }}>{t('page.fromStrategyNote')}</span>
        </div>
      )}
      <div className={s.screen}>
        <section className={s.left} aria-label={t('newDca.chart.label')}>
          <div className={s.mkt}>
            <button type="button" className={s.pair} onClick={() => setSearching(true)} aria-label={`${marketName(coin)}-USD`}>
              <b>{marketName(coin)}-USD</b>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>
            <span className={s.px}>{price ? px(price) : '—'}</span>
            {change !== null && <span className={`${s.chg} ${tone(change)}`}>{signed(change)}</span>}
            <span className={s.stats}>
              <span className={s.st}>
                <small>{t('newDca.head.every')}</small>
                <b>{dca.params ? every(dca.params.everyHours) : '—'}</b>
              </span>
              <span className={s.st}>
                <small>{t('newDca.head.budget')}</small>
                <b>{dca.budget !== null ? usd(dca.budget) : '—'}</b>
              </span>
            </span>
          </div>
          <DcaChart bars={chartBars} price={price} cap={dca.params?.priceCap ?? null} stop={dca.params?.stopLine ?? null} dips={dca.dips.map((x) => x.price)} fills={shownTest?.fills ?? []} period={t('newDca.days', { count: TEST_DAYS })} />
          <div className={s.legend} aria-hidden="true">
            <span>
              <i className={d.lgBuy} />
              {t('newDca.chart.buys')}
            </span>
            <span>
              <i className={d.lgCap} />
              {t('newDca.chart.cap')}
            </span>
            <span>
              <i className={d.lgStop} />
              {t('newDca.chart.stop')}
            </span>
            {dca.dips.length > 0 && (
              <span>
                <i className={d.lgDip} />
                {t('newDca.chart.dips')}
              </span>
            )}
          </div>
        </section>

        <section className={s.form} aria-labelledby="new-dca-title">
          <div className={s.titleRow}>
            <h1 id="new-dca-title" className={s.title}>
              {t('newDca.title')}
            </h1>
            <Info label={about(t('newDca.title'))} wide>
              {t('newDca.lead')}
            </Info>
          </div>

          <Label
            about={t('newDca.readyAbout')}
            label={about(t('newDca.ready'))}
            end={
              <button type="button" className={s.link} aria-expanded={custom} onClick={() => setCustom((v) => !v)}>
                {t('newDca.customize')}
                <svg viewBox="0 0 16 16" aria-hidden="true" data-open={custom ? '' : undefined}>
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </button>
            }
          >
            {t('newDca.ready')}
          </Label>
          <div className={s.cards} role="radiogroup" aria-label={t('newDca.ready')}>
            {DCA_PRESET_IDS.map((id) => {
              const p = fieldsOfPreset(id);
              return (
                <button key={id} type="button" role="radio" aria-checked={fields.preset === id} className={s.card} onClick={() => pick(id)}>
                  <span className={s.cardL}>
                    <span className={s.cardName}>{t(`newDca.preset.${id}`)}</span>
                    <span className={s.cardSub}>{t('newDca.presetSub', { amount: usd(Number(p.amount)), buys: p.buys, every: every(p.everyHours) })}</span>
                    {p.dips && <span className={s.cardSub}>{t('newDca.presetDips', { steps: String(p.dipSteps), share: p.dipShare })}</span>}
                  </span>
                  <span className={s.cardR}>{testWords(tests[id])}</span>
                </button>
              );
            })}
            {fields.preset === null && (
              <div role="radio" aria-checked="true" className={s.card} tabIndex={-1}>
                <span className={s.cardL}>
                  <span className={s.cardName}>{t('newDca.preset.own')}</span>
                  <span className={s.cardSub}>{dca.params ? t('newDca.presetSub', { amount: usd(dca.params.amountUsd), buys: String(dca.params.buys), every: every(dca.params.everyHours) }) : '—'}</span>
                </span>
                <span className={s.cardR}>{testWords(tests.own)}</span>
              </div>
            )}
          </div>

          {custom && (
            <div className={s.own}>
              <Label>{t('newDca.amount')}</Label>
              <label className={s.inp}>
                <span className={s.hidden}>{t('newDca.amount')}</span>
                <input inputMode="decimal" value={fields.amount} onChange={(e) => set({ amount: e.target.value })} />
                <span className={s.unit}>USDC</span>
              </label>
              <Label>{t('newDca.everyLabel')}</Label>
              <div className={d.every} role="radiogroup" aria-label={t('newDca.everyLabel')}>
                {DCA_EVERY.map((hours) => (
                  <button key={hours} type="button" role="radio" aria-checked={fields.everyHours === hours} onClick={() => set({ everyHours: hours })}>
                    {t('newDca.everyShort', { hours: String(hours) })}
                  </button>
                ))}
              </div>
              <Label end={dca.days !== null ? <span className={s.avail}>{t('newDca.days', { count: Math.round(dca.days) })}</span> : null}>{t('newDca.buys')}</Label>
              <label className={s.inp}>
                <span className={s.hidden}>{t('newDca.buys')}</span>
                <input inputMode="numeric" value={fields.buys} onChange={(e) => set({ buys: e.target.value })} />
              </label>
            </div>
          )}

          <div className={s.numbers} aria-live="polite">
            <div className={s.numHead}>{t('newDca.numbers')}</div>
            <div className={s.hero}>
              <small>
                {t('newDca.test')}
                <Info label={about(t('newDca.test'))} wide>
                  {t('newDca.testAbout')}
                </Info>
              </small>
              <span className={s.heroRow}>
                <b className={shownTest ? tone(shownTest.result) : undefined}>{shownTest ? signed(shownTest.result) : '—'}</b>
                <span>{shownTest ? t('newDca.testValue', { buys: shownTest.buys, hold: signed(shownTest.hold) }) : ''}</span>
              </span>
            </div>
            <dl className={s.pairs}>
              <div>
                <dt>{t('newDca.budget')}</dt>
                <dd>{dca.budget !== null ? usd(dca.budget) : '—'}</dd>
                {dca.params && <dd className={s.ddSub}>{t('newDca.presetSub', { amount: usd(dca.params.amountUsd), buys: String(dca.params.buys), every: every(dca.params.everyHours) })}</dd>}
              </div>
              <div>
                <dt>{t('newDca.horizon')}</dt>
                <dd>{dca.days !== null ? t('newDca.days', { count: Math.round(dca.days) }) : '—'}</dd>
              </div>
              <div>
                <dt>
                  {t('newDca.stopLine')}
                  <Info label={about(t('newDca.stopLine'))} wide>
                    {t('newDca.stopLineAbout')}
                  </Info>
                </dt>
                <dd className={s.liq}>{dca.params ? px(dca.params.stopLine) : '—'}</dd>
                {dca.params && price && <dd className={s.ddSub}>{signed(dca.params.stopLine / price - 1)}</dd>}
              </div>
              <div>
                <dt>
                  {t('newDca.worst')}
                  <Info label={about(t('newDca.worst'))} wide align="end">
                    {t('newDca.worstAbout')}
                  </Info>
                </dt>
                <dd>{loss !== null ? `−${usd(loss)}` : '—'}</dd>
              </div>
            </dl>
          </div>

          <details className={s.adv}>
            <summary>
              {t('newDca.advanced')}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </summary>
            <div className={s.advBody}>
              <div className={s.tgRow}>
                <Toggle on={fields.dips} onChange={(on) => set({ dips: on })}>
                  {t('newDca.dips')}
                </Toggle>
                <Info label={about(t('newDca.dips'))} wide align="end">
                  {t('newDca.dipsAbout')}
                </Info>
              </div>
              {fields.dips && (
                <div className={s.row2}>
                  <label className={`${s.inp} ${s.inpSub}`}>
                    <span className={s.inpLbl}>{t('newDca.dipShare')}</span>
                    <input inputMode="decimal" value={fields.dipShare} onChange={(e) => set({ dipShare: e.target.value })} />
                    <span className={s.unit}>%</span>
                  </label>
                  <label className={`${s.inp} ${s.inpSub}`}>
                    <span className={s.inpLbl}>{t('newDca.dipSteps')}</span>
                    <input inputMode="numeric" value={String(fields.dipSteps)} onChange={(e) => set({ dipSteps: Math.max(1, Math.min(5, Math.round(Number(e.target.value) || 1))) })} />
                  </label>
                </div>
              )}
              <div className={s.row2}>
                <label className={`${s.inp} ${s.inpSub}`}>
                  <span className={s.inpLbl}>{t('newDca.cap')}</span>
                  <input inputMode="decimal" placeholder={dca.params ? px(dca.params.priceCap) : ''} value={fields.cap} onChange={(e) => set({ cap: e.target.value, preset: fields.preset })} />
                </label>
                <label className={`${s.inp} ${s.inpSub}`}>
                  <span className={s.inpLbl}>{t('newDca.stopLine')}</span>
                  <input inputMode="decimal" placeholder={dca.params ? px(dca.params.stopLine) : ''} value={fields.stopLine} onChange={(e) => set({ stopLine: e.target.value, preset: fields.preset })} />
                </label>
              </div>
            </div>
          </details>

          {taken && <p className={s.taken}>{t('newDca.taken', { coin: marketName(coin) })}</p>}
          {!taken && problem && <p className={s.problem}>{problem}</p>}
          {said && (
            <p className={s.problem} role="status">
              {said}
            </p>
          )}

          <div className={s.go}>
            {offered ? (
              <>
                <button type="button" className={s.start} disabled={!ready || busy || serverProblem !== null || !serverTerms} onClick={() => serverTerms && setAsking(serverTerms)} data-dca-247="">
                  {t('newDca.start247')}
                </button>
                <button type="button" className={s.quiet} disabled={!ready || busy || !openDemo || elsewhere || taken} onClick={() => void startDemo()}>
                  {busy ? t('newDca.starting') : t('newDca.tryDemo')}
                </button>
              </>
            ) : liveAvailable ? (
              <>
                <button type="button" className={s.start} disabled={!ready || busy || taken || !liveDraft} onClick={() => liveDraft && setLiveStart(liveDraft)} data-dca-live="">
                  {t('newDca.startLive')}
                </button>
                <button type="button" className={s.quiet} disabled={!ready || busy || !openDemo || elsewhere} onClick={() => void startDemo()} data-dca-demo="">
                  {busy ? t('newDca.starting') : t('newDca.tryDemo')}
                </button>
              </>
            ) : (
              <button type="button" className={s.start} disabled={!ready || busy || !openDemo || elsewhere || taken} onClick={() => void startDemo()} data-dca-demo="">
                {busy ? t('newDca.starting') : t('newDca.tryDemo')}
              </button>
            )}
          </div>
          <p className={s.foot}>
            {offered ? t('newDca.foot247') : demo ? t('newDca.inDemo') : liveAvailable ? t('newDca.footLive') : serverMode === 'on' && !onList ? t('newDca.footMarket', { markets: SERVER_MARKETS.join(', ') }) : serverMode === 'on' && read === null ? t('newDca.footConnect') : t('newDca.footSoon')}
          </p>
        </section>
      </div>
      {searching && <MarketSearch onClose={() => setSearching(false)} />}
      {asking && <StartDialog dca={asking} days={keyDays} bot={null} read={read} onClose={() => setAsking(null)} />}
      {liveStart && BotsLiveDoor && <BotsLiveDoor part="dca-start" dca={liveStart} onClose={() => setLiveStart(null)} />}
    </main>
  );
}

/** The screen in the browser: `server` — how the page stands toward RXN's server. */
export function NewDcaBody({ server = 'off' }: { server?: ServerMode }) {
  useServerMode(server);
  return (
    <Suspense fallback={<main className={s.main} />}>
      <NewDca />
    </Suspense>
  );
}
