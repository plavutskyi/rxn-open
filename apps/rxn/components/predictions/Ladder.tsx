'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { LADDER_RXN_RATE, ladderMinBudget, ladderSettleRate, ladderSummary, type LadderOutcome } from '@/engine/bots/ladder';
import { PREDICT_LADDER, predictLadderPlan, predictLadderStake } from '@/engine/predict-ladder';
import { aggOutcome, isAggEvent, venueName } from '@/lib/predictions/agg-event';
import { readAggEvent, useAggStatus, usePredictions2 } from '@/lib/predictions/agg-feed';
import { LIVE_FEE_BIPS_DEFAULT, liveCents, liveChecking, liveView, type LivePick, type LiveRun, type LiveStartProblem } from '@/lib/predictions/bots/live';
import { holdEvent, liveForm } from '@/lib/predictions/bots/form';
import { liveActive, useLiveBot } from '@/lib/predictions/bots/live-run';
import { HL_ABLE, useHlBot } from '@/lib/predictions/bots/hl-run';
import type { HlTrade } from '@/lib/predictions/bots/hl-door';
import { HL_TAG, hlMarkets, hlView, rankHlMarkets, type HlMarketFit, type HlRow, type HlRun, type HlStartProblem } from '@/lib/predictions/bots/hl';
import { HL_LADDER, hlLadderParams, hlMinBudget, hlPreview } from '@/engine/predict-ladder-hl';
import type { LadderPlace } from '@/engine/bots/ladder';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { LadderChart } from './LadderChart';
import { appModeOf, type AggAppMode } from '@/lib/predictions/bots/wire';
import { cents, centsExact } from '@/lib/predictions/chance';
import { clockWords, priceWords } from '@/lib/predictions/fast';
import { holdTop } from '@/lib/predictions/feed';
import { daySpent, LADDER_HIGH, ladderMarkets, ladderParams, ladderRungs, ladderView, pickLadderMarket, previewLadder, topsFromMid, type LadderLast, type LadderRun, type LadderRung, type LadderStartProblem } from '@/lib/predictions/ladder';
import { useLadder } from '@/lib/predictions/ladder-run';
import { underlyingName } from '@/lib/predictions/names';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { hasBook, usePredictions } from '@/lib/predictions/store';
import { Info } from '../Info';
import { useNow, useWords } from './parts';
import s from './ladder.module.css';
import p from './predictions.module.css';

/** What a typed sum keeps: digits and one point. */
const typing = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
const QUICK = [50, 100, 200, 500] as const;
/** Rungs a side the screen draws before «+N more»: a run's, and the start's on a desk (a phone shows the start's count and figures instead). */
const SHOWN = 8;
const SHOWN_AT_START = 3;
/** How long the start waits for a market's first price before it says none came. */
const PRICE_WAIT_MS = 8_000;

/** The bot's name, «Demo», and what it does in one sentence — above the interactive studio chart. */
function Intro() {
  const t = useT('ladderBot');
  return (
    <header className={s.intro}>
      <h2 className={s.h}>
        {t('title')}
        <span className={s.demo}>{t('demo')}</span>
      </h2>
      <p className={s.lead}>{t('lead')}</p>
    </header>
  );
}

/**
 * The market list in the site's own look, not the system's: each short question with where its Yes stands and
 * how long it has left. A listbox under a button — arrows, Home and End move, Enter picks, Escape and a tap beside it
 * close; every row 56 px, a finger's.
 */
