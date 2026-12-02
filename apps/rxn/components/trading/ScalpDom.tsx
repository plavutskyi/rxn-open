'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { domBudget, domRunClose, domRunReverse, type DomPlace, type DomReversePlan, type DomRun, type DomRunIo } from '@/engine/dom';
import { useFormat, useT } from '@/i18n/client';
import { chartFeed } from '@/lib/chart/feed';
import { settingsNow } from '@/lib/bar/use-settings';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useAlgos } from '@/lib/trading/algo/store';
import type { ChartAction } from '@/lib/trading/chart-layer';
import { honestLine, marginOf, tradeLeverage } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { guardWanted } from '@/lib/trading/guards';
import { accountFor, builderStanding, liveMarket, useTrading } from '@/lib/trading/store';
import { atHeldTerms, heldTerms, quoteOrder, type DepthBook } from '@/lib/trading/tools/quote';
import { builderRides } from '@/lib/trading/tools/tools';
import type { OrderRequest, ToolOutcome } from '@/lib/trading/tools/types';
import { ownRequests } from '@/lib/trading/venue';
import { problemWords } from '@/lib/trading/words';
import { handOwner, pointerSettled, useDomHand, watchPointer, type DomAnswer, type DomExit, type DomHand, type DomHolding } from '../scalp/dom-hand';
import { runAction } from './chart-run';
import { domAnswerOf, domAnswerOfAll, domRequest, type DomAnswerDeps } from './dom-answer';
import { Confirm } from './Confirm';
import { planFlip } from './ticket/plan-gate';
import { takerRateOn, useTradeT } from './hooks';
import { useAccess } from './parts';
import s from './trading.module.css';

/** What waits for the person's word: an order of the ladder's, its move, the position's exit, or the position turned round. */
type Asked = Readonly<{
  action: Extract<ChartAction, { kind: 'place' } | { kind: 'modify' } | { kind: 'tpsl' }>[];
  /** The position turned round: closed, read flat, then the reviewed order the other way (`domRunReverse`). */
  flip?: Readonly<{ coin: string; plan: DomReversePlan; request: OrderRequest; what: string }>;
  /** The position closed, asked first where the person turned on «Confirm before a close». */
  close?: Readonly<{ coin: string }>;
  /** The ladder's book asked again as Confirm is pressed: why the order may not go now, or null. */
  recheck?: () => string | null;
  /** The coins the order asks for: what a part filled is said against. */
  requested?: number;
  resolve: (answer: DomAnswer | null) => void;
}>;

/** How often the address's requests are read again while the ladder stands, ms (a read costs no request). */
const BUDGET_EVERY_MS = 60_000;

const TRIGGER_EXIT: Readonly<Record<string, DomExit['kind']>> = { takeProfitMarket: 'tp', takeProfitLimit: 'tp', stopMarket: 'sl', stopLimit: 'sl' };

/** The whole book the page holds for a market, as the trade store prices an order from the book: the tools weigh it. */
function bookOf(coin: string): DepthBook | null {
  try {
    return chartFeed().peekBook?.(coin, 'full')?.book ?? null;
  } catch {
    return null;
  }
}

/**
 * The trading ladder's hand on a build that trades (`RXN_DOM`): what the Scalp desk's ladder (`../scalp/Dom.tsx`)
 * places, moves and cancels goes the way the chart's own does — `runAction` and the trade store underneath: the person's
 * own rules first for an order that opens, the word on liquidation above 20×, the trade tools' quote and checks,
 * the RXN key's signature, and the latency meter around it. Without one-click each order and each move is reviewed first,
 * with the ticket's own line of fee, liquidation and risk; a cancel is a way out and goes at once.
 *
 * An order of the ladder's is a post-only limit at the row's price (`tif: 'Alo'`: RXN takes no fee on a manual post-only
 * order) or an order at the market, of the ladder's size in coins, at the ticket's leverage and margin — a held position's
 * own where there is one; a stop of the ladder's (V and a click) is a stop entry at the market once it fires. The
 * position's take-profit and stop-loss (C and a click, or dragged), the turn round and the market's orders cleared go the
 * same way — the take-profit and stop-loss reviewed unless one-click, the turn round asking the person's own rules first
 * and going in two steps (closed, read flat, opened the reviewed size the other way); a cancel is a way out and goes at
 * once, a close too unless the person turned on «Confirm before a close». What an order became is said honestly
 * (`domVerdict`); a close and a reverse are done once the account read after them says so. A confirmation pressed later asks the ladder's book again: an order
 * whose book went old meanwhile does not go. It draws nothing but the confirmation; it tells the ladder what the account
 * holds on every market, whether the Guard stands for it, and how many of the address's requests are left.
 */
