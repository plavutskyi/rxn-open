'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { Bar, FundingRow } from '@/engine/backtest';
import { SERVER_AGENT_DAY_CHOICES, SERVER_MARKETS, isServerMarket, type ServerMmTerms } from '@/engine/server-bots';
import { marketName } from '@/lib/bots/board';
import { liveCoinTaken } from '@/lib/bots/live-board';
import { useBotsLive } from '@/lib/bots/live-state';
import { MM_BUDGETS, MM_NEAR, MM_NEAR_IDS, MM_RATES, NEW_MM, newMmOf, type NewMmFields } from '@/lib/bots/mm-new';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { keyReady, serverOffered, type ServerMode } from '@/lib/bots/server';
import { useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { history } from '@/lib/practice/history';
import { usePractice } from '@/lib/practice/store';
import { BotsRuntime } from '../bots/runtime';
import { useServerMode, useServerRead } from '../bots/ServerParts';
import { DcaChart } from '../dca/DcaChart';
import { StartDialog } from '../grid/Run247';
import { Info } from '../Info';
import s from '../grid/new-grid.module.css';
import d from '../dca/dca.module.css';
import m from './mm.module.css';

const MarketSearch = dynamic(() => import('../desk/MarketSearch').then((m) => m.MarketSearch), { ssr: false });

const DAY = 86_400_000;
const HISTORY_DAYS = 30;
/** The chart's candles: six hours put together, about 120 over the 30 days. */
const CANDLE_HOURS = 6;

type History = Readonly<{ coin: string; bars: readonly Bar[]; funding: readonly FundingRow[] }> | 'failed' | null;

/** The market's last 30 days of hourly candles and funding: what the chart draws and the worst case's funding is read from. */
function useHistory(coin: string): History {
  const [h, setH] = useState<History>(null);
  useEffect(() => {
    let live = true;
    setH(null);
    history(coin, HISTORY_DAYS).then(
      (got) => live && setH({ coin, bars: got.bars, funding: got.funding }),
      () => live && setH('failed'),
    );
    return () => {
      live = false;
    };
  }, [coin]);
  return h;
}

function barsEvery(bars: readonly Bar[], hours: number): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < bars.length; i += hours) {
    const part = bars.slice(i, i + hours);
    if (part.length === 0) continue;
    out.push({ t: part[0]!.t, o: part[0]!.o, h: Math.max(...part.map((b) => b.h)), l: Math.min(...part.map((b) => b.l)), c: part[part.length - 1]!.c });
  }
  return out;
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

