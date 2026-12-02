'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { quoteSpot, spotMax, spotPrice, spotRyntraRate, type SpotOrderType, type SpotQuote, type SpotRequest, type SpotSide, type SpotTif } from '../../engine/spot-order.ts';
import { useFormat, useT } from '@/i18n/client';
import { settingsNow } from '@/lib/bar/use-settings';
import { formatPrice } from '@/lib/market/hyperliquid';
import { SIMPLE } from '@/lib/network';
import type { SpotPair } from '@/lib/spot/pairs';
import { useSpotPair, useSpotPrice } from '@/lib/spot/store';
import { useSpotTicket } from '@/lib/spot/ticket-mode';
import { speakSpot, spotProblemWords, spotTradeWords, type SpotNames } from '@/lib/trading/spot-words';
import { isSignerWindow } from '@/lib/trading/key';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { MOVE_SETTLE_MS, spotShortfall } from '@/lib/trading/transfer';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../Info';
import { ViewSwitch } from '../simple/SimpleTicket';
import { useSimpleShown } from '../simple/view';
import { Confirm } from './Confirm';
import { spotBookNow, useLiveBook, useTradeT } from './hooks';
import { useAccess } from './parts';
import { StartSteps, useStartShown } from './StartSteps';
import { Connect, Enable, Note } from './TradePanel';
import { Field, Seg } from './ticket/fields';
import { pct } from './ticket/lines';
import c from './spot-ticket.module.css';
import s from './trading.module.css';

/**
 * Spot in the ticket, behind `RXN_SPOT_TRADE`: for a perp whose spot the terminal pairs (UBTC/USDC beside
 * BTC), buy and sell that pair on Hyperliquid's spot with the same RXN key — at the market or a limit, in coins
 * or dollars — and the whole price before the button: Hyperliquid's spot fee, RXN's (on a sale only) and the slippage.
 * Every figure is the engine's quote (`engine/spot-order.ts`); the button sends what the quote showed, through the trade
 * tools' `placeSpot`. The simple view — one amount, Buy and Sell — where the build offers it and the person
 * has not chosen Pro. The same steps as the perp's first: connect, fund, turn trading on.
 */

const TIFS = ['Gtc', 'Ioc', 'Alo'] as const satisfies readonly SpotTif[];

/** «Perp · Spot» over the ticket: which of the two this market's ticket trades. */
export function MarketSwitch({ pair }: { pair: SpotPair }) {
  const t = useT('spotTicket');
  const on = useSpotTicket((st) => st.on);
  return (
    <div className={`${s.seg} ${c.market}`} role="group" aria-label={t('market.label')} data-testid="ticket-market">
      {([false, true] as const).map((spot) => (
        <button key={String(spot)} type="button" aria-pressed={on === spot} className={s.segItem} title={spot ? pair.pair : pair.perp} data-testid={spot ? 'ticket-market-spot' : 'ticket-market-perp'} onClick={() => useSpotTicket.getState().set(spot)}>
          {spot ? t('market.spot') : t('market.perp')}
        </button>
      ))}
    </div>
  );
}

/** RXN's rate on a sale that may take liquidity — the engine's, said in the lines' «i». */
export const SALE_RATE = spotRyntraRate('sell', 'market', 'Ioc');

export default function SpotTicket({ coin }: { coin: string }) {
  const t = useT('spotTicket');
  const say = useTradeT();
  speakSpot(t);
  const pair = useSpotPair(coin);
  const status = useWallet((st) => st.status);
  const vaultError = useTrading((st) => st.vaultError);
  const { access } = useAccess();
  /* The way to a first trade: the same steps as the perp's ticket, in the same words. */
  const steps = useStartShown(access);
  const view = useSimpleShown(coin, false);
  if (!pair) return null;
  const names: SpotNames = { base: pair.base, quote: pair.quote, pair: pair.pair };

  let body: ReactNode;
  if (!isSignerWindow(window)) body = <p className={s.quiet}>{say('store.mainWindow')}</p>;
  else if (status !== 'connected') body = <SpotForm pair={pair} names={names} simple={view} send={<Connect />} />;
  else if (vaultError) body = <p className={s.bad}>{say('panel.vaultError')}</p>;
  else if (access === 'loading') body = <p className={s.quiet}>{say('positions.readingAccount')}</p>;
  else if (access === 'listed') body = <p className={s.bad}>{say('panel.listed')}</p>;
  else if (steps) body = <StartSteps step={steps}>{steps === 'enable' && <Enable replaced={access === 'replaced'} />}</StartSteps>;
  else if (access === 'ready' || access === 'paused') body = <SpotForm pair={pair} names={names} simple={view} paused={access === 'paused'} />;
  else body = <Enable replaced={access === 'replaced'} />;

  return (
    <div className={s.panel} data-testid="spot-ticket">
      <MarketSwitch pair={pair} />
      <div className={c.head}>
        <span className={c.name}>
          <b>{pair.pair}</b>
          <Info label={t('head.about', names)} align="start">
            {t('about', names)}
          </Info>
        </span>
        {SIMPLE && <ViewSwitch view={view ? 'simple' : 'pro'} />}
      </div>
      {body}
    </div>
  );
}

