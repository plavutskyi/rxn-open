'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { watchClose } from '@/lib/close-watcher';
import { askConnect } from '@/lib/connect';
import { applyAddressSetup } from '@/lib/desklink/apply-setup';
import { EMPTY_LEVELS, LEVEL_COLORS, useSignalLevels, type SignalLevel } from '@/lib/desklink/levels';
import { encodeSetupUrl } from '@/lib/desklink/setup-share';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { TRADING } from '@/lib/network';
import { alertPrice, deviceDecimal, levelOf } from '@/lib/pwa/notes';
import { permissionNow, useAlerts } from '@/lib/pwa/notify';
import { walletHolds } from '@/lib/replay/mine';
import { bridgePushSignalLevels, useDeskCloud, type DeskSigner } from '@/lib/workspace/cloud-client';
import { useAccount } from '../account/useAccount';
import { useTerminalSigner } from '../cup/signer';
import { CupSignerDoor } from '../trading/door';
import s from './phone.module.css';

const plainPrice = (price: number) => String(Number(price.toPrecision(6)));

async function resolveSigner(account: ReturnType<typeof useAccount>, address: string): Promise<DeskSigner | null> {
  const term = useTerminalSigner.getState();
  if (term.provider && term.address?.toLowerCase() === address.toLowerCase()) return term.provider;
  if (account.whose?.wallet) return account.whose.wallet.provider;
  for (const w of account.wallets) {
    if ((await walletHolds(w.provider, address)) === 'yes') return w.provider;
  }
  return null;
}

/**
 * Lightweight background bridge mounted on the phone terminal once the first screen stands:
 * - Initializes cross-device RXN Cloud Sync for the active wallet so Desktop levels arrive on Phone automatically;
 * - Mirrors Push-enabled signal levels into RXN's Web Push watch (`/api/push`);
 * - Applies incoming Squad Alert links (`?market=...&tag=...&levels=...`) directly onto the phone chart;
 * - Hands the wallet the terminal holds — WalletConnect and the phone's own wallets among them, which a WebView has no
 *   other way to reach — to the sheet's «Enable sync» (`CupSigner`), in a build that trades.
 */
export function PhoneCloudBridge({ onSyncChange }: { onSyncChange?: (synced: boolean) => void }) {
  const account = useAccount();
  const termAddr = useTerminalSigner((st) => st.address);
  const address = termAddr ?? account.whose?.address ?? null;
  const status = useDeskCloud((st) => st.status);
  const initForAccount = useDeskCloud((st) => st.initForAccount);
  const levelsRev = useSignalLevels((st) => st.revision);
  const byCoin = useSignalLevels((st) => st.byCoin);
  const alertsOn = useAlerts((st) => st.on);

  useEffect(() => {
    useSignalLevels.getState().load();
    return applyAddressSetup();
  }, []);

  useEffect(() => {
    initForAccount(address);
  }, [address, initForAccount]);

  useEffect(() => {
    onSyncChange?.(status === 'synced');
  }, [status, onSyncChange]);

  useEffect(() => {
    if (!alertsOn) return;
    bridgePushSignalLevels((c) => {
      const ctx = useMarket.getState().ctx[c];
      const mid = ctx?.midPx ?? ctx?.markPx ?? null;
      return typeof mid === 'number' && Number.isFinite(mid) && mid > 0 ? mid : null;
    });
  }, [alertsOn, levelsRev, byCoin]);

  return CupSignerDoor ? <CupSignerDoor /> : null;
}

/**
 * Mobile bottom sheet for cross-device synced Signal Levels, RXN Cloud Sync (Desktop ↔ Web ↔ Phone),
 * per-level Push alerts, and one-tap Squad Alert setup sharing.
 */
