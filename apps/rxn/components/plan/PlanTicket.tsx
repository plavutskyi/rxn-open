'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { wirePrice } from '../../engine/market.ts';
import { PLAN, type PlanCheck, type Side } from '../../engine/plan.ts';
import { TREND_FRAMES, type TrendBoard } from '../../engine/trend.ts';
import { useFormat, useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { SAFETY } from '@/lib/network';
import { dropSent, fillsAtOnce } from '@/lib/plan/safety-read';
import { positionsNow, useSafetyCounted } from '@/lib/plan/safety-warm';
import { draftStarted, followPro, guardExitsOfFills, PLAN_KEEP_MS, proPatch, simpleAmount, simpleExits, type PlanDraft } from '@/lib/plan/ticket-plan';
import { readsWanted, weekOf, type AccountRows } from '@/lib/plan/week-read';
import { typed, typing } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { guardWanted } from '@/lib/trading/guards';
import { useTrading } from '@/lib/trading/store';
import { Info } from '../Info';
import { useTicketView } from '../simple/view';
import { takerRateOn } from '../trading/hooks';
import { usePlanGate, type GateSide, type PlanOrder } from '../trading/ticket/plan-gate';
import { cardSides, gateWords, NO_ORDER, pressOf, sideHeld, SIDES, sideStates, symbolOf, type PlanCardProps, type PlanInputs } from './plan-state';
import { findingWords, safetyHeldWords } from './safety-words';
import { heldRules, useRules } from './useRules';
import { deviceOffset, usePlanTicket } from './usePlanTicket';
import p from './plan.module.css';

export type { PlanCardProps } from './plan-state';

/**
 * «Plan first» in the ticket, behind `RXN_PLAN`: the trend's three lights beside Long and Short for everyone;
 * for a connected account, the plan in three lines — why I enter · where I'm wrong · where I take — one quiet line a tap
 * away while «Plan only» is off, open while it is on; the engine's figures in one line with «Use»; the four checks as
 * yellow lines; and the person's own rules before the button (`ticket/plan-gate.ts`). Every figure is the engine's
 * (`lib/plan/ticket-plan.ts`); only the plan of now ever goes on.
 */

/** The clock, read in the browser and again every `every`: a plan past its time is seen to go. */
function useNow(every: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(id);
  }, [every]);
  return now;
}

/** The three lights of a market, read where due — at once, and once a minute while in sight (a frame reads again only once a candle of it closed). */
function useTrend(coin: string) {
  const read = usePlanTicket((st) => st.trend[coin] ?? null);
  useEffect(() => {
    void usePlanTicket.getState().readTrend(coin);
    const id = window.setInterval(() => void usePlanTicket.getState().readTrend(coin), 60_000);
    return () => window.clearInterval(id);
  }, [coin]);
  return read;
}

const ARROW = { up: '↑', down: '↓', flat: '→' } as const;

/** The trend's three lights: «Trend ↑ 1h ↓ 4h ↓ 1d», what is behind them a tap away. */
export function TrendLights({ coin }: { coin: string }) {
  const t = useT('plan');
  const read = useTrend(coin);
  const board = read?.board ?? null;
  const rows = TREND_FRAMES.map((frame) => {
    const r = board?.[frame] ?? null;
    const words = r === null ? t('lights.unread') : r.way === 'flat' ? t('lights.sideways') : t('lights.streak', { way: r.way, n: r.streak });
    return { frame, r, words };
  });
  return (
    <div className={p.lights} data-testid="plan-lights">
      <span className={p.lightsWord}>{t('lights.title')}</span>
      <span className={p.frames}>
        {rows.map(({ frame, r }) => {
          const way = r?.way ?? 'unread';
          return (
            <span key={frame} className={`${p.frame} ${p[way]}`} data-way={way} data-testid={`plan-light-${frame}`} aria-label={`${t('lights.frame', { frame })} ${t('lights.way', { way })}`}>
              <span className={p.arrow} aria-hidden="true">
                {r ? ARROW[r.way] : '·'}
              </span>
              {t('lights.frame', { frame })}
            </span>
          );
        })}
      </span>
      <span className={p.lightsEnd}>
        <Info label={t('lights.about')} align="end" wide>
          {t('lights.aboutText')}
          <span className={p.aboutRows}>
            {rows.map(({ frame, words }) => (
              <span key={frame}>
                <span>{t('lights.row', { frame })}</span>
                <b>{words}</b>
              </span>
            ))}
          </span>
        </Info>
      </span>
    </div>
  );
}