export default function ScalpDom() {
  const t = useTradeT();
  const td = useT('dom');
  const f = useFormat();
  const { access } = useAccess();
  const busy = useTrading((st) => st.busy);
  const armed = useTrading((st) => st.armed);
  const orders = useTrading((st) => st.orders);
  const accounts = useTrading((st) => st.accounts);
  const pending = useTrading((st) => st.pending);
  const markets = useTrading((st) => st.markets);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const guards = useTrading((st) => st.guards);
  const desk = useDomHand((st) => st.desk);
  const [asked, setAsked] = useState<Asked | null>(null);

  // What the account holds on each market, for the rows.
  useEffect(() => {
    const byCoin: Record<string, { orders: DomHolding['orders'][number][]; exits: DomExit[]; position: DomHolding['position']; exitRate: number; pending: number[]; guard: boolean }> = {};
    const of = (coin: string) => (byCoin[coin] ??= { orders: [], exits: [], position: null, exitRate: takerRateOn(markets?.find((m) => m.coin === coin) ?? null, profile, config), pending: [], guard: guardWanted(guards, coin) });
    for (const o of orders ?? []) {
      const exit = TRIGGER_EXIT[o.type];
      if (o.type === 'limit' && o.triggerPrice === null) of(o.coin).orders.push({ oid: o.oid, side: o.side, price: o.limitPrice, size: o.size });
      else if (exit && o.triggerPrice !== null && (o.reduceOnly || o.positionTpsl)) of(o.coin).exits.push({ kind: exit, price: o.triggerPrice, oid: o.oid });
      // A stop entry — a trigger that opens — stands on its trigger's row, and is cancelled, not dragged.
      else if (exit === 'sl' && o.triggerPrice !== null) of(o.coin).orders.push({ oid: o.oid, side: o.side, price: o.triggerPrice, size: o.size, kind: 'stop' });
      if (pending[o.oid]) of(o.coin).pending.push(o.oid);
    }
    for (const account of Object.values(accounts ?? {})) {
      for (const p of account.positions) if (p.size !== 0) of(p.coin).position = { size: p.size, entry: p.entry, liquidation: p.liquidation, fundingPaid: p.fundingPaid };
    }
    for (const coin of desk) of(coin);
    useDomHand.getState().setHoldings(byCoin);
  }, [orders, accounts, pending, markets, profile, config, guards, desk]);

  // The address's requests: read while the ladder stands and trading is on, less what this page sent since the read.
  useEffect(() => {
    if (access !== 'ready') return useDomHand.getState().setBudget(null);
    let read: Readonly<{ limit: Readonly<{ cap: number; used: number; surplus: number }> | null; sent: number }> = { limit: null, sent: 0 };
    let on = true;
    const show = () => useDomHand.getState().setBudget(domBudget(read.limit, ownRequests().left - read.sent));
    let retry: ReturnType<typeof setTimeout> | null = null;
    const fetchNow = () => {
      const tools = useTrading.getState().tools();
      /* The key's tools come a moment after trading turns on: asked again shortly, not at the next minute. */
      if (!tools) return void (retry ??= setTimeout(() => ((retry = null), fetchNow()), 3_000));
      const sent = ownRequests().left;
      void tools.rateLimit().then((limit) => {
        if (!on || !limit) return;
        read = { limit, sent };
        show();
      });
    };
    fetchNow();
    const reading = setInterval(fetchNow, BUDGET_EVERY_MS);
    const counting = setInterval(show, 2_000);
    return () => {
      on = false;
      clearInterval(reading);
      clearInterval(counting);
      if (retry) clearTimeout(retry);
      useDomHand.getState().setBudget(null);
    };
  }, [access]);

  /** The request a plan of the ladder's is for this account: the ticket's terms, a held position's where there is one. */
  const requestOf = (coin: string, plan: DomPlace): OrderRequest | null => {
    const st = useTrading.getState();
    const listed = st.markets?.find((m) => m.coin === coin);
    if (!listed) return null;
    const market = liveMarket(listed, useMarket.getState().ctx[coin]);
    const held = heldTerms(accountFor(st.accounts, coin), coin);
    const form = useForm.getState().form;
    return domRequest(coin, plan, { leverage: tradeLeverage(form, market, held), margin: marginOf(form, market, held) });
  };
  const words = useRef({ t, td, f });
  words.current = { t, td, f };
  const whatOf = (coin: string, plan: DomPlace): string => {
    const { td, f } = words.current;
    const asset = useMarket.getState().known[coin];
    const price = asset ? formatPrice(plan.price, asset.szDecimals) : String(plan.price);
    const base = coin.includes(':') ? coin.split(':')[1]! : coin;
    return td(`preview.${plan.kind}`, { side: plan.side, size: plan.size, coin: base, price, usd: f.usd(Number(plan.size) * plan.price, { maximumFractionDigits: 0 }) });
  };
  /**
   * What an outcome says to the ladder, honestly (`domVerdict`): a silence is «may have gone» — the account is read
   * again at once — never «not sent»; a part filled says how much of `requested`.
   */
  const answerDeps: DomAnswerDeps = {
    note: () => useTrading.getState().note,
    problem: (code) => problemWords(code, words.current.t),
    reread: () => void useTrading.getState().reread(),
  };
  const answerOf = (outcome: ToolOutcome | null, requested: number | null = null): DomAnswer | null => domAnswerOf(outcome, requested, answerDeps);
  const send = (actions: Asked['action'], requested: number | null = null): Promise<DomAnswer | null> =>
    Promise.all(actions.map((action) => runAction(action, bookOf(action.kind === 'place' ? action.request.coin : action.coin)))).then((outcomes) => domAnswerOfAll(outcomes, requested, answerDeps));
  /* A confirmation opens once the press that asked for it is let go — never under the browser's menu for a right click. */
  const ask = (action: Asked['action'], recheck?: () => string | null, requested: number | null = null): Promise<DomAnswer | null> =>
    new Promise((resolve) => void pointerSettled().then(() => setAsked({ action, recheck, resolve: (answer) => resolve(answer), ...(requested !== null ? { requested } : {}) })));
  /* The ladder's market not in the trading code's list: said, never a click that does nothing. */
  const notListed = (coin: string): DomAnswer => ({ ok: false, ms: null, said: words.current.td('notListed', { market: marketName(coin) }), verdict: 'held' });
  /** What a close and a reverse ask of the trading code, and the account read again after each step. */
  const runIo = (coin: string, request: OrderRequest | null): DomRunIo => ({
    /* A chase on the market stops first, or it would buy the position back. */
    stop: () => useAlgos.getState().stopMarket(coin).then(() => undefined),
    close: () => runAction({ kind: 'close', coin, share: 1, what: words.current.td('closed') }, null),
    open: request ? () => runAction({ kind: 'place', request, what: words.current.td('reversed') }, bookOf(coin)) : undefined,
    reread: async () => {
      if (!(await useTrading.getState().reread())) return undefined;
      const position = accountFor(useTrading.getState().accounts, coin)?.positions.find((p) => p.coin === coin && p.size !== 0);
      return position ? position.size : null;
    },
  });
  const sizeNow = (coin: string): number => accountFor(useTrading.getState().accounts, coin)?.positions.find((p) => p.coin === coin && p.size !== 0)?.size ?? 0;
  const ran = (run: DomRun): DomAnswer => ({ ok: run.done, ms: null, said: null, verdict: run.verdict ?? undefined, run });
  const closeNow = (coin: string): Promise<DomAnswer | null> => domRunClose(runIo(coin, null), sizeNow(coin)).then(ran);
  /* The position turned round: the person's own rules first, as the terminal's key asks them, then close and open. */
  const flipNow = (coin: string, plan: DomReversePlan, request: OrderRequest): Promise<DomAnswer | null> => {
    const flipped = planFlip(coin);
    if (!flipped) return Promise.resolve(null);
    return domRunReverse(runIo(coin, request), plan, sizeNow(coin)).then((run) => {
      flipped(run.done);
      return ran(run);
    });
  };

  const blocked = access !== 'ready' ? t('review.turnOn') : busy === 'panic' ? t('review.panic') : null;
  const hand: DomHand = useMemo(
    () => ({
      kind: 'live',
      blocked,
      off: access !== 'ready',
      armed,
      preview: (coin, plan) => {
        const st = useTrading.getState();
        const listed = st.markets?.find((m) => m.coin === coin);
        const request = requestOf(coin, plan);
        if (!listed || !request) return null;
        const account = accountFor(st.accounts, coin);
        const quote = quoteOrder({ request: atHeldTerms(request, account), market: liveMarket(listed, useMarket.getState().ctx[coin]), account, rates: { taker: st.profile?.takerRate ?? null, maker: st.profile?.makerRate ?? null, builderRides: builderRides(builderStanding(st.config, st.profile)) }, book: bookOf(coin) });
        if (quote.problem) return problemWords(quote.problem, words.current.t);
        const line = honestLine(quote);
        const { t } = words.current;
        return t('review.line', { fee: line.fee, liquidation: line.liquidation, risk: line.riskKind === 'stop' ? t('ticket.honest.loseAtSl', { risk: line.risk }) : line.riskKind === 'account' ? t('review.riskAccount') : t('review.risk', { risk: line.risk }) });
      },
      place: (coin, plan, _book, recheck) => {
        const request = requestOf(coin, plan);
        if (!request) return Promise.resolve(notListed(coin));
        const action = [{ kind: 'place' as const, request, what: whatOf(coin, plan) }];
        /* With one-click the order goes within the press: its time is the press's. */
        return useTrading.getState().armed ? send(action, Number(plan.size)) : ask(action, recheck, Number(plan.size));
      },
      move: (coin, oids, price) => {
        const asset = useMarket.getState().known[coin];
        const what = words.current.td('preview.move', { price: asset ? formatPrice(price, asset.szDecimals) : String(price) });
        const action = oids.map((oid) => ({ kind: 'modify' as const, coin, oid, price, what }));
        return useTrading.getState().armed ? send(action) : ask(action);
      },
      cancel: (coin, oids) => Promise.all(oids.map((oid) => runAction({ kind: 'cancel', coin, oid }, null))).then((outcomes) => answerOf(outcomes.find((o) => o && !o.ok) ?? outcomes[0] ?? null)),
      exit: (coin, kind, price) => {
        const asset = useMarket.getState().known[coin];
        const what = words.current.td(`exitSet.${kind}`, { price: asset ? formatPrice(price, asset.szDecimals) : String(price) });
        const action = [{ kind: 'tpsl' as const, coin, tp: kind === 'tp' ? price : null, sl: kind === 'sl' ? price : null, what }];
        return useTrading.getState().armed ? send(action) : ask(action);
      },
      /* A way out, at once — asked first only where the person turned on «Confirm before a close», as every close is. */
      close: (coin) => {
        if (!settingsNow().closeConfirm) return closeNow(coin);
        return new Promise((resolve) => void pointerSettled().then(() => setAsked({ action: [], close: { coin }, resolve })));
      },
      flip: (coin, plan, recheck) => {
        const request = requestOf(coin, { kind: 'market', side: plan.side, price: plan.price, size: plan.open });
        if (!request) return Promise.resolve(notListed(coin));
        if (useTrading.getState().armed) return flipNow(coin, plan, request);
        const asset = useMarket.getState().known[coin];
        const base = coin.includes(':') ? coin.split(':')[1]! : coin;
        const { td, f } = words.current;
        const what = td('reversePlan', { side: plan.side === 'sell' ? 'long' : 'short', size: asset ? formatPrice(Number(plan.open), asset.szDecimals) : plan.open, coin: base, usd: f.usd(plan.usd, { maximumFractionDigits: 0 }) });
        /* A confirmation that stood a while asks the ladder's book and the position again as it is pressed. */
        return new Promise((resolve) => void pointerSettled().then(() => setAsked({ action: [], flip: { coin, plan, request, what: `${what}. ${td('reverseSteps')}` }, recheck, resolve })));
      },
      /*
       * Every order of the market but the position's exits and the Guard: a chase stops first. A way out never waits for a
       * read — the market's list of orders weighs 20 and, in a minute the page has spent near the reader's ceiling, waits
       * for room — so the orders the ladder shows go at once by their ids, as each one's cross sends it; with none shown,
       * the market's list is asked, as the terminal's key clears it.
       */
      cancelAll: (coin) => {
        const shown = (useDomHand.getState().holdings[coin]?.orders ?? []).map((o) => o.oid);
        return useAlgos
          .getState()
          .stopMarket(coin)
          .then(async () =>
            shown.length > 0
              ? domAnswerOfAll(await Promise.all(shown.map((oid) => runAction({ kind: 'cancel', coin, oid }, null))), null, answerDeps)
              : answerOf(await useTrading.getState().cancelMarket(coin, true)),
          );
      },
      setGuard: (coin, on) => void useTrading.getState().setGuard(coin, on),
    }),
    // The hand's words and reads are the newest through refs and the stores; it changes with what the ladder shows of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocked, armed, access],
  );
  // One maker of hands: a new one (one-click turned on, trading turned off) keeps what the ladder holds — the position
  // never leaves the foot for a switch; only this component's going takes it away.
  const [owner] = useState(handOwner);
  useEffect(() => watchPointer(), []);
  useEffect(() => owner.lend(hand), [owner, hand]);
  useEffect(() => owner.release, [owner]);

  // The confirmation: the order and the ticket's line on it, the move, the exit or the turn round; Confirm sends it —
  // once the ladder's book still lets it go — and anything else sends nothing.
  const shown = asked?.action[0] ?? null;
  const st = useTrading.getState();
  /* The order the review weighs: the one placed, or the one a reverse opens the other way. */
  const weighed = shown?.kind === 'place' ? shown.request : (asked?.flip?.request ?? null);
  const reviewQuote = weighed ? (() => {
    const listed = st.markets?.find((m) => m.coin === weighed.coin);
    if (!listed) return null;
    const account = accountFor(st.accounts, weighed.coin);
    /* A reverse opens after the close: weighed as a new position, not added to the one it turns round. */
    const request = asked?.flip ? weighed : atHeldTerms(weighed, account);
    return quoteOrder({ request, market: liveMarket(listed, useMarket.getState().ctx[weighed.coin]), account, rates: { taker: st.profile?.takerRate ?? null, maker: st.profile?.makerRate ?? null, builderRides: builderRides(builderStanding(st.config, st.profile)) }, book: bookOf(weighed.coin) });
  })() : null;
  const line = reviewQuote ? honestLine(reviewQuote) : null;
  const close = (answer: DomAnswer | null) => {
    asked?.resolve(answer);
    setAsked(null);
  };
  return (
    <Confirm
      open={asked !== null}
      title={asked?.close ? t('positions.closeAsk.all', { coin: marketName(asked.close.coin) }) : shown?.kind === 'place' || asked?.flip ? t('review.place') : t('review.change')}
      act={asked?.close ? t('positions.close') : t('review.confirm')}
      backFirst={Boolean(asked?.close)}
      busy={busy === 'panic' || ((shown?.kind === 'place' || Boolean(asked?.flip)) && (busy !== null || (reviewQuote?.problem ?? null) !== null))}
      onAct={() => {
        const now = asked;
        setAsked(null);
        if (!now) return;
        if (now.close) return void closeNow(now.close.coin).then(now.resolve);
        /* The book of the click may have gone old while the confirmation stood: it is asked again. */
        const why = now.recheck?.() ?? null;
        if (why) return now.resolve({ ok: false, ms: null, said: why, verdict: 'held' });
        if (now.flip) return void flipNow(now.flip.coin, now.flip.plan, now.flip.request).then(now.resolve);
        void send(now.action, now.requested ?? null).then(now.resolve);
      }}
      onClose={() => close(null)}
    >
      <p>{asked?.close ? t('positions.closeAsk.note') : (shown?.what ?? asked?.flip?.what ?? '')}</p>
      {line ? <p className={s.dim}>{t('review.line', { fee: line.fee, liquidation: line.liquidation, risk: line.riskKind === 'stop' ? t('ticket.honest.loseAtSl', { risk: line.risk }) : line.riskKind === 'account' ? t('review.riskAccount') : t('review.risk', { risk: line.risk }) })}</p> : null}
      {reviewQuote?.problem ? <p className={s.bad}>{problemWords(reviewQuote.problem, t)}</p> : null}
    </Confirm>
  );
}
