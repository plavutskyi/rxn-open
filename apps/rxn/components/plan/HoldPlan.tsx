'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { BOT_RULES } from '../../engine/mandate.ts';
import { entryOfPlan, HOLD, holdNet, holdOf, type HoldParams } from '../../engine/hold.ts';
import { makePlan, PLAN_WHYS, type PlanProblem, type PlanWhy, type Side } from '../../engine/plan.ts';
import { useFormat, useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { parsePath, PATH_KEY } from '@/lib/path/path';
import { useMe } from '@/lib/points/me';
import { rulesAtGlance } from '@/lib/plan/rules-form';
import { cancelDemoHold, demoWeek, rulesOf, runHolds, startDemoHold, type HoldStartProblem } from '@/lib/plan/hold-run';
import { DEMO_RULES, dropHold, usePlanHolds, type DemoHold } from '@/lib/plan/hold-store';
import { typing } from '@/lib/trading/form';
import { practiceFees } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { Info } from '../Info';
import { glanceWords, ruleUsd } from './glance';
import { useRules } from './useRules';
import p from './plan.module.css';
import h from './hold.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/* The runner comes with the card: a plan held from the last visit goes on as soon as Demo is back. */
runHolds();

/**
 * «Hold this plan for me» in Demo: the plan in three lines — the side and why I enter, where I'm wrong, where I
 * take — sized by the engine from the person's own rules (a wallet's where this browser knows one, else Demo's own), and
 * one tap that hands it to a bot on paper (`lib/plan/hold-run.ts`). Before the tap and while it holds, one line says what
 * the bot holds and what it may and may not do; the rest is behind the «i». A plan the newcomer's path kept for this market
 * fills the lines. Every figure is the engine's (`engine/plan.ts`, `engine/hold.ts`): this card only says them.
 */
export function HoldPlan({ coin }: { coin: string }) {
  const t = useT('plan');
  const f = useFormat();
  const hold = usePlanHolds((st) => st.holds[coin] ?? null);
  const [open, setOpen] = useState(false);
  /* A plan handed over closes the form: once its hold is put away, the quiet line again. */
  const held = hold !== null;
  useEffect(() => {
    if (held) setOpen(false);
  }, [held]);
  if (hold) return <HoldRunning hold={hold} t={t} f={f} />;
  if (!open)
    return (
      <div className={p.line} data-testid="hold-line">
        <span className={p.lineSay}>
          <b>{t('hold.line')}</b> <i aria-hidden="true">·</i> {t('hold.lineSay')}
        </span>
        <button type="button" className={p.lineButton} aria-expanded={false} onClick={() => setOpen(true)} data-testid="hold-open">
          {t('hold.open')}
        </button>
      </div>
    );
  return <HoldForm coin={coin} onClose={() => setOpen(false)} t={t} f={f} />;
}

type Format = ReturnType<typeof useFormat>;

/** The clock, read again every `every`: the week, the plan of now. */
function useNow(every: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(id);
  }, [every]);
  return now;
}

/** The plan the newcomer's path kept for this market, if any (`rxn.practice.path.v1`). */
function pathPlan(coin: string) {
  try {
    const kept = parsePath(window.localStorage.getItem(PATH_KEY)).plan;
    return kept && kept.coin === coin ? kept : null;
  } catch {
    return null;
  }
}

const symbolOf = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** The one line: what the bot holds, and what it may and may not do. */
function termsLine(t: T<'plan'>, px: (v: number) => string, usd: (v: number) => string, params: Pick<HoldParams, 'side' | 'coin' | 'entry' | 'stop' | 'target' | 'riskUsd' | 'leverage'>): string {
  return t('hold.terms', {
    side: params.side,
    coin: symbolOf(params.coin),
    entry: params.entry.kind,
    price: params.entry.kind === 'price' ? px(params.entry.price) : '',
    stop: px(params.stop),
    take: params.target === null ? 'none' : px(params.target),
    usd: usd(params.riskUsd),
    leverage: String(params.leverage),
  });
}