/**
 * What a page with a connected wallet reads for the rules, wherever they are asked — the ticket's card and the keeper of
 * the orders sent from outside it: the rules of this wallet, and the week when a rule asks for it — at once, again after
 * a new fill, and while in sight once its read is old.
 */
export function usePlanReads(owner: string | null): void {
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const fills = useTrading((st) => st.fills);
  useEffect(() => useRules.getState().read(owner), [owner]);
  const rules = owner ? heldRules(held, owner) : null;
  const wants = rules ? readsWanted(rules) : { week: false, deposits: false };
  const newestFill = fills?.length ? Math.max(...fills.map((x) => x.time)) : null;
  useEffect(() => {
    if (!owner || !wants.week) return;
    const ask = () => void usePlanTicket.getState().readRows(owner, wants.deposits, newestFill);
    ask();
    const id = window.setInterval(ask, 20_000);
    return () => window.clearInterval(id);
  }, [owner, wants.week, wants.deposits, newestFill]);
}

/** The week's rows of this wallet as read, and whether its week cannot be counted whole. */
export function ownRowsOf(rows: ReturnType<typeof usePlanTicket.getState>['rows'], owner: string | null): Readonly<{ rows: AccountRows | null; uncounted: boolean }> {
  const mine = rows && owner && rows.owner.toLowerCase() === owner.toLowerCase() ? rows : null;
  return { rows: mine?.rows ?? null, uncounted: mine?.uncountable != null };
}

