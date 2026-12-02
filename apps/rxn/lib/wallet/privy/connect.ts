/**
 * The email wallet as a row of the page's own wallets: once the person is signed in, their wallet is handed to
 * the wallet store like any wallet the page brings itself (`addWallets`), and connected — or, on a later visit, found
 * again by the store without a word. Signing out takes the row away.
 */

import { useWallet } from '../store.ts';
import type { PrivySession } from './session.ts';
import { PRIVY_ID } from './shape.ts';

let remove: (() => void) | null = null;

/** Hand the signed-in wallet to the page and connect it. True once it is the connected wallet. */
export async function connectSession(session: PrivySession, name: string): Promise<boolean> {
  remove?.();
  remove = useWallet.getState().addWallets([{ info: { id: PRIVY_ID, name, icon: null }, provider: session.provider }]);
  const connected = () => {
    const now = useWallet.getState();
    return now.status === 'connected' && now.wallet?.info.id === PRIVY_ID;
  };
  // The store may have found it again by itself (a later visit); otherwise it is connected now.
  if (!connected() && useWallet.getState().status === 'idle') await useWallet.getState().connect(PRIVY_ID);
  return connected();
}

/** The email wallet's row is taken away: the person signed out. */
export function dropRow(): void {
  remove?.();
  remove = null;
}