export function PhoneLevelsSheet({ onClose }: { onClose: () => void }) {
  const t = useT('phone');
  const coin = useMarket((st) => st.coin);
  const market = marketName(coin);
  const asset = useMarket((st) => st.known[coin]);
  const live = useMarket((st) => alertPrice(st, coin));
  const byCoin = useSignalLevels((st) => st.byCoin);
  const coinLevels = useSignalLevels((st) => st.byCoin[coin] ?? EMPTY_LEVELS);
  const account = useAccount();
  const termAddr = useTerminalSigner((st) => st.address);
  const address = termAddr ?? account.whose?.address ?? null;
  const status = useDeskCloud((st) => st.status);
  const connect = useDeskCloud((st) => st.connect);
  const syncNow = useDeskCloud((st) => st.syncNow);

  const [priceText, setPriceText] = useState(() => (live !== null ? plainPrice(live) : ''));
  const [note, setNote] = useState('');
  const [color, setColor] = useState<string>(LEVEL_COLORS[0]);
  // A level's Push stands only where this browser can notify at all: Android's WebView cannot, and shows no dead control.
  const [canPush] = useState(() => permissionNow() !== 'unsupported');
  const [push, setPush] = useState(canPush);
  const [copied, setCopied] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    useSignalLevels.getState().load();
  }, []);

  useEffect(() => {
    setPriceText(live !== null ? plainPrice(live) : '');
    // Prefill only when opening or switching markets so typing is never overwritten by live ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coin]);

  // Asked for once: the page above draws again on every price, and hands a new `onClose` each time.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', onKey);
    const stopClose = watchClose(() => close.current());
    return () => {
      document.removeEventListener('keydown', onKey);
      stopClose();
    };
  }, []);

  const parsedPrice = levelOf(priceText, deviceDecimal());

  const sortedCoinLevels = useMemo(
    () => [...coinLevels].sort((a, b) => b.price - a.price),
    [coinLevels],
  );

  const otherMarkets = useMemo(() => {
    const out: Array<{ coin: string; levels: readonly SignalLevel[] }> = [];
    for (const [c, list] of Object.entries(byCoin)) {
      if (c !== coin && list.length > 0) out.push({ coin: c, levels: list });
    }
    return out.sort((a, b) => b.levels.length - a.levels.length);
  }, [byCoin, coin]);

  const onSyncClick = async () => {
    if (status === 'asking') return;
    if (status === 'synced' || status === 'syncing') {
      await syncNow(true);
      return;
    }
    if (!address) {
      if (TRADING) askConnect();
      return;
    }
    const signer = await resolveSigner(account, address);
    if (!signer) {
      if (TRADING) askConnect();
      return;
    }
    await connect(address, signer);
  };

  const onAdd = (e: FormEvent) => {
    e.preventDefault();
    if (parsedPrice === null || !(parsedPrice > 0)) return;
    const created = useSignalLevels.getState().add(coin, parsedPrice, {
      label: note.trim() || undefined,
      color,
      push: canPush && push,
    });
    if (!created) return;
    // The tap on Add is the tap a browser wants before it asks to notify (`addPrice` turns notifications on first).
    if (canPush && push && live !== null) void useAlerts.getState().addPrice(coin, parsedPrice, live);
    setNote('');
    if (live !== null) setPriceText(plainPrice(live));
  };

  const onTogglePush = (lv: SignalLevel) => {
    const nextPush = !lv.push;
    useSignalLevels.getState().update(lv.coin, lv.id, { push: nextPush });
    if (nextPush && live !== null) void useAlerts.getState().addPrice(lv.coin, lv.price, live);
  };

  const onShare = async () => {
    const url = encodeSetupUrl({
      origin: window.location.origin,
      path: window.location.pathname,
      coin,
      tag: 'level',
      levels: sortedCoinLevels.map((l) => l.price),
      color: sortedCoinLevels[0]?.color ?? color,
    });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: `RXN · ${market}`, url });
        return;
      }
    } catch {
      /* User dismissed native share or unsupported; fall back to clipboard. */
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Clipboard unavailable. */
    }
  };

  const syncLabel =
    status === 'synced'
      ? t('levels.cloudSynced')
      : status === 'syncing' || status === 'asking'
        ? t('levels.cloudSyncing')
        : status === 'offline' || status === 'declined' || status === 'error'
          ? t('levels.cloudLocal')
          : t('levels.cloudSync');

  const syncActionLabel = status === 'synced' || status === 'syncing' ? t('levels.cloudNow') : t('levels.cloudConnect');

  const formatLvlPrice = (p: number) => (asset ? formatPrice(p, asset.szDecimals) : plainPrice(p));

  const pctDist = (p: number) => {
    if (live === null || !(live > 0)) return null;
    const d = ((p - live) / live) * 100;
    return `${d >= 0 ? '+' : ''}${d.toFixed(2)}%`;
  };

  const body = typeof document !== 'undefined' ? document.body : null;
  if (!body) return null;

  return createPortal(
    <div className={s.lvlScrim} onClick={(e) => e.target === e.currentTarget && onClose()} data-testid="phone-levels-sheet">
      <div ref={sheetRef} className={s.lvlSheet} role="dialog" aria-modal="true" aria-label={t('levels.title', { coin: market })}>
        <div className={s.lvlHead}>
          <h2 className={s.lvlTitle}>{t('levels.title', { coin: market })}</h2>
          <div className={s.lvlHeadActions}>
            <button type="button" className={s.lvlShareBtn} onClick={() => void onShare()} data-testid="phone-levels-share">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM11 14.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6.7 7l2.6-1.5M6.7 9l2.6 1.5" />
              </svg>
              <span>{copied ? t('levels.copied') : t('levels.share')}</span>
            </button>
            <button type="button" className={s.lvlClose} onClick={onClose} aria-label={t('levels.close')}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
        </div>

        <div className={s.lvlBody}>
          <div className={s.lvlCloudCard} data-state={status}>
            <div className={s.lvlCloudInfo}>
              <span className={s.lvlCloudBadge}>
                <i className={`${s.lvlCloudDot}${status === 'synced' ? ` ${s.lvlCloudDotOn}` : ''}`} aria-hidden="true" />
                <b>{syncLabel}</b>
              </span>
              <p className={s.lvlCloudHint}>{t('levels.cloudHint')}</p>
            </div>
            <button
              type="button"
              className={`${s.lvlCloudBtn}${status === 'synced' ? ` ${s.lvlCloudBtnOn}` : ''}`}
              onClick={() => void onSyncClick()}
              disabled={status === 'asking'}
              data-testid="phone-cloud-sync-btn"
            >
              {syncActionLabel}
            </button>
          </div>

          <form className={s.lvlForm} onSubmit={onAdd}>
            <div className={s.lvlInputs}>
              <input
                className={s.lvlInput}
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
                onFocus={(e) => e.target.select()}
                inputMode="decimal"
                autoComplete="off"
                placeholder={t('levels.pricePlaceholder')}
                aria-label={t('levels.pricePlaceholder')}
                data-testid="phone-level-price"
              />
              <input
                className={`${s.lvlInput} ${s.lvlNoteInput}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={32}
                autoComplete="off"
                placeholder={t('levels.notePlaceholder')}
                aria-label={t('levels.notePlaceholder')}
                data-testid="phone-level-note"
              />
            </div>
            <div className={s.lvlFormRow}>
              <div className={s.lvlSwatches} role="radiogroup" aria-label="Color">
                {LEVEL_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={color === hex}
                    className={`${s.lvlSwatch}${color === hex ? ` ${s.lvlSwatchOn}` : ''}`}
                    style={{ background: hex }}
                    onClick={() => setColor(hex)}
                  />
                ))}
              </div>
              {canPush && (
              <button
                type="button"
                className={`${s.lvlPushToggle}${push ? ` ${s.lvlPushToggleOn}` : ''}`}
                aria-pressed={push}
                onClick={() => setPush((v) => !v)}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 6a4 4 0 1 0-8 0c0 4-1.5 5-1.5 5h11S12 10 12 6ZM9.2 13a1.4 1.4 0 0 1-2.4 0" />
                </svg>
                <span>{t('levels.push')}</span>
              </button>
              )}
              <button type="submit" className={s.lvlAddBtn} disabled={parsedPrice === null || !(parsedPrice > 0)} data-testid="phone-level-add">
                {t('levels.add')}
              </button>
            </div>
          </form>

          {sortedCoinLevels.length === 0 ? (
            <p className={s.lvlEmpty}>{t('levels.none', { coin: market })}</p>
          ) : (
            <ul className={s.lvlList}>
              {sortedCoinLevels.map((lv) => {
                const dist = pctDist(lv.price);
                return (
                  <li key={lv.id} className={s.lvlItem}>
                    <span className={s.lvlDot} style={{ background: lv.color ?? LEVEL_COLORS[0] }} aria-hidden="true" />
                    <div className={s.lvlItemMain}>
                      <span className={s.lvlItemPrice}>
                        <b>{formatLvlPrice(lv.price)}</b>
                        {dist && <small className={dist.startsWith('+') ? s.up : s.down}>{dist}</small>}
                      </span>
                      {lv.label && <span className={s.lvlItemLabel}>{lv.label}</span>}
                    </div>
                    {canPush && (
                    <button
                      type="button"
                      className={`${s.lvlIconBtn}${lv.push ? ` ${s.lvlIconBtnOn}` : ''}`}
                      aria-pressed={Boolean(lv.push)}
                      aria-label={t('levels.pushToggle')}
                      onClick={() => onTogglePush(lv)}
                    >
                      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 6a4 4 0 1 0-8 0c0 4-1.5 5-1.5 5h11S12 10 12 6ZM9.2 13a1.4 1.4 0 0 1-2.4 0" />
                      </svg>
                    </button>
                    )}
                    <button
                      type="button"
                      className={s.lvlIconBtn}
                      aria-label={t('levels.remove')}
                      onClick={() => useSignalLevels.getState().remove(lv.coin, lv.id)}
                    >
                      <svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {otherMarkets.length > 0 && (
            <div className={s.lvlOthers}>
              <p className={s.lvlSectionHead}>{t('levels.otherCoins')}</p>
              <div className={s.lvlChips}>
                {otherMarkets.map((entry) => (
                  <button
                    key={entry.coin}
                    type="button"
                    className={s.lvlCoinChip}
                    onClick={() => {
                      useMarket.getState().select(entry.coin);
                      onClose();
                    }}
                  >
                    <span>{marketName(entry.coin)}</span>
                    <b>{entry.levels.length}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    body,
  );
}