function MarketPicker({ labelId, events, value, now, onPick, meta, placeholder, fitMap }: { labelId: string; events: readonly PredictionEvent[]; value: string | null; now: number; onPick: (id: string) => void; meta?: (e: PredictionEvent) => ReactNode; placeholder?: string; fitMap?: ReadonlyMap<string, HlMarketFit> }) {
  const t = useT('ladderBot');
  const tp = useT('predictPro');
  const words = useWords();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /* Nothing picked (`value` null): the button says so, and no row is ticked. */
  const chosen = value === null ? null : (events.find((e) => e.id === value) ?? events[0] ?? null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', off);
    setActive(Math.max(0, events.findIndex((e) => e.id === value)));
    list.current?.focus();
    return () => document.removeEventListener('pointerdown', off);
    // Only on opening: the list's clock ticks every second, the place in it does not jump.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-at="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);
  const pick = (e: PredictionEvent) => {
    onPick(e.id);
    setOpen(false);
    button.current?.focus();
  };
  const keys = (e: KeyboardEvent<HTMLUListElement>) => {
    const last = events.length - 1;
    const move: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last, PageDown: Math.min(last, active + 5), PageUp: Math.max(0, active - 5) };
    if (e.key in move) {
      e.preventDefault();
      setActive(move[e.key]!);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const at = events[active];
      if (at) pick(at);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      setOpen(false);
      if (e.key === 'Escape') button.current?.focus();
    }
  };
  const row = (e: PredictionEvent) => {
    const m = e.markets[0];
    const fit = fitMap?.get(e.id);
    return (
      <>
        <span className={s.optHeadLine}>
          <span className={s.optTitle}>{e.title}</span>
          {fit === 'best' && <span className={s.fitPill}>{tp('ladderPro.bestFit')}</span>}
        </span>
        <span className={s.optMeta}>
          {m && m.mid !== null && (
            <span className={s.num}>
              {m.yes.label} {cents(m.mid)} · {m.no.label} {cents(1 - m.mid)}
            </span>
          )}
          {e.volume !== null && e.volume > 0 && <span className={s.num}>{formatUsdCompact(e.volume)}</span>}
          {meta ? (
            meta(e)
          ) : (
            <span>
              {t('run.endsIn')} <b className={s.num}>{clockWords(Math.max(0, e.closesAt! - now), words)}</b>
            </span>
          )}
        </span>
      </>
    );
  };
  return (
    <div ref={box} className={s.picker}>
      <button ref={button} type="button" className={s.pickerButton} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${labelId} ${id}-now`} onClick={() => setOpen((o) => !o)}>
        <span id={`${id}-now`} className={s.optWords}>
          {chosen ? row(chosen) : <span className={s.optTitle}>{placeholder}</span>}
        </span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <ul ref={list} className={s.options} role="listbox" tabIndex={-1} aria-labelledby={labelId} aria-activedescendant={`${id}-o${active}`} onKeyDown={keys}>
          {events.map((e, i) => (
            <li key={e.id} id={`${id}-o${i}`} data-at={i} role="option" aria-selected={e.id === chosen?.id} className={`${s.option} ${i === active ? s.optionActive : ''}`} onPointerEnter={() => setActive(i)} onClick={() => pick(e)}>
              <span className={s.optWords}>{row(e)}</span>
              {e.id === chosen?.id && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The figures a sum would stand as, while this market's price is still being read: their shape, shimmering — never a sentence of waiting. */
function PlanSkeleton() {
  const t = useT('ladderBot');
  return (
    <div className={s.planSkeleton} role="status" aria-busy="true">
      <span className="sr-only">{t('setup.planWaiting')}</span>
      <i className={s.shimmer} style={{ width: '88%' }} />
      <i className={s.shimmer} style={{ width: '62%' }} />
      <i className={s.shimmer} style={{ height: 66, marginTop: 6 }} />
    </div>
  );
}

/**
 * The last run in Demo that ended, on the start: its question, which side won, what it paid and the net — the
 * engine's figures from the shares it bought (`ladderSummary`), a loss in red with its sign as plainly as a gain in green.
 */
function LastRun({ last }: { last: LadderLast }) {
  const t = useT('ladderBot');
  const { f } = useWords();
  const summary = useMemo(() => ladderSummary(last.fills, last.feeScale, last.result), [last]);
  const won = last.result === 'yes' ? last.yes : last.result === 'no' ? last.no : null;
  return (
    <section className={s.lastRun} aria-label={t('last.title')}>
      <header className={s.lastHead}>
        <b>{t('last.title')}</b>
        <span>{t('last.ended', { date: f.date(last.endedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</span>
      </header>
      <p className={s.lastQuestion}>{last.title}</p>
      <p className={s.lastResult}>{won ? t('result.won', { side: won }) : t('result.unknown')}</p>
      <dl className={s.lastFacts}>
        <div>
          <dt>{t('result.paid')}</dt>
          <dd className={s.num}>{f.usd(summary.boughtUsd)}</dd>
        </div>
        {summary.settled ? (
          <>
            <div>
              <dt>{t('result.payout')}</dt>
              <dd className={s.num}>{f.usd(summary.settled.payoutUsd)}</dd>
            </div>
            <div className={s.lastNet}>
              <dt>{t('result.net')}</dt>
              <dd>
                <Net usd={summary.settled.netUsd} />
              </dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>{t('run.ifWins', { side: last.yes })}</dt>
              <dd>
                <Net usd={summary.ifYes.netUsd} />
              </dd>
            </div>
            <div>
              <dt>{t('run.ifWins', { side: last.no })}</dt>
              <dd>
                <Net usd={summary.ifNo.netUsd} />
              </dd>
            </div>
          </>
        )}
      </dl>
    </section>
  );
}

/** One side's rungs, the dearest first: what rests and what was bought. */
function Side({ name, tone, rungs, most }: { name: string; tone: 'yes' | 'no'; rungs: readonly LadderRung[]; most: number }) {
  const t = useT('ladderBot');
  const shown = rungs.slice(0, most);
  return (
    <div className={s.side}>
      <b className={tone === 'yes' ? s.yes : s.no}>{name}</b>
      <ul>
        {shown.map((r) => (
          <li key={`${r.state}${r.price}`} className={r.state === 'bought' ? s.bought : undefined} aria-label={t(r.state === 'bought' ? 'run.rungBought' : 'run.rungResting', { price: centsExact(r.price), shares: String(r.shares) })}>
            <span>{centsExact(r.price)}</span>
            <span>× {r.shares}</span>
            {r.state === 'bought' && (
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
            )}
          </li>
        ))}
        {rungs.length === 0 && <li className={s.none}>—</li>}
      </ul>
      {rungs.length > most && <small>{t('run.more', { count: String(rungs.length - most) })}</small>}
    </div>
  );
}

function Ladders({ run, most = SHOWN }: { run: Pick<LadderRun, 'resting' | 'fills' | 'yes' | 'no'>; most?: number }) {
  const t = useT('ladderBot');
  const rungs = useMemo(() => ladderRungs(run), [run]);
  return (
    <div className={s.ladders} role="group" aria-label={t('run.rungs')}>
      <Side name={run.yes.label} tone="yes" rungs={rungs.yes} most={most} />
      <Side name={run.no.label} tone="no" rungs={rungs.no} most={most} />
    </div>
  );
}

/** What stays behind «i»: how the paper fills, the fees counted, how the result is read, the risk. */
function HowItCounts({ market, feeScale }: { market: string; feeScale: number | null }) {
  const t = useT('ladderBot');
  const { f } = useWords();
  const pct = (rate: number) => f.percent(rate, { maximumFractionDigits: 2 });
  return (
    <Info label={t('info.label')} wide>
      <span className={s.info}>
        <span>{t('info.fills')}</span>
        <span>{t('info.fees', { rxn: pct(LADDER_RXN_RATE), venue: pct(ladderSettleRate(feeScale)) })}</span>
        <span>{t('info.result', { market })}</span>
        <span>{t('info.risk')}</span>
        <span>{t('info.local')}</span>
      </span>
    </Info>
  );
}

/** A net with its sign: a loss reads as plainly as a gain. */
function Net({ usd }: { usd: number }) {
  const { f } = useWords();
  const flat = Math.abs(usd) < 0.005;
  return <span className={`${s.num} ${flat ? '' : usd > 0 ? s.yes : s.no}`}>{flat ? f.usd(0) : `${usd > 0 ? '+' : '−'}${f.usd(Math.abs(usd))}`}</span>;
}

/**
 * What the first orders come to, before the start, whichever side wins — the engine's figures (`ladderOpening`): the first
 * order of each side filled (equal dollars are unequal shares, so one result is up and the other down), and the dearer one
 * filled alone (all it cost, against what a dear share has left to pay).
 */
function Opening({ rows, yes, no }: { rows: readonly (readonly [string, LadderOutcome])[]; yes: string; no: string }) {
  const t = useT('ladderBot');
  return (
    <table className={s.opening}>
      <thead>
        <tr>
          <th scope="col">{t('setup.ifFilled')}</th>
          <th scope="col" className={s.yes}>
            {t('setup.wins', { side: yes })}
          </th>
          <th scope="col" className={s.no}>
            {t('setup.wins', { side: no })}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, outcome]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>
              <Net usd={outcome.ifYesUsd} />
            </td>
            <td>
              <Net usd={outcome.ifNoUsd} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The start: a market, one sum, one button — synchronized with the live studio chart beside it. */
function Setup({ onPreview }: { onPreview?: (info: Readonly<{ event: PredictionEvent | null; place: readonly LadderPlace[]; rate: number }>) => void }) {
  const id = useId();
  const t = useT('ladderBot');
  const words = useWords();
  const { f } = words;
  const now = useNow(1000);
  const events = usePredictions((st) => st.events);
  const status = usePredictions((st) => st.status);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const tops = usePredictions((st) => st.tops);
  const record = useLadder((st) => st.record);
  /* The list moves once a minute, not once a second: a choice is not pulled from under a finger. */
  const minute = Math.floor(now / 60_000);
  const baseListed = useMemo(() => ladderMarkets(dayRead ? events.filter(hasBook) : events, minute * 60_000), [events, dayRead, minute]);
  const rankedDemo = useMemo(() => rankHlMarkets(baseListed, tops, minute * 60_000), [baseListed, tops, minute]);
  const listed = useMemo(() => (rankedDemo.length > 0 ? rankedDemo.map((r) => r.event) : baseListed), [rankedDemo, baseListed]);
  const fitMap = useMemo(() => new Map(rankedDemo.map((r) => [r.event.id, r.fit] as const)), [rankedDemo]);
  const targetId = usePredictions((st) => st.ladderTarget);
  const [picked, setPicked] = useState<string | null>(() => targetId);
  useEffect(() => {
    if (!targetId) return;
    setPicked(targetId);
    usePredictions.getState().clearLadderTarget();
  }, [targetId]);
  /* The clean tab: a market the board chose itself that its live book shows one-sided is passed over once — the
     first screen never opens on «pick another market». A market the person picked stays, whatever its book. */
  const v2 = usePredictions2();
  const [passed, setPassed] = useState<ReadonlySet<string>>(() => new Set());
  const markets = useMemo(() => (picked === null && passed.size > 0 ? listed.filter((e) => !passed.has(e.id)) : listed), [picked, passed, listed]);
  /* Not chosen yet: the highest-scored balanced liquid market first, never a dead 99¢ contract. */
  const event = useMemo(() => pickLadderMarket(markets, picked, (m) => topsFromMid(m.mid)), [markets, picked]);
  const market = event?.markets[0] ?? null;
  const [amount, setAmount] = useState('200');
  const [refused, setRefused] = useState<LadderStartProblem | null>(null);
  const yes = market?.yes.coin;
  const no = market?.no.coin;
  useEffect(() => {
    if (!yes || !no) return;
    const release = [holdTop(yes), holdTop(no, false)];
    return () => release.forEach((r) => r());
  }, [yes, no]);
  const budget = Number(amount) || 0;
  /* The preview follows the book and the sum, not the clock's every second. */
  const at = minute * 60_000;
  const preview = useMemo(() => previewLadder(record, event, budget, { yes: market ? (tops[market.yes.coin] ?? null) : null, no: market ? (tops[market.no.coin] ?? null) : null }, at), [record, event, budget, market, tops, at]);
  const problem = refused ?? preview.problem;
  const badAuto = picked === null && refused === null && (preview.problem === 'ONE_SIDED') && event !== null ? event.id : null;
  useEffect(() => {
    if (badAuto !== null) setPassed((was) => new Set([...was, badAuto]));
  }, [badAuto]);
  useEffect(() => {
    onPreview?.({
      event,
      place: preview.rungs.map((r) => ({
        key: r.key,
        side: r.side,
        coin: market ? (r.side === 'yes' ? market.yes.coin : market.no.coin) : '',
        price: r.price,
        shares: r.shares,
        usd: r.price * r.shares,
      })),
      rate: LADDER_RXN_RATE,
    });
  }, [event, market, preview.rungs, onPreview]);
  const tp = useT('predictions');
  /* No ladder drawn and nothing wrong: the price is still on its way (a skeleton), or no one quotes this market (said). */
  const priceRead = market !== null && (tops[market.yes.coin] !== undefined || tops[market.no.coin] !== undefined);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    const id = setTimeout(() => setLate(true), PRICE_WAIT_MS);
    return () => clearTimeout(id);
  }, [yes]);
  const reading = problem === null && preview.rungs.length === 0 && !priceRead && !late;
  /* What the line under the sum says is what would stand: each side's orders counted, and what they take together. */
  const placed = useMemo(() => ({ yes: preview.rungs.filter((o) => o.side === 'yes').length, no: preview.rungs.filter((o) => o.side === 'no').length, usd: preview.rungs.reduce((sum, o) => sum + o.usd, 0) }), [preview.rungs]);
  const alone = preview.opening.alone;
  const opening: (readonly [string, LadderOutcome])[] = [
    ...(preview.opening.both ? [[t('setup.both'), preview.opening.both] as const] : []),
    ...(alone && market ? [[t('setup.alone', { side: alone.side === 'yes' ? market.yes.label : market.no.label, price: centsExact(alone.price) }), alone] as const] : []),
  ];
  const spent = daySpent(record, now);
  const min = f.usd(ladderMinBudget());
  const said = (p: LadderStartProblem) => (p === 'BUDGET' ? t('problems.BUDGET', { min }) : p === 'DAY_SPENT' ? t('problems.DAY_SPENT', { spent: f.usd(spent) }) : p === 'NO_MARKET' ? t('problems.NO_MARKET') : p === 'ONE_SIDED' ? t('problems.ONE_SIDED', { price: centsExact(LADDER_HIGH) }) : t('problems.OTHER'));
  const order = event && market ? f.usd(ladderParams({ yes: market.yes, no: market.no, feeScale: market.feeScale, budgetUsd: budget }).orderUsd, { maximumFractionDigits: 0 }) : '';
  const type = (value: string) => {
    setAmount(typing(value));
    setRefused(null);
  };

  if (!event || !market)
    return (
      <div className={`${s.card} ${s.setup}`}>
        <p className={s.empty} aria-busy={events.length === 0 || undefined}>
          {events.length === 0 && status !== 'down' ? t('setup.reading') : t('setup.none')}
        </p>
        <p className={s.badge}>{t('badge')}</p>
      </div>
    );
  return (
    <div className={`${s.card} ${s.setup}`}>
      <div className={s.field}>
        <span id={`${id}-market`}>{t('setup.market')}</span>
        <MarketPicker
          labelId={`${id}-market`}
          events={listed}
          value={event.id}
          now={now}
          fitMap={fitMap}
          onPick={(picked) => {
            setPicked(picked);
            setRefused(null);
          }}
        />
      </div>
      <div className={s.field}>
        <label htmlFor={`${id}-budget`}>{t('setup.budget')}</label>
        <div className={s.money}>
          <span aria-hidden="true">$</span>
          <input id={`${id}-budget`} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => type(e.target.value)} aria-describedby={`${id}-hint`} />
        </div>
        <div className={s.quick}>
          {QUICK.map((q) => (
            <button key={q} type="button" aria-pressed={budget === q} onClick={() => type(String(q))}>
              {f.usd(q, { maximumFractionDigits: 0 })}
            </button>
          ))}
        </div>
        <small id={`${id}-hint`}>{spent > 0 ? t('setup.daySpent', { spent: f.usd(spent) }) : t('setup.budgetHint', { min })}</small>
      </div>
      {reading ? (
        <PlanSkeleton />
      ) : (
        <p className={problem ? s.problem : s.plan} role={problem ? 'alert' : undefined}>
          {problem ? said(problem) : preview.rungs.length > 0 ? t('setup.plan', { yes: String(placed.yes), yesSide: market.yes.label, no: String(placed.no), noSide: market.no.label, total: f.usd(placed.usd), order }) : t('setup.noQuote')}
        </p>
      )}
      {/* The rungs a sum would stand as — on a desk; a phone keeps the count above and the figures below in sight with the button. */}
      {preview.rungs.length > 0 && !problem && (
        <div className={s.preview}>
          <Ladders run={{ resting: preview.rungs.map((o) => ({ id: o.key, side: o.side, price: o.price, shares: o.shares })), fills: [], yes: market.yes, no: market.no }} most={SHOWN_AT_START} />
        </div>
      )}
      {!problem &&
        opening.length > 0 &&
        (v2 ? (
          /* The clean tab: what each side's first fill would leave, behind Details — the plan line and Start stay in sight. */
          <details className={p.cleanMore}>
            <summary>{tp('v2.details')}</summary>
            <Opening rows={opening} yes={market.yes.label} no={market.no.label} />
          </details>
        ) : (
          <Opening rows={opening} yes={market.yes.label} no={market.no.label} />
        ))}
      <button type="button" className={s.cta} disabled={problem !== null} onClick={() => setRefused(useLadder.getState().start(event, budget))}>
        {t('setup.start')}
      </button>
      <p className={s.badge}>
        {t('badge')}
        <HowItCounts market={underlyingName(event.subject.underlying ?? undefined)} feeScale={market.feeScale} />
      </p>
    </div>
  );
}

/** A run: on, stopped, or settled with its summary. */
function Run({ run }: { run: LadderRun }) {
  const t = useT('ladderBot');
  const words = useWords();
  const { f } = words;
  const now = useNow(1000);
  const view = ladderView(run, now);
  const { summary, away } = view;
  const market = underlyingName(run.underlying);
  const settled = run.ended !== null;
  const won = run.ended?.result ?? null;
  const fee = (v: number) => (v > 0 && v < 0.01 ? f.usd(v, { maximumFractionDigits: 3 }) : f.usd(v));
  return (
    <div className={s.card}>
      <header className={s.head}>
        <h2 className={s.h}>
          {t('title')}
          <span className={s.demo}>{t('demo')}</span>
        </h2>
        <p className={s.question}>{run.title}</p>
      </header>
      <div className={s.status}>
        <span className={`${s.phase} ${s[view.phase] ?? ''}`} role="status">
          {settled ? (won ? t('result.won', { side: won === 'yes' ? run.yes.label : run.no.label }) : t('result.unknown')) : t(`phase.${view.phase}`, { price: centsExact(LADDER_HIGH) })}
        </span>
        {!settled && now < run.closesAt && (
          <span className={s.clock}>
            <small>{t('run.endsIn')}</small>
            <b className={s.num}>{clockWords(run.closesAt - now, words)}</b>
          </span>
        )}
      </div>
      {settled && run.ended!.price !== null && <p className={s.plan}>{t('result.price', { market, price: `$${priceWords(run.ended!.price)}`, target: `$${priceWords(run.target)}` })}</p>}
      {settled && won === null && <p className={s.plan}>{t('result.unknownHint')}</p>}

      <dl className={s.facts}>
        {!settled && (
          <div>
            <dt>{t('run.resting')}</dt>
            <dd className={s.num}>{t('run.restingValue', { count: view.restingCount, usd: f.usd(view.restingUsd) })}</dd>
          </div>
        )}
        <div>
          <dt>{t('run.bought')}</dt>
          <dd className={s.num}>{t('run.boughtValue', { yes: String(summary.shares.yes), yesSide: run.yes.label, no: String(summary.shares.no), noSide: run.no.label })}</dd>
        </div>
        <div>
          <dt>{settled ? t('result.paid') : t('run.paid')}</dt>
          <dd className={s.num}>{f.usd(summary.boughtUsd)}</dd>
        </div>
        {!settled && (
          <div>
            <dt>{t('run.left')}</dt>
            <dd className={s.num}>{f.usd(view.leftUsd)}</dd>
          </div>
        )}
        {summary.settled ? (
          <>
            <div>
              <dt>{t('result.feeRxn')}</dt>
              <dd className={s.num}>{fee(summary.rxnFeeUsd)}</dd>
            </div>
            <div>
              <dt>{t('result.feeVenue')}</dt>
              <dd className={s.num}>{fee(summary.settled.settleFeeUsd)}</dd>
            </div>
            <div>
              <dt>{t('result.payout')}</dt>
              <dd className={s.num}>{f.usd(summary.settled.payoutUsd)}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>{t('run.ifWins', { side: run.yes.label })}</dt>
              <dd>
                <Net usd={summary.ifYes.netUsd} />
              </dd>
            </div>
            <div>
              <dt>{t('run.ifWins', { side: run.no.label })}</dt>
              <dd>
                <Net usd={summary.ifNo.netUsd} />
              </dd>
            </div>
          </>
        )}
        <div>
          <dt>{t('run.sent')}</dt>
          <dd className={s.num}>{t('run.sentValue', { placed: String(run.placed), cancelled: String(run.cancelled) })}</dd>
        </div>
        {summary.settled && (
          <div className={s.net}>
            <dt>{t('result.net')}</dt>
            <dd>
              <Net usd={summary.settled.netUsd} />
            </dd>
          </div>
        )}
      </dl>
      {away && (
        <p className={s.away} role="note">
          {away.count > 0
            ? t(away.throughClose ? 'run.awayEnd' : 'run.away', { minutes: away.minutes, count: String(away.count), prices: away.high === away.low ? centsExact(away.high!) : `${centsExact(away.high!)}–${centsExact(away.low!)}`, spent: f.usd(away.spentUsd) })
            : t(away.throughClose ? 'run.awayEndNone' : 'run.awayNone', { minutes: away.minutes })}
        </p>
      )}
      {(run.resting.length > 0 || run.fills.length > 0) && <Ladders run={run} />}

      {settled ? (
        <button type="button" className={s.cta} onClick={() => useLadder.getState().clear()}>
          {t('result.again')}
        </button>
      ) : run.stopped ? (
        <button type="button" className={s.ghost} onClick={() => useLadder.getState().clear()}>
          {t('run.discard')}
        </button>
      ) : (
        now < run.closesAt && (
          <div className={s.stop}>
            <button type="button" className={s.ghost} onClick={() => useLadder.getState().stop()}>
              {t('run.stop')}
            </button>
            <small>{t('run.stopHint')}</small>
          </div>
        )
      )}
      <p className={s.badge}>
        {t('badge')}
        <HowItCounts market={market} feeScale={run.feeScale} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ the live run (`RXN_PREDICT_BOTS_LIVE`) */

/** The ends a live run is offered: an hour to three days from now. */
const ENDS = [
  { id: '1h', ms: 60 * 60_000, n: 1, unit: 'hours' },
  { id: '6h', ms: 6 * 60 * 60_000, n: 6, unit: 'hours' },
  { id: '1d', ms: 24 * 60 * 60_000, n: 1, unit: 'days' },
  { id: '3d', ms: 3 * 24 * 60 * 60_000, n: 3, unit: 'days' },
] as const;
const LIVE_QUICK = [10, 25, 50, 100] as const;
/** The events a live run is offered on: AGG's, listed now, with time left past the least run. */
const LIVE_EVENTS = 60;

/** Demo or Live, above the board, where the deployment offers live runs: two words, the one on pressed. */
function Modes({ mode, onMode }: { mode: 'demo' | 'live'; onMode: (mode: 'demo' | 'live') => void }) {
  const t = useT('predictBots');
  return (
    <div className={s.modes} role="group" aria-label={t('mode.label')}>
      {(['demo', 'live'] as const).map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} className={m === 'live' ? s.modeLive : undefined} onClick={() => onMode(m)}>
          {t(`mode.${m}`)}
        </button>
      ))}
    </div>
  );
}

/** What stays behind «i» on a live run: the route each buy takes, the price room, the cap, the risk, the page. */
function LiveInfo({ cap }: { cap: string }) {
  const t = useT('predictBots');
  return (
    <Info label={t('info.label')} wide>
      <span className={s.info}>
        <span>{t('info.how')}</span>
        <span>{t('info.price')}</span>
        <span>{t('info.cap', { cap })}</span>
        <span>{t('info.risk')}</span>
        <span>{t('info.page')}</span>
      </span>
    </Info>
  );
}

/** A typed price in cents: digits and one point, at most two places. */
const centsTyping = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5);
/** A typed sum: digits and one point, at most two places — a third is never a limit. */
const moneyTyping = (value: string) => typing(value).replace(/(\.\d{2})\d+$/, '$1');

/** What the run buys, in words: the side for a lone market; the side and the market's name in an event of many. */
function usePick(): (p: Readonly<{ side: string; market: string; title: string }>) => string {
  const t = useT('predictBots');
  return (p) => (p.market === p.title ? p.side : t('pick', { side: p.side, market: p.market }));
}

/** AGG's mode as `status` says it now; `unknown` until it says. */
const useAggMode = (): AggAppMode => useAggStatus((st) => appModeOf(st.status));

/**
 * The live start: an AGG event; in an event of many markets, the market — picked by the person, never the first; the side,
 * Yes or No, picked too; three limits — the total, the highest price, the end — and before the button what they come to:
 * what it buys, in words, how many buys and where, the worst case as a number, RXN's fee at most, and that the bot runs
 * only while the page is open. The engine's figures (`engine/predict-ladder.ts`); the button names the most it can spend.
 * Start stays off, with the reason in one line, until AGG trades real money, the person is signed in, and their balance
 * holds the total.
 */
function LiveSetup() {
  const id = useId();
  const t = useT('predictBots');
  const words = useWords();
  const { f } = words;
  const pickWords = usePick();
  const now = useNow(1000);
  const minute = Math.floor(now / 60_000);
  const events = usePredictions((st) => st.events);
  const tops = usePredictions((st) => st.tops);
  const status = useAggStatus((st) => st.status);
  const mode = useAggMode();
  const lockable = useLiveBot((st) => st.lockable);
  const balance = useLiveBot((st) => st.balance);
  useEffect(() => void useAggStatus.getState().refresh(), []);
  const signed = status?.trading ? (status.wallet ?? null) : null;
  useEffect(() => {
    if (signed) void useLiveBot.getState().readBalance(signed);
  }, [signed]);
  const [picked, setPicked] = useState<string | null>(null);
  /*
   * The event picked holds while it is listed; once it drops out (its last minutes, a re-sort) the form stands on
   * nothing and Start is off — it never slides onto the event that is first now. A market or a side picked on the event
   * shown holds that event.
   */
  const form = useMemo(() => liveForm({ events, fits: (e) => isAggEvent(e) && e.markets.length > 0, picked, now: minute * 60_000, most: LIVE_EVENTS }), [events, picked, minute]);
  const { listed, event, gone } = form;
  const hold = () => setPicked((p) => holdEvent(p, event));
  /* An event of many markets is read whole before a market can be picked: the list holds its lead market only. */
  const many = (event?.agg?.marketCount ?? 0) > 1 || (event?.markets.length ?? 0) > 1;
  const whole = !many || event?.agg?.whole === true;
  const [readFailed, setReadFailed] = useState<string | null>(null);
  const eventId = event?.id ?? null;
  useEffect(() => {
    if (!eventId || whole) return;
    let gone = false;
    void readAggEvent(eventId).then((out) => {
      if (!gone && out !== 'ok') setReadFailed(eventId);
    });
    return () => {
      gone = true;
    };
  }, [eventId, whole]);
  const markets = whole && event ? event.markets : [];
  const [marketKey, setMarketKey] = useState<string | null>(null);
  /* A market is the person's pick; only a lone one is taken for them. */
  const market = markets.length === 1 ? markets[0]! : (markets.find((m) => m.yes.coin === marketKey) ?? null);
  const [side, setSide] = useState<LivePick | null>(null);
  /* The event picked is gone: what was picked on it goes too — picked again, it starts from nothing. */
  useEffect(() => {
    if (!gone) return;
    setMarketKey(null);
    setSide(null);
    setRefused(null);
  }, [gone]);
  const chosen = market && side ? market[side] : null;
  const coin = chosen?.coin ?? null;
  useEffect(() => (coin ? holdTop(coin) : undefined), [coin]);
  const ask = coin ? (tops[coin]?.ask ?? null) : null;
  const [amount, setAmount] = useState('50');
  const [price, setPrice] = useState<string | null>(null);
  const [ends, setEnds] = useState<(typeof ENDS)[number]['id']>('1d');
  const [refused, setRefused] = useState<LiveStartProblem | 'OFF' | null>(null);
  useEffect(() => {
    if (gone) setPrice(null);
  }, [gone]);
  const [starting, setStarting] = useState(false);
  /* The highest price starts at the side's price now, rounded down to the cent, until the person types one. */
  const mid = market?.mid ?? null;
  const sidePrice = side === null ? null : (ask ?? (mid !== null ? (side === 'yes' ? mid : 1 - mid) : null));
  const suggested = sidePrice !== null ? String(Math.min(PREDICT_LADDER.highCents, Math.max(2, Math.floor(sidePrice * 100)))) : '50';
  const maxPrice = (Number(price ?? suggested) || 0) / 100;
  const budget = liveCents(Number(amount) || 0);
  const cap = status?.maxOrderUsd ?? null;
  const feeBips = (status as { feeBips?: unknown } | null)?.feeBips;
  const bips = typeof feeBips === 'number' && Number.isFinite(feeBips) ? feeBips : LIVE_FEE_BIPS_DEFAULT;
  const plan = useMemo(() => predictLadderPlan({ budgetUsd: budget, maxPrice, maxOrderUsd: cap ?? 25, feeBips: bips }), [budget, maxPrice, cap, bips]);
  const stake = useMemo(() => predictLadderStake(plan.rungs, bips), [plan.rungs, bips]);
  const endMs = ENDS.find((e) => e.id === ends)!.ms;
  const problem: LiveStartProblem | 'OFF' | null = refused ?? (!market ? 'NO_MARKET' : !side ? 'NO_SIDE' : plan.problem);
  const capWords = f.usd(cap ?? 25, { maximumFractionDigits: 0 });
  const said = (p: LiveStartProblem | 'OFF') => (p === 'CAP' ? t('problems.CAP', { cap: capWords }) : t(`problems.${p}`));
  const live = mode === 'live';
  /* Why Start stays off, in one line: the first thing missing. */
  const block = !status?.trading
    ? t('setup.soon')
    : mode === 'paper'
      ? t('setup.paper')
      : mode !== 'live'
        ? t('setup.modeUnknown')
        : !signed
          ? t('setup.signIn')
          : !lockable
            ? t('setup.noLocks')
            : !balance || balance.wallet !== signed.toLowerCase() || (balance.state === 'reading' && balance.usd === null)
              ? t('setup.balanceReading')
              : balance.usd === null
                ? t('setup.balanceError')
                : balance.usd + 1e-9 < budget
                  ? t('setup.balanceShort', { have: f.usd(balance.usd), need: f.usd(budget) })
                  : null;
  const pick = event && market && chosen ? pickWords({ side: chosen.label, market: market.label, title: event.title }) : null;
  const start = async () => {
    if (!event || !market || !side || !signed || cap === null || block !== null || starting) return;
    setStarting(true);
    const out = await useLiveBot.getState().start({
      event: event.id,
      title: event.title,
      market: { label: market.label, yes: { label: market.yes.label, outcome: aggOutcome(market.yes.coin) }, no: { label: market.no.label, outcome: aggOutcome(market.no.coin) } },
      pick: side,
      closesAt: event.closesAt,
      limits: { budgetUsd: budget, maxPrice, endsAt: Date.now() + endMs },
      maxOrderUsd: cap,
      feeBips: bips,
      wallet: signed,
    });
    setStarting(false);
    setRefused(out);
  };
  const top = plan.rungs[0];
  const low = plan.rungs[plan.rungs.length - 1];
  const pickEvent = (next: string) => {
    setPicked(next);
    setMarketKey(null);
    setSide(null);
    setPrice(null);
    setRefused(null);
  };
  if (gone)
    return (
      <div className={`${s.card} ${s.setup}`} data-testid="live-event-gone">
        <div className={s.field}>
          <span id={`${id}-event`}>{t('setup.event')}</span>
          <MarketPicker labelId={`${id}-event`} events={listed} value={null} placeholder={t('problems.NO_EVENT')} now={now} meta={(e) => (e.agg?.venues.length ? <span>{e.agg.venues.map(venueName).join(' · ')}</span> : null)} onPick={pickEvent} />
        </div>
        <p className={s.problem} role="alert">
          {t('setup.gone')}
        </p>
        <button type="button" className={s.cta} disabled>
          {t(live ? 'setup.start' : 'setup.startPlain', { usd: f.usd(budget) })}
        </button>
      </div>
    );
  if (!event)
    return (
      <div className={`${s.card} ${s.setup}`}>
        <p className={s.empty} aria-busy={events.length === 0 || undefined}>
          {events.length === 0 ? t('setup.reading') : t('setup.none')}
        </p>
      </div>
    );
  const sidePriceOf = (n: LivePick) => {
    const c = market?.[n].coin;
    const a = c ? (tops[c]?.ask ?? null) : null;
    return a ?? (mid !== null ? (n === 'yes' ? mid : 1 - mid) : null);
  };
  return (
    <div className={`${s.card} ${s.setup}`}>
      <div className={s.field}>
        <span id={`${id}-event`}>{t('setup.event')}</span>
        <MarketPicker
          labelId={`${id}-event`}
          events={listed}
          value={event.id}
          now={now}
          meta={(e) => (e.agg?.venues.length ? <span>{e.agg.venues.map(venueName).join(' · ')}</span> : null)}
          onPick={pickEvent}
        />
      </div>
      {many && (
        <div className={s.field}>
          <span id={`${id}-market`}>{t('setup.market')}</span>
          {markets.length > 1 ? (
            <div className={s.markets} role="radiogroup" aria-labelledby={`${id}-market`}>
              {markets.map((m) => (
                <button key={m.yes.coin} type="button" role="radio" aria-checked={market === m} onClick={() => (hold(), setMarketKey(m.yes.coin), setSide(null), setPrice(null), setRefused(null))}>
                  <span>{m.label}</span>
                  {m.mid !== null && <span className={s.num}>{cents(m.mid)}</span>}
                </button>
              ))}
            </div>
          ) : (
            <p className={s.empty} aria-busy={!whole || undefined}>
              {readFailed === event.id ? t('setup.marketsError') : whole ? t('setup.none') : t('setup.marketsReading')}
            </p>
          )}
        </div>
      )}
      {market && (
        <div className={s.field}>
          <span id={`${id}-side`}>{many ? t('setup.sideOf', { market: market.label }) : t('setup.side')}</span>
          <div className={`${s.quick} ${s.sides}`} role="radiogroup" aria-labelledby={`${id}-side`}>
            {(['yes', 'no'] as const).map((n) => {
              const p = sidePriceOf(n);
              return (
                <button key={n} type="button" role="radio" aria-checked={side === n} aria-pressed={side === n} onClick={() => (hold(), setSide(n), setPrice(null), setRefused(null))}>
                  {market[n].label}
                  {p !== null && <span className={s.num}> {cents(p)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className={s.liveRow}>
        <div className={s.field}>
          <label htmlFor={`${id}-budget`}>{t('setup.budget')}</label>
          <div className={s.money}>
            <span aria-hidden="true">$</span>
            <input id={`${id}-budget`} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => (setAmount(moneyTyping(e.target.value)), setRefused(null))} />
          </div>
          <div className={s.quick}>
            {LIVE_QUICK.map((q) => (
              <button key={q} type="button" aria-pressed={budget === q} onClick={() => (setAmount(String(q)), setRefused(null))}>
                {f.usd(q, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
        </div>
        <div className={s.field}>
          <label htmlFor={`${id}-max`}>{t('setup.maxPrice')}</label>
          <div className={s.money}>
            <input id={`${id}-max`} inputMode="decimal" autoComplete="off" value={price ?? suggested} onChange={(e) => (setPrice(centsTyping(e.target.value)), setRefused(null))} aria-describedby={`${id}-max-hint`} />
            <span aria-hidden="true">¢</span>
          </div>
          <small id={`${id}-max-hint`}>{t('setup.maxHint')}</small>
        </div>
      </div>
      <div className={s.field}>
        <span id={`${id}-ends`}>{t('setup.ends')}</span>
        <div className={s.quick} role="group" aria-labelledby={`${id}-ends`}>
          {ENDS.map((e) => (
            <button key={e.id} type="button" aria-pressed={ends === e.id} onClick={() => (setEnds(e.id), setRefused(null))}>
              {t(`setup.${e.unit}`, { n: String(e.n) })}
            </button>
          ))}
        </div>
      </div>
      {pick && <p className={s.pick}>{t('setup.confirm', { pick, event: event.title })}</p>}
      <p className={problem ? s.problem : s.plan} role={problem ? 'alert' : undefined}>
        {problem ? said(problem) : top && low ? t('setup.plan', { count: String(plan.rungs.length), top: centsExact(top.price), low: centsExact(low.price), each: f.usd(top.usd) }) : null}
      </p>
      {!problem && (
        <dl className={s.facts}>
          <div>
            <dt>{t('setup.fee')}</dt>
            <dd className={s.num}>{f.usd(stake.rxnFeeMaxUsd)}</dd>
          </div>
          <div>
            <dt>{t('run.ask')}</dt>
            <dd className={s.num}>{ask !== null ? centsExact(ask) : '—'}</dd>
          </div>
          {/* The worst case last, full width, right above the button: the number the decision rests on — said only where the money is real. */}
          {live && pick && (
            <div className={s.net}>
              <dt>{t('setup.worst')}</dt>
              <dd className={`${s.num} ${s.no}`}>{t('setup.worstValue', { usd: f.usd(stake.worstUsd), side: pick })}</dd>
            </div>
          )}
        </dl>
      )}
      <p className={s.open}>{t('setup.open')}</p>
      <button type="button" className={s.cta} disabled={problem !== null || block !== null || starting} onClick={() => void start()}>
        {t(live ? 'setup.start' : 'setup.startPlain', { usd: f.usd(stake.worstUsd || budget) })}
      </button>
      {block && (
        <p className={s.plan} role="status">
          {block}
        </p>
      )}
      <p className={`${s.badge} ${s.liveNote}`}>
        {(event.agg?.venues ?? []).map(venueName).join(' · ')}
        <LiveInfo cap={capWords} />
      </p>
    </div>
  );
}

/**
 * A live run: what it buys, in words, where it stands, what it bought and spent, its rungs — each with what it buys — and
 * Stop; or why it stopped, what came of it, and a new run. Shown whatever the switch says now: a run the switch stopped
 * stays here with what it bought.
 */
function LiveRunCard({ run }: { run: LiveRun }) {
  const t = useT('predictBots');
  const tm = useT('predictMoney');
  const tl = useT('ladderBot');
  const words = useWords();
  const { f } = words;
  const pickWords = usePick();
  const now = useNow(1000);
  const on = useLiveBot((st) => st.on);
  const resumedAt = useLiveBot((st) => st.resumedAt);
  const live = useAggMode() === 'live';
  useEffect(() => void useAggStatus.getState().refresh(), []);
  const view = liveView(run, now);
  const stop = run.stopped;
  const pick = pickWords(run);
  const top = run.rungs.find((r) => r.state === 'waiting');
  const phase = view.phase === 'watching' ? t('phase.watching', { price: centsExact(top?.price ?? run.limits.maxPrice) }) : t(`phase.${view.phase}`);
  /* A refusal that sent nothing is said by its reason in the person's language, never in the route's own words. */
  const why = stop ? (stop.why === 'refused' ? (stop.reason ? t('why.notSent', { reason: tm('notSent', { reason: stop.reason }) }) : t('why.refusedBare')) : t(`why.${stop.why}`)) : null;
  const overPrice = run.refused && (run.refused.why === 'PRICE' || run.refused.why === 'NO_PRICE') && now - run.refused.at < 60_000;
  const hold = !stop ? run.hold : null;
  const holdRung = hold ? run.rungs.find((r) => r.i === hold.i) : null;
  const wait = hold ? clockWords(Math.max(1_000, hold.until - now), words) : '';
  const holdWords = hold && holdRung ? (hold.why === 'short' ? t('run.holdShort', { price: centsExact(holdRung.price), wait }) : hold.reason ? t('run.holdWhy', { price: centsExact(holdRung.price), reason: tm('notSent', { reason: hold.reason }), wait }) : t('run.holdBare', { price: centsExact(holdRung.price), wait })) : null;
  const resumed = resumedAt !== null && !stop ? f.date(resumedAt, { timeStyle: 'short', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : null;
  const settled = !liveActive(run, now);
  return (
    <div className={s.card}>
      <header className={s.head}>
        <h2 className={s.h}>
          {tl('title')}
          {live && <span className={s.live}>{t('run.live')}</span>}
        </h2>
        <p className={s.question}>{run.title}</p>
        <p className={s.pick}>{t('setup.buys', { pick })}</p>
      </header>
      {resumed && (
        <p className={s.plan} role="note">
          {t('run.resumed', { time: resumed })}
        </p>
      )}
      <div className={s.status}>
        <span className={`${s.phase} ${view.phase === 'watching' || view.phase === 'buying' ? s.phaseLive : ''}`} role="status">
          {phase}
        </span>
        {!stop && now < run.limits.endsAt && (
          <span className={s.clock}>
            <small>{t('run.stopsIn')}</small>
            <b className={s.num}>{clockWords(run.limits.endsAt - now, words)}</b>
          </span>
        )}
      </div>
      {why && <p className={s.plan}>{why}</p>}
      {holdWords && (
        <p className={s.problem} role="status">
          {holdWords}
        </p>
      )}
      <dl className={s.facts}>
        <div>
          <dt>{t('run.bought')}</dt>
          <dd className={s.num}>{t(view.sharesUpTo ? 'run.sharesUpTo' : 'run.shares', { shares: f.number(view.shares, { maximumFractionDigits: 2 }), side: run.side })}</dd>
        </div>
        <div>
          <dt>{t('run.spent')}</dt>
          <dd className={s.num}>{f.usd(view.spentUsd)}</dd>
        </div>
        <div>
          <dt>{t('run.left')}</dt>
          <dd className={s.num}>{f.usd(view.leftUsd)}</dd>
        </div>
        <div>
          <dt>{t('run.avg')}</dt>
          <dd className={s.num}>{view.avg !== null ? cents(view.avg) : '—'}</dd>
        </div>
        <div>
          <dt>{t('run.ask')}</dt>
          <dd className={s.num}>{run.lastAsk !== null ? centsExact(run.lastAsk) : '—'}</dd>
        </div>
        <div>
          <dt>{t('run.ifWins', { side: pick })}</dt>
          <dd>
            <Net usd={view.ifWinsUsd} />
          </dd>
        </div>
      </dl>
      {view.out > 0 && (
        <p className={s.away} role="note">
          {t('run.out')}
        </p>
      )}
      {view.unknown > 0 && (
        <p className={s.away} role="note">
          {t('run.unknownNote')}
        </p>
      )}
      {overPrice && <p className={s.plan}>{t('run.overPrice')}</p>}
      <ol className={s.liveRungs} aria-label={t('run.rungs')}>
        {run.rungs.map((r) => (
          <li key={r.i} className={s[`rung_${r.state}`]}>
            <span className={s.num}>
              <b className={s.rungPick}>{pick}</b> {t('run.rung', { price: centsExact(r.price), usd: f.usd(r.usd) })}
            </span>
            <span>{r.state === 'unknown' ? t(liveChecking(r, now) ? 'run.state.checking' : 'run.state.unknown') : hold && hold.i === r.i && r.state === 'waiting' ? t('run.state.held') : t(`run.state.${r.state}`)}</span>
          </li>
        ))}
      </ol>
      {!stop ? (
        <div className={s.stop}>
          <button type="button" className={s.ghost} onClick={() => useLiveBot.getState().stop()}>
            {t('run.stop')}
          </button>
          <small>{t('run.stopHint')}</small>
        </div>
      ) : (
        settled && (
          <button type="button" className={s.cta} onClick={() => useLiveBot.getState().clear()}>
            {on === true ? t('run.again') : t('run.close')}
          </button>
        )
      )}
      <p className={`${s.badge} ${s.liveNote}`}>
        {t('setup.open')}
        <LiveInfo cap={f.usd(run.maxOrderUsd, { maximumFractionDigits: 0 })} />
      </p>
    </div>
  );
}

/** The live board: a run if there is one, else the start — the bot's name, «Live» where AGG trades real money, what it does, and the form. */
function LiveBoard({ modes }: { modes: ReactNode }) {
  const t = useT('predictBots');
  const tl = useT('ladderBot');
  const run = useLiveBot((st) => st.record.run);
  const live = useAggMode() === 'live';
  if (run)
    return (
      <div className={s.board}>
        <div className={s.liveStack}>
          {modes}
          <LiveRunCard run={run} />
        </div>
      </div>
    );
  return (
    <div className={s.start}>
      <header className={s.intro}>
        {modes}
        <h2 className={s.h}>
          {tl('title')}
          {live && <span className={s.live}>{t('run.live')}</span>}
        </h2>
        <p className={s.lead}>{t('setup.lead')}</p>
      </header>
      <LiveSetup />
    </div>
  );
}

/* ------------------------------------------------------------------ live on Hyperliquid (`RXN_PREDICT_BOTS_HL`) */

const HL_QUICK = [50, 100, 250, 500] as const;
/** The spot balance is read again this often while the start is open. */
const HL_BALANCE_EVERY_MS = 30_000;

/** The account signed in to the trading code and whether RXN's key trades for it now: kept as two plain values, so a store that moves every second redraws nothing here. */
function useHlAccount(trade: HlTrade | null): Readonly<{ owner: string | null; ready: boolean }> {
  const [owner, setOwner] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!trade) return;
    const update = () => {
      const st = trade.useTrading.getState();
      setOwner(st.owner?.toLowerCase() ?? null);
      setReady(trade.accessOf(st) === 'ready');
    };
    update();
    return trade.useTrading.subscribe(update);
  }, [trade]);
  return { owner, ready };
}

/** What stays behind «Details» before the start: how each order goes, the money, the step, the last minute, the fees. */
function HlHow({ rungMax, settle, fee }: { rungMax: string; settle: string; fee: string }) {
  const t = useT('predictBots');
  return (
    <details className={s.details}>
      <summary>{t('hl.details')}</summary>
      <ul>
        <li>{t('hl.how.orders')}</li>
        <li>{t('hl.how.money')}</li>
        <li>{t('hl.how.step', { max: rungMax })}</li>
        <li>{t('hl.how.end')}</li>
        <li>{t('hl.how.fees', { fee, settle })}</li>
      </ul>
    </details>
  );
}

/**
 * The live start on Hyperliquid: a market, a budget, the step of each order, and before the one button what they come to
 * — how many orders go now, the most it can spend, RXN's fee at most (the ticket's own rate for the bot's order) and
 * Hyperliquid's, and one plain sentence of the risk. Start stays off, with the reason in one line, until RXN's key trades
 * for the wallet and its spot USDC holds the budget. The rest is behind «Details».
 */
const HL_PRESETS = [
  { id: 'calm', budget: 100, step: 10 },
  { id: 'balanced', budget: 250, step: 25 },
  { id: 'active', budget: 500, step: 50 },
] as const;

function HlSetup({ onPreview }: { onPreview?: (info: Readonly<{ event: PredictionEvent | null; place: readonly LadderPlace[]; rate: number }>) => void }) {
  const id = useId();
  const t = useT('predictBots');
  const tp = useT('predictPro');
  const words = useWords();
  const { f } = words;
  const now = useNow(1000);
  const minute = Math.floor(now / 60_000);
  const events = usePredictions((st) => st.events);
  const status = usePredictions((st) => st.status);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const tops = usePredictions((st) => st.tops);
  const trade = useHlBot((st) => st.trade);
  const rate = useHlBot((st) => st.rate) ?? 0;
  const balance = useHlBot((st) => st.balance);
  const lockable = useHlBot((st) => st.lockable);
  const { owner, ready } = useHlAccount(trade);
  useEffect(() => {
    if (!owner) return;
    void useHlBot.getState().readBalance();
    const timer = setInterval(() => void useHlBot.getState().readBalance(), HL_BALANCE_EVERY_MS);
    return () => clearInterval(timer);
  }, [owner]);
  /* Rank by live liquidity & balanced odds so Live Ladder ALWAYS opens on a tradable, active market instead of a dead 99¢ contract. */
  const ranked = useMemo(() => rankHlMarkets(dayRead ? events.filter(hasBook) : events, tops, minute * 60_000), [events, dayRead, tops, minute]);
  const listed = useMemo(() => ranked.map((r) => r.event), [ranked]);
  const fitMap = useMemo(() => new Map(ranked.map((r) => [r.event.id, r.fit] as const)), [ranked]);
  const targetId = usePredictions((st) => st.ladderTarget);
  const [picked, setPicked] = useState<string | null>(() => targetId);
  const [passed, setPassed] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!targetId) return;
    setPicked(targetId);
    usePredictions.getState().clearLadderTarget();
  }, [targetId]);
  const autoCandidates = useMemo(() => (picked === null && passed.size > 0 ? listed.filter((e) => !passed.has(e.id)) : listed), [picked, passed, listed]);
  const event = useMemo(() => pickLadderMarket(autoCandidates.length > 0 ? autoCandidates : listed, picked, (m) => topsFromMid(m.mid)), [autoCandidates, listed, picked]);
  const market = event?.markets[0] ?? null;
  const yes = market?.yes.coin;
  const no = market?.no.coin;
  useEffect(() => {
    if (!yes || !no) return;
    const release = [holdTop(yes), holdTop(no, false)];
    return () => release.forEach((r) => r());
  }, [yes, no]);
  const [amount, setAmount] = useState('100');
  const [step, setStep] = useState<number>(HL_LADDER.steps[0]);
  const [refused, setRefused] = useState<HlStartProblem | 'OFF' | 'KEY' | 'LOCKS' | null>(null);
  const [starting, setStarting] = useState(false);
  const budget = liveCents(Number(amount) || 0);
  const at = minute * 60_000;
  const top = market ? { yes: tops[market.yes.coin] ?? null, no: tops[market.no.coin] ?? null } : { yes: null, no: null };
  /* Seed preview immediately with venue day mid while socket book is warming up so user never flashes «No price yet» on first render. */
  const effectiveTop = useMemo(() => {
    if (top.yes?.bid != null || top.yes?.ask != null || top.no?.bid != null || top.no?.ask != null) return top;
    return market?.mid != null ? topsFromMid(market.mid) : top;
  }, [top, market?.mid]);
  const params = useMemo(() => (market ? hlLadderParams({ market: { yes: market.yes.coin, no: market.no.coin, feeScale: market.feeScale }, budgetUsd: budget, stepUsd: step, rate }) : null), [market, budget, step, rate]);
  const preview = useMemo(() => (params && event ? hlPreview(params, effectiveTop, event.closesAt! - at) : null), [params, event, effectiveTop, at]);
  const liveBookRead = market !== null && (tops[market.yes.coin] !== undefined || tops[market.no.coin] !== undefined);
  /* If the auto-picked market turns out to be one-sided or unquoted once its live book arrives, step to the next best liquid market automatically. */
  const badAuto = picked === null && refused === null && liveBookRead && event !== null && preview !== null && (preview.problem === 'ONE_SIDED' || preview.problem === 'NO_PRICE') && passed.size < 12 ? event.id : null;
  useEffect(() => {
    if (badAuto !== null) setPassed((was) => new Set([...was, badAuto]));
  }, [badAuto]);
  useEffect(() => {
    onPreview?.({ event, place: preview?.place ?? [], rate });
  }, [event, preview?.place, rate, onPreview]);
  const min = hlMinBudget(step, rate);
  const problem = refused ?? preview?.problem ?? null;
  const said = (p: NonNullable<typeof problem>) =>
    p === 'BUDGET' ? t('hl.problems.BUDGET', { min: f.usd(min), step: f.usd(step, { maximumFractionDigits: 0 }) }) : p === 'TOO_MUCH' ? t('hl.problems.TOO_MUCH', { max: f.usd(HL_LADDER.maxBudgetUsd, { maximumFractionDigits: 0 }) }) : p === 'BALANCE' ? t('hl.problems.BALANCE', { need: f.usd(budget) }) : t(`hl.problems.${(p in HL_PROBLEM_WORDS ? p : 'OTHER') as keyof typeof HL_PROBLEM_WORDS | 'OTHER'}`);
  /* Why Start stays off, in one line: the first thing missing. */
  const block = !owner || !ready
    ? t('hl.key')
    : !lockable
      ? t('setup.noLocks')
      : !balance || balance.owner !== owner || (balance.state === 'reading' && balance.usd === null)
        ? t('hl.balanceReading')
        : balance.usd === null
          ? t('hl.balanceError')
          : balance.usd + 1e-9 < budget
            ? t('hl.balanceShort', { have: f.usd(balance.usd), need: f.usd(budget) })
            : null;
  const startRun = async () => {
    if (!event || problem !== null || block !== null || starting) return;
    setStarting(true);
    const out = await useHlBot.getState().start({ event, budgetUsd: budget, stepUsd: step });
    setStarting(false);
    setRefused(out);
  };
  if (!event || !market || !preview)
    return (
      <div className={`${s.card} ${s.setup}`}>
        <p className={s.empty} aria-busy={events.length === 0 || undefined}>
          {events.length === 0 && status !== 'down' ? t('hl.reading') : t('hl.none')}
        </p>
      </div>
    );
  const pct = (r: number) => f.percent(r, { maximumFractionDigits: 3 });
  return (
    <div className={`${s.card} ${s.setup}`} data-testid="hl-setup">
      <div className={s.field}>
        <div className={s.fieldRow}>
          <span id={`${id}-market`}>{t('setup.market')}</span>
          {picked !== null && (
            <button
              type="button"
              className={s.pickBestBtn}
              onClick={() => {
                setPicked(null);
                setPassed(new Set());
                setRefused(null);
              }}
            >
              {tp('ladderPro.pickBest')}
            </button>
          )}
        </div>
        <MarketPicker
          labelId={`${id}-market`}
          events={listed}
          value={event.id}
          now={now}
          fitMap={fitMap}
          onPick={(next) => {
            setPicked(next);
            setRefused(null);
          }}
        />
      </div>
      <div className={s.field}>
        <span>{tp('ladderPro.presetsLabel')}</span>
        <div className={s.presets} role="group" aria-label={tp('ladderPro.presetsLabel')}>
          {HL_PRESETS.map((pr) => {
            const on = budget === pr.budget && step === pr.step;
            return (
              <button
                key={pr.id}
                type="button"
                className={`${s.presetBtn} ${on ? s.presetBtnOn : ''}`}
                aria-pressed={on}
                onClick={() => {
                  setAmount(String(pr.budget));
                  setStep(pr.step);
                  setRefused(null);
                }}
              >
                <b>{tp(pr.id === 'calm' ? 'ladderPro.presetCalm' : pr.id === 'balanced' ? 'ladderPro.presetBalanced' : 'ladderPro.presetActive')}</b>
                <small className={s.num}>${pr.budget} · ${pr.step}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className={s.liveRow}>
        <div className={s.field}>
          <label htmlFor={`${id}-budget`}>{t('hl.budget')}</label>
          <div className={s.money}>
            <span aria-hidden="true">$</span>
            <input id={`${id}-budget`} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => (setAmount(moneyTyping(e.target.value)), setRefused(null))} />
          </div>
          <div className={s.quick}>
            {HL_QUICK.map((q) => (
              <button key={q} type="button" aria-pressed={budget === q} onClick={() => (setAmount(String(q)), setRefused(null))}>
                {f.usd(q, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
        </div>
        <div className={s.field}>
          <span id={`${id}-step`}>{t('hl.step')}</span>
          <div className={`${s.quick} ${s.steps}`} role="radiogroup" aria-labelledby={`${id}-step`}>
            {HL_LADDER.steps.map((q) => (
              <button key={q} type="button" role="radio" aria-checked={step === q} aria-pressed={step === q} onClick={() => (setStep(q), setRefused(null))}>
                {f.usd(q, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
          <small>{t('hl.stepHint', { max: f.usd(preview.rungMaxUsd) })}</small>
        </div>
      </div>
      {problem ? (
        <p className={s.problem} role="alert">
          {said(problem)}
        </p>
      ) : (
        <dl className={s.facts}>
          <div>
            <dt>{t('hl.ordersNow')}</dt>
            <dd className={s.num}>{t('hl.ordersValue', { count: String(preview.place.length), yes: String(preview.yes), yesSide: market.yes.label, no: String(preview.no), noSide: market.no.label })}</dd>
          </div>
          <div>
            <dt>{t('hl.most')}</dt>
            <dd className={s.num}>{f.usd(preview.maxUsd)}</dd>
          </div>
          <div>
            <dt>{t('hl.rxnFee')}</dt>
            <dd className={s.num}>{f.usd(preview.rxnFeeMaxUsd)}</dd>
          </div>
          <div>
            <dt>{t('hl.venueFee')}</dt>
            <dd className={s.num}>{t('hl.venueFeeValue', { rate: pct(preview.settleRate) })}</dd>
          </div>
        </dl>
      )}
      <p className={s.risk}>{t('hl.risk')}</p>
      <button type="button" className={s.cta} disabled={problem !== null || block !== null || starting} onClick={() => void startRun()}>
        {t('hl.start', { usd: f.usd(preview.maxUsd || budget) })}
      </button>
      {block && (
        <p className={s.plan} role="status">
          {block}
        </p>
      )}
      {/* Orders rest on the venue, not in the page: said before the start, where it cannot be missed. */}
      <p className={s.open}>{t('hl.how.page')}</p>
      <HlHow rungMax={f.usd(preview.rungMaxUsd)} settle={pct(preview.settleRate)} fee={pct(rate)} />
    </div>
  );
}

/** The problems the start says in words of their own; any other is said plainly as one. */
const HL_PROBLEM_WORDS = { BUDGET: 1, TOO_MUCH: 1, BELOW_MINIMUM: 1, ONE_SIDED: 1, NO_PRICE: 1, NO_MARKET: 1, BALANCE: 1, BUSY: 1, OFF: 1, KEY: 1, LOCKS: 1 } as const;

/** One order of a run: its side, price, shares, what it holds or bought, and where it stands. */
function HlOrderRow({ row, run }: { row: HlRow; run: HlRun }) {
  const t = useT('predictBots');
  const { f } = useWords();
  const side = row.side === 'yes' ? run.yes.label : run.no.label;
  const shares = row.state === 'part' ? `${row.filled}/${row.shares}` : String(row.state === 'bought' ? row.filled : row.shares);
  return (
    <li className={`${s.hlRow} ${s[`hl_${row.state}`] ?? ''}`}>
      <b className={row.side === 'yes' ? s.yes : s.no}>{side}</b>
      <span className={s.num}>{centsExact(row.price)}</span>
      <span className={s.num}>{t('hl.run.shares', { shares })}</span>
      <span className={s.num}>{f.usd(row.usd)}</span>
      <span className={s.hlState}>{t(`hl.run.state.${row.state}`)}</span>
    </li>
  );
}

/**
 * A live run on Hyperliquid: one line — where it stands, what it bought, what is left — and the clock to its last minute;
 * the shares of each side and both ways the result can go; every order it placed with its sums; one button, Stop. The
 * technical rest is behind «Details».
 */
function HlRunCard({ run }: { run: HlRun }) {
  const t = useT('predictBots');
  const tl = useT('ladderBot');
  const words = useWords();
  const { f } = words;
  const now = useNow(1000);
  const trade = useHlBot((st) => st.trade);
  const resumedAt = useHlBot((st) => st.resumedAt);
  const { owner, ready } = useHlAccount(trade);
  const view = hlView(run, now);
  const stopped = run.stopped;
  const paused = !stopped && (owner !== run.owner || !ready);
  const holdWhy = run.hold ? t(`hl.run.held.${run.hold.why}`) : '';
  const phase = paused ? t('hl.run.phase.paused') : t(`hl.run.phase.${view.phase}`, { reason: holdWhy });
  const offIn = run.closesAt - HL_LADDER.stopBeforeMs - now;
  const why = stopped ? t(`hl.run.why.${stopped.why}`, { word: stopped.detail ?? '', reason: stopped.detail ?? '' }) : null;
  const resumed = resumedAt !== null && !stopped && !paused ? f.date(resumedAt, { timeStyle: 'short', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : null;
  const working = view.phase === 'quoting' && !paused;
  return (
    <div className={`${s.card} ${s.hlCard}`} data-testid="hl-run">
      <header className={s.head}>
        <h2 className={s.h}>
          {tl('title')}
          <span className={s.live}>{t('run.live')}</span>
        </h2>
        <p className={s.question}>{run.title}</p>
      </header>
      <div className={s.hlLine} role="status">
        <span className={`${s.phase} ${working ? s.phaseLive : ''}`}>{phase}</span>
        <span className={s.num}>{t('hl.run.bought', { usd: f.usd(view.spentUsd) })}</span>
        {!stopped && <span className={s.num}>{t('hl.run.left', { usd: f.usd(view.leftUsd) })}</span>}
        {!stopped && offIn > 0 && (
          <span className={s.hlClock}>
            {t('hl.run.offIn')} <b className={s.num}>{clockWords(offIn, words)}</b>
          </span>
        )}
      </div>
      {paused && <p className={s.problem}>{t('hl.run.paused')}</p>}
      {why && <p className={s.plan}>{why}</p>}
      {resumed && <p className={s.plan}>{t('run.resumed', { time: resumed })}</p>}
      <dl className={s.facts}>
        <div>
          <dt>{t('hl.run.sideShares', { side: run.yes.label })}</dt>
          <dd className={`${s.num} ${s.yes}`}>{f.number(view.shares.yes)}</dd>
        </div>
        <div>
          <dt>{t('hl.run.sideShares', { side: run.no.label })}</dt>
          <dd className={`${s.num} ${s.no}`}>{f.number(view.shares.no)}</dd>
        </div>
        <div>
          <dt>{t('run.ifWins', { side: run.yes.label })}</dt>
          <dd>
            <Net usd={view.summary.ifYes.netUsd} />
          </dd>
        </div>
        <div>
          <dt>{t('run.ifWins', { side: run.no.label })}</dt>
          <dd>
            <Net usd={view.summary.ifNo.netUsd} />
          </dd>
        </div>
      </dl>
      <section className={s.hlOrders} aria-label={t('hl.run.orders')}>
        <header>
          <b>{t('hl.run.orders')}</b>
          <span className={s.num}>{t('hl.run.ordersCount', { resting: String(view.restingCount), bought: String(view.boughtCount), usd: f.usd(view.restingUsd) })}</span>
        </header>
        {view.rows.length > 0 ? (
          <ol>
            {view.rows.map((row) => (
              <HlOrderRow key={row.cloid} row={row} run={run} />
            ))}
          </ol>
        ) : (
          <p className={s.empty}>{t('hl.run.noOrders')}</p>
        )}
      </section>
      {!stopped ? (
        <div className={s.stop}>
          <button type="button" className={s.cta} onClick={() => useHlBot.getState().stop()}>
            {t('hl.run.stop')}
          </button>
          <small>{t('hl.run.stopHint')}</small>
        </div>
      ) : (
        view.phase !== 'stopping' && (
          <button type="button" className={s.ghost} onClick={() => useHlBot.getState().clear()}>
            {t('run.again')}
          </button>
        )
      )}
      <details className={s.details}>
        <summary>{t('hl.details')}</summary>
        <ul>
          <li>{t('hl.how.page')}</li>
          <li>{t('hl.run.detailsCounts', { placed: String(run.placed), cancelled: String(run.cancelled) })}</li>
          <li>{t('hl.run.detailsFee', { rate: f.percent(run.rate, { maximumFractionDigits: 3 }), budget: f.usd(run.budgetUsd), step: f.usd(run.stepUsd, { maximumFractionDigits: 0 }) })}</li>
          <li>{t('hl.run.detailsIds', { prefix: `0x${HL_TAG}${run.key}…` })}</li>
        </ul>
      </details>
    </div>
  );
}

/** The live board on Hyperliquid: a run if there is one, else the start — live market chart & planned rungs beside the setup card. */
function HlBoard({ modes }: { modes: ReactNode }) {
  const t = useT('predictBots');
  const tl = useT('ladderBot');
  const now = useNow(5_000);
  const run = useHlBot((st) => st.record.run);
  const [livePreview, setLivePreview] = useState<Readonly<{ event: PredictionEvent | null; place: readonly LadderPlace[]; rate: number }>>({ event: null, place: [], rate: 0 });
  if (run)
    return (
      <div className={s.board}>
        <div className={s.liveStack}>
          {modes}
          <HlRunCard run={run} />
        </div>
      </div>
    );
  return (
    <div className={s.start}>
      <header className={s.introStack}>
        {modes}
        <h2 className={s.h}>
          {tl('title')}
          <span className={s.live}>{t('run.live')}</span>
        </h2>
        <p className={s.lead}>{t('hl.lead')}</p>
      </header>
      <div className={s.studioCol}>
        <LadderChart event={livePreview.event} place={livePreview.place} rate={livePreview.rate} now={now} />
      </div>
      <HlSetup onPreview={setLivePreview} />
    </div>
  );
}

/**
 * The ladder bot's board (`RXN_PREDICTIONS_BOTS`). Demo: pick a short price question, one sum, «Start in Demo» — then
 * what it holds and bought, and at the end which side won and what the run comes to with the fees a live run would pay.
 * Paper orders on the live book, in this browser: no wallet, no key, nothing sent (`lib/predictions/ladder.ts`).
 *
 * Live, only where the deployment offers it (`RXN_PREDICT_BOTS_LIVE`, asked of the server): Demo and Live above
 * the board; Live buys one side of one market of an AGG event in steps within the limits set before the start, each buy
 * an ordinary order on the ticket's own route (`lib/predictions/bots/`). A live run kept in this browser is shown
 * whatever the switch says — stopped by it, with what it bought — until the person puts it away. Without the switch and
 * without a run, the board is Demo exactly as it was.
 */
/** The Demo start studio: live market chart & planned rungs beside the setup card, last run under them. */
function DemoStart({ modes, last }: { modes: ReactNode; last?: LadderLast }) {
  const now = useNow(5_000);
  const [demoPreview, setDemoPreview] = useState<Readonly<{ event: PredictionEvent | null; place: readonly LadderPlace[]; rate: number }>>({ event: null, place: [], rate: LADDER_RXN_RATE });
  return (
    <div className={s.start}>
      {modes ? (
        <div className={s.introStack}>
          {modes}
          <Intro />
        </div>
      ) : (
        <Intro />
      )}
      <div className={s.studioCol}>
        <LadderChart event={demoPreview.event} place={demoPreview.place} rate={demoPreview.rate} now={now} />
      </div>
      <Setup onPreview={setDemoPreview} />
      {last && <LastRun last={last} />}
    </div>
  );
}

export function Ladder() {
  useEffect(() => useLadder.getState().load(), []);
  useEffect(() => useLiveBot.getState().load(), []);
  useEffect(() => (HL_ABLE ? useHlBot.getState().load() : undefined), []);
  const read = useLadder((st) => st.read);
  const run = useLadder((st) => st.record.run);
  const last = useLadder((st) => st.record.last);
  const liveOn = useLiveBot((st) => st.on === true);
  const liveRun = useLiveBot((st) => st.record.run !== null);
  const hlOn = useHlBot((st) => st.on === true && st.trade !== null);
  const hlRun = useHlBot((st) => st.record.run !== null);
  const [mode, setMode] = useState<'demo' | 'live' | null>(null);
  /* A live run kept here is shown first, whatever the switches say; with a switch on, the person can turn to Demo. */
  const offered = liveOn || hlOn;
  const kept = liveRun || hlRun;
  const shown = offered ? (mode ?? (kept ? 'live' : 'demo')) : kept ? 'live' : 'demo';
  const modes = offered ? <Modes mode={shown} onMode={setMode} /> : null;
  if (!read) return <div className={s.board} aria-busy="true" />;
  /* Live on Hyperliquid where its switch is on or a run of it is kept; else the AGG run as before. */
  if (shown === 'live') return hlRun || (hlOn && !liveRun) ? <HlBoard modes={modes} /> : <LiveBoard modes={modes} />;
  if (run)
    return modes ? (
      <div className={s.board}>
        <div className={s.liveStack}>
          {modes}
          <Run run={run} />
        </div>
      </div>
    ) : (
      <div className={s.board}>
        <Run run={run} />
      </div>
    );
  return <DemoStart modes={modes} last={last} />;
}
