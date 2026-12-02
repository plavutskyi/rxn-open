'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import { askCents, cents, centsExact } from '@/lib/predictions/chance';
import { holdBook } from '@/lib/predictions/feed';
import { usePredictions } from '@/lib/predictions/store';
import { quickSums, spendableUsd, sumText } from '@/lib/predictions/sums';
import { namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { WAYS } from '@/lib/deposits';
import { useDeposit } from '@/lib/deposit/store';
import { HL, OUTCOME_BUY_FEE } from '@/lib/network';
import { isSignerWindow } from '@/lib/trading/key';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { outcomeLeastBuy, quoteOutcome, sellAllRequest, sellAllStands, type OutcomeAction, type OutcomeOrderType, type OutcomeQuote, type OutcomeRequest } from '@/lib/trading/tools/outcome';
import { heldSaleRate, heldWorth, sellAllPlan } from '../../engine/outcome-position.ts';
import { MOVE_SETTLE_MS, spotShortfall } from '@/lib/trading/transfer';
import { usdUp } from '@/lib/trading/full-price';
import { outcomeProblemWords } from '@/lib/trading/words';
import { Info } from '../Info';
import { Confirm } from './Confirm';
import { Connect, Enable, Note } from './TradePanel';
import { useAccess, usd } from './parts';
import s from './trading.module.css';
import pt from './prediction-ticket.module.css';

/** What a typed figure keeps: digits and one point. */
const typing = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
/** A quick sum on its button: whole dollars bare («$25»), else to the cent. */
const chip = (v: number) => (Number.isInteger(v) ? `$${v}` : usd(v));
/** A rate as a per cent, no trailing zeros: 0.0005 → «0.05», 0 → «0». */
const percent = (rate: number) => String(Number((rate * 100).toFixed(3)));
/** RXN's fee in dollars as the line says it: «$0.00» when none, a fraction of a cent rounded up, never hidden. */
const feeUsd = (v: number) => (v > 0 ? usdUp(v) : usd(0));

/** A name kept as given, where the tab hands no translator. */
const sameName = (label: string) => label;

function Seg<T extends string>({ label, items, value, onChange }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={pt.seg} role="group" aria-label={label}>
      {items.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** The ticket's one sum, in large figures: the dollars of a buy, the shares of a sale, a limit's price. */
function Amount({ label, value, onChange, unit, placeholder }: { label: string; value: string; onChange: (v: string) => void; unit: string; placeholder?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={pt.amount} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id}>{label}</label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} onChange={(e) => onChange(typing(e.target.value))} />
      <span className={pt.unit}>{unit}</span>
    </div>
  );
}

/** One side's book, held while the ticket is open: the price a buy takes and a sale gets. */
function useSideBook(coin: string): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    setBook(null);
    return holdBook(coin, setBook);
  }, [coin]);
  return book;
}

/**
 * What the trade costs and pays, before anything is signed: on a buy, what a win pays — after Hyperliquid's fee
 * at settlement — in large figures, the total it costs with every fee in, and RXN's fee in dollars on its own line; on a
 * sale, what it brings after both fees, RXN's and Hyperliquid's in dollars. The rest — shares and their average, the
 * worst price, the most it may take — behind «Details». Every figure is the trade tools' quote (`quoteOutcome`).
 */