function HoldForm({ coin, onClose, t, f }: { coin: string; onClose: () => void; t: T<'plan'>; f: Format }) {
  const now = useNow(15_000);
  const known = useMarket((st) => st.known[coin] ?? null);
  const mid = useMarket((st) => st.mids[coin] ?? st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? null);
  const account = usePractice(useShallow((st) => ({ free: st.account.free, equity: st.account.equity })));
  const ledger = usePractice((st) => st.ledger);
  const me = useMe((st) => st.address);
  const owner = me ?? DEMO_RULES;
  /* The rules read from where they are kept, for this owner — never through the page's one held wallet, which the
     terminal's keeper may hold for another — and read again when the screen saves them. */
  const saved = useRules((st) => st.kept);
  const [rulesAt, setRulesAt] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rules = useMemo(() => rulesOf(owner, now), [owner, now, saved, rulesAt]);
  const kept = useMemo(() => pathPlan(coin), [coin]);
  const [side, setSide] = useState<Side>(kept?.side ?? 'long');
  const [why, setWhy] = useState<PlanWhy | null>(kept?.why ?? null);
  const [stop, setStop] = useState(kept ? String(kept.wrong) : '');
  const [take, setTake] = useState(kept?.take ? String(kept.take) : '');
  const [risk, setRisk] = useState('');
  const [funding, setFunding] = useState<number | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Readonly<{ problem: HoldStartProblem; why: string | null }> | null>(null);
  useEffect(() => {
    let live = true;
    void import('@/lib/practice/history').then((m) => m.funding30(coin)).then((v) => live && setFunding(v));
    return () => {
      live = false;
    };
  }, [coin]);

  const sz = known?.szDecimals ?? 4;
  const px = (v: number) => formatPrice(v, sz);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  const taker = practiceFees().taker;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const standing = useMemo(() => demoWeek(rules, now), [rules, now, ledger]);
  const made = why !== null && mid !== null && known ? makePlan({ coin, szDecimals: sz, side, why, price: mid, stop: num(stop), guard: null, target: num(take), takerRate: taker, rules, week: standing.week, riskUsd: num(risk), maxNotionalUsd: account.free * HOLD.marginShare * BOT_RULES.plan.maxLeverage, now }) : null;
  const plan = made?.plan ?? null;
  const preview = plan && known
    ? holdOf({ plan, szDecimals: sz, rules, week: standing.week, day: standing.day, exits: [], price: mid, takerRate: taker, marketMaxLeverage: known.maxLeverage, freeUsd: account.free, fundingHourly: funding, account: '0x0000000000000000000000000000000000000001', agent: '0x0000000000000000000000000000000000000002', network: 'testnet', chainId: 1, runId: '0x0000000000000000', keyValidUntil: now + 30 * 86_400_000, runs: [], revoked: new Set(), accountValueUsd: account.equity, now })
    : null;
  const needsRisk = rules.riskPerTradeUsd === null && rules.weeklyBudgetUsd === null;
  const glance = glanceWords(t, ruleUsd(f.usd), rulesAtGlance(rules).filter((part) => part.key !== 'day'));

  /* What stands in the way, said once: the plan's own problem, then the hold's. */
  const problem: string | null = (() => {
    if (refused) return problemWords(t, refused.problem, refused.why);
    if (mid === null || !known) return t('hold.problem.READ');
    if (why === null) return t('card.problem.WHY');
    if (made?.problem) {
      const code = made.problem;
      if (code === 'STOP_SIDE' || code === 'TARGET_SIDE') return t(`card.problem.${code}`, { side });
      if (code === 'BELOW_MINIMUM') return t('card.problem.BELOW_MINIMUM', { usd: made.minRiskUsd !== null ? usd(made.minRiskUsd) : '—' });
      return t(`card.problem.${plainProblem(code)}`);
    }
    if (preview && !preview.ok) return problemWords(t, preview.problem, preview.mandate?.code ?? null);
    return null;
  })();

  const hand = async () => {
    if (!plan || busy) return;
    setBusy(true);
    setRefused(null);
    const answer = await startDemoHold(plan, entryOfPlan(plan.why));
    setBusy(false);
    if (!answer.ok) setRefused({ problem: answer.problem, why: answer.mandate?.code ?? null });
  };
  const edit = <V,>(set: (v: V) => void) => (v: V) => {
    setRefused(null);
    set(v);
  };

  return (
    <section className={`${p.card} ${h.card}`} aria-label={t('hold.title')} data-testid="hold-card">
      <div className={p.cardHead}>
        <h3 className={p.cardTitle}>
          {t('hold.title')} <span className={h.demo}>{t('hold.demo')}</span>
        </h3>
        <Info label={t('hold.about')} align="end" wide>
          {t('hold.aboutText', { hours: Math.round(HOLD.entryMs / 3_600_000) })}
        </Info>
        <button type="button" className={p.lineButton} onClick={onClose} data-testid="hold-close">
          {t('hold.close')}
        </button>
      </div>
      <div className={p.row}>
        <span className={p.chips} role="group" aria-label={t('card.side')} data-testid="hold-side">
          {(['long', 'short'] as const).map((s) => (
            <button key={s} type="button" className={p.chip} aria-pressed={side === s} onClick={() => edit(setSide)(s)}>
              {t(`card.${s}`)}
            </button>
          ))}
        </span>
        <span className={p.rowLabel}>{t('card.why')}</span>
        <span className={p.chips} role="group" aria-label={t('card.why')} data-testid="hold-why">
          {PLAN_WHYS.map((w) => (
            <button key={w} type="button" className={p.chip} aria-pressed={why === w} data-why={w} onClick={() => edit(setWhy)(why === w ? null : w)}>
              {t(`card.whys.${w}`)}
            </button>
          ))}
        </span>
      </div>
      <div className={p.pair}>
        <label className={p.priceField}>
          <span className={p.rowLabel}>{t('card.wrong')}</span>
          <input inputMode="decimal" autoComplete="off" spellCheck={false} value={stop} placeholder={mid !== null ? px(mid) : '0.00'} onChange={(e) => edit(setStop)(typing(e.target.value))} data-testid="hold-stop" />
        </label>
        <label className={p.priceField}>
          <span className={p.rowLabel}>{t('card.take')}</span>
          <input inputMode="decimal" autoComplete="off" spellCheck={false} value={take} placeholder={t('card.takeEmpty')} onChange={(e) => edit(setTake)(typing(e.target.value))} data-testid="hold-take" />
        </label>
      </div>
      <div className={h.rules} data-testid="hold-rules">
        <span>
          <b>{t('title')}</b> <i aria-hidden="true">·</i> {glance.length ? glance.join(' · ') : t('off')}
        </span>
        <button type="button" className={p.lineButton} aria-haspopup="dialog" onClick={() => setRulesOpen(true)}>
          {glance.length ? t('edit') : t('set')}
        </button>
      </div>
      {(needsRisk || risk !== '') && (
        <input className={p.risk} inputMode="decimal" autoComplete="off" value={risk} placeholder={t('card.risk')} aria-label={t('card.risk')} onChange={(e) => edit(setRisk)(typing(e.target.value))} data-testid="hold-risk" />
      )}
      {plan && (
        <p className={h.sum} data-testid="hold-sum">
          <b>{t('card.sum', { usd: usd(plan.riskUsd), size: String(plan.size), coin: symbolOf(coin), notional: usd(plan.notionalUsd) })}</b>
          {plan.budgetLeftUsd !== null && (
            <>
              {' '}
              <i aria-hidden="true">·</i> {t('card.left', { usd: usd(plan.budgetLeftUsd) })}
            </>
          )}
        </p>
      )}
      <button type="button" className={h.go} disabled={!preview?.ok || busy} onClick={() => void hand()} data-testid="hold-go">
        {t('hold.button')}
      </button>
      {preview?.ok ? (
        <p className={h.terms} data-testid="hold-terms">
          {termsLine(t, px, usd, preview.params)}
        </p>
      ) : problem ? (
        <p className={p.problem} role="status" data-testid="hold-problem">
          {problem}
        </p>
      ) : null}
      {rulesOpen && (
        <RulesDialog
          owner={owner}
          onClose={() => {
            setRulesOpen(false);
            setRulesAt(Date.now());
          }}
        />
      )}
    </section>
  );
}

