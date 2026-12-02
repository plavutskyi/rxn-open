'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { aggCashOutParts, aggSellable, cashOut, cashOutParts, cashOutState, partResult, type CashOut as Plan, type CashOutPart } from '../../../engine/cash-out.ts';
import { outcomeSaleRxnRate } from '../../../engine/outcome-fee.ts';
import { OUTCOME_BUY_FEE } from '@/lib/network';
import type { Book } from '@/lib/book/book';
import { askConnect } from '@/lib/connect';
import { aggAccountAgain } from '@/lib/predictions/agg-again';
import { venueName, type AggQuote } from '@/lib/predictions/agg-event';
import { cents, centsExact } from '@/lib/predictions/chance';
import { refusalWhy } from '@/lib/predictions/agg-order';
import { filledOf, readOrders, saleFeeBips } from '@/lib/predictions/agg-custody';
import { readBooks, type VenueBook } from '@/lib/predictions/agg-guard';
import { holdBook } from '@/lib/predictions/feed';
import { aggFilled, aggPaper, type AggSession } from '@/lib/predictions/held-agg';
import { heldAgain } from '@/lib/predictions/held-feed';
import type { MineRow } from '@/lib/predictions/held-mine';
import { usePredictions } from '@/lib/predictions/store';
import { openRowEvent, useHoldWords } from './rows';
import { fee, shares as sharesText, signedPct, signedUsd, tone, usd } from './format';
import { Paper } from './Paper';
import { partChips, pickPart, sameAsShown, type PartPick } from './pick';
import { useSideName } from '../sideName';
import { loadSale, type Sale, type ToolOutcome } from './sale-door';
import m from './mine.module.css';

/** A build that trades: only there is a sale through AGG offered (the server refuses one besides). */
const TRADING = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';
/** The step this sheet adds to the history: the system's Back closes the sheet, not the page. */
const MARK = 'rxnCashOut';
const API = '/api/predictions/agg';

/**
 * What a sale did, said after it, by the venue's own word: the shares sold (null where it names none) of those sent,
 * what they brought (null where not stated), what stays held, and whether only part of the order filled. `paper` — AGG's
 * made-up money.
 */
export type After = Readonly<{ sold: number | null; of: number; get: number | null; left: number | null; leftHold: boolean; partly: boolean; paper: boolean }>;

/* ------------------------------------------------------------- where the person stands with trading */

type Standing =
  | Readonly<{ state: 'soon' | 'loading' | 'connect' | 'other' | 'steps' }>
  | Readonly<{ state: 'ready'; rides: boolean; busy: boolean; sale: Sale }>;

/**
 * Whether this browser can sell the shares of `address` now: the trading code loaded (a build that trades), the wallet
 * connected and the account it trades the one on screen, and trading on — the RXN key, the builder's approval. A paused
 * site still sells: a sale only reduces.
 */
function useStanding(address: string): Standing {
  const [sale, setSale] = useState<Sale | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!loadSale) return;
    let gone = false;
    void loadSale().then((s) => !gone && setSale(s));
    return () => {
      gone = true;
    };
  }, []);
  useEffect(() => {
    if (!sale) return;
    const a = sale.useTrading.subscribe(() => tick((n) => n + 1));
    const b = sale.useWallet.subscribe(() => tick((n) => n + 1));
    return () => {
      a();
      b();
    };
  }, [sale]);
  if (!loadSale) return { state: 'soon' };
  if (!sale) return { state: 'loading' };
  const wallet = sale.useWallet.getState();
  const st = sale.useTrading.getState();
  if (wallet.status === 'idle') return { state: 'connect' };
  if (wallet.status !== 'connected' || !st.owner) return { state: 'loading' };
  if (st.owner.toLowerCase() !== address.toLowerCase()) return { state: 'other' };
  const access = sale.accessOf(st);
  if (access === 'loading') return { state: 'loading' };
  if (access !== 'ready' && access !== 'paused') return { state: 'steps' };
  /* RXN's fee on a sale where its builder rides — as the event's ticket counts it. */
  const rides = sale.builderRides(st.config?.builder && st.profile?.builderApproved != null ? { address: st.config.builder, approvedTenths: st.profile.builderApproved } : null);
  return { state: 'ready', rides, busy: st.busy !== null, sale };
}

/**
 * A side's bids on the socket while the sheet is open; null until the socket answers. `latest` — the bids this moment,
 * ahead of any render: what a press checks the figures on screen against.
 */
function useLiveBids(coin: string): Readonly<{ bids: Book['bids'] | null; latest: { current: Book['bids'] | null } }> {
  const [bids, setBids] = useState<Book['bids'] | null>(null);
  const latest = useRef<Book['bids'] | null>(null);
  useEffect(() => {
    setBids(null);
    latest.current = null;
    return holdBook(coin, (book) => {
      latest.current = book.bids;
      setBids(book.bids);
    });
  }, [coin]);
  return { bids, latest };
}

/* ------------------------------------------------------------- the parts of the sheet */

