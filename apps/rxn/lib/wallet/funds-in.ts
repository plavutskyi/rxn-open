/**
 * Whether money may come into the wallet connected now. Any wallet of the browser: yes. A wallet opened with an email:
 * only once the second step protects it — until then whoever reads the inbox could open it, set up an authenticator of
 * their own and take out whatever came in. So no way of the page puts money there before that: not the card, not a
 * crypto address, not the bridge, not an exchange's withdrawal to the account's address. The deposit window then shows
 * only «Protect your wallet»; the bridge refuses the wallet's own address as the recipient.
 *
 * The deposit window and the bridge read this without loading any of Privy's code — this module imports none of it: the
 * store holds what the email session says of itself (`privy/session.ts` keeps it), and a build without `RXN_PRIVY` never
 * has an email wallet, so there it always says yes.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { create } from 'zustand';
import { useWallet } from './store.ts';

/** The id the page keeps for the email wallet (`privy/shape.ts` `PRIVY_ID`). */
const EMAIL_WALLET = 'privy';

/** Whether the email wallet signed in now is protected by the second step — null: no email session. Kept by the session (`privy/session.ts`). */
export const useEmailSecond = create<{ second: boolean | null }>(() => ({ second: null }));

/** Whether money may come into this wallet: anything but an email wallet, or one whose second step is set up. */
export const fundsIn = (state: Readonly<{ privy: boolean; walletId: string | null | undefined; second: boolean | null }>): boolean => !state.privy || state.walletId !== EMAIL_WALLET || state.second === true;

/** The same, for the wallet connected now, as the page draws it. */
export function useFundsIn(): boolean {
  const walletId = useWallet((st) => st.wallet?.info.id);
  const second = useEmailSecond((st) => st.second);
  return fundsIn({ privy: process.env.NEXT_PUBLIC_RXN_PRIVY === 'on', walletId, second });
}

/**
 * Whether a transfer would pay a wallet that takes no money in: the email wallet's own address while it is not protected
 * — its Hyperliquid account, or the wallet itself on an EVM network, picked or typed. Solana and Bitcoin are never it.
 */
export const intoShut = (state: Readonly<{ moneyIn: boolean; recipient: string | null; own: string | null | undefined; vm: string | undefined }>): boolean =>
  !state.moneyIn && !!state.recipient && !!state.own && state.vm !== undefined && state.vm !== 'svm' && state.vm !== 'bitcoin' && state.recipient.toLowerCase() === state.own.toLowerCase();
