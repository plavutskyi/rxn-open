'use client';

import { useEffect, useId, useRef } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import type { ConnectPurpose } from '@/lib/connect';
import { HL } from '@/lib/network';
import { usePractice } from '@/lib/practice/store';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../Info';
import { NETWORK_LABEL, WalletList } from './parts';
import c from './connect.module.css';

/** Whether the wallet window is open: the header's «Connect wallet» and the ticket's open the same one. */
/** The «Go live» the wallet window was last opened for. */
let goLiveSeen: number | null = null;

/** «Go live» from practice: the ticket before a wallet opens the wallets' window at once — once for each «Go live». */
export function useGoLive(): void {
  useEffect(() => {
    const asked = usePractice.getState().goLive;
    // Once for each «Go live»: a ticket drawn again (another kind, another market) does not open it again.
    if (asked === null || asked.at === goLiveSeen || Date.now() - asked.at >= 15_000) return;
    goLiveSeen = asked.at;
    useConnectWindow.getState().show();
  }, []);
}

/** The same, for a ticket whose buttons open the window themselves (the simple one). */
export function GoLive(): null {
  useGoLive();
  return null;
}

/**
 * `purpose` — what the wallet is asked for: `deposit` when the bar's Deposit was pressed with no wallet — the
 * window then says so, keeps WalletConnect's code behind its row and names where to get a wallet; `sign-in` — a page's
 * sign-in with the wallet (missions): Demo, which signs nothing, is not offered; null — a plain Connect.
 */
export const useConnectWindow = create<{ open: boolean; purpose: ConnectPurpose | 'sign-in'; show: (purpose?: ConnectPurpose | 'sign-in') => void; hide: () => void }>((set) => ({
  open: false,
  purpose: null,
  show: (purpose = null) => set({ open: true, purpose }),
  hide: () => set({ open: false, purpose: null }),
}));

/** A shield: the foot's one line — where the money stays. */
const SAFE = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 1.75l5 1.9v3.9c0 3.1-2.1 5.6-5 6.7-2.9-1.1-5-3.6-5-6.7v-3.9z" />
    <path d="M5.75 8l1.6 1.6 2.9-3.1" strokeLinecap="round" />
  </svg>
);

/** The window's close: a cross drawn, not a letter. */
export const CROSS = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

/**
 * The wallets of this browser in a window of their own: a title, the wallets as big rows, and one
 * line at the foot — where the money stays, its details behind an «i». At a desk a window in the middle; on a phone a
 * sheet from the bottom edge (`connect.module.css`). The app's own rows (install, alerts) stand in the account once
 * connected. Closes on Escape, a press outside, or once a wallet is connected. Asked for by Deposit, it says the
 * wallet is to deposit with, and the wallets stand first: WalletConnect's code behind its own row at a desk, one line
 * where to get a wallet, Demo a quiet line under it.
 */
export function ConnectWindow() {
  const t = useT('wallet');
  const open = useConnectWindow((st) => st.open);
  const deposit = useConnectWindow((st) => st.purpose === 'deposit');
  const signIn = useConnectWindow((st) => st.purpose === 'sign-in');
  const status = useWallet((st) => st.status);
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const hide = useConnectWindow.getState().hide;
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  useEffect(() => {
    if (open && status === 'connected') hide();
  }, [open, status, hide]);
  return (
    <dialog ref={box} className={c.window} aria-labelledby={titleId} onClose={hide} onClick={(e) => e.target === e.currentTarget && hide()}>
      {open && (
        <div className={c.body}>
          <span className={c.handle} aria-hidden="true" />
          <div className={c.head}>
            <h2 id={titleId} className={c.title}>
              {deposit ? t('connect.depositTitle') : t('connect.title')}
            </h2>
            <button type="button" className={c.close} aria-label={t('common.close')} onClick={hide}>
              {CROSS}
            </button>
          </div>
          <WalletList onPicked={hide} deposit={deposit} demo={!signIn} />
          <p className={c.foot}>
            {SAFE}
            <span>{HL.network === 'testnet' ? `${NETWORK_LABEL} · ${t('connect.safe')}` : t('connect.safe')}</span>
            <Info label={t('connect.whereMoney')} align="end">
              {t('connect.whereMoneyText')}
            </Info>
          </p>
        </div>
      )}
    </dialog>
  );
}
