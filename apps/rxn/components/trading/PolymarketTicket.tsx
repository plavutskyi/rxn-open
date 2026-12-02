'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';
import { useT } from '@/i18n/client';
import { quotePolymarketOrder, type PmOrderKind, type PmOrderSide } from '@/engine/polymarket-quote';
import type { PredictionEvent, PredictionMarket } from '@/lib/predictions/hip4';
import { formatAskPrice, usePredictPrefs } from '@/lib/predictions/prefs';
import {
  readDepositWalletBalances,
  readPolymarketPositions,
  setupDepositWalletGasless,
  submitPolymarketOrderDirect,
  withdrawToHyperliquidZeroPol,
} from '@/lib/trading/polymarket-v2';
import { usePolymarket } from '@/lib/predictions/polymarket/feed';
import { useWallet } from '@/lib/wallet/store';
import s from './polymarket-ticket.module.css';

function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

const QUICK_STAKES = [10, 25, 50, 100] as const;

function fmtUsd(v: number): string {
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shortAddr(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/**
 * Direct Polymarket Protocol V2 Ticket (non-custodial, zero AGG):
 * - Live CLOB orderbook & dynamic protocol + RXN Builder fee breakdown (50 bps taker / 10 bps maker).
 * - Automatic DepositWallet derivation + 1-click gasless setup (0 POL, includes Auto-Redeem).
 * - Direct EIP-712 ERC-7739 order submission carrying RXN's builderCode.
 * - Built-in 1-click 0-POL Relay withdrawal straight back to Hyperliquid HyperCore (~1s, ~$0.03).
 */
export function PolymarketTicket({
  event,
  market,
  side,
  onSide,
}: {
  event: PredictionEvent;
  market: PredictionMarket;
  side: 0 | 1;
  onSide: (n: 0 | 1) => void;
}) {
  const t = useT('predictPro');
  const mounted = useMounted();
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const fmt = mounted ? oddsFmt : 'cents';

  const config = usePolymarket((st) => st.config);
  const books = usePolymarket((st) => st.books);
  const walletState = usePolymarket((st) => st.wallet);
  const walletLoading = usePolymarket((st) => st.walletLoading);
  const loadBook = usePolymarket((st) => st.loadBook);
  const setWallet = usePolymarket((st) => st.setWallet);
  const setWalletLoading = usePolymarket((st) => st.setWalletLoading);

  const refreshWallet = useCallback(
    async (addr: Address) => {
      setWalletLoading(true);
      try {
        const wallet = await readDepositWalletBalances(addr);
        const positions = await readPolymarketPositions(wallet.depositWallet).catch(() => []);
        setWallet(wallet, positions);
      } catch {
        setWalletLoading(false);
      }
    },
    [setWallet, setWalletLoading],
  );

  const connectedWallet = useWallet((st) => st.wallet);
  const eoa = useWallet((st) => st.address) as Address | null;

  const pm = market.pm;
  const activeTokenId = side === 0 ? (pm?.yesTokenId ?? '') : (pm?.noTokenId ?? '');
  const book = activeTokenId ? books[activeTokenId] ?? null : null;

  const [action, setAction] = useState<PmOrderSide>('BUY');
  const [orderKind, setOrderKind] = useState<PmOrderKind>('market');
  const [stakeText, setStakeText] = useState('25');
  const [limitCentsText, setLimitCentsText] = useState('');
  const [autoRedeem, setAutoRedeem] = useState(true);
  const [busy, setBusy] = useState<'order' | 'setup' | 'withdraw' | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [showWalletTools, setShowWalletTools] = useState(false);
  const [withdrawText, setWithdrawText] = useState('');

  useEffect(() => {
    if (!activeTokenId) return;
    void loadBook(activeTokenId, '1w');
  }, [activeTokenId, loadBook]);

  useEffect(() => {
    if (config.mode === 'trade' && eoa) {
      void refreshWallet(eoa);
    }
  }, [config.mode, eoa, refreshWallet]);

  const yesAsk = useMemo(() => {
    const yb = pm?.yesTokenId ? books[pm.yesTokenId] : null;
    return yb?.bestAsk ?? pm?.bestAsk ?? market.mid ?? 0.5;
  }, [books, market.mid, pm?.bestAsk, pm?.yesTokenId]);

  const noAsk = useMemo(() => {
    const nb = pm?.noTokenId ? books[pm.noTokenId] : null;
    if (nb?.bestAsk != null) return nb.bestAsk;
    return Math.max(0.01, Math.min(0.99, Number((1 - yesAsk).toFixed(4))));
  }, [books, pm?.noTokenId, yesAsk]);

  const marketPrice = side === 0 ? yesAsk : noAsk;
  const effectivePrice = useMemo(() => {
    if (orderKind === 'limit' && limitCentsText.trim() !== '') {
      const c = Number(limitCentsText.replace(',', '.'));
      if (Number.isFinite(c) && c >= 1 && c <= 99) return c / 100;
    }
    return marketPrice;
  }, [limitCentsText, marketPrice, orderKind]);

  const stakeNum = Number(stakeText.replace(',', '.')) || 0;
  const quote = useMemo(
    () =>
      quotePolymarketOrder({
        side: action,
        orderKind,
        price: effectivePrice,
        stakeUsd: action === 'BUY' ? stakeNum : undefined,
        shares: action === 'SELL' ? stakeNum : undefined,
        protocolFeeRate: pm?.feeRate ?? 0.01,
        protocolFeeExponent: pm?.feeExponent ?? 1,
        builderTakerBps: config.takerBps,
        builderMakerBps: config.makerBps,
        tickSize: book?.tickSize ?? pm?.tickSize ?? 0.01,
        minOrderShares: book?.minOrderSize ?? pm?.minOrderShares ?? 5,
      }),
    [action, book?.minOrderSize, book?.tickSize, config.makerBps, config.takerBps, effectivePrice, orderKind, pm?.feeExponent, pm?.feeRate, pm?.minOrderShares, pm?.tickSize, stakeNum],
  );

  const canTradeLive = config.mode === 'trade' && config.builderReady;
  const takerPct = (config.takerBps / 100).toFixed(2).replace(/\.?0+$/, '');
  const makerPct = (config.makerBps / 100).toFixed(2).replace(/\.?0+$/, '');

  const onSubmitOrder = async () => {
    if (!canTradeLive || !connectedWallet || !eoa || !walletState || !quote.ok || !activeTokenId) return;
    setBusy('order');
    setStatusMsg(null);
    try {
      const res = await submitPolymarketOrderDirect({
        provider: connectedWallet.provider,
        eoa,
        depositWallet: walletState.depositWallet,
        tokenId: activeTokenId,
        makerAmountRaw: quote.makerAmountRaw,
        takerAmountRaw: quote.takerAmountRaw,
        side: action,
        orderType: orderKind === 'limit' ? 'GTC' : 'FAK',
        postOnly: orderKind === 'limit',
        protocol: pm?.protocol ?? 'ctf',
        negRisk: book?.negRisk ?? pm?.negRisk ?? false,
        builderCode: config.builderCode,
      });
      setStatusMsg({ tone: 'ok', text: t('pm.orderPlaced', { id: res.orderId.slice(0, 10) }) });
      void refreshWallet(eoa);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'order_failed';
      const isGeo = /geo|region|country|restricted|403/i.test(raw);
      setStatusMsg({ tone: 'err', text: isGeo ? t('pm.geoBlocked') : raw });
    } finally {
      setBusy(null);
    }
  };

  const onSetupWallet = async () => {
    if (!connectedWallet || !eoa || !walletState) return;
    setBusy('setup');
    setStatusMsg(null);
    try {
      await setupDepositWalletGasless(connectedWallet.provider, eoa, walletState, autoRedeem);
      setStatusMsg({ tone: 'ok', text: t('pm.walletReady') });
      void refreshWallet(eoa);
    } catch (err) {
      setStatusMsg({ tone: 'err', text: err instanceof Error ? err.message : t('pm.setupError') });
    } finally {
      setBusy(null);
    }
  };

  const onWithdrawToHl = async () => {
    if (!connectedWallet || !eoa || !walletState) return;
    const amt = Number(withdrawText.replace(',', '.')) || walletState.totalUsd;
    if (!Number.isFinite(amt) || amt < 2) {
      setStatusMsg({ tone: 'err', text: t('pm.withdrawMin') });
      return;
    }
    setBusy('withdraw');
    setStatusMsg(null);
    try {
      const res = await withdrawToHyperliquidZeroPol(connectedWallet.provider, eoa, walletState, amt);
      setStatusMsg({
        tone: 'ok',
        text: t('pm.withdrawSent', { out: fmtUsd(res.expectedOutUsd), fee: fmtUsd(res.feeUsd) }),
      });
      setWithdrawText('');
      void refreshWallet(eoa);
    } catch (err) {
      setStatusMsg({ tone: 'err', text: err instanceof Error ? err.message : t('pm.withdrawError') });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={s.ticket} data-polymarket-ticket="">
      <div className={s.venueBar}>
        <span className={s.venueBadge}>
          <span className={s.pmDot} aria-hidden="true" />
          Polymarket V2
        </span>
        <span className={s.gasBadge}>{t('pm.zeroPolBadge')}</span>
        {book?.spreadCents != null && <span className={s.spreadChip}>{book.spreadCents.toFixed(1)}¢</span>}
      </div>

      <div className={s.segRow}>
        <div className={s.seg} role="group" aria-label={t('pm.actionLabel')}>
          <button type="button" aria-pressed={action === 'BUY'} onClick={() => setAction('BUY')}>
            {t('pm.buy')}
          </button>
          <button type="button" aria-pressed={action === 'SELL'} onClick={() => setAction('SELL')}>
            {t('pm.sell')}
          </button>
        </div>
        <div className={s.seg} role="group" aria-label={t('pm.typeLabel')}>
          <button type="button" aria-pressed={orderKind === 'market'} onClick={() => setOrderKind('market')}>
            {t('pm.market')} · {takerPct}%
          </button>
          <button type="button" aria-pressed={orderKind === 'limit'} onClick={() => setOrderKind('limit')}>
            {t('pm.limit')} · {makerPct}%
          </button>
        </div>
      </div>

      <div className={s.sides}>
        <button
          type="button"
          className={`${s.sideBtn} ${s.sideYes} ${side === 0 ? s.sideActive : ''}`}
          aria-pressed={side === 0}
          onClick={() => onSide(0)}
        >
          <span>{market.yes.label}</span>
          <b>{formatAskPrice(yesAsk, fmt)}</b>
        </button>
        <button
          type="button"
          className={`${s.sideBtn} ${s.sideNo} ${side === 1 ? s.sideActive : ''}`}
          aria-pressed={side === 1}
          onClick={() => onSide(1)}
        >
          <span>{market.no.label}</span>
          <b>{formatAskPrice(noAsk, fmt)}</b>
        </button>
      </div>

      {orderKind === 'limit' && (
        <label className={s.field}>
          <span>{t('pm.limitPrice')}</span>
          <div className={s.inputWrap}>
            <input
              type="text"
              inputMode="decimal"
              value={limitCentsText}
              placeholder={String(Math.round(marketPrice * 100))}
              onChange={(e) => setLimitCentsText(e.target.value.replace(/[^0-9.,]/g, ''))}
            />
            <small>¢</small>
          </div>
        </label>
      )}

      <label className={s.field}>
        <span>{action === 'BUY' ? t('pm.amountUsd') : t('pm.shares')}</span>
        <div className={s.inputWrap}>
          <input
            type="text"
            inputMode="decimal"
            value={stakeText}
            onChange={(e) => setStakeText(e.target.value.replace(/[^0-9.,]/g, ''))}
          />
          <small>{action === 'BUY' ? 'pUSD' : t('pm.sharesUnit')}</small>
        </div>
      </label>

      {action === 'BUY' && (
        <div className={s.chips}>
          {QUICK_STAKES.map((v) => (
            <button key={v} type="button" className={s.chip} onClick={() => setStakeText(String(v))}>
              ${v}
            </button>
          ))}
          {walletState && walletState.totalUsd >= 2 && (
            <button
              type="button"
              className={s.chip}
              onClick={() => setStakeText(String(Math.floor(walletState.totalUsd * 100) / 100))}
            >
              Max
            </button>
          )}
        </div>
      )}

      {quote.ok && (
        <div className={s.summary}>
          <div className={s.sumRow}>
            <span>{t('pm.estShares')}</span>
            <b>{quote.shares.toFixed(2)}</b>
          </div>
          <div className={s.sumRow}>
            <span>{t('pm.protocolFee')}</span>
            <span>{quote.protocolFeeUsd > 0 ? fmtUsd(quote.protocolFeeUsd) : t('pm.protocolFree')}</span>
          </div>
          <div className={s.sumRow}>
            <span>
              {t('pm.rxnFee')} ({(quote.builderFeeBps / 100).toFixed(2)}%)
            </span>
            <span>{fmtUsd(quote.builderFeeUsd)}</span>
          </div>
          {orderKind === 'market' && quote.makerSavingsUsd >= 0.05 && (
            <button
              type="button"
              className={s.saveHint}
              onClick={() => {
                setOrderKind('limit');
                setLimitCentsText(String(Math.max(1, Math.round(marketPrice * 100) - 1)));
              }}
            >
              {t('pm.makerSaveHint', { saved: fmtUsd(quote.makerSavingsUsd) })}
            </button>
          )}
          <div className={`${s.sumRow} ${s.sumTotal}`}>
            <span>{action === 'BUY' ? t('pm.payoutIfWin') : t('pm.netReceive')}</span>
            <b>
              {action === 'BUY'
                ? `${fmtUsd(quote.payoutIfWinUsd)} (${quote.effectiveTimes.toFixed(2)}x)`
                : fmtUsd(quote.netUsd)}
            </b>
          </div>
        </div>
      )}

      {canTradeLive ? (
        !eoa ? (
          <p className={s.readNote}>{t('pm.connectToTrade')}</p>
        ) : walletState && !walletState.deployed ? (
          <div className={s.setupBox}>
            <label className={s.checkRow}>
              <input type="checkbox" checked={autoRedeem} onChange={(e) => setAutoRedeem(e.target.checked)} />
              <span>{t('pm.autoRedeemOpt')}</span>
            </label>
            <button type="button" className={s.primaryBtn} disabled={busy !== null} onClick={onSetupWallet}>
              {busy === 'setup' ? t('pm.working') : t('pm.setupWalletBtn')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={s.primaryBtn}
            disabled={busy !== null || !quote.ok}
            onClick={onSubmitOrder}
          >
            {busy === 'order'
              ? t('pm.working')
              : action === 'BUY'
                ? t('pm.buyBtn', { side: side === 0 ? market.yes.label : market.no.label, usd: quote.ok ? fmtUsd(quote.netUsd) : '' })
                : t('pm.sellBtn', { side: side === 0 ? market.yes.label : market.no.label })}
          </button>
        )
      ) : (
        <div className={s.readBox}>
          <b>{t('pm.previewTitle')}</b>
          <p>{t('pm.previewBody', { taker: takerPct, maker: makerPct })}</p>
        </div>
      )}

      {statusMsg && (
        <p className={statusMsg.tone === 'ok' ? s.msgOk : s.msgErr} role="status">
          {statusMsg.text}
        </p>
      )}

      {canTradeLive && walletState && (
        <div className={s.walletPanel}>
          <button
            type="button"
            className={s.walletToggle}
            aria-expanded={showWalletTools}
            onClick={() => setShowWalletTools((v) => !v)}
          >
            <span>
              {t('pm.walletLabel')}: <code>{shortAddr(walletState.depositWallet)}</code>
            </span>
            <b>{walletLoading ? '…' : fmtUsd(walletState.totalUsd)}</b>
          </button>
          {showWalletTools && (
            <div className={s.walletBody}>
              <p className={s.walletSub}>
                pUSD: <b>{fmtUsd(walletState.pusdUsd)}</b> · USDC.e: <b>{fmtUsd(walletState.usdceUsd)}</b>
              </p>
              <div className={s.withdrawRow}>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={fmtUsd(walletState.totalUsd)}
                  value={withdrawText}
                  onChange={(e) => setWithdrawText(e.target.value.replace(/[^0-9.,]/g, ''))}
                />
                <button
                  type="button"
                  className={s.secondaryBtn}
                  disabled={busy !== null || walletState.totalUsd < 2}
                  onClick={onWithdrawToHl}
                >
                  {busy === 'withdraw' ? t('pm.working') : t('pm.withdrawHlBtn')}
                </button>
              </div>
              <p className={s.geoFoot}>{t('pm.relayZeroPolNote')}</p>
            </div>
          )}
        </div>
      )}

      <p className={s.geoFoot}>
        {t('pm.settleFoot')}{' '}
        {event.pm?.url && (
          <a href={event.pm.url} target="_blank" rel="noopener noreferrer">
            Polymarket ↗
          </a>
        )}
      </p>
    </div>
  );
}

export default PolymarketTicket;
