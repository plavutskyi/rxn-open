'use client';

import { useEffect, useRef, useState } from 'react';
import type { Signer } from '@/lib/missions/client';
import { shutWithoutWallet } from './sign-state';

/**
 * The wallet the terminal connected, for the missions' one signature: the one the bar's wallet window
 * connected — a wallet of this browser, or one paired over WalletConnect from a phone — read from the terminal's own
 * store, never a second chooser. Only in a build that trades — the condition written out in place, as the door's
 * branches are — so a build that does not carries none of it; loaded once the page is drawn. Its address and the
 * provider that signs the missions' words; and the terminal's wallet window — opened for the sign-in, which offers no
 * Demo, and heard closing. Nothing else of trading code is reached, and nothing here signs by itself.
 */
const terminal = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? () => import('@/lib/wallet/store') : null;
const walletWindow = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? () => import('@/components/trading/ConnectWindow') : null;

/** Whether this build has the terminal's wallet window: the bar's own Connect opens it in place. */
export const TERMINAL = terminal !== null;

export type Connected = Readonly<{ address: string; signer: Signer }>;

/** The terminal's connected wallet, followed live; null while none is connected (and always in a build that does not trade). */
export function useTerminalWallet(): Connected | null {
  const [now, setNow] = useState<Connected | null>(null);
  useEffect(() => {
    if (!terminal) return;
    let stop: (() => void) | null = null;
    let gone = false;
    void terminal().then(({ useWallet }) => {
      if (gone) return;
      const read = (st: ReturnType<typeof useWallet.getState>) => {
        const next = st.status === 'connected' && st.address && st.wallet ? { address: st.address, signer: st.wallet.provider } : null;
        // The store changes often (a pairing kept fresh): the page draws again only when the wallet itself changed.
        setNow((was) => (was?.address === next?.address && was?.signer === next?.signer ? was : next));
      };
      read(useWallet.getState());
      stop = useWallet.subscribe(read);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
  return now;
}

/** Opens the terminal's wallet window for the missions' sign-in — unless a wallet is connected already. */
export async function openForSignIn(): Promise<void> {
  if (!terminal || !walletWindow) return;
  const [{ useWallet }, { useConnectWindow }] = await Promise.all([terminal(), walletWindow()]);
  if (useWallet.getState().status !== 'connected') useConnectWindow.getState().show('sign-in');
}

/** Calls `shut` each time the terminal's wallet window closes with no wallet connected (never in a build that does not trade). */
export function useWindowShut(shut: () => void): void {
  const latest = useRef(shut);
  latest.current = shut;
  useEffect(() => {
    if (!terminal || !walletWindow) return;
    let stop: (() => void) | null = null;
    let gone = false;
    void Promise.all([terminal(), walletWindow()]).then(([{ useWallet }, { useConnectWindow }]) => {
      if (gone) return;
      stop = useConnectWindow.subscribe((now, was) => {
        if (shutWithoutWallet(was.open, now.open, useWallet.getState().status === 'connected')) latest.current();
      });
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
}
