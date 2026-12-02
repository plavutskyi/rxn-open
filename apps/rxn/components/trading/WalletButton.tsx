'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { connectFace, WALLET_GLYPH } from '@/lib/bar/html';
import { watchClose } from '@/lib/close-watcher';
import { shortAddress } from '@/lib/wallet/providers';
import { hearConnect, type ConnectPurpose } from '@/lib/connect';
import { useWallet } from '@/lib/wallet/store';
import { DeviceRows } from '../pwa/DeviceRows';
import { useConnectWindow } from './ConnectWindow';
import { AccountFacts, NETWORK_LABEL } from './parts';
import s from './connect.module.css';

/**
 * The wallet in RXN's one bar, where «Trading soon» stands on a mainnet build: «Connect wallet» — the bar's own,
 * the same on every page (`rb-connect`) and the same words as every page's wallet button (`ConnectWallet`) — opens the wallets of this browser in a window of their own (`ConnectWindow`), and so does a link that asks for
 * it (`?connect=1`, the bar's Connect on a page with no wallet); once connected, the account's short address with a live
 * dot, and the network beside it where it is not mainnet — a press opens the account: its value, the RXN key, «Turn off
 * trading», Hyperliquid's page of it, «Disconnect», and the app's own rows — a window under the button at a desk, a sheet
 * from the bottom edge on a phone (`connect.module.css`). Where the bar is too narrow for all it holds
 * (`data-room`, `lib/bar/room.ts`), the button steps down as the bar's own Connect does — the short word, then the wallet's
 * glyph — and the address gives way to the glyph with its dot.
 */
export default function WalletButton() {
  const t = useT('wallet');
  const c = useT('chrome');
  const status = useWallet((st) => st.status);
  const address = useWallet((st) => st.address);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  // Opened, the keyboard goes into it: its first button or link.
  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLElement>('button, a[href]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    // Android's Back closes the account, not the page — in RXN for Android, not the app (seen on a Seeker, 14.11.2026).
    const unwatch = watchClose(() => setOpen(false));
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
      unwatch();
    };
  }, [open]);

  // The bar's Connect on another page lands here asking for the wallet: the window opens once, the address stays clean.
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get('connect') !== '1') return;
    url.searchParams.delete('connect');
    history.replaceState(null, '', url);
    if (useWallet.getState().status !== 'connected') useConnectWindow.getState().show();
  }, []);

  // A page's own Connect (rxn.gg/portfolio's card; the phone's third first step) asks for the same
  // window, here, without leaving the page, and one pressed before this code came is answered as it comes.
  // The bar's Deposit with no wallet asks for one to deposit with: the window says so.
  useEffect(() => {
    const ask = (purpose: ConnectPurpose) => {
      if (useWallet.getState().status !== 'connected') useConnectWindow.getState().show(purpose);
    };
    return hearConnect(ask);
  }, []);

  const connected = status === 'connected' && address;
  return (
    <div ref={box} className={s.anchor}>
      <button
        type="button"
        className={connected ? s.walletButton : 'rb-connect'}
        aria-haspopup="dialog"
        aria-expanded={connected ? open : undefined}
        aria-label={connected ? t('button.account', { network: NETWORK_LABEL, address: shortAddress(address) }) : undefined}
        onClick={() => (connected ? setOpen((v) => !v) : useConnectWindow.getState().show())}
      >
        {connected ? (
          <>
            <span className={s.walletDot} aria-hidden="true" />
            <span className={`${s.walletAddr} rb-cw`}>{shortAddress(address)}</span>
            <span className="rb-cf" dangerouslySetInnerHTML={{ __html: WALLET_GLYPH }} />
          </>
        ) : (
          <span className="rb-cf" dangerouslySetInnerHTML={{ __html: connectFace(t('button.connect'), c('connect')) }} />
        )}
      </button>
      {open && connected && (
        <>
          {/* A phone's sheet stands over a dimmed page: a tap on it closes the sheet. */}
          <div className={s.scrim} aria-hidden="true" onClick={() => setOpen(false)} />
          <div ref={pop} className={s.popover} role="dialog" aria-label={t('button.accountWindow')}>
            <AccountFacts onDone={() => setOpen(false)} />
            <DeviceRows />
          </div>
        </>
      )}
    </div>
  );
}