export function PlanCard(props: PlanCardProps) {
  const { coin, at, market } = props;
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const now = useNow(15_000);
  const owner = useTrading((st) => st.owner);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const guards = useTrading((st) => st.guards);
  const fills = useTrading((st) => st.fills);
  /* The fills whose trades the safety catch has counted (idle, never at a press): the card counts again once they land. */
  const counted = useSafetyCounted((st) => (SAFETY ? st.fills : null));
  const funding = useMarket((st) => st.ctx[coin]?.funding ?? null);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const { drafts, open, simpleSide, rows, applied } = usePlanTicket(useShallow((st) => ({ drafts: st.drafts, open: st.open, simpleSide: st.simpleSide, rows: st.rows, applied: st.applied })));
  const form = useForm((st) => st.form);
  const amount = useTicketView((st) => st.amount);
  const trend = useTrend(coin);
  usePlanReads(owner);
  const rules = useMemo(() => (owner ? heldRules(held, owner) : null), [held, owner]);
  const wants = rules ? readsWanted(rules) : { week: false, deposits: false };
  const own = ownRowsOf(rows, owner);
  const week = useMemo(() => (rules ? weekOf(rules, wants.week ? own.rows : null, now, deviceOffset) : null), [rules, wants.week, own.rows, now]);
  const exits = useMemo(() => guardExitsOfFills(fills), [fills]);
  const guardOn = guardWanted(guards, coin);
  const takerRate = takerRateOn(market, profile, config);
  const board: TrendBoard = useMemo(() => trend?.board ?? { '1h': null, '4h': null, '1d': null }, [trend]);
  const orderOf = (side: Side): PlanOrder => props.orders[side] ?? NO_ORDER;
  const inputs: PlanInputs = { rules, drafts, now, guardOn, takerRate, week, exits, board, hours: trend?.hours ?? [], rows: wants.deposits ? own.rows : null, funding, ...(SAFETY ? { fills, owner, positions: positionsNow } : {}) };
  /* The count stands until what it is made of moves: the book's middle, the order's own figures, the rules, the drafts, the
     week, the clock — never each new level of the book alone (the Guard's probe reads the book of that moment). With the
     safety catch, also what it reads: the order's worst case, the position held, the trades counted. */
  const orderKey = SIDES.map((s) => {
    const o = props.orders[s];
    return o ? `${o.opens}:${o.size}:${o.leverage}${SAFETY ? `:${o.risk?.kind ?? ''}:${o.risk?.usd ?? ''}` : ''}` : '-';
  }).join('|');
  /* The Guard's place for the ticket's own order moves with its entry and liquidation — to the venue's price step. */
  const tick = (v: number | null) => (v === null || !(v > 0) ? '' : wirePrice(v, market.szDecimals));
  const quoteKey = props.quote ? `${props.quote.ticket.opening > 0}:${tick(props.quote.ticket.entry)}:${tick(props.quote.ticket.liquidationPrice)}${SAFETY ? `:${props.quote.atRisk.kind}:${props.quote.atRisk.usd ?? ''}` : ''}` : '-';
  const position = SAFETY ? (props.account?.positions.find((x) => x.coin === coin) ?? null) : null;
  const positionKey = !SAFETY ? '' : position ? `${position.size}:${(position.pnl ?? 0) < 0}` : props.account ? 'flat' : '-';
  const latestProps = useRef(props);
  latestProps.current = props;
  const states = useMemo(
    () => sideStates(latestProps.current, inputs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [at, props.side, coin, market.mid, market.mark, market.szDecimals, props.account?.withdrawable, props.leverage, props.margin, orderKey, quoteKey, positionKey, rules, drafts, now, guardOn, takerRate, week, exits, board, trend?.hours, inputs.rows, funding, counted],
  );
  /* The sides the card plans: a side whose button only works the position down — the simple ticket's close — has none. */
  const planned = cardSides(props);
  const shown = states.find((s) => s.side === (at === 'pro' ? props.side : planned.includes(simpleSide) ? simpleSide : planned[0])) ?? states[0]!;
  const gateCtx = { uncounted: own.uncounted, weekUntil: week?.until ?? null };

  /* The gate: what holds each side's button now, and the same count again at the press with the order as sent. */
  const latest = useRef({ props, inputs, trend, t, ts, f, gateCtx });
  latest.current = { props, inputs, trend, t, ts, f, gateCtx };
  const pending = useRef<Partial<Record<Side, ReturnType<typeof pressOf>['entry']>>>({});
  /* An order the press let go that opens a trade at once, noted for the safety catch's next press: dropped if refused. */
  const sentIds = useRef<Partial<Record<Side, number | null>>>({});
  const heldKey = states.map((s) => `${s.side}:${s.verdict ? (s.verdict.ok ? 'go' : s.verdict.problem) : 'wait'}:${s.safety && !s.safety.ok ? 'safety' : ''}`).join('|');
  useEffect(() => {
    const heldBy = Object.fromEntries(states.map((s) => [s.side, sideHeld(s)])) as Partial<Record<GateSide, boolean>>;
    usePlanGate.getState().setGate({
      coin,
      held: owner ? heldBy : { long: false, short: false },
      press: (side, order) => {
        const l = latest.current;
        if (!owner) return { ok: true };
        const at = Date.now();
        const [state] = sideStates({ ...l.props, at: 'pro', side, orders: { [side]: order } }, { ...l.inputs, now: at });
        const safety = SAFETY ? { ts: l.ts, owner, fills: l.inputs.fills, atOnce: fillsAtOnce(l.props.at === 'pro' ? (l.props.quote?.orders ?? null) : null, null, { book: l.props.book, mid: l.props.market.mid ?? l.props.market.mark }) } : null;
        const pressed = pressOf(state, { coin, side, order, at, price: l.props.market.mid, funding: l.inputs.funding, board: l.inputs.board, t: l.t, f: l.f, ctx: l.gateCtx, safety });
        /* What the trade opens with, for the person's journal once it is sent: the plan of this moment or none, and the market as it stood. */
        pending.current[side] = pressed.entry;
        sentIds.current[side] = pressed.sent;
        return pressed.answer;
      },
      sent: (side, ok) => {
        const entry = pending.current[side];
        pending.current[side] = null;
        if (!ok) dropSent(sentIds.current[side]);
        sentIds.current[side] = null;
        if (ok && entry && owner) usePlanTicket.getState().entered(entry, owner);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coin, owner, heldKey]);
  useEffect(() => () => usePlanGate.getState().setGate(null), []);

  /* A plan put in the ticket is followed — only its size, as the plan of now resizes with the price — while what «Use» put
     stands as it put it: the person's own size, stop, take, Reduce-only or kind ends the following, and nothing of theirs is
     set again. The simple ticket's exits follow it while it stands, and go with it. */
  const mine = applied && applied.coin === coin && applied.at === at && (at === 'simple' || applied.side === props.side) ? applied : null;
  const followed = mine ? (states.find((s) => s.side === mine.side)?.result?.plan ?? null) : null;
  const want = followed && at === 'simple' ? simpleAmount(followed) : '';
  useEffect(() => {
    if (!mine || at !== 'pro' || !mine.put) return;
    const step = followPro(mine.put, useForm.getState().form, followed, market.szDecimals);
    if (step === null) return void usePlanTicket.getState().apply(null);
    if (step.amount === null) return;
    useForm.getState().set({ amount: step.amount });
    usePlanTicket.getState().apply({ ...mine, amount: step.amount, put: step.put });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, followed, form, at]);
  useEffect(() => {
    if (!mine || at !== 'simple' || !followed || mine.amount === '') return;
    /* The person typed another size: the plan no longer drives it (the simple ticket keeps its stop and take). */
    if (amount !== mine.amount) return void usePlanTicket.getState().apply({ ...mine, amount: '' });
    if (want === mine.amount) return;
    useTicketView.getState().setAmount(want);
    usePlanTicket.getState().apply({ ...mine, amount: want });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, want, amount, at]);
  const simplePlan = at === 'simple' && mine ? followed : null;
  const exitsKey = simplePlan ? `${simplePlan.side}:${simplePlan.stopFrom === 'own' ? simplePlan.stop : ''}:${simplePlan.target ?? ''}` : 'none';
  useEffect(() => {
    if (at !== 'simple') return;
    if (!simplePlan) {
      if (usePlanTicket.getState().applied?.coin === coin) usePlanTicket.getState().apply(null);
      usePlanGate.getState().setExits(null);
      return;
    }
    usePlanGate.getState().setExits({ coin, ...simpleExits(simplePlan) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, coin, exitsKey]);
  useEffect(() => () => usePlanGate.getState().setExits(null), []);

  if (!owner || planned.length === 0) return null;
  const px = (v: number) => formatPrice(v, market.szDecimals);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const side = shown.side;
  const result = shown.result;
  const plan = result?.plan ?? null;
  const planOnly = rules?.planOnly === true;
  const isOpen = open || planOnly || mine !== null;
  const edit = (patch: Partial<Omit<PlanDraft, 'coin' | 'side' | 'at'>>) => usePlanTicket.getState().edit(coin, side, patch);
  const draft = shown.draft;
  const symbol = symbolOf(coin);

  /* What holds the button by the rules, said once: the side shown, or — in the simple ticket — whichever side waits. */
  const holding = (at === 'pro' ? [shown] : states).find((s) => s.verdict && !s.verdict.ok && orderOf(s.side).opens) ?? null;
  /* «Strict» holds a side the rules let go: its one sentence, where a rule's would stand. */
  const strictHolding = (at === 'pro' ? [shown] : states).find((s) => s.verdict?.ok && s.safety && !s.safety.ok && orderOf(s.side).opens) ?? null;
  const heldWords = !rules ? (states.some((s) => orderOf(s.side).opens) ? t('gate.reading') : null) : holding?.verdict?.problem ? gateWords(t, holding.verdict, holding.side, f, holding.result?.plan ?? null, symbol, gateCtx) : strictHolding ? safetyHeldWords(ts, strictHolding.safety, f) : null;
  /* Off «Strict», what the safety catch finds is said beside the button, the button as it was: the side shown, each line once. */
  const safetyLines = [...new Set((at === 'pro' ? [shown] : states).filter((s) => s.safety?.ok && orderOf(s.side).opens).flatMap((s) => s.safety!.findings.map((x) => findingWords(ts, x, f))))];
  const checks = dedupe(at === 'pro' ? shown.checks : states.flatMap((s) => (s.side === side ? s.checks : s.checks.filter((c) => c.code !== 'OVERNIGHT'))));

  /* Whether the ticket already holds the plan: its size no larger, its stop and take as the plan's. */
  const inTicket = plan
    ? at === 'pro'
      ? (() => {
          const want = proPatch(plan, form, market.szDecimals);
          const coins = typed(form.amount);
          return form.unit === 'coins' && !form.reduceOnly && coins !== null && coins > 0 && coins <= plan.size + plan.lot / 2 && form.sl === want.sl && form.tp === want.tp && (form.tpsl || (want.sl === '' && want.tp === ''));
        })()
      : mine?.side === side && Number(amount) > 0 && Number(amount) <= Number(simpleAmount(plan))
    : false;
  const use = () => {
    if (!plan) return;
    if (at === 'pro') {
      const patch = proPatch(plan, useForm.getState().form, market.szDecimals);
      useForm.getState().set(patch);
      usePlanTicket.getState().apply({ coin, side: plan.side, at, amount: patch.amount ?? '', put: patch });
    } else {
      useTicketView.getState().setAmount(simpleAmount(plan));
      usePlanTicket.getState().apply({ coin, side: plan.side, at, amount: simpleAmount(plan), put: null });
    }
  };

  const whyWord = (why: string) => t(`card.whys.${why as 'trend'}`);
  const closedLine = (
    <div className={p.line} data-testid="plan-ticket-line">
      <span className={p.lineSay}>
        <b>{t('card.title')}</b> <i aria-hidden="true">·</i> {plan ? t('card.line', { why: whyWord(plan.why), stop: px(plan.stop), usd: usd(plan.riskUsd) }) : t('card.say')}
      </span>
      <button type="button" className={p.lineButton} aria-expanded={false} data-testid="plan-ticket-open" onClick={() => usePlanTicket.getState().setOpen(true)}>
        {draftStarted(draft) ? t('edit') : t('card.add')}
      </button>
    </div>
  );

  const stopTyped = draft ? typed(draft.stop) : null;
  const move = (price: number) => (market.mid ? f.percent((price - market.mid) / market.mid, { maximumFractionDigits: 1, signDisplay: 'always' }) : '');
  const problem = result?.problem ?? (draft && draft.why === null && draftStarted(draft) ? 'WHY' : null);
  const needsRisk = rules !== null && rules.riskPerTradeUsd === null && rules.weeklyBudgetUsd === null;

  const card = (
    <section className={p.card} aria-label={t('card.title')} data-testid="plan-ticket-card">
      <div className={p.cardHead}>
        {at === 'simple' ? (
          <span className={p.chips} role="group" aria-label={t('card.side')} data-testid="plan-ticket-side">
            {planned.map((s) => (
              <button key={s} type="button" className={p.chip} aria-pressed={side === s} onClick={() => usePlanTicket.getState().setSimpleSide(s)}>
                {t(`card.${s}`)}
              </button>
            ))}
          </span>
        ) : (
          <h3 className={p.cardTitle}>{t('card.titleSide', { side })}</h3>
        )}
        <Info label={t('card.about')} align="end" wide>
          {t('card.aboutText', { slippage: f.percent(PLAN.slippage, { maximumFractionDigits: 2 }), minutes: Math.round(PLAN_KEEP_MS / 60_000) })}
        </Info>
        {!planOnly && (
          <button type="button" className={p.lineButton} data-testid="plan-ticket-close" onClick={() => usePlanTicket.getState().setOpen(false)}>
            {t('card.close')}
          </button>
        )}
      </div>
      <div className={p.row}>
        <span className={p.rowLabel}>{t('card.why')}</span>
        <span className={p.chips} role="group" aria-label={t('card.why')} data-testid="plan-ticket-why">
          {(['trend', 'level', 'news', 'other'] as const).map((why) => (
            <button key={why} type="button" className={p.chip} aria-pressed={draft?.why === why} data-why={why} onClick={() => edit({ why: draft?.why === why ? null : why })}>
              {whyWord(why)}
            </button>
          ))}
        </span>
        <input className={p.note} value={draft?.note ?? ''} maxLength={PLAN.noteMax} placeholder={t('card.note')} aria-label={t('card.note')} onChange={(e) => edit({ note: e.target.value })} data-testid="plan-ticket-note" />
      </div>
      <div className={p.pair}>
        <div className={p.price}>
          <PriceField label={t('card.wrong')} testId="plan-ticket-stop" value={draft?.stop ?? ''} onChange={(stop) => edit({ stop })} placeholder={shown.guard !== null ? t('card.guardAt', { price: px(shown.guard) }) : market.mid !== null ? px(market.mid) : '0.00'} />
          <span className={p.priceSay}>
            {plan ? (
              <span className={p.loss}>{t('card.at', { usd: usd(-plan.riskUsd), move: move(plan.stop) })}</span>
            ) : stopTyped === null && shown.guard !== null ? (
              t('card.stopNone')
            ) : null}
          </span>
        </div>
        <div className={p.price}>
          <PriceField label={t('card.take')} testId="plan-ticket-take" value={draft?.target ?? ''} onChange={(target) => edit({ target })} placeholder={t('card.takeEmpty')} />
          <span className={p.priceSay}>{plan && plan.rewardUsd !== null && plan.target !== null ? <span className={p.gain}>{t('card.at', { usd: usd(plan.rewardUsd), move: move(plan.target) })}</span> : null}</span>
        </div>
      </div>
      <div className={p.sum} data-testid="plan-ticket-sum">
        <span className={p.sumSay}>
          {plan ? (
            <>
              <b>{t('card.sum', { usd: usd(plan.riskUsd), size: String(plan.size), coin: symbol, notional: usd(plan.notionalUsd) })}</b>
              <br />
              {plan.budgetLeftUsd !== null ? t('card.left', { usd: usd(plan.budgetLeftUsd) }) : rules?.riskPerTradeUsd != null || rules?.weeklyBudgetUsd != null ? t('card.perTrade', { usd: usd(result?.riskAllowedUsd ?? plan.riskUsd) }) : null}
            </>
          ) : problem ? (
            <span className={p.problem} data-testid="plan-ticket-problem" data-problem={problem}>
              {problemWords(t, problem === 'WEEK_UNREAD' && own.uncounted ? 'WEEK_UNCOUNTED' : problem, side, result?.minRiskUsd ?? null, usd)}
            </span>
          ) : (
            t('card.problem.WHY')
          )}
        </span>
        {(needsRisk || (draft?.risk ?? '') !== '') && (
          <input className={p.risk} inputMode="decimal" autoComplete="off" value={draft?.risk ?? ''} placeholder={t('card.risk')} aria-label={t('card.risk')} onChange={(e) => edit({ risk: typing(e.target.value) })} data-testid="plan-ticket-risk" />
        )}
        <button type="button" className={`${p.use} ${inTicket ? p.used : ''}`} disabled={!plan || inTicket} onClick={use} data-testid="plan-ticket-use">
          {inTicket ? t('card.used') : t('card.use')}
        </button>
      </div>
      {result?.guardFirst && plan && <p className={p.problem}>{t('card.guardFirst', { price: px(plan.stop) })}</p>}
      {at === 'simple' && inTicket && plan && (plan.stopFrom === 'own' || plan.target !== null) && <p className={p.priceSay}>{t('card.goes')}</p>}
    </section>
  );

  return (
    <>
      {isOpen ? card : closedLine}
      {checks.length > 0 && (
        <ul className={p.checks} data-testid="plan-checks">
          {checks.map((check) => (
            <CheckLine key={`${check.code}:${'side' in check ? check.side : ''}`} check={check} t={t} usd={usd} pct={(v) => f.percent(v, { maximumFractionDigits: 1 })} />
          ))}
        </ul>
      )}
      {safetyLines.length > 0 && (
        <ul className={p.checks} data-testid="safety-lines">
          {safetyLines.map((line) => (
            <li key={line} className={p.check} data-testid="safety-line">
              <span className={p.checkSay}>{line}</span>
            </li>
          ))}
        </ul>
      )}
      {heldWords && (
        <p className={p.held} role="status" data-testid="plan-held">
          {heldWords}
        </p>
      )}
    </>
  );
}

/** A price of the plan: its name over it, the figure the whole width — a price of six figures stands whole on a phone. */
function PriceField({ label, value, onChange, placeholder, testId }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; testId: string }) {
  return (
    <label className={p.priceField}>
      <span className={p.rowLabel}>{label}</span>
      <input inputMode="decimal" autoComplete="off" spellCheck={false} value={value} placeholder={placeholder} onChange={(e) => onChange(typing(e.target.value))} data-testid={testId} />
    </label>
  );
}

const dedupe = (checks: readonly PlanCheck[]): readonly PlanCheck[] => {
  const seen = new Set<string>();
  return checks.filter((c) => {
    const key = `${c.code}:${'side' in c ? c.side : ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

function problemWords(t: T<'plan'>, problem: string, side: Side, minRisk: number | null, usd: (v: number) => string): string {
  switch (problem) {
    case 'STOP_SIDE':
    case 'TARGET_SIDE':
      return t(`card.problem.${problem}`, { side });
    case 'BELOW_MINIMUM':
      return t('card.problem.BELOW_MINIMUM', { usd: minRisk !== null ? usd(minRisk) : '—' });
    case 'WHY':
    case 'NO_PRICE':
    case 'NO_STOP':
    case 'NO_BUDGET':
    case 'WEEK_UNREAD':
    case 'WEEK_UNCOUNTED':
    case 'WEEK_SPENT':
      return t(`card.problem.${problem}`);
    default:
      return t('card.problem.NO_PRICE');
  }
}

/** One yellow line: the check in a few words, its numbers behind the «i». */
function CheckLine({ check, t, usd, pct }: { check: PlanCheck; t: T<'plan'>; usd: (v: number) => string; pct: (v: number) => string }) {
  let say: string;
  let about: string | null = null;
  switch (check.code) {
    case 'AGAINST_TREND':
      say = t('checks.AGAINST_TREND', { side: check.side, way: check.ways['1d'] });
      about = t('checks.AGAINST_TREND_ABOUT', { a1: Math.round(check.adx['1h']), a4: Math.round(check.adx['4h']), ad: Math.round(check.adx['1d']) });
      break;
    case 'REENTRY_AFTER_GUARD':
      say = t('checks.REENTRY_AFTER_GUARD', { side: check.side, n: check.exits, hours: check.hours, usd: usd(check.netUsd) });
      break;
    case 'TOPUP_AFTER_LIMIT':
      say = t('checks.TOPUP_AFTER_LIMIT', { usd: usd(check.depositsUsd + check.pendingUsd) });
      about = t('checks.TOPUP_ABOUT', { result: usd(check.dayResultUsd), limit: usd(check.lossLimitUsd) });
      break;
    case 'OVERNIGHT': {
      /* A move against the position, said as the loss it is: «−6.2%»; none at all — «0%». */
      const against = (share: number | null) => (share === null ? '—' : share > 0.0005 ? `−${pct(share)}` : pct(0));
      const worst = against(check.worstShare);
      const exit = against(check.exitShare);
      say = check.exitShare === null ? t('checks.OVERNIGHT_NO_EXIT', { nights: check.nights, worst }) : check.reachesExit ? t('checks.OVERNIGHT_REACHES', { nights: check.nights, worst, exit }) : t('checks.OVERNIGHT', { nights: check.nights, worst, exit });
      const funding = check.fundingUsd === null ? t('checks.noFunding') : check.fundingUsd >= 0 ? t('checks.pays', { usd: usd(check.fundingUsd) }) : t('checks.gets', { usd: usd(-check.fundingUsd) });
      about = t('checks.OVERNIGHT_ABOUT', { hours: check.hours, funding, by: check.exitBy ?? 'stop' });
      break;
    }
  }
  return (
    <li className={p.check} data-testid={`plan-check-${check.code}`}>
      <span className={p.checkSay}>{say}</span>
      {about && (
        <Info label={say} side="above" align="end" wide>
          {about}
        </Info>
      )}
    </li>
  );
}