const partName = (part: CashOutPart, max: string): string => (part === 1 ? max : `${part * 100}%`);

/**
 * The parts on offer: those a sale takes now, and the one picked even where it no longer does — kept pressed, marked
 * gone — so a pick is never swapped for another part.
 */
function Parts({ selling, picked, onPick }: { selling: readonly CashOutPart[]; picked: CashOutPart | null; onPick: (part: CashOutPart) => void }) {
  const t = useT('predictMine');
  return (
    <div className={m.parts} role="group" aria-label={t('sheet.parts')} data-testid="cash-parts">
      {partChips(selling, picked).map(({ part, gone }) => (
        <button key={part} type="button" aria-pressed={picked === part} className={gone ? m.gone : undefined} onClick={() => !gone && onPick(part)} data-gone={gone || undefined}>
          {partName(part, t('sheet.max'))}
        </button>
      ))}
    </div>
  );
}

/** Nothing picked, or the part picked no longer sells: said in one line, with no figures of any other part. */
function NotPicked({ pick }: { pick: PartPick<unknown> }) {
  const t = useT('predictMine');
  if (pick.state === 'moved') return <p className={m.bad} role="status" data-testid="cash-moved">{t('sheet.partMoved', { part: partName(pick.part, t('sheet.max')) })}</p>;
  return <p className={m.say}>{t('sheet.pick')}</p>;
}

/** Where a sale stands before the press: a part picked that sells, priced; one that stopped selling; none picked; a price on its way; no price. */
type ActState = 'ready' | 'moved' | 'pick' | 'wait' | 'none';

/** The sheet's one button before a sale: the sum, about, once a part is picked that sells; else what is missing, and no press. */
function Act({ state, get, sending, busy, onPress }: { state: ActState; get: number | null; sending: boolean; busy: boolean; onPress: () => void }) {
  const t = useT('predictMine');
  const ready = state === 'ready' && get !== null;
  const label = sending ? t('sheet.sending') : ready ? t('sheet.act', { amount: usd(get) }) : state === 'moved' ? t('sheet.actMoved') : state === 'pick' ? t('sheet.actPick') : state === 'wait' ? t('sheet.quoting') : t('sheet.actNone');
  return (
    <button type="button" className={`${m.go} ${m.wide}`} disabled={sending || busy || !ready} onClick={onPress} data-testid="cash-act">
      {label}
    </button>
  );
}

const actOf = (pick: PartPick<unknown>): ActState => (pick.state === 'ready' ? 'ready' : pick.state === 'moved' ? 'moved' : 'pick');

/** After a sale: what sold of what was sent and what it brought, as the venue said it; what is left; «Paper» on made-up money. */
export function Done({ after, side: label }: { after: After; side: string }) {
  const t = useT('predictMine');
  /* «Yes», «No», «Draw» in the page's language. */
  const side = useSideName()(label);
  const head =
    after.sold === null
      ? after.partly
        ? t('sheet.partly')
        : t('sheet.sent')
      : after.partly
        ? after.get !== null
          ? t('sheet.soldOf', { shares: sharesText(after.sold), total: sharesText(after.of), side, amount: usd(after.get) })
          : t('sheet.soldOfShares', { shares: sharesText(after.sold), total: sharesText(after.of), side })
        : after.get !== null
          ? t('sheet.sold', { shares: sharesText(after.sold), side, amount: usd(after.get) })
          : t('sheet.soldShares', { shares: sharesText(after.sold), side });
  const line =
    after.sold === null || after.left === null
      ? t('sheet.later')
      : after.partly
        ? t('sheet.rest', { shares: sharesText(after.left) })
        : after.left > 0
          ? `${t('sheet.soldLeft', { shares: sharesText(after.left) })}${after.leftHold ? ` · ${t('hold')}` : ''}`
          : t('sheet.soldAll');
  return (
    <div className={after.partly || after.sold === null ? `${m.done} ${m.part}` : m.done} role="status" data-testid="cash-done">
      <b>
        {head}
        {after.paper && <> <Paper long /></>}
      </b>
      <span>{line}</span>
    </div>
  );
}

