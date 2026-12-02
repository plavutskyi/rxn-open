'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { quoteSpot, spotPrice, type SpotOrderType, type SpotQuote, type SpotRequest, type SpotSide } from '../../engine/spot-order.ts';
import { SHARE_STEPS, spotShare } from '../../engine/ticket-switches.ts';
import { useFormat, useT } from '@/i18n/client';
import { settingsNow } from '@/lib/bar/use-settings';
import { formatPrice } from '@/lib/market/hyperliquid';
import { typing } from '@/lib/trading/form';
import type { SpotPair } from '@/lib/spot/pairs';
import { useSpotPair, useSpotPrice } from '@/lib/spot/store';
import { speakSpot, spotProblemWords, spotTradeWords, type SpotNames } from '@/lib/trading/spot-words';
import { isSignerWindow } from '@/lib/trading/key';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides } from '@/lib/trading/tools/tools';
import { MOVE_SETTLE_MS, spotShortfall } from '@/lib/trading/transfer';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../Info';
import { Confirm } from './Confirm';
import { spotBookNow, useLiveBook, useTradeT } from './hooks';
import { useAccess } from './parts';
import { StartSteps, useStartShown } from './StartSteps';
import { SALE_RATE, SpotOrders } from './SpotTicket';
import { Connect, Enable, Note } from './TradePanel';
import { Field } from './ticket/fields';
import { pct } from './ticket/lines';
import t2 from './ticket2/ticket2.module.css';
import s from './trading.module.css';

/**
 * rxn.gg/spot's ticket: Buy | Sell, Market | Limit, the amount in the quote's dollars or the token's coins
 * with 5 · 10 · 25 · 50 · 100 % of what the side spends, «You get» and the fee in sight, the rest behind Details, one
 * big button. The same spot order as the ticket's: every figure is the engine's quote (`engine/spot-order.ts`,
 * the shares `engine/ticket-switches.ts`), the button sends what the quote showed through the trade tools' `placeSpot`,
 * and the first steps — connect, fund, turn trading on — are the perp ticket's own.
 */
export default function SpotPageTicket({ coin }: { coin: string }) {
  const t = useT('spotTicket');
  const say = useTradeT();
  speakSpot(t);
  const pair = useSpotPair(coin);
  const status = useWallet((st) => st.status);
  const vaultError = useTrading((st) => st.vaultError);
  const { access } = useAccess();
  const steps = useStartShown(access);
  if (!pair) return null;
  const names: SpotNames = { base: pair.base, quote: pair.quote, pair: pair.pair };
  let body: ReactNode;
  if (!isSignerWindow(window)) body = <p className={s.quiet}>{say('store.mainWindow')}</p>;
  else if (status !== 'connected') body = <SpotPageForm pair={pair} names={names} send={<Connect />} />;
  else if (vaultError) body = <p className={s.bad}>{say('panel.vaultError')}</p>;
  else if (access === 'loading') body = <p className={s.quiet}>{say('positions.readingAccount')}</p>;
  else if (access === 'listed') body = <p className={s.bad}>{say('panel.listed')}</p>;
  else if (steps) body = <StartSteps step={steps}>{steps === 'enable' && <Enable replaced={access === 'replaced'} />}</StartSteps>;
  else if (access === 'ready' || access === 'paused') body = <SpotPageForm pair={pair} names={names} paused={access === 'paused'} />;
  else body = <Enable replaced={access === 'replaced'} />;
  return (
    <div className={s.panel} data-testid="spot-page-ticket">
      <div className={t2.head}>
        <span className={t2.headName}>
          {pair.pair}{' '}
          <Info label={t('head.about', names)} align="start">
            {t('about', names)}
          </Info>
        </span>
        <span className={t2.chip}>{t('page.noLeverage')}</span>
      </div>
      {body}
    </div>
  );
}