/** A plan's problem said by the card's own words: the codes that need no figure. */
const plainProblem = (code: PlanProblem): 'WHY' | 'NO_PRICE' | 'NO_STOP' | 'NO_BUDGET' | 'WEEK_UNREAD' | 'WEEK_SPENT' =>
  code === 'WHY' || code === 'NO_STOP' || code === 'NO_BUDGET' || code === 'WEEK_UNREAD' || code === 'WEEK_SPENT' ? code : 'NO_PRICE';

/** A start refused, in one sentence; `why` — the mandate's code, when it was the mandate. */
function problemWords(t: T<'plan'>, problem: HoldStartProblem, why: string | null): string {
  switch (problem) {
    case 'OFF':
    case 'MARKET':
    case 'RUNNING':
    case 'NOT_FLAT':
    case 'PLAN':
    case 'PRICE':
    case 'RISK':
    case 'WEEK_LEFT':
    case 'NOTIONAL':
    case 'MARGIN':
    case 'GUARD':
    case 'WEEK_BUDGET':
    case 'GUARD_PAUSE':
      return t(`hold.problem.${problem}`);
    case 'NO_BOOK':
    case 'SETTLING':
    case 'FUNDING':
    case 'WEEK_UNREAD':
    case 'DAY_UNREAD':
      return t('hold.problem.READ');
    case 'MANDATE':
      /* The mandate's own refusal by its code: the one a Demo account meets — every run together worth more than it. */
      return why === 'KEY_LOSS' ? t('hold.problem.KEY_LOSS') : t('hold.problem.MANDATE');
    default:
      return t('hold.problem.RULES');
  }
}