function Figures({ quote, label, winsIf, quoteToken }: { quote: OutcomeQuote; label: string; winsIf: string; quoteToken: string }) {
  const t = useT('predictions');
  const buying = quote.action === 'buy';
  const some = quote.sharesNumber > 0;
  const rate = percent(quote.ryntraTenths / 100_000);
  /* What the entry costs as it fills: the shares at their expected average, and RXN's fee on them. */
  const cost = quote.notional + quote.ryntraFee;
  const dash = <span className={pt.blank}>—</span>;
  return (
    <div className={pt.figures} data-testid="outcome-line">
      {buying ? (
        <div className={pt.hero}>
          <span>{t('ticket.winIf', { outcome: winsIf })}</span>
          <b className={some ? pt.up : pt.blank}>{some ? usd(quote.payout) : '—'}</b>
          {some && <small className={quote.gainIfWins >= 0 ? pt.up : pt.down}>{t('fee.net', { gain: `${quote.gainIfWins >= 0 ? '+' : '−'}${usd(Math.abs(quote.gainIfWins))}` })}</small>}
        </div>
      ) : (
        <div className={pt.hero}>
          <span>{t('ticket.youGet')}</span>
          <b className={some ? '' : pt.blank}>{some ? usd(quote.total) : '—'}</b>
        </div>
      )}
      <dl className={pt.rows}>
        {buying && (
          <div>
            <dt>{t('fee.cost')}</dt>
            <dd>{some ? usd(cost) : dash}</dd>
          </div>
        )}
        <div>
          <dt>
            {t('fee.rxn')}
            <i>{`${rate}%`}</i>
            <Info label={t('fee.rxn')} align="end">
              {t('fee.about', { rate })}
            </Info>
          </dt>
          <dd>{some ? feeUsd(quote.ryntraFee) : dash}</dd>
        </div>
        {!buying && (
          <div>
            <dt>{t('fee.hyperliquid')}</dt>
            <dd>{some ? (quote.feeUpTo ? t('live.feeUpTo', { fee: usdUp(quote.hyperliquidFee) }) : feeUsd(quote.hyperliquidFee)) : dash}</dd>
          </div>
        )}
      </dl>
      <details className={pt.more}>
        <summary>{t('v2.details')}</summary>
        <dl>
          <div>
            <dt>{t('ticket.shares')}</dt>
            <dd>{some ? t('ticket.sharesAt', { shares: `${quote.shares} ${label}`, price: quote.average !== null ? cents(quote.average) : '—' }) : '—'}</dd>
          </div>
          <div>
            <dt>{t(buying ? 'v2.noWorseBuy' : 'v2.noWorseSell')}</dt>
            <dd>{quote.price !== null ? centsExact(Number(quote.price)) : '—'}</dd>
          </div>
          {buying && (
            <div>
              <dt>{t('v2.mostItTakes')}</dt>
              <dd>{some ? usd(quote.total) : '—'}</dd>
            </div>
          )}
          {buying && (
            <div>
              <dt>{t('fee.hyperliquid')}</dt>
              <dd>{usd(0)}</dd>
            </div>
          )}
        </dl>
        {buying && <p>{t('v2.pays', { quote: quoteToken })}</p>}
      </details>
    </div>
  );
}

/**
 * The ticket of an outcome market (HIP-4) on a build whose Predictions tab trades (`RXN_PREDICTIONS=trade`):
 * the same steps as a perp's — connect, fund, turn trading on — then Yes or No, buy or sell, at the market or a limit,
 * the dollars or the shares, one line of what it costs and pays, and one button. The order goes through the trade
 * tools' `placeOutcome` — the same RXN key and engine as every order, RXN's builder on it.
 */
/**
 * `say` — a side's or an outcome's name as the tab says it in the page's language («Yes» — «Так», «Draw» — «Нічия»): used
 * for what is shown only; the order and its notes keep the venue's own label.
 */