/** The figures before a sale: what the person gets, big; the shares, every fee, what is left; the rest behind Details. */
function Figures({ get, rows, details, paper = false }: { get: number; rows: readonly (readonly [string, ReactNode])[]; details: readonly (readonly [string, ReactNode])[]; paper?: boolean }) {
  const t = useT('predictMine');
  return (
    <>
      <div className={m.get} data-testid="cash-get">
        <span>{t('sheet.get')}</span>
        <b className={m.num}>
          {`≈ ${usd(get)}`}
          {paper && <Paper long />}
        </b>
      </div>
      <dl className={m.rows} data-testid="cash-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className={m.num}>{v}</dd>
          </div>
        ))}
      </dl>
      {details.length > 0 && (
        <details className={m.details}>
          <summary>{t('sheet.details')}</summary>
          <dl className={m.rows}>
            {details.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className={m.num}>{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}

/* ------------------------------------------------------------- Hyperliquid */

type Picked = Readonly<{ part: CashOutPart | null; onPick: (part: CashOutPart) => void }>;

/**
 * A Hyperliquid side's cash out: the engine's plan for each part on the side's bids (`engine/cash-out.ts`), sent as the
 * order «Sell all» sends — a limit that takes what is there — through the trade tools' `placeOutcome`, which quote it
 * again on the book as it stands and send nothing the book no longer takes. Only the part picked goes (`pick.ts`): on a
 * press the plan is worked again on the bids of that moment, and anything but the part, the shares and the sum on
 * screen is a price that moved — nothing is sent.
 */
export function HlCashOut({ row, address, part, onPick, leave }: { row: MineRow; address: string; leave: (then?: () => void) => void } & Picked) {
  const t = useT('predictMine');
  const hl = row.hl!;
  const standing = useStanding(address);
  const { bids: socket, latest } = useLiveBids(hl.coin);
  const bids = socket ?? hl.bids;
  const rides = standing.state === 'ready' ? standing.rides : true;
  const parts = useMemo(() => cashOutParts({ free: hl.free, total: hl.shares, cost: hl.cost, bids, feeScale: hl.feeScale, rides, buyFee: OUTCOME_BUY_FEE }), [hl.free, hl.shares, hl.cost, bids, hl.feeScale, rides]);
  const selling = parts.filter((p): p is Extract<Plan, { kind: 'sell' }> => p.kind === 'sell');
  const pick = pickPart(selling, part);
  const plan = pick.state === 'ready' ? pick.plan : null;
  const [after, setAfter] = useState<After | null>(null);
  const [said, setSaid] = useState<Readonly<{ text: string; bad: boolean }> | null>(null);
  const [sending, setSending] = useState(false);
  const why = useHoldWords();
  /* RXN's rate on this sale, in per cent — the engine's own figure for the deployment's switch (`engine/outcome-fee.ts`). */
  const rate = (outcomeSaleRxnRate(OUTCOME_BUY_FEE, rides) * 100).toFixed(2);

  if (after) return <Done after={after} side={row.side} />;
  /* Nothing sells and nothing was picked: held to the result, said. A part picked that stopped selling stays said as moved. */
  if (selling.length === 0 && pick.state !== 'moved') return <p className={m.say} data-testid="cash-hold">{why({ hold: row.hold ?? cashOutState(parts).why ?? 'below-least', source: 'hl' })}</p>;

  const sell = async () => {
    if (!plan || standing.state !== 'ready' || hl.outcome === null || sending) return;
    const shown = plan;
    /* What goes is what is on screen: the plan again, on the bids of this moment — the same part, shares and sum, or nothing. */
    const now = cashOut({ free: hl.free, total: hl.shares, cost: hl.cost, bids: latest.current ?? hl.bids, feeScale: hl.feeScale, rides, buyFee: OUTCOME_BUY_FEE }, shown.part);
    if (now.kind !== 'sell' || !sameAsShown(shown, now) || now.price !== shown.price) return setSaid({ text: t('sheet.moved'), bad: true });
    const request = standing.sale.sellAllRequest({ kind: 'all', shares: shown.shares, price: shown.price, tif: 'Ioc' }, hl.outcome, hl.side);
    if (!request) return setSaid({ text: t('sheet.moved'), bad: true });
    usePredictions.getState().hold();
    setSaid(null);
    setSending(true);
    let outcome: (ToolOutcome & { quote: unknown }) | null = null;
    try {
      /* The book on the socket, as the ticket hands it; none yet — the tools read it afresh. */
      outcome = await standing.sale.useTrading.getState().placeOutcome(request, { quote: hl.quote, feeScale: hl.feeScale, label: row.side, ...(latest.current ? { book: { bids: latest.current, asks: [] } } : {}) });
    } finally {
      setSending(false);
    }
    heldAgain();
    /* Nothing went: the trading store says why in the page's words (a key not read yet, an order still out, a signature
       that failed) — never «trading opens soon» for a build that trades. */
    if (!outcome) return setSaid({ text: standing.sale.useTrading.getState().note?.text ?? t('sheet.notSent'), bad: true });
    const filled = outcome.legs.find((l) => l.kind === 'filled');
    if (outcome.ok) {
      /* Taken, but no fill named: what sold is the account's to say — never «sold» on a guess. */
      if (!filled || filled.kind !== 'filled') return setAfter({ sold: null, of: shown.shares, get: null, left: null, leftHold: false, partly: false, paper: false });
      const sold = filled.size;
      const left = Math.max(0, hl.shares - sold);
      /* What it brought, at the fill's own price, less the fees the plan counted on it. */
      const kept = shown.gross > 0 ? shown.get / shown.gross : 1;
      const partly = sold + 1e-9 < shown.shares;
      return setAfter({ sold, of: shown.shares, get: sold * filled.averagePrice * kept, left, leftHold: left > 0 && !partly && shown.leftState === 'below-least', partly, paper: false });
    }
    if (outcome.state === 'unknown') return setSaid({ text: t('sheet.unknown'), bad: false });
    if (outcome.problems.some((p) => p === 'DEPTH' || p === 'BELOW_MINIMUM' || p === 'NO_SHARES' || p === 'NO_PRICE')) return setSaid({ text: t('sheet.moved'), bad: true });
    const error = outcome.legs.find((l) => l.kind === 'error');
    return setSaid({ text: t('sheet.notSold', { why: (error && error.kind === 'error' ? error.detail : outcome.detail) ?? outcome.problems.join(', ') }), bad: true });
  };

  const left = plan ? (plan.leftState === 'none' ? t('sheet.leftNone') : plan.leftState === 'below-least' ? t('sheet.leftHold', { shares: sharesText(plan.left) }) : t('sheet.leftSome', { shares: sharesText(plan.left), value: usd(plan.leftWorth) })) : null;
  return (
    <>
      <Parts selling={selling.map((p) => p.part)} picked={part} onPick={(p) => (setSaid(null), onPick(p))} />
      {plan ? (
        <Figures
          get={plan.get}
          rows={[
            [t('sheet.shares'), t('sheet.sharesOf', { shares: sharesText(plan.shares), total: sharesText(hl.shares) })],
            /* RXN's fee in dollars on sight before the press, its rate beside it; what it brings above is after it. */
            [`${t('sheet.rxnFee')} · ${rate}%`, fee(plan.rxnFee)],
            [t('sheet.hlFee'), fee(plan.hyperliquidFee)],
            [t('sheet.left'), left],
          ]}
          details={[
            [t('sheet.resultOn'), plan.result !== null ? <span className={tone(plan.result, m.up, m.down)}>{`${signedUsd(plan.result)}${plan.resultPct !== null ? ` · ${signedPct(plan.resultPct)}` : ''}`}</span> : '—'],
            [t('sheet.average'), cents(plan.average)],
            [t('sheet.fees'), fee(plan.fees)],
          ]}
        />
      ) : (
        <NotPicked pick={pick} />
      )}
      {said && <p className={said.bad ? m.bad : m.say} role="status">{said.text}</p>}
      {standing.state === 'ready' ? (
        <>
          <Act state={actOf(pick)} get={plan?.get ?? null} sending={sending} busy={standing.busy} onPress={() => void sell()} />
          {plan && <p className={m.floor} data-testid="cash-floor">{t('sheet.floor', { price: centsExact(plan.price) })}</p>}
        </>
      ) : standing.state === 'connect' ? (
        <button type="button" className={`${m.go} ${m.wide}`} onClick={() => askConnect()}>
          {t('sheet.connect')}
        </button>
      ) : standing.state === 'steps' ? (
        <>
          <p className={m.say}>{t('sheet.steps')}</p>
          <button
            type="button"
            className={m.ghost}
            onClick={() =>
              leave(() => {
                if (!row.eventId) return;
                openRowEvent(row);
                usePredictions.getState().openTicket(row.eventId, hl.leg, hl.side);
              })
            }
          >
            {t('sheet.openTicket')}
          </button>
        </>
      ) : (
        <p className={m.say}>{standing.state === 'soon' ? t('sheet.soon') : standing.state === 'other' ? t('sheet.otherWallet') : t('sheet.reading')}</p>
      )}
    </>
  );
}

/* ------------------------------------------------------------- AGG */

/** `books` — on a sale from the person's own wallet, the venues' contracts every step is held to (`agg-guard.ts`). */
type Asked = Readonly<{ state: 'idle' | 'reading' } | { state: 'ready'; quote: AggQuote; live: boolean; books?: readonly VenueBook[] } | { state: 'none'; words: string | null }>;

async function post(path: string, body: unknown): Promise<Readonly<{ ok: boolean; body: Record<string, unknown> | null }>> {
  const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: res.ok, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

const errorWords = (body: Record<string, unknown> | null): string | null => {
  const message = (body?.error as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' ? message : null;
};

/** How a sale through AGG ended, by RXN's order route: its state, its error, and AGG's orders with what they filled. */
type Execution = Readonly<{ terminal?: boolean; state?: string; error?: string | null; orders?: unknown }>;

/**
 * After a sale through AGG ended, in AGG's own figures (`aggFilled`): a fill names the shares and dollars its orders
 * state; a part fill names only what filled — never the quote's shares or sum as if all of it went. What AGG does not
 * state is not made up: the shares only, or that part of it sold.
 */
export function aggAfter(execution: Execution, quote: Pick<AggQuote, 'shares'>, held: Readonly<{ shares: number; price: number | null }>, paper: boolean): After | null {
  const filled = aggFilled(execution);
  const leftOf = (sold: number) => Math.max(0, Math.round((held.shares - sold) * 100) / 100);
  if (execution.state === 'filled') {
    /* Filled: every share sent went — the quote's, unless AGG names its own count. */
    const sold = filled.shares ?? quote.shares;
    const left = leftOf(sold);
    return { sold, of: quote.shares, get: filled.usd, left, leftHold: left > 0 && !aggSellable(left, held.price), partly: false, paper };
  }
  if (execution.state === 'partially_filled') {
    const sold = filled.shares;
    return { sold, of: quote.shares, get: sold !== null ? filled.usd : null, left: sold !== null ? leftOf(sold) : null, leftHold: false, partly: true, paper };
  }
  return null;
}

/**
 * An AGG position's cash out: AGG's own quote of the part's sale — its route, the venue's fees and gas, no fee of RXN's —
 * read again as the part changes and every 20 s, and filled by RXN's AGG route on the person's press, as the event's
 * ticket fills a buy; only for the wallet signed in on Predictions here, and only where trading is open. Only the part
 * picked is quoted and sold (`pick.ts`); a quote of other shares than the part's is no price for it. While AGG trades on
 * paper — or its mode is not known — the figures and what sold say «Paper». A refusal over AGG's mode is said in the
 * page's language; once the sale ends, the account is read again everywhere it shows (`agg-again.ts`).
 *
 * From the person's own Polymarket wallet (where the deployment says `selfCustody`): the quote is AGG's sale of
 * the part from that wallet, only of shares AGG says it holds, with the position's own token and the least a share may
 * bring (`self/quote`); on the press the wallet signs each step here, every one held to that sale — its token, its
 * shares, its floor — by the same guard as a buy (`components/trading/agg-own.ts`, through the sale door). What it brings
 * stays in that wallet.
 */
export function AggCashOut({ row, address, session, part, onPick, leave }: { row: MineRow; address: string; session: AggSession | null; leave: (then?: () => void) => void } & Picked) {
  const t = useT('predictMine');
  const tm = useT('predictMoney');
  const tp = useT('predictions');
  const a = row.agg!;
  /* The route's refusal: over AGG's mode, in the page's words; otherwise its own. */
  const modeWords = (body: Record<string, unknown> | null): string | null => {
    const why = refusalWhy(body);
    return why === 'mode-changed' ? tm('ticket.changed') : why === 'mode-unknown' ? tm('ticket.unread') : null;
  };
  /*
   * The parts are counted from the shares the quoted outcome holds (`sellable`): a position split over two venues is sold
   * through the one holding the most, and a part of every share would never be priced whole.
   */
  const parts = useMemo(() => aggCashOutParts(a.sellable, a.price), [a.sellable, a.price]);
  const pick = pickPart(parts, part);
  const chosen = pick.state === 'ready' ? pick.plan : null;
  const [asked, setAsked] = useState<Asked>({ state: 'idle' });
  const latest = useRef<AggQuote | null>(null);
  const [after, setAfter] = useState<After | null>(null);
  const [said, setSaid] = useState<Readonly<{ text: string; bad: boolean }> | null>(null);
  const [sending, setSending] = useState(false);
  /* Read by the quote's timer and the press: the state of this render, not of the one the timer was set in. */
  const sendingNow = useRef(false);
  const live = TRADING && session?.trading === true;
  /* A sale from the person's own wallet: where the deployment says so, and the sale door is in the build. */
  const own = live && session?.selfCustody === true && loadSale !== null;
  /* The step of a sale from the wallet in sight: «Sign the order in your wallet…». */
  const [stepWords, setStepWords] = useState<string | null>(null);
  /* The money the positions were read in goes with the sale: the server sells nothing in another. */
  const shownMode = session?.funds === 'live' || session?.funds === 'paper' ? { appMode: session.funds } : {};
  const paper = aggPaper(session);
  const why = useHoldWords();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const sellShares = chosen?.shares ?? 0;
  useEffect(() => {
    latest.current = null;
    if (!a.outcomeId || !(sellShares > 0) || after) return setAsked({ state: 'idle' });
    let gone = false;
    const ask = () => {
      if (document.visibilityState === 'hidden' || sendingNow.current) return;
      setAsked((now) => (now.state === 'ready' ? now : { state: 'reading' }));
      void post(own ? 'self/quote' : 'quote', own ? { outcomeId: a.outcomeId, side: 'sell', sellShares, wallet: address } : { outcomeId: a.outcomeId, side: 'sell', sellShares, ...(live ? { wallet: address, ...shownMode } : {}) })
        .then(({ ok, body }) => {
          if (gone) return;
          const quote = body?.ticket as AggQuote | undefined;
          /*
           * From one's own wallet: a sale not offered says why, by the step that stopped it — the shares not in the wallet,
           * the market not read, Polymarket not confirming it, AGG pricing another market, another venue.
           */
          const stop = own ? (body?.stop as { why?: unknown; venues?: unknown } | undefined) : undefined;
          const stopped = stop
            ? stop.why === 'notHeld'
              ? tp('self.saleNotHeld')
              : stop.why === 'unconfirmed'
                ? tp('self.saleUnconfirmed')
                : stop.why === 'routeMarket'
                  ? tp('self.saleRoute')
                  : stop.why === 'elsewhere'
                    ? tp('self.saleElsewhere', { venues: (Array.isArray(stop.venues) ? stop.venues.filter((v): v is string => typeof v === 'string') : []).map(venueName).join(', ') || tp('agg.theVenues') })
                    : tp('self.saleMarkets')
            : null;
          if (!ok || !quote || quote.error || !(quote.shares > 0) || stopped) {
            latest.current = null;
            return setAsked({ state: 'none', words: stopped ?? (ok ? null : (modeWords(body) ?? errorWords(body))) });
          }
          latest.current = quote;
          setAsked(own ? { state: 'ready', quote, live: body?.mode === 'self', books: readBooks(body?.books) } : { state: 'ready', quote, live: body?.mode === 'live' });
        })
        .catch(() => !gone && setAsked({ state: 'none', words: null }));
    };
    setAsked({ state: 'reading' });
    ask();
    const again = setInterval(ask, 20_000);
    return () => {
      gone = true;
      clearInterval(again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.outcomeId, sellShares, live, own, address, after]);

  if (after) return <Done after={after} side={row.side} />;
  /* No part AGG takes and none picked, or no venue to sell on: held to the result, said — never a price that never comes. */
  if ((parts.length === 0 && pick.state !== 'moved') || !a.outcomeId) return <p className={m.say} data-testid="cash-hold">{why({ hold: row.hold ?? 'below-least', source: 'agg' })}</p>;
  /* AGG's quote of exactly the part's shares: a quote of fewer is no price for this part. */
  const quote = chosen && asked.state === 'ready' && Math.abs(asked.quote.shares - chosen.shares) < 0.005 ? asked.quote : null;
  const short = Boolean(chosen && asked.state === 'ready' && !quote);

  const sell = async () => {
    if (!chosen || !quote || asked.state !== 'ready' || !asked.live || sendingNow.current) return;
    /* What goes is what is on screen: the latest quote is the one shown, for the part picked, to the cent. */
    const now = latest.current;
    if (!now || now.quoteId !== quote.quoteId || !sameAsShown({ part: chosen.part, shares: quote.shares, get: quote.totalUsd }, { part: chosen.part, shares: now.shares, get: now.totalUsd })) return setSaid({ text: t('sheet.moved'), bad: true });
    /* A quote past its time sells nothing: the person sees the new figures first. */
    if (!(Date.parse(quote.expiresAt) > Date.now())) return setSaid({ text: t('sheet.moved'), bad: true });
    usePredictions.getState().hold();
    setSaid(null);
    sendingNow.current = true;
    setSending(true);
    if (own) {
      try {
        await sellOwn(chosen.shares, quote, asked.books ?? []);
      } finally {
        sendingNow.current = false;
        setStepWords(null);
        if (mounted.current) setSending(false);
        aggAccountAgain();
      }
      return;
    }
    try {
      const sent = await post('orders', { quoteId: quote.quoteId, wallet: address, ...shownMode }).catch(() => null);
      if (!sent?.ok) return setSaid({ text: sent ? (modeWords(sent.body) ?? t('sheet.notSold', { why: errorWords(sent.body) ?? '—' })) : t('sheet.unknown'), bad: Boolean(sent) });
      /* How it fills, until it ends — a minute at most here; the list shows the rest. */
      for (let i = 0; i < 40 && mounted.current; i += 1) {
        await new Promise((r) => setTimeout(r, 1_500));
        /* Asked in the money it was sold in, should the quote's record be gone meanwhile. */
        const r = await fetch(`${API}/orders/${encodeURIComponent(quote.quoteId)}?wallet=${address}${'appMode' in shownMode ? `&appMode=${shownMode.appMode}` : ''}`, { cache: 'no-store' }).catch(() => null);
        const e = r?.ok ? ((await r.json().catch(() => null)) as { execution?: Execution } | null)?.execution : null;
        if (!e?.terminal) continue;
        const ended = aggAfter(e, quote, a, paper);
        if (ended) return setAfter(ended);
        return setSaid({ text: t('sheet.notSold', { why: e.error ?? e.state ?? '—' }), bad: true });
      }
      setSaid({ text: t('sheet.filling'), bad: false });
    } finally {
      sendingNow.current = false;
      if (mounted.current) setSending(false);
      aggAccountAgain();
    }
  };

  /**
   * The sale from the person's own wallet: the wallet on Polymarket's chain, then AGG's run signed here step by step,
   * every step held to this sale — the shares picked, the position's token, the floor — and what it brought said by
   * AGG's own figures; never «not sold» once anything went.
   */
  const sellOwn = async (shares: number, quote: AggQuote, books: readonly VenueBook[]) => {
    const sale = await loadSale?.().catch(() => null);
    const wallet = sale?.useWallet.getState();
    if (!sale || !wallet?.wallet || wallet.address?.toLowerCase() !== address.toLowerCase()) return setSaid({ text: t('sheet.otherWallet'), bad: true });
    const provider = wallet.wallet.provider;
    setStepWords(tp('self.waiting'));
    try {
      await sale.toPolygon(provider);
    } catch (error) {
      return setSaid({ text: sale.declined(error) ? tp('self.declined') : tp('self.addChain'), bad: true });
    }
    const gross = quote.details.find((d) => d.id === 'contracts')?.usd ?? quote.totalUsd;
    const run = await sale.fillOwn({
      provider,
      address,
      quoteId: quote.quoteId,
      agent: null,
      limits: { spendUsd: quote.totalUsd, askedUsd: gross, feeBips: saleFeeBips(quote.rxn, session?.feeBips), sellShares: shares, venues: quote.venues, books },
      words: { region: tp('self.region'), notTaken: tp('agg.orderNotTaken') },
      alive: () => mounted.current,
      step: (kind, detail) => setStepWords(kind === 'venue' ? tp('self.waiting') : `${tp(`self.step.${kind}`)}${detail ? ` ${detail}` : ''}`),
    });
    if (!mounted.current) return;
    const end = run.end;
    if (end.kind === 'filled' || end.kind === 'partly') {
      const got = filledOf(readOrders(run.last?.orders));
      const whole = end.kind === 'filled';
      const sold = got.shares ?? (whole ? quote.shares : null);
      const leftOf = (n: number) => Math.max(0, Math.round((a.shares - n) * 100) / 100);
      const left = sold !== null ? leftOf(sold) : null;
      return setAfter({ sold, of: quote.shares, get: got.usd ?? (whole ? quote.totalUsd : null), left, leftHold: left !== null && left > 0 && !aggSellable(left, a.price), partly: !whole, paper: false });
    }
    const moved = 'fundsMoved' in end && end.fundsMoved ? ` ${tp('self.fundsMoved')}` : '';
    const text =
      end.kind === 'notFilled'
        ? `${end.error ? tp('agg.notFilledWhy', { error: end.error }) : tp('agg.notFilled')}${moved}`
        : end.kind === 'declined'
          ? tp('self.declined')
          : end.kind === 'addChain'
            ? tp('self.addChain')
            : end.kind === 'cannot'
              ? end.refusal ? tp('self.refused') : tp('self.cannot')
              : end.kind === 'notStarted' || end.kind === 'refused'
                ? (end.message ?? tp('agg.orderUnknown'))
                : `${tp('self.unknownEnd')}${moved}`;
    setSaid({ text, bad: end.kind !== 'unknown' });
  };

  const leftShares = chosen ? Math.max(0, Math.round((a.shares - chosen.shares) * 100) / 100) : 0;
  const leftWorth = a.shares > 0 ? (a.value * leftShares) / a.shares : 0;
  const left = leftShares <= 0 ? t('sheet.leftNone') : aggSellable(leftShares, a.price) ? t('sheet.leftSome', { shares: sharesText(leftShares), value: usd(leftWorth) }) : t('sheet.leftHold', { shares: sharesText(leftShares) });
  const result = quote ? partResult(quote.totalUsd, quote.shares, a.average) : null;
  const venue = quote?.details.find((d) => d.id === 'venue')?.usd ?? null;
  const gas = quote?.details.find((d) => d.id === 'gas')?.usd ?? null;
  return (
    <>
      <Parts selling={parts.map((p) => p.part)} picked={part} onPick={(p) => (setSaid(null), onPick(p))} />
      {!chosen ? (
        <NotPicked pick={pick} />
      ) : quote ? (
        <Figures
          get={quote.totalUsd}
          paper={paper}
          rows={[
            [t('sheet.shares'), t('sheet.sharesOf', { shares: sharesText(quote.shares), total: sharesText(a.shares) })],
            [t('sheet.fees'), quote.feesUsd === null ? t('sheet.feesUnknown') : fee(quote.feesUsd)],
            [t('sheet.left'), left],
          ]}
          details={[
            [t('sheet.resultOn'), result?.result != null ? <span className={tone(result.result, m.up, m.down)}>{`${signedUsd(result.result)}${result.resultPct !== null ? ` · ${signedPct(result.resultPct)}` : ''}`}</span> : '—'],
            [t('sheet.average'), quote.price !== null ? cents(quote.price) : '—'],
            [t('sheet.venueFee'), venue === null ? t('sheet.feesUnknown') : fee(venue)],
            [t('sheet.gas'), gas === null ? t('sheet.feesUnknown') : fee(gas)],
            [t('sheet.rxnFee'), fee(quote.details.find((d) => d.id === 'rxn')?.usd ?? 0)],
          ]}
        />
      ) : (
        <p className={asked.state === 'none' || short ? m.bad : m.say} aria-busy={asked.state === 'reading' || undefined}>
          {short ? t('sheet.noQuote') : asked.state === 'none' ? (asked.words ?? t('sheet.noQuote')) : t('sheet.quoting')}
        </p>
      )}
      {quote && <p className={m.say}>{t('sheet.via', { venues: (quote.venues.length ? quote.venues : row.venues).map(venueName).join(', ') })}{own ? ` ${t('sheet.fromWallet')}` : ''}</p>}
      {sending && stepWords && (
        <p className={m.say} role="status" data-testid="cash-step">
          {stepWords}
        </p>
      )}
      {said && <p className={said.bad ? m.bad : m.say} role="status">{said.text}</p>}
      {live && !(asked.state === 'ready' && !asked.live) ? (
        <>
          <Act state={!chosen ? actOf(pick) : quote ? 'ready' : asked.state === 'idle' || asked.state === 'reading' ? 'wait' : 'none'} get={quote?.totalUsd ?? null} sending={sending} busy={false} onPress={() => void sell()} />
          {quote && quote.price !== null && (
            <p className={m.floor} data-testid="cash-floor">
              {t('sheet.about', { price: cents(quote.price) })}
            </p>
          )}
        </>
      ) : (
        quote && (
          <>
            <p className={m.say}>{TRADING && session && !session.trading ? t('sheet.soon') : TRADING ? t('sheet.signIn') : t('sheet.soon')}</p>
            {TRADING && !session && row.eventId && (
              <button type="button" className={m.ghost} onClick={() => leave(() => openRowEvent(row))}>
                {t('sheet.openEvent')}
              </button>
            )}
          </>
        )
      )}
    </>
  );
}

/* ------------------------------------------------------------- the sheet */

/**
 * «Cash out»: a dialog on a desk, a sheet from the foot on a phone — a real modal dialog (`showModal`), so the
 * keyboard and a screen reader stay inside it; Escape, a tap beside it, × and the system's Back close it. Before anything
 * is signed: the part (25 · 50 · 75 % · Max — only the parts a sale can take now), what the person gets, every fee, what
 * stays held. After: what was sold and what is left.
 *
 * `row` — the position as it was when opened (the sheet keeps it after a sale takes it off the list); `live` — the same
 * position as the list reads it now, when it is still there.
 */
export function CashOut({ row, live, address, session, desk, onClose }: { row: MineRow | null; live: MineRow | null; address: string; session: AggSession | null; desk: boolean; onClose: () => void }) {
  const t = useT('predictMine');
  const named = useSideName();
  const box = useRef<HTMLDialogElement>(null);
  const marked = useRef(false);
  const open = row !== null;
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  /* A step of the history while open: the system's Back takes it and closes the sheet; closed otherwise, the step goes. */
  useEffect(() => {
    if (!open) return;
    history.pushState({ [MARK]: true }, '', location.href);
    marked.current = true;
    const back = () => {
      marked.current = false;
      onClose();
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      if (marked.current && (history.state as Record<string, unknown> | null)?.[MARK]) history.back();
      marked.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /** Closed by the sheet itself: its step of the history goes first, and `then` runs once it has. */
  const leave = (then?: () => void) => {
    if (marked.current && (history.state as Record<string, unknown> | null)?.[MARK]) {
      marked.current = false;
      if (then) {
        const go = () => {
          window.removeEventListener('popstate', go);
          then();
        };
        window.addEventListener('popstate', go);
      }
      history.back();
    } else then?.();
    onClose();
  };
  const shown = live ?? row;
  /* The part picked, for the row it was picked on: nothing at first, and nothing for another row. */
  const [picked, setPicked] = useState<Readonly<{ key: string; part: CashOutPart }> | null>(null);
  const part = shown && picked?.key === shown.key ? picked.part : null;
  const onPick = (p: CashOutPart) => shown && setPicked({ key: shown.key, part: p });
  return (
    // Only its own close: React hands a dialog's close to every dialog around it.
    <dialog ref={box} className={desk ? m.dialog : m.sheet} aria-label={t('sheet.title')} onClose={(e) => e.target === e.currentTarget && open && leave()} onClick={(e) => e.target === e.currentTarget && leave()} data-testid="cash-out">
      {shown && (
        <div>
          <div className={m.top}>
            <b>{t('sheet.title')}</b>
            <button type="button" className={m.x} aria-label={t('sheet.close')} onClick={() => leave()}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <div className={m.body}>
            <div className={m.event}>
              {shown.eventId ? (
                <button type="button" onClick={() => leave(() => openRowEvent(shown))} title={t('sheet.openEvent')}>
                  {shown.title}
                </button>
              ) : (
                <b>{shown.title}</b>
              )}
              <small className={m.num}>
                {t('sheet.holding', { shares: sharesText(shown.shares), side: named(shown.side), value: shown.value !== null ? usd(shown.value) : '—' })}
                {shown.pnl !== null && (
                  <span className={tone(shown.pnl, m.up, m.down)}>{` · ${signedUsd(shown.pnl)}${shown.pnlPct !== null ? ` · ${signedPct(shown.pnlPct)}` : ''}`}</span>
                )}
              </small>
            </div>
            {shown.source === 'hl' ? (
              <HlCashOut key={shown.key} row={shown} address={address} part={part} onPick={onPick} leave={leave} />
            ) : (
              <AggCashOut key={shown.key} row={shown} address={address} session={session} part={part} onPick={onPick} leave={leave} />
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