function SpotPageForm({ pair, names, send, paused = false }: { pair: SpotPair; names: SpotNames; send?: ReactNode; paused?: boolean }) {
  const t = useT('spotTicket');
  const say = useTradeT();
  const f = useFormat();
  const id = useId();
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
  const [unit, setUnit] = useState<'usd' | 'coins'>('usd');
  const [amount, setAmount] = useState('');
  const [share, setShare] = useState<number | null>(null);
  const [limit, setLimit] = useState('');
  const [details, setDetails] = useState(false);
  const [review, setReview] = useState<Readonly<{ words: string; cost: number }> | null>(null);
  const reviewed = useRef<(() => void) | null>(null);
  const connected = send === undefined;

  /* The spot balance: on opening, every 15 s while open, and after each trade. */
  useEffect(() => {
    if (!connected) return;
    void useTrading.getState().readSpotBalances();
    const timer = setInterval(() => document.visibilityState === 'visible' && void useTrading.getState().readSpotBalances(), 15_000);
    return () => clearInterval(timer);
  }, [connected, pair.coin]);
  const [, wake] = useState(0);
  useEffect(() => {
    if (movedAt === null) return;
    const left = MOVE_SETTLE_MS - (Date.now() - movedAt);
    if (left <= 0) return;
    const timer = setTimeout(() => wake((n) => n + 1), left + 50);
    return () => clearTimeout(timer);
  }, [movedAt]);

  const book = live ? { bids: live.bids, asks: live.asks } : undefined;
  const base = connected ? (holdings?.tokens.get(pair.base) ?? (holdings ? 0 : null)) : null;
  const quoteFree = connected ? (holdings?.tokens.get(pair.quote) ?? (holdings ? 0 : null)) : null;
  const balances = { base, quote: quoteFree };
  const rides = connected ? builderRides(builderStanding(config, profile)) : config === null || config.builder !== null;
  const rates = { taker: profile?.spotTakerRate ?? null, maker: profile?.spotMakerRate ?? null };
  const ticketPair = { asset: pair.asset, coin: pair.coin, base: pair.base, quote: pair.quote, szDecimals: pair.szDecimals };
  const typedAmount = Number(amount) || 0;
  const request: SpotRequest = { side, type, tif: type === 'limit' ? 'Gtc' : 'Ioc', amount: unit === 'usd' ? { usd: typedAmount } : { coins: typedAmount }, price: type === 'limit' ? Number(limit) || null : null };
  const quote: SpotQuote = quoteSpot({ request, pair: ticketPair, mid, book, balances, rates, builderRides: rides });

  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: v !== 0 && Math.abs(v) < 0.01 ? 4 : 2 });
  const px = (v: number) => formatPrice(v, pair.pxSz);
  const coins = (v: number) => f.number(v, { maximumFractionDigits: Math.max(0, pair.szDecimals) });
  const fine = (v: number) => f.number(v, { maximumFractionDigits: Math.min(8, Math.max(0, pair.szDecimals) + 4) });
  const settling = movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS;
  const buying = side === 'buy';
  const shows = typedAmount > 0 && quote.sizeNumber > 0;
  const problem = typedAmount > 0 && quote.problem && quote.problem !== 'NO_AMOUNT' ? quote.problem : null;
  const available = buying ? (quoteFree !== null ? `${usd(quoteFree)} ${pair.quote}` : null) : base !== null ? `${coins(base)} ${pair.base}` : null;
  const sharesOff = buying ? !(quoteFree !== null && quoteFree > 0) : !(base !== null && base > 0);
  const pickShare = (part: number) => {
    const spend = spotShare(side, balances, part, pair.szDecimals);
    if (!spend) return;
    if ('usd' in spend) {
      setUnit('usd');
      setAmount(String(spend.usd));
    } else {
      setUnit('coins');
      setAmount(String(spend.coins));
    }
    setShare(part);
  };
  const moveFor = (q: SpotQuote) => (connected && q.side === 'buy' && q.problem === 'NOT_ENOUGH' && !settling && mode !== null ? spotShortfall({ usd: q.held, quote: pair.quote, spot: quoteFree, perpsFree, unified: mode !== 'standard' }) : null);
  const move = moveFor(quote);
  const amountWord = unit === 'usd' ? usd(typedAmount) : `${coins(typedAmount)} ${pair.base}`;
  const words = t('page.go', { side, base: pair.base, amount: typedAmount > 0 ? amountWord : '' });
  const sendOne = () => {
    /* The book and the price as they are when the order goes — after a confirmation too — never the press's (`spotBookNow`). */
    const go = () => void useTrading.getState().placeSpot(request, { pair: ticketPair, mid: midNow.current, ...spotBookNow(pair.coin), perp: pair.perp, words: (o) => spotTradeWords(o, request.side, names, px) });
    if (!settingsNow().openConfirm) return go();
    reviewed.current = go;
    setReview({ words, cost: quote.cost });
  };

  return (
    <div className={t2.ticket}>
      <div className={t2.sides} role="radiogroup" aria-label={t('side.label')}>
        {(['buy', 'sell'] as const).map((id) => (
          <button key={id} type="button" role="radio" aria-checked={side === id} className={`${t2.sideItem} ${id === 'buy' ? t2.sideLong : t2.sideShort}`} onClick={() => (setSide(id), setShare(null))} data-testid={`spot-page-side-${id}`}>
            {t(`side.${id}`)}
          </button>
        ))}
      </div>
      <div className={t2.kinds} style={{ gridTemplateColumns: '1fr 1fr' }} role="group" aria-label={say('ticket.orderType')}>
        {(['market', 'limit'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={type === id} className={t2.kindItem} onClick={() => setType(id)} data-testid={`spot-page-kind-${id}`}>
            {say(`ticket.kind.${id}`)}
          </button>
        ))}
      </div>
      {type === 'limit' && (
        <Field
          label={say('ticket.price')}
          value={limit}
          onChange={setLimit}
          unit={pair.quote}
          testId="spot-page-price"
          end={
            <button type="button" className={s.mini} onClick={() => mid !== null && setLimit(spotPrice(mid, pair.szDecimals))}>
              {say('ticket.mid')}
            </button>
          }
        />
      )}
      <p className={t2.label}>
        <label htmlFor={id}>{t('amount')}</label>
        {available !== null && <span data-testid="spot-page-available">{t('page.available', { amount: available })}</span>}
      </p>
      <div className={t2.amount}>
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0" value={amount} onChange={(e) => (setAmount(typing(e.target.value)), setShare(null))} data-testid="spot-page-amount" />
        <button
          type="button"
          className={t2.unit}
          aria-label={t('page.unit', { unit: unit === 'usd' ? pair.quote : pair.base })}
          onClick={() => {
            setUnit(unit === 'usd' ? 'coins' : 'usd');
            setShare(null);
            setAmount('');
          }}
          data-testid="spot-page-unit"
        >
          {unit === 'usd' ? pair.quote : pair.base}
        </button>
      </div>
      {/* Every share on one row: five steps never leave one alone on a second line. */}
      <div className={t2.shares} style={{ gridTemplateColumns: `repeat(${SHARE_STEPS.length}, minmax(0, 1fr))` }} role="group" aria-label={t('page.shares')}>
        {SHARE_STEPS.map((part) => (
          <button key={part} type="button" className={t2.share} aria-pressed={share === part} disabled={sharesOff} onClick={() => pickShare(part)} data-testid={`spot-page-share-${part}`}>
            {part}%
          </button>
        ))}
      </div>
      <div className={t2.details} data-testid="spot-page-lines">
        <span className={s.noteRows}>
          <span>
            <span>{t('page.youGet')}</span>
            <b data-testid="spot-page-get">{shows ? (buying ? `${fine(quote.receive)} ${pair.base}` : `${usd(quote.receive)} ${pair.quote}`) : '—'}</b>
          </span>
          <span>
            <span>{t('page.fee')}</span>
            <b data-testid="spot-page-fee">{shows ? usd(quote.hyperliquidFee + quote.ryntraFee) : pct(quote.hyperliquidRate)}</b>
          </span>
        </span>
      </div>
      <p className={t2.sum}>
        <span>
          {t('lines.total')} {shows && <b>{usd(quote.cost)}</b>}{' '}
          <Info label={t('linesAbout')} align="start">
            {t('linesAboutText', { ...names, rate: pct(SALE_RATE) })}
          </Info>
        </span>
        <button type="button" className={t2.text} aria-expanded={details} onClick={() => setDetails((v) => !v)} data-testid="spot-page-details">
          {details ? t('page.hide') : t('page.details')}
        </button>
      </p>
      {details && (
        <div className={t2.details}>
          <span className={s.noteRows}>
            <span>
              <span>{t('lines.pay')}</span>
              <b>{shows ? (buying ? `${usd(quote.notional)} ${pair.quote}` : `${coins(quote.sizeNumber)} ${pair.base}`) : '—'}</b>
            </span>
            <span>
              <span>{quote.feeUpTo ? t('lines.hyperliquidUpTo') : t('lines.hyperliquid')}</span>
              <b>{shows ? (buying ? t('lines.inCoins', { rate: pct(quote.hyperliquidRate), usd: usd(quote.hyperliquidFee), base: pair.base }) : t('lines.feeAt', { rate: pct(quote.hyperliquidRate), usd: usd(quote.hyperliquidFee) })) : pct(quote.hyperliquidRate)}</b>
            </span>
            <span>
              <span>{t('lines.rxn')}</span>
              <b>{buying ? t('lines.rxnNone') : t('lines.feeAt', { rate: pct(quote.ryntraRate), usd: usd(quote.ryntraFee) })}</b>
            </span>
            {type === 'market' && (
              <span>
                <span>{t('lines.slippage')}</span>
                <b>{shows ? usd(quote.slippage) : '—'}</b>
              </span>
            )}
          </span>
          {shows && quote.price && type === 'market' && <p className={s.quiet}>{t('lines.worst', { price: px(Number(quote.price)) })}</p>}
        </div>
      )}
      <div className={t2.ticket}>
        {move !== null ? (
          <>
            <p className={s.line}>{t('move.needed', { ...names, usd: usd(move) })}</p>
            <button type="button" className={s.act} disabled={busy !== null || signing !== null || !wallet} onClick={() => wallet && void useTrading.getState().toSpot(wallet.provider, move)} data-testid="spot-page-move">
              {signing === 'move' ? t('move.confirm') : t('move.act', { usd: usd(move) })}
            </button>
          </>
        ) : settling && quote.problem === 'NOT_ENOUGH' ? (
          /* Just moved to spot: Hyperliquid's reads may lag its answer — a moment, never a second ask for the same dollars. */
          <p className={s.quiet} data-testid="spot-page-settling">
            {movedOk ? t('move.after') : say('ticket.oneMoment')}
          </p>
        ) : (
          problem && <p className={s.bad}>{spotProblemWords(problem, names)}</p>
        )}
        {paused && buying && <p className={s.quiet}>{say('store.paused')}</p>}
        {send ??
          (move === null && (
            <button type="button" className={`${s.act} ${t2.go} ${buying ? s.actLong : s.actShort}`} disabled={!shows || quote.problem !== null || busy !== null || (paused && buying)} onClick={sendOne} data-testid="spot-page-send">
              {busy === 'order' ? say('ticket.sending') : words}
            </button>
          ))}
      </div>
      <Note />
      <SpotOrders pair={pair} orders={orders} pending={pending} px={px} coins={coins} />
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
        <p>
          {t('lines.total')}: {usd(review?.cost ?? 0)}
        </p>
      </Confirm>
    </div>
  );
}