/** A plan held: where it stands in one line, the one line of what it holds, and Cancel — or, over, how it ended. */
function HoldRunning({ hold, t, f }: { hold: DemoHold; t: T<'plan'>; f: Format }) {
  const book = usePractice((st) => st.books[hold.coin] ?? null);
  const mark = useMarket((st) => st.ctx[hold.coin]?.markPx ?? null);
  const sz = hold.params.szDecimals;
  const px = (v: number) => formatPrice(v, sz);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'always' });
  const s = hold.state;
  const position = book?.position ? { size: Number(book.position.size), entry: Number(book.position.entry), mark } : null;
  const net = holdNet(hold.books, s.phase === 'holding' ? position : null);
  const symbol = symbolOf(hold.coin);

  let line: string;
  if (s.phase === 'over') {
    const end = s.end ?? 'CANCELLED';
    line = end === 'WRONG' && !s.entered ? t('hold.end.WRONG_NONE') : t(`hold.end.${end}`, { net: signed(net), hours: Math.round(HOLD.entryMs / 3_600_000) });
  } else if (s.phase === 'holding' && s.entered) {
    line = t('hold.holding', { size: String(s.entered.size), coin: symbol, price: px(s.entered.price), net: signed(net) });
  } else if (hold.wait && hold.wait !== 'READ') {
    line = t(`hold.wait.${hold.wait}`, { side: hold.params.side, price: hold.params.entry.kind === 'price' ? px(hold.params.entry.price) : '' });
  } else {
    line = t('hold.waiting', { when: f.date(hold.params.entryUntil, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) });
  }
  const stays = s.phase === 'over' && s.entered !== null && (s.end === 'CANCELLED' || s.end === 'EXPIRED' || s.end === 'CHANGED' || s.end === 'MANDATE') && book?.position;

  return (
    <section className={`${p.card} ${h.card}`} aria-label={t('hold.title')} data-testid="hold-running" data-phase={s.phase} data-end={s.end ?? ''}>
      <div className={p.cardHead}>
        <h3 className={p.cardTitle}>
          {t('hold.title')} <span className={h.demo}>{t('hold.demo')}</span>
        </h3>
        <Info label={t('hold.about')} align="end" wide>
          {t('hold.aboutText', { hours: Math.round(HOLD.entryMs / 3_600_000) })}
        </Info>
      </div>
      <p className={`${h.state} ${s.phase === 'over' ? (net < 0 ? h.bad : net > 0 ? h.good : '') : ''}`} role="status" data-testid="hold-state">
        {line}
      </p>
      <p className={h.terms} data-testid="hold-terms">
        {termsLine(t, px, usd, hold.params)}
      </p>
      {stays && <p className={h.terms}>{t('hold.stays')}</p>}
      {s.phase !== 'over' && hold.said?.what === 'refused' && <p className={p.problem}>{t('hold.refused')}</p>}
      {s.phase === 'over' ? (
        <button type="button" className={p.use} onClick={() => dropHold(hold.coin)} data-testid="hold-dismiss">
          {t('hold.dismiss')}
        </button>
      ) : (
        <button type="button" className={p.use} onClick={() => cancelDemoHold(hold.coin)} data-testid="hold-cancel">
          {t('hold.cancel')}
        </button>
      )}
    </section>
  );
}