function NewMm() {
  const t = useT('bots');
  const f = useFormat();
  const href = useHref();
  const params = useSearchParams();
  const [fields, setFields] = useState<NewMmFields>(NEW_MM);
  const set = (patch: Partial<NewMmFields>) => setFields((was) => ({ ...was, ...patch }));
  const [other, setOther] = useState(false);
  const [searching, setSearching] = useState(false);
  const [asking, setAsking] = useState<ServerMmTerms | null>(null);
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
  const serverMode = useServerBots((st) => st.mode);
  const read = useServerBots((st) => st.read);
  useServerRead();
  const h = useHistory(coin);
  const hist = h && h !== 'failed' && h.coin === coin ? h : null;

  const szDecimals = known?.szDecimals ?? 5;
  const now = Date.now();
  /* The funding its worst case counts against it, either way: the 30 days' own average. */
  const fundingPerHour = hist && hist.funding.length ? hist.funding.reduce((n, r) => n + r.rate, 0) / hist.funding.length : 0;
  /* The key «RXN 24/7» as the account holds it — or a new week's, as its start would ask. */
  const keyUntil = read?.key && keyReady(read.key, now) && read.key.validUntil !== null ? read.key.validUntil : now + SERVER_AGENT_DAY_CHOICES[0] * DAY;
  const mm = useMemo(() => newMmOf(fields, { coin, price, szDecimals, fundingPerHour, keyUntil, now }), [fields, coin, price, szDecimals, fundingPerHour, keyUntil, now]);

  const onList = isServerMarket(coin);
  const offered = serverOffered(serverMode, read, demo) && onList;
  const taken = liveCoinTaken(coin, { grids: liveGrids, runs: liveRuns, copies: liveCopies, servers: read?.bots ?? [], serverDcas: read?.dcas ?? [], serverMms: read?.mms ?? [] });

  const usd = (v: number, cents = false) => f.usd(v, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const pct = (v: number, digits = 1) => f.percent(v, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (v: number) => (Math.abs(v) < 0.0005 ? pct(0) : `${v > 0 ? '+' : '−'}${pct(Math.abs(v))}`);
  const tone = (v: number) => (Math.abs(v) < 0.0005 ? s.flat : v > 0 ? s.up : s.down);
  const about = (what: string) => t('newMm.about', { what });
  const change = price !== null && dayAgo ? price / dayAgo - 1 : null;
  const widthShare = (Number(fields.widthPct) || 0) / 100;

  const chartBars = useMemo(() => {
    if (!hist || hist.bars.length === 0) return [];
    const to = hist.bars[hist.bars.length - 1]!.t + 3_600_000;
    return barsEvery(
      hist.bars.filter((b) => b.t >= to - HISTORY_DAYS * DAY),
      CANDLE_HOURS,
    );
  }, [hist]);

  const problem = mm.problem && mm.problem !== 'NO_PRICE' ? t(`newMm.problem.${mm.problem}`) : null;
  const budgetPicked = MM_BUDGETS.find((b) => String(b) === fields.budget.trim()) ?? null;

  return (
    <main className={s.main} data-new-mm="">
      <BotsRuntime />
      <nav className={s.crumbs}>
        <a href={href(BOTS_PAGE_PATH)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" />
          </svg>
          {t('newMm.back')}
        </a>
      </nav>
      <div className={s.screen}>
        <section className={s.left} aria-label={t('newMm.band')}>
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
                <small>{t('newMm.budget')}</small>
                <b>{mm.notionalUsd !== null ? usd(Number(fields.budget) || 0) : '—'}</b>
              </span>
              <span className={s.st}>
                <small>{t('newMm.worst')}</small>
                <b>{mm.lossUsd !== null ? `−${usd(mm.lossUsd, true)}` : '—'}</b>
              </span>
            </span>
          </div>
          <DcaChart bars={chartBars} price={price} cap={mm.upper} stop={mm.lower} dips={[]} fills={[]} period={t('newDca.days', { count: HISTORY_DAYS })} label={`${t('newMm.title')} · ${t('newMm.band')}`} />
          <div className={s.legend} aria-hidden="true">
            <span>
              <i className={d.lgCap} />
              {t('newMm.band')}
            </span>
          </div>
        </section>

        <section className={s.form} aria-labelledby="new-mm-title">
          <div className={s.titleRow}>
            <h1 id="new-mm-title" className={s.title}>
              {t('newMm.title')}
            </h1>
            <Info label={about(t('newMm.title'))} wide>
              {t('newMm.lead')}
            </Info>
          </div>

          <Label about={t('newMm.budgetAbout')} label={about(t('newMm.budget'))}>
            {t('newMm.budget')}
          </Label>
          <div className={d.every} role="radiogroup" aria-label={t('newMm.budget')}>
            {MM_BUDGETS.map((b) => (
              <button
                key={b}
                type="button"
                role="radio"
                aria-checked={!other && budgetPicked === b}
                onClick={() => {
                  setOther(false);
                  set({ budget: String(b) });
                }}
              >
                {usd(b)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={other || budgetPicked === null} onClick={() => setOther(true)}>
              {t('newMm.other')}
            </button>
          </div>
          {(other || budgetPicked === null) && (
            <label className={s.inp}>
              <span className={s.hidden}>{t('newMm.budget')}</span>
              <input inputMode="decimal" value={fields.budget} onChange={(e) => set({ budget: e.target.value })} data-mm-budget="" />
              <span className={s.unit}>USDC</span>
            </label>
          )}

          <Label about={t('newMm.nearAbout')} label={about(t('newMm.near'))}>
            {t('newMm.near')}
          </Label>
          <div className={s.cards} role="radiogroup" aria-label={t('newMm.near')}>
            {MM_NEAR_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={fields.near === id} className={s.card} onClick={() => set({ near: id })}>
                <span className={s.cardL}>
                  <span className={s.cardName}>{t(`newMm.nearOpt.${id}`)}</span>
                  <span className={s.cardSub}>{t(`newMm.nearSub.${id}`, { share: pct(MM_NEAR[id] / 10_000, 2) })}</span>
                </span>
              </button>
            ))}
          </div>

          <div className={s.numbers} aria-live="polite">
            <div className={s.numHead}>{t('newMm.numbers')}</div>
            <div className={s.hero}>
              <small>
                {t('newMm.fees')}
                <Info label={about(t('newMm.fees'))} wide>
                  {t('newMm.feesAbout', { maker: pct(MM_RATES.makerRate, 3), rxn: pct(MM_RATES.rxnRate, 2) })}
                </Info>
              </small>
              <span className={s.heroRow}>
                <b data-mm-fees="">{usd(mm.feesPer100k)}</b>
              </span>
            </div>
            <dl className={s.pairs}>
              <div>
                <dt>
                  {t('newMm.band')}
                  <Info label={about(t('newMm.band'))} wide>
                    {t('newMm.bandAbout')}
                  </Info>
                </dt>
                <dd>{mm.lower !== null && mm.upper !== null ? `${px(mm.lower)} – ${px(mm.upper)}` : '—'}</dd>
                {widthShare > 0 && <dd className={s.ddSub}>±{pct(widthShare)}</dd>}
              </div>
              <div>
                <dt>{t('newMm.order')}</dt>
                <dd>{mm.quoteUsd !== null ? usd(mm.quoteUsd) : '—'}</dd>
              </div>
              <div>
                <dt>
                  {t('newMm.worst')}
                  <Info label={about(t('newMm.worst'))} wide align="end">
                    {t('newMm.worstAbout')}
                  </Info>
                </dt>
                <dd className={s.liq} data-mm-loss="">
                  {mm.lossUsd !== null ? `−${usd(mm.lossUsd, true)}` : '—'}
                </dd>
              </div>
              <div>
                <dt>{t('newMm.margin')}</dt>
                <dd>{mm.marginUsd !== null ? usd(mm.marginUsd, true) : '—'}</dd>
              </div>
            </dl>
          </div>

          <details className={s.adv}>
            <summary>
              {t('newMm.advanced')}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </summary>
            <div className={`${s.advBody} ${m.advStack}`}>
              <div className={s.row2}>
                <div className={m.field}>
                  <span className={m.fieldLbl}>
                    {t('newMm.width')}
                  </span>
                  <label className={s.inp}>
                    <span className={s.hidden}>{t('newMm.width')}</span>
                    <input inputMode="decimal" value={fields.widthPct} onChange={(e) => set({ widthPct: e.target.value })} data-mm-width="" />
                    <span className={s.unit}>%</span>
                  </label>
                </div>
                <div className={m.field}>
                  <span className={m.fieldLbl}>
                    {t('newMm.order')}
                  </span>
                  <label className={s.inp}>
                    <span className={s.hidden}>{t('newMm.order')}</span>
                    <input inputMode="decimal" placeholder={mm.quoteUsd !== null ? String(mm.quoteUsd) : ''} value={fields.quote} onChange={(e) => set({ quote: e.target.value })} />
                    <span className={s.unit}>USDC</span>
                  </label>
                </div>
              </div>
              <div className={m.field}>
                <Label about={t('newMm.sideAbout')} label={about(t('newMm.side'))}>
                  {t('newMm.side')}
                </Label>
                <div className={m.choices} role="radiogroup" aria-label={t('newMm.side')}>
                  {(['neutral', 'long', 'short'] as const).map((b) => (
                    <button key={b} type="button" role="radio" aria-checked={fields.bias === b} onClick={() => set({ bias: b })}>
                      {t(`newMm.sideOpt.${b}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className={s.row2}>
                <div className={m.field}>
                  <span className={m.fieldLbl}>
                    {t('newMm.pause')}
                    <Info label={about(t('newMm.pause'))} wide>
                      {t('newMm.pauseAbout')}
                    </Info>
                  </span>
                  <label className={s.inp}>
                    <span className={s.hidden}>{t('newMm.pause')}</span>
                    <input inputMode="decimal" value={fields.pausePct} onChange={(e) => set({ pausePct: e.target.value })} />
                    <span className={s.unit}>%</span>
                  </label>
                </div>
                <div className={m.field}>
                  <span className={m.fieldLbl}>
                    {t('newMm.target')}
                  </span>
                  <label className={s.inp}>
                    <span className={s.hidden}>{t('newMm.target')}</span>
                    <input inputMode="decimal" placeholder={t('newMm.targetNone')} value={fields.target} onChange={(e) => set({ target: e.target.value })} />
                    <span className={s.unit}>USDC</span>
                  </label>
                </div>
              </div>
              <Label>{t('newMm.leverage')}</Label>
              <div className={d.every} role="radiogroup" aria-label={t('newMm.leverage')}>
                {([1, 2] as const).map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={fields.leverage === l} onClick={() => set({ leverage: l })}>
                    {l}×
                  </button>
                ))}
              </div>
            </div>
          </details>

          {taken && <p className={s.taken}>{t('newMm.taken', { coin: marketName(coin) })}</p>}
          {!taken && problem && <p className={s.problem}>{problem}</p>}

          <div className={s.go}>
            <button type="button" className={s.start} disabled={!offered || taken || !mm.terms} onClick={() => mm.terms && setAsking(mm.terms)} data-mm-247="">
              {t('newMm.start247')}
            </button>
          </div>
          <p className={s.foot}>{offered ? t('newMm.foot247') : serverMode === 'on' && !onList ? t('newMm.footMarket', { markets: SERVER_MARKETS.join(', ') }) : serverMode === 'on' && read === null ? t('newMm.footConnect') : t('newMm.footSoon')}</p>
        </section>
      </div>
      {searching && <MarketSearch onClose={() => setSearching(false)} />}
      {asking && <StartDialog mm={asking} days={SERVER_AGENT_DAY_CHOICES[0]} bot={null} read={read} onClose={() => setAsking(null)} />}
    </main>
  );
}

/** The screen in the browser: `server` — how the page stands toward RXN's server. */
export function NewMmBody({ server = 'off' }: { server?: ServerMode }) {
  useServerMode(server, true);
  return (
    <Suspense fallback={<main className={s.main} />}>
      <NewMm />
    </Suspense>
  );
}