export default function PredictionTicket({ event, market, side, onSide, say = sameName }: { event: PredictionEvent; market: PredictionMarket; side: 0 | 1; onSide: (side: 0 | 1) => void; say?: (label: string) => string }) {
  const status = useWallet((st) => st.status);
  const wallet = useWallet((st) => st.wallet);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const perpsFree = useTrading((st) => st.accounts?.['']?.withdrawable ?? null);
  /* Every dex's positions: on some accounts a HIP-3 dex draws on the same perps money — warning too often is the safe side. */
  const perpsOpen = useTrading((st) => Object.values(st.accounts ?? {}).some((a) => a.positions.length > 0));
  const movedAt = useTrading((st) => st.movedAt);
  const movedOk = useTrading((st) => st.movedOk);
  /* The ticket looks again when the pause after a move ends: a move still lacking is offered then, not on the next poll. */
  const [, wake] = useState(0);
  useEffect(() => {
    if (movedAt === null) return;
    const left = MOVE_SETTLE_MS - (Date.now() - movedAt);
    if (left <= 0) return;
    const id = setTimeout(() => wake((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [movedAt]);
  const vaultError = useTrading((st) => st.vaultError);
  const holdings = useTrading((st) => st.outcomes);
  const config = useTrading((st) => st.config);
  const profile = useTrading((st) => st.profile);
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const { access } = useAccess();
  const t = useT('predictions');
  /* A sum the person typed or chose: only then is «Not enough USDC» said — never over a sum the ticket put there. */
  const [typed, setTyped] = useState(false);
  const [action, setAction] = useState<OutcomeAction>('buy');
  const [type, setType] = useState<OutcomeOrderType>('market');
  /* Empty until the book says the least sum this market takes: the ticket opens on it, never on a guess. */
  const [amount, setAmount] = useState('');
  const [limit, setLimit] = useState('');
  const [postOnly, setPostOnly] = useState(false);
  const [review, setReview] = useState(false);
  /* A figure typed or a review opened keeps the outcome where it is: the card never settles it elsewhere after. */
  const touch = <T,>(set: (value: T) => void, value: T) => {
    usePredictions.getState().hold();
    set(value);
  };
  /* «Sell all»: an action of its own, never written into the fields — the engine's plan at the press, its own review,
     and that plan sent on Confirm, or nothing, with «The bid moved», when the book no longer holds it. */
  const [allReview, setAllReview] = useState<Readonly<{ request: OutcomeRequest; quote: OutcomeQuote; kind: 'all' | 'part'; price: number; at: number }> | null>(null);
  const [allMoved, setAllMoved] = useState(false);
  /* A field changed by the person: the order is theirs again, «Sell all» let go. */
  const edit = <T,>(set: (value: T) => void, value: T) => {
    touch(set, value);
  };
  const reviewed = useRef<string | null>(null);
  /* The order the review showed, as it was: only that goes, and nothing if the ticket changed under the review. */
  const reviewedRequest = useRef<string | null>(null);
  const yes = useSideBook(market.yes.coin);
  const no = useSideBook(market.no.coin);
  const chosen = side === 0 ? market.yes : market.no;
  const book = side === 0 ? yes : no;
  /* A question's side says its outcome: «No change — Yes», paid «if No change», «if not No change» for No. */
  const multi = event.kind === 'multi';
  const label = multi ? `${market.label} — ${chosen.label}` : chosen.label;
  /* What the person reads: the same names in the page's language. */
  const shown = multi ? `${say(market.label)} — ${say(chosen.label)}` : say(chosen.label);
  const winsIf = multi ? (side === 0 ? say(market.label) : t('side.not', { outcome: say(market.label) })) : say(chosen.label);
  const named = namedSides(market);

  /* The account's spot balance, shares and resting orders: on opening, every 15 s while open, and after each trade. */
  const reading = access === 'ready' || access === 'fee' || access === 'paused';
  useEffect(() => {
    if (!reading) return;
    void useTrading.getState().readOutcomes();
    const id = setInterval(() => document.visibilityState === 'visible' && void useTrading.getState().readOutcomes(), 15_000);
    return () => clearInterval(id);
  }, [reading, market.outcome]);
  const resting = useTrading((st) => st.outcomeOrders);
  const pending = useTrading((st) => st.pending);
  const mine = (resting ?? []).filter((o) => o.coin === market.yes.coin || o.coin === market.no.coin);

  const held = holdings?.shares.get(chosen.coin) ?? null;
  const available = holdings?.tokens.get(market.quote) ?? null;
  // Selling is for shares held — a sale resting on all of them still holds them; the choice goes back to buying only when
  // the side holds none.
  const canSell = (held?.total ?? 0) >= 1;
  const act: OutcomeAction = canSell ? action : 'buy';
  /* The event's title above the ticket follows the side of the trade: «Sell LAL» once Sell is chosen. */
  useEffect(() => {
    usePredictions.getState().setSelling(act === 'sell' || allReview !== null);
    return () => usePredictions.getState().setSelling(false);
  }, [act, allReview]);
  /* Sync the buy dollar amount so Event Breakdown updates shares, fees and instant exit live. */
  useEffect(() => {
    usePredictions.getState().setTicketUsd(act === 'buy' ? Number(amount) || null : null);
    return () => usePredictions.getState().setTicketUsd(null);
  }, [act, amount]);
  /* Another outcome, side or action under an open review: the review closes — what is sent is only ever what was reviewed. */
  useEffect(() => setReview(false), [market.outcome, side, act]);
  // Sold out, the ticket is back on Buy and stays there: the next shares bought do not turn it to Sell by themselves.
  useEffect(() => {
    if (!canSell && holdings) setAction('buy');
  }, [canSell, holdings]);
  // Buying names dollars and selling shares: a figure typed for one is never carried over as the other.
  const lastAct = useRef(act);
  /* «Sell all»: the shares to sell, carried over the switch to Sell — the one figure that is carried. */
  const sellingAll = useRef<string | null>(null);
  useEffect(() => {
    if (lastAct.current === act) return;
    lastAct.current = act;
    setAmount(sellingAll.current ?? '');
    setTyped(sellingAll.current !== null);
    sellingAll.current = null;
    /* Back on Buy: the ticket opens on the least this market takes again, as it did at first. */
    seeded.current = null;
  }, [act]);
  /* Before a wallet the line counts RXN's fee as the perp's ticket does: the dearer reading, none only when the server says
     its builder is not paid now. */
  const rides = status !== 'connected' ? config === null || config.builder !== null : builderRides(config?.builder && profile?.builderApproved != null ? { address: config.builder, approvedTenths: profile.builderApproved } : null);

  const plan = held && held.free >= 1 && book ? sellAllPlan({ free: held.free, bids: book.bids }) : null;
  const fromFields = useMemo(
    () => ({
      outcome: market.outcome,
      side,
      action: act,
      type,
      tif: type === 'limit' && postOnly ? ('Alo' as const) : ('Gtc' as const),
      amount: act === 'buy' ? { usd: Number(amount) || 0 } : { shares: Number(amount) || 0 },
      price: type === 'limit' ? (Number(limit) || 0) / 100 : null,
    }),
    [market.outcome, side, act, type, postOnly, amount, limit],
  );
  /* A sale of these shares, whichever way it went: «The bid moved» was about the shares before it. */
  useEffect(() => setAllMoved(false), [held?.total]);
  /* Another outcome or side: a «Sell all» reviewed was that one's, and goes. */
  useEffect(() => {
    setAllReview(null);
    setAllMoved(false);
  }, [market.outcome, side]);
  const request = fromFields;
  /* RXN's fee on this order: the deployment's switch and the ceiling the person approved, as the trade tools read them. */
  const approved = status === 'connected' ? (profile?.builderApproved ?? null) : null;
  const quote = useMemo(
    () => quoteOutcome({ request, side: { outcome: market.outcome, side, coin: chosen.coin, asset: chosen.asset, quote: market.quote, feeScale: market.feeScale }, book: book ? { bids: book.bids, asks: book.asks } : null, available, held: held?.free ?? null, builderRides: rides, buyFee: OUTCOME_BUY_FEE, approvedTenths: approved }),
    [request, market, side, chosen, book, available, held, rides, approved],
  );
  /* The least sum that goes at this book, RXN's fee on it included: whole shares worth Hyperliquid's
     least order at the price the order names. Null until the book is read — then no sum is offered at all. */
  const least = useMemo(
    () => (act === 'buy' ? outcomeLeastBuy({ request, side: { outcome: market.outcome, side, coin: chosen.coin, asset: chosen.asset, quote: market.quote, feeScale: market.feeScale }, book: book ? { bids: book.bids, asks: book.asks } : null, available, held: held?.free ?? null, builderRides: rides, buyFee: OUTCOME_BUY_FEE, approvedTenths: approved }) : null),
    [act, request, market, side, chosen, book, available, held, rides, approved],
  );
  /* What may be spent: spot, and on a standard account what one move brings from the perps — whole cents, as the move
     takes them, so «Max» is never a cent more than the move can cover. */
  const spendable = status === 'connected' ? spendableUsd(available, perpsFree, mode === 'standard') : null;
  /* The sums offered: the least this market takes first, then the quick sums above it that the balance covers — every one
     a sum that goes here. None before the book says the least: never a $10 the market then refuses. */
  const sums = useMemo(() => {
    if (least === null) return [];
    const above = quickSums({ balance: spendable, least }).filter((q) => q.usd > least + 0.005);
    return spendable !== null && spendable < least - 1e-9 ? [] : [{ usd: least, part: 'least' as const }, ...above].slice(0, 4);
  }, [spendable, least]);
  /*
   * Until the person names a sum, the ticket puts the least this market takes there — once for each outcome, side and
   * action: never again on its own, so a sum the book moves under never moves with it, and what is reviewed is what goes.
   */
  const seeded = useRef<string | null>(null);
  const seedKey = `${market.outcome}:${side}:${act}`;
  useEffect(() => {
    if (typed || review || act !== 'buy' || least === null || seeded.current === seedKey) return;
    seeded.current = seedKey;
    setAmount(sumText(least));
  }, [typed, review, act, least, seedKey]);
  const pickSum = (usdValue: number) => {
    setTyped(true);
    touch(setAmount, sumText(usdValue));
  };
  /* A sum typed under the least that goes: the least, offered in one tap, instead of a refusal. */
  const offerLeast = act === 'buy' && quote.problem === 'BELOW_MINIMUM' && least !== null && Number(amount) > 0;
  /* What a problem says, and when: «Not enough» only over a sum the person named — or at once where the balance covers
     not even the least that goes, so no sum is offered. */
  const said = (problem: OutcomeQuote['problem']) => problem !== null && Number(amount) > 0 && !(problem === 'NOT_ENOUGH' && !typed && sums.length > 0) && !(offerLeast && problem === 'BELOW_MINIMUM');
  const least$ = offerLeast && least !== null ? (
    <button type="button" className={pt.offer} onClick={() => pickSum(least)}>
      <span>{t('v2.least')}</span>
      <b>{t('v2.useLeast', { amount: usd(least) })}</b>
    </button>
  ) : null;

  const priceOf = (b: Book | null) => (b?.asks[0] ? askCents(b.asks[0].price) : '—');
  /* No age check on the book's time, as on a perp's ticket: Hyperliquid pushes a book only when it moves, and the order's
     own limit already keeps it from filling worse than quoted. */
  const send = async () => {
    setReview(false);
    /* Only the outcome and side the review showed: anything moved since sends nothing. */
    if (reviewed.current !== `${market.outcome}:${side}:${act}`) return;
    /* And only the sum, price and kind the review showed: a ticket changed under it sends nothing. */
    if (reviewedRequest.current !== JSON.stringify(request)) return;
    await useTrading.getState().placeOutcome(request, { quote: market.quote, feeScale: market.feeScale, label, book: book ? { bids: book.bids, asks: book.asks } : null });
  };

  const sides = (
    <div className={s.pair} role="group" aria-label={t('ticket.side')}>
      {([0, 1] as const).map((n) => {
        const m = n === 0 ? market.yes : market.no;
        return (
          <button key={n} type="button" aria-pressed={side === n} aria-label={multi ? `${say(market.label)} — ${say(m.label)}` : undefined} className={`${s.outcomeSide} ${named ? s.outcomeNamed : n === 0 ? s.outcomeYes : s.outcomeNo}`} onClick={() => onSide(n)}>
            <span>{say(m.label)}</span>
            <b>{priceOf(n === 0 ? yes : no)}</b>
          </button>
        );
      })}
    </div>
  );

  /* The form and its line: before a wallet too — what a sum buys and pays is there before «Connect wallet». */
  /* What is held on this side: its worth sold at the bid now, less the sale's fees, and its profit — the engine's
     figures (`engine/outcome-position.ts`), the same the portfolio shows. */
  const heldBid = book?.bids[0]?.price ?? null;
  const worth = held ? heldWorth({ shares: held.total, cost: held.cost, bid: heldBid, saleRate: heldSaleRate(market.feeScale, rides, OUTCOME_BUY_FEE) }) : null;
  const heldValue = worth?.value ?? null;
  const heldPnl = worth?.pnl ?? null;
  /* «Sell all» as an order Hyperliquid takes: every share, or what the book takes now, at a price that still makes the
     least order — or none, and the ticket says what to do instead. The fields show the plan; the order is the plan. */
  const sideRef = { outcome: market.outcome, side, coin: chosen.coin, asset: chosen.asset, quote: market.quote, feeScale: market.feeScale };
  const liveBook = book ? { bids: book.bids, asks: book.asks } : null;
  const sellAll = () => {
    /* A paused site still sells what is held: «Sell all» is a way out. */
    if (!plan || plan.kind === 'hold' || !held || (access !== 'ready' && access !== 'paused')) return;
    const order = sellAllRequest(plan, market.outcome, side);
    if (!order) return;
    usePredictions.getState().hold();
    const q = quoteOutcome({ request: order, side: sideRef, book: liveBook, available, held: held.free, builderRides: rides, buyFee: OUTCOME_BUY_FEE, approvedTenths: approved });
    if (q.problem) return setAllMoved(true);
    setAllMoved(false);
    setAllReview({ request: order, quote: q, kind: plan.kind, price: plan.price, at: Date.now() });
  };
  /* Confirm: the plan reviewed, if the book still holds it; else nothing, and the ticket says to press again. */
  const sendAll = async () => {
    const r = allReview;
    setAllReview(null);
    if (!r || !held) return;
    const now = Date.now();
    const problem = quoteOutcome({ request: r.request, side: sideRef, book: liveBook, available, held: held.free, builderRides: rides, buyFee: OUTCOME_BUY_FEE, approvedTenths: approved }).problem;
    if (!sellAllStands(r, { plan: book ? sellAllPlan({ free: held.free, bids: book.bids }) : null, problem, at: now })) return setAllMoved(true);
    await useTrading.getState().placeOutcome(r.request, { quote: market.quote, feeScale: market.feeScale, label, book: liveBook });
  };
  /* An ask for this side never outlives the ticket on it: left, or another side chosen, it is let go. */
  useEffect(() => {
    const coin = chosen.coin;
    return () => {
      if (usePredictions.getState().sellAsk === coin) usePredictions.getState().askSell(null);
    };
  }, [chosen.coin]);
  /* Asked from «Mine»: the ticket opens on Sell, all of this side's shares — and the ask is let go once the shares are read, sold or not. */
  const sellAsk = usePredictions((st) => st.sellAsk);
  useEffect(() => {
    if (!sellAsk || sellAsk !== chosen.coin || !holdings) return;
    /* The book first, where there is something to sell: the plan prices the sale on its bids. */
    if (canSell && !book) return;
    usePredictions.getState().askSell(null);
    if (canSell) sellAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellAsk, chosen.coin, canSell, holdings, book]);

  const fields = (
    <div className={pt.form}>
      {held && held.total >= 1 && (
        <div className={pt.held} data-testid="held-line">
          <span>
            {t('held.line', { shares: String(held.total), side: shown, value: heldValue !== null ? usd(heldValue) : '—' })}
            {heldPnl !== null && <b className={heldPnl >= 0 ? pt.up : pt.down}>{` · ${heldPnl >= 0 ? '+' : '−'}${usd(Math.abs(heldPnl))}`}</b>}
          </span>
          {plan && plan.kind !== 'hold' && (access === 'ready' || access === 'paused') && (
            <button type="button" onClick={sellAll}>
              {plan.kind === 'all' ? t('held.sellAll') : t('held.sellPart', { shares: String(plan.shares) })}
            </button>
          )}
        </div>
      )}
      {/* «The bid moved» only while there is still something «Sell all» could sell. */}
      {allMoved && plan && plan.kind !== 'hold' && held && held.free >= 1 && (
        <p className={pt.note} role="status" data-testid="held-moved">
          {t('held.moved')}
        </p>
      )}
      {/* None can go at once: said plainly, with what to do — never a button that only meets «below the minimum». */}
      {plan?.kind === 'hold' && (
        <p className={pt.note} data-testid="held-hold">
          {/* The least price that goes, as the engine rounded it up — never rounded here, never a price at or past $1. */}
          {plan.why === 'no-bid' ? t('held.noBid') : plan.limitAt === null ? t('held.holdOnly') : t(plan.why === 'thin' ? 'held.thin' : 'held.belowLeast', { price: `${Number((plan.limitAt * 100).toFixed(3))}¢` })}
        </p>
      )}
      <div className={pt.modes}>
        {canSell && <Seg label={t('ticket.buyOrSell')} items={[['buy', t('ticket.buyWord')], ['sell', t('ticket.sellWord')]] as const} value={act} onChange={(v) => edit(setAction, v)} />}
        <Seg label={t('live.orderType')} items={[['market', t('live.market')], ['limit', t('live.limit')]] as const} value={type} onChange={(v) => edit(setType, v)} />
      </div>
      {type === 'limit' && <Amount label={t('live.price')} value={limit} onChange={(v) => edit(setLimit, v)} unit="¢" placeholder={book?.asks[0] ? (book.asks[0].price * 100).toFixed(1) : '50'} />}
      <Amount
        label={act === 'buy' ? t('ticket.amount') : t('ticket.shares')}
        value={amount}
        onChange={(v) => {
          setTyped(true);
          edit(setAmount, v);
        }}
        unit={act === 'buy' ? market.quote : t('ticket.sharesUnit')}
        placeholder={act === 'buy' && least === null ? '…' : '0'}
      />
      {act === 'buy'
        ? sums.length > 0 && (
            <div className={pt.sums}>
              {sums.map((q) => (
                <button key={q.usd} type="button" aria-pressed={Math.abs((Number(amount) || 0) - q.usd) < 0.005} onClick={() => pickSum(q.usd)}>
                  {q.part === 'all' ? t('v2.max', { amount: chip(q.usd) }) : chip(q.usd)}
                </button>
              ))}
            </div>
          )
        : held &&
          held.free >= 1 && (
            <div className={pt.sums}>
              {[0.25, 0.5, 1].map((share) => {
                const shares = String(Math.floor(held.free * share));
                return (
                  <button key={share} type="button" aria-pressed={amount === shares} onClick={() => edit(setAmount, shares)}>
                    {share === 1 ? t('live.max') : `${share * 100}%`}
                  </button>
                );
              })}
            </div>
          )}
      {type === 'limit' && (
        <label className={pt.check}>
          <input type="checkbox" checked={postOnly} onChange={(e) => edit(setPostOnly, e.target.checked)} />
          <span>{t('live.postOnly')}</span>
        </label>
      )}
      {least$}
      {/* Under the least that goes, the one thing to do is the least: no figures of a trade that cannot go. */}
      {!offerLeast && <Figures quote={quote} label={shown} winsIf={winsIf} quoteToken={market.quote} />}
    </div>
  );

  let body;
  if (!isSignerWindow(window)) body = <p className={s.quiet}>{t('live.mainWindow')}</p>;
  else if (status !== 'connected')
    body = (
      <div className={s.ticket}>
        {fields}
        {/* Before a wallet too: a sum below the least order or past the book is said, not left to the review. */}
        {quote.problem && quote.problem !== 'NOT_ENOUGH' && said(quote.problem) && <p className={s.bad}>{outcomeProblemWords(quote.problem)}</p>}
        {/* What it buys and what it wins, before a wallet too: the press opens the wallet's window first. */}
        <Connect label={act === 'buy' && quote.sharesNumber > 0 && !offerLeast ? t('ticket.buyWin', { side: say(chosen.label), payout: usd(quote.payout) }) : undefined} className={named ? '' : side === 0 ? s.actLong : s.actShort} />
      </div>
    );
  else if (vaultError) body = <p className={s.bad}>{t('live.noKey')}</p>;
  else if (access === 'loading') body = <p className={s.quiet}>{t('live.readingAccount')}</p>;
  else if (access === 'listed') body = <p className={s.bad}>{t('live.listed')}</p>;
  else if (access === 'unfunded')
    body = (
      <div className={s.steps}>
        <p className={s.line}>{t('live.unfunded')}</p>
        {WAYS.length > 0 ? (
          <button type="button" className={s.act} onClick={() => useDeposit.getState().show()}>
            {t('live.deposit')}
          </button>
        ) : (
          <a className={s.actLink} href={HL.network === 'testnet' ? `${HL.app}/drip` : HL.app} target="_blank" rel="noopener noreferrer">
            {HL.network === 'testnet' ? t('live.testUsdc') : t('live.depositHl')}
          </a>
        )}
      </div>
    );
  else if (access === 'off' || access === 'replaced' || access === 'fee') body = <Enable replaced={access === 'replaced'} />;
  else {
    const paused = access === 'paused';
    const problem = quote.problem;
    const ready = !problem && quote.orders !== null && !(paused && act === 'buy');
    /* Short in spot with the USDC on the perps: the one next step is the move, signed by the wallet — then the buy. */
    const settling = movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS;
    const move = act === 'buy' && problem === 'NOT_ENOUGH' && !paused && !settling && mode !== null ? spotShortfall({ usd: Number(amount) || 0, quote: market.quote, spot: available, perpsFree, unified: mode !== 'standard' }) : null;
    body = (
      <div className={s.ticket}>
        {fields}
        {move !== null ? (
          <p className={s.line}>
            {t('live.spotNeeded', { amount: move.toFixed(2) })}
            {perpsOpen ? ` ${t('live.spotPerps', { amount: move.toFixed(2) })}` : ''}
            <Info label={t('live.aboutSpot')} align="end">
              {t('live.spotWhy', { amount: move.toFixed(2) })}
              {perpsOpen ? ` ${t('live.spotWhyPerps')}` : ''}
            </Info>
          </p>
        ) : settling && problem === 'NOT_ENOUGH' ? (
          <p className={s.quiet}>{movedOk ? t('live.afterMove') : t('live.moveUnsure')}</p>
        ) : (
          problem && said(problem) && <p className={s.bad}>{outcomeProblemWords(problem)}</p>
        )}
        {paused && act === 'buy' && <p className={s.quiet}>{t('live.paused')}</p>}
        {move !== null ? (
          <button type="button" className={s.act} disabled={busy !== null || signing !== null || !wallet} onClick={() => wallet && void useTrading.getState().toSpot(wallet.provider, move)}>
            {signing === 'move' ? t('live.confirmWallet') : t('live.move', { amount: move.toFixed(2) })}
          </button>
        ) : (
          <button
            type="button"
            className={`${s.act} ${named ? '' : side === 0 ? s.actLong : s.actShort}`}
            disabled={!ready || busy !== null}
            onClick={() => {
              reviewed.current = `${market.outcome}:${side}:${act}`;
              reviewedRequest.current = JSON.stringify(request);
              touch(setReview, true);
            }}
          >
            {busy === 'order' ? t('live.sending') : act === 'buy' && quote.sharesNumber > 0 ? t('ticket.buyWin', { side: say(chosen.label), payout: usd(quote.payout) }) : t('live.action', { action: act, side: shown })}
          </button>
        )}
        <p className={pt.foot}>
          {available !== null ? t('live.inSpot', { amount: usd(available) }) : ' '}
          {available !== null && mode === 'standard' && perpsFree !== null && perpsFree >= 0.01 ? ` · ${t('live.freeOnPerps', { amount: usd(perpsFree) })}` : ''}
          {held && held.total > 0 ? ` · ${t('live.youHold', { shares: String(held.total), side: shown })}` : ''}
          {held && held.total > held.free ? ` · ${t('live.inOrders', { shares: String(held.total - held.free) })}` : ''}
        </p>
        {mine.length > 0 && (
          <ul className={s.outcomeOrders} aria-label={t('live.orders')}>
            {mine.map((o) => (
              <li key={o.oid}>
                <span>
                  {t('live.order', { action: o.side, size: String(o.size), side: say(o.coin === market.yes.coin ? market.yes.label : market.no.label), price: centsExact(o.limitPrice) })}
                </span>
                <button type="button" className={s.mini} disabled={pending[o.oid] !== undefined} onClick={() => void useTrading.getState().cancelOutcome(o.coin, o.oid)} aria-label={t('live.cancelLabel', { action: o.side, size: String(o.size), price: centsExact(o.limitPrice) })}>
                  {t('live.cancel')}
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* «Sell all»'s own review: the plan's shares, its price that takes what is there, and what it brings. */}
        <Confirm open={allReview !== null} title={t('live.action', { action: 'sell', side: shown })} act={t('live.act', { action: 'sell', shares: String(allReview?.quote.shares ?? ''), side: shown })} busy={busy !== null} onAct={() => void sendAll()} onClose={() => setAllReview(null)}>
          <p>{event.kind === 'multi' ? `${event.title} — ${say(market.label)}` : event.title}</p>
          {allReview && <p>{t('live.reviewSell', { shares: String(allReview.quote.shares), price: centsExact(allReview.request.price ?? 0), total: usd(allReview.quote.total) })}</p>}
          {allReview && <p>{`${t('fee.rxn')} · ${percent(allReview.quote.ryntraTenths / 100_000)}% · ${feeUsd(allReview.quote.ryntraFee)}`}</p>}
        </Confirm>
        <Confirm open={review} title={t('live.action', { action: act, side: shown })} act={t('live.act', { action: act, shares: String(quote.shares), side: shown })} busy={busy !== null} onAct={() => void send()} onClose={() => setReview(false)}>
          <p>{event.kind === 'multi' ? `${event.title} — ${say(market.label)}` : event.title}</p>
          <p>
            {t(act === 'buy' ? 'live.reviewBuy' : 'live.reviewSell', { shares: String(quote.shares), price: quote.price !== null ? centsExact(Number(quote.price)) : '—', total: usd(quote.total) })}
          </p>
          {/* RXN's fee once more, in dollars, where the person signs. */}
          <p>{`${t('fee.rxn')} · ${percent(quote.ryntraTenths / 100_000)}% · ${feeUsd(quote.ryntraFee)}`}</p>
        </Confirm>
        <Note anyMarket />
      </div>
    );
  }

  return (
    <div className={s.panel}>
      {sides}
      {body}
    </div>
  );
}