/**
 * The form itself: the side, the kind, the amount and its unit, the price of a limit; the quote's lines; the button.
 * `send` stands in place of the button before a wallet; `paused` — RXN is closed: a sale still goes, a buy waits.
 */
function SpotForm({ pair, names, simple, send, paused = false }: { pair: SpotPair; names: SpotNames; simple: boolean; send?: ReactNode; paused?: boolean }) {
  const t = useT('spotTicket');
  const say = useTradeT();
  const f = useFormat();
  const wallet = useWallet((st) => st.wallet);
  const holdings = useTrading((st) => st.outcomes);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const perpsFree = useTrading((st) => st.accounts?.['']?.withdrawable ?? null);
  const movedAt = useTrading((st) => st.movedAt);
  const movedOk = useTrading((st) => st.movedOk);
  const orders = useTrading((st) => st.orders);
  const pending = useTrading((st) => st.pending);
  const mid = useSpotPrice(pair);
  const midNow = useRef(mid);
  midNow.current = mid;
  const live = useLiveBook(pair.coin);
  const [side, setSide] = useState<SpotSide>('buy');
  const [type, setType] = useState<SpotOrderType>('market');
  const [tif, setTif] = useState<SpotTif>('Gtc');
  const [unit, setUnit] = useState<'usd' | 'coins'>('usd');
  const [amount, setAmount] = useState('100');
  const [limit, setLimit] = useState('');
  /* The gear's «Confirm before an order»: the order waits, named, with its full price, for one more press. */
  const [review, setReview] = useState<Readonly<{ words: string; cost: number }> | null>(null);
  const reviewed = useRef<(() => void) | null>(null);
  const connected = send === undefined;

  /* The spot balance: on opening, every 15 s while open, and after each trade (`placeSpot`). */
  useEffect(() => {
    if (!connected) return;
    void useTrading.getState().readSpotBalances();
    const id = setInterval(() => document.visibilityState === 'visible' && void useTrading.getState().readSpotBalances(), 15_000);
    return () => clearInterval(id);
  }, [connected, pair.coin]);
  /* The ticket looks again when the pause after a move ends. */
  const [, wake] = useState(0);
  useEffect(() => {
    if (movedAt === null) return;
    const left = MOVE_SETTLE_MS - (Date.now() - movedAt);
    if (left <= 0) return;
    const id = setTimeout(() => wake((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [movedAt]);

  const book = live ? { bids: live.bids, asks: live.asks } : undefined;
  const base = connected ? (holdings?.tokens.get(pair.base) ?? (holdings ? 0 : null)) : null;
  const quoteFree = connected ? (holdings?.tokens.get(pair.quote) ?? (holdings ? 0 : null)) : null;
  const balances = { base, quote: quoteFree };
  /* Before a wallet the line counts RXN's fee as the perp's ticket does: the dearer reading. */
  const rides = connected ? builderRides(builderStanding(config, profile)) : config === null || config.builder !== null;
  const rates = { taker: profile?.spotTakerRate ?? null, maker: profile?.spotMakerRate ?? null };
  const ticketPair = { asset: pair.asset, coin: pair.coin, base: pair.base, quote: pair.quote, szDecimals: pair.szDecimals };
  const typed = Number(amount) || 0;
  const quoteOf = (request: SpotRequest) => quoteSpot({ request, pair: ticketPair, mid, book, balances, rates, builderRides: rides });

  const proRequest: SpotRequest = { side, type, tif: type === 'limit' ? tif : 'Ioc', amount: unit === 'usd' ? { usd: typed } : { coins: typed }, price: type === 'limit' ? Number(limit) || null : null };
  /* The engine's quotes on the book of this moment: the Pro form's, and the simple view's two buttons at the market. */
  const quote = quoteOf(proRequest);
  const buyQuote = quoteOf({ side: 'buy', type: 'market', amount: { usd: typed } });
  const sellQuote = quoteOf({ side: 'sell', type: 'market', amount: { usd: typed } });

  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: v !== 0 && Math.abs(v) < 0.01 ? 4 : 2 });
  const px = (v: number) => formatPrice(v, pair.pxSz);
  /* A size in coins as the pair's lot writes it; what a buy receives, its fee off, finer — up to eight decimals. */
  const coins = (v: number) => f.number(v, { maximumFractionDigits: Math.max(0, pair.szDecimals) });
  const fine = (v: number) => f.number(v, { maximumFractionDigits: Math.min(8, Math.max(0, pair.szDecimals) + 4) });
  const settling = movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS;

  const sendOne = (request: SpotRequest, words: string, cost: number) => {
    /* The book and the price as they are when the order goes — after a confirmation too — never the press's (`spotBookNow`). */
    const go = () => void useTrading.getState().placeSpot(request, { pair: ticketPair, mid: midNow.current, ...spotBookNow(pair.coin), perp: pair.perp, words: (o) => spotTradeWords(o, request.side, names, px) });
    if (!settingsNow().openConfirm) return go();
    reviewed.current = go;
    setReview({ words, cost });
  };
  /* Short in spot with the USDC on the perps: the one next step is the move, signed by the wallet — then the buy. */
  const moveFor = (q: SpotQuote) => (connected && q.side === 'buy' && q.problem === 'NOT_ENOUGH' && !settling && mode !== null ? spotShortfall({ usd: q.held, quote: pair.quote, spot: quoteFree, perpsFree, unified: mode !== 'standard' }) : null);
  const moveLine = (move: number) => (
    <>
      <p className={s.line}>{t('move.needed', { ...names, usd: usd(move) })}</p>
      <button type="button" className={s.act} disabled={busy !== null || signing !== null || !wallet} onClick={() => wallet && void useTrading.getState().toSpot(wallet.provider, move)} data-testid="spot-move">
        {signing === 'move' ? t('move.confirm') : t('move.act', { usd: usd(move) })}
      </button>
    </>
  );
  const held = connected ? (
    holdings ? (
      <p className={s.quiet} data-testid="spot-held">
        {t('held', { ...names, coins: coins(base ?? 0), usd: usd(quoteFree ?? 0) })}
      </p>
    ) : (
      <p className={s.quiet}>{t('reading')}</p>
    )
  ) : null;

  const confirm = (
    <Confirm
      open={review !== null}
      title={t('confirm.title', { act: review?.words ?? '' })}
      act={t('confirm.send')}
      onAct={() => {
        const go = reviewed.current;
        reviewed.current = null;
        setReview(null);
        go?.();
      }}
      onClose={() => setReview(null)}
    >
      <p>{t('lines.total')}: {usd(review?.cost ?? 0)}</p>
    </Confirm>
  );

  if (simple) {
    const dearer = [buyQuote, sellQuote].filter((q) => q.problem === null).reduce((most, q) => Math.max(most, q.cost), 0);
    const stops = (q: SpotQuote) => q.problem !== null || busy !== null || (paused && q.side === 'buy');
    const why = typed > 0 && buyQuote.problem && buyQuote.problem !== 'NO_AMOUNT' ? spotProblemWords(buyQuote.problem, names) : null;
    const move = moveFor(buyQuote);
    return (
      <div className={s.ticket}>
        <Field label={t('amount')} value={amount} onChange={setAmount} unit="USD" amount testId="spot-amount" />
        {held}
        <p className={s.line}>
          <span>{dearer > 0 ? t('simple.cost', { usd: usd(dearer) }) : ' '}</span>
          <Info label={t('linesAbout')} align="end">
            {t('linesAboutText', { ...names, rate: pct(SALE_RATE) })}
          </Info>
        </p>
        {move !== null ? moveLine(move) : why && <p className={s.bad}>{why}</p>}
        {connected && base !== null && sellQuote.problem === 'NO_TOKEN' && <p className={s.quiet}>{t('simple.none', names)}</p>}
        {send ?? (
          <div className={c.acts}>
            <button type="button" className={`${s.act} ${s.actLong}`} disabled={stops(buyQuote)} onClick={() => sendOne({ side: 'buy', type: 'market', amount: { usd: typed } }, t('act.buyFor', { ...names, usd: usd(typed) }), buyQuote.cost)} data-testid="spot-buy">
              {busy === 'order' ? say('ticket.sending') : t('act.buyFor', { ...names, usd: usd(typed) })}
            </button>
            <button type="button" className={`${s.act} ${s.actShort}`} disabled={stops(sellQuote)} onClick={() => sendOne({ side: 'sell', type: 'market', amount: { usd: typed } }, t('act.sellFor', { ...names, usd: usd(typed) }), sellQuote.cost)} data-testid="spot-sell">
              {busy === 'order' ? say('ticket.sending') : t('act.sellFor', { ...names, usd: usd(typed) })}
            </button>
          </div>
        )}
        {paused && <p className={s.quiet}>{say('store.paused')}</p>}
        <Note />
        <SpotOrders pair={pair} orders={orders} pending={pending} px={px} coins={coins} />
        {confirm}
      </div>
    );
  }

  const buying = side === 'buy';
  const max = spotMax(side, balances, pair.szDecimals);
  const move = moveFor(quote);
  const shows = typed > 0 && quote.sizeNumber > 0;
  const problem = typed > 0 && quote.problem && quote.problem !== 'NO_AMOUNT' ? quote.problem : null;
  const words = t(buying ? 'act.buy' : 'act.sell', names);
  return (
    <div className={s.ticket}>
      <Seg
        label={t('side.label')}
        items={[
          ['buy', t('side.buy')],
          ['sell', t('side.sell')],
        ]}
        value={side}
        onChange={setSide}
        testId="spot-side"
      />
      <div className={s.kinds} role="tablist" aria-label={say('ticket.orderType')}>
        {(['market', 'limit'] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={type === id} className={s.kind} data-testid={`spot-kind-${id}`} onClick={() => setType(id)}>
            {say(`ticket.kind.${id}`)}
          </button>
        ))}
      </div>
      {type === 'limit' && (
        <>
          <Field
            label={say('ticket.price')}
            value={limit}
            onChange={setLimit}
            unit={pair.quote}
            testId="spot-price"
            end={
              <button type="button" className={s.mini} onClick={() => mid !== null && setLimit(spotPrice(mid, pair.szDecimals))}>
                {say('ticket.mid')}
              </button>
            }
          />
          <Seg label={say('ticket.timeInForce')} items={TIFS.map((id) => [id, say(`ticket.tif.${id}`)] as const)} value={tif} onChange={setTif} />
        </>
      )}
      <Seg
        label={t('unit.label')}
        items={[
          ['usd', t('unit.usd')],
          ['coins', t('unit.coins', names)],
        ]}
        value={unit}
        onChange={(next) => {
          setUnit(next);
          setAmount('');
        }}
      />
      <Field
        label={t('amount')}
        value={amount}
        onChange={setAmount}
        unit={unit === 'usd' ? 'USD' : pair.base}
        amount
        testId="spot-amount"
        end={
          max ? (
            <button type="button" className={s.mini} onClick={() => ('usd' in max ? (setUnit('usd'), setAmount(String(max.usd))) : (setUnit('coins'), setAmount(String(max.coins))))}>
              {say('ticket.amount.max')}
            </button>
          ) : undefined
        }
      />
      {held}
      <dl className={c.lines} data-testid="spot-lines">
        <div>
          <dt>{t('lines.pay')}</dt>
          <dd>{shows ? (buying ? `${usd(quote.notional)} ${pair.quote}` : `${coins(quote.sizeNumber)} ${pair.base}`) : '—'}</dd>
        </div>
        <div>
          <dt>{t('lines.get')}</dt>
          <dd>{shows ? (buying ? `${fine(quote.receive)} ${pair.base}` : `${usd(quote.receive)} ${pair.quote}`) : '—'}</dd>
        </div>
        <div>
          <dt>{quote.feeUpTo ? t('lines.hyperliquidUpTo') : t('lines.hyperliquid')}</dt>
          <dd>{shows ? (buying ? t('lines.inCoins', { rate: pct(quote.hyperliquidRate), usd: usd(quote.hyperliquidFee), base: pair.base }) : t('lines.feeAt', { rate: pct(quote.hyperliquidRate), usd: usd(quote.hyperliquidFee) })) : pct(quote.hyperliquidRate)}</dd>
        </div>
        <div>
          <dt>{t('lines.rxn')}</dt>
          <dd data-testid="spot-rxn-fee">{buying ? t('lines.rxnNone') : t('lines.feeAt', { rate: pct(quote.ryntraRate), usd: usd(quote.ryntraFee) })}</dd>
        </div>
        {type === 'market' && (
          <div>
            <dt>{t('lines.slippage')}</dt>
            <dd>{shows ? usd(quote.slippage) : '—'}</dd>
          </div>
        )}
        <div className={c.total}>
          <dt>
            {t('lines.total')}
            <Info label={t('linesAbout')} align="start">
              {t('linesAboutText', { ...names, rate: pct(SALE_RATE) })}
            </Info>
          </dt>
          <dd data-testid="spot-total">{shows ? usd(quote.cost) : '—'}</dd>
        </div>
      </dl>
      {/* What stops the order and the button stay in sight on a short block — a phone's sheet: the fields scroll under them. */}
      <div className={s.sendBar}>
        {shows && quote.price && type === 'market' && <p className={s.quiet}>{t('lines.worst', { price: px(Number(quote.price)) })}</p>}
        {move !== null ? moveLine(move) : settling && quote.problem === 'NOT_ENOUGH' ? <p className={s.quiet}>{movedOk ? t('move.after') : say('ticket.oneMoment')}</p> : problem && <p className={s.bad}>{spotProblemWords(problem, names)}</p>}
        {paused && buying && <p className={s.quiet}>{say('store.paused')}</p>}
        {send ?? (
          move === null && (
            <button type="button" className={`${s.act} ${buying ? s.actLong : s.actShort}`} disabled={quote.problem !== null || busy !== null || (paused && buying)} onClick={() => sendOne(proRequest, words, quote.cost)} data-testid="spot-send">
              {busy === 'order' ? say('ticket.sending') : words}
            </button>
          )
        )}
      </div>
      <Note />
      <SpotOrders pair={pair} orders={orders} pending={pending} px={px} coins={coins} />
      {confirm}
    </div>
  );
}

/** The pair's resting orders, each with its cancel — a limit placed here, or elsewhere on the same account. */
export function SpotOrders({ pair, orders, pending, px, coins }: { pair: SpotPair; orders: ReturnType<typeof useTrading.getState>['orders']; pending: Readonly<Record<number, string>>; px: (v: number) => string; coins: (v: number) => string }) {
  const t = useT('spotTicket');
  const mine = (orders ?? []).filter((o) => o.coin === pair.coin);
  if (mine.length === 0) return null;
  return (
    <div className={c.orders} data-testid="spot-orders">
      <p className={c.ordersTitle}>{t('orders.title')}</p>
      {mine.map((o) => (
        <p key={o.oid} className={s.line}>
          <span className={o.side === 'buy' ? c.buy : c.sell}>
            {t(`orders.side.${o.side === 'buy' ? 'buy' : 'sell'}`)} {coins(o.size)} {pair.base} · {px(o.limitPrice)}
          </span>
          <button type="button" className={s.mini} disabled={pending[o.oid] !== undefined} aria-label={t('orders.cancelLabel', { side: t(`orders.side.${o.side === 'buy' ? 'buy' : 'sell'}`), size: coins(o.size), price: px(o.limitPrice) })} onClick={() => void useTrading.getState().cancelSpot({ coin: pair.coin, asset: pair.asset, oid: o.oid, perp: pair.perp })}>
            {t('orders.cancel')}
          </button>
        </p>
      ))}
    </div>
  );
}
