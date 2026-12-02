'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { useWithdraw } from '@/lib/deposit/store';
import { WITHDRAW_WAYS } from '@/lib/deposits';
import { cardSignOut } from '@/lib/wallet/privy/card';
import { connectSession, dropRow } from '@/lib/wallet/privy/connect';
import { keyAskedAgain, loginWithOAuth, logout, privyMarked, privySession, restore, usePrivy } from '@/lib/wallet/privy/session';
import { isPrivyWallet, oauthReturn, problemOf, withoutOAuth } from '@/lib/wallet/privy/shape';
import { useWallet } from '@/lib/wallet/store';
import { useConnectWindow } from '../ConnectWindow';
import Asks from './Asks';
import { KeyWindow, openKeyWindow } from './KeyRow';

/**
 * The email wallet's ways out: every way of the build but Hyperliquid's own bridge to the same address on Arbitrum. That
 * one would leave USDC in a wallet with no coin for gas to send it on; the others pay an address the person types. Where
 * the build has no other way, that one stays — a way out with a snag is better than none.
 */
const EMAIL_WITHDRAW_WAYS = WITHDRAW_WAYS.some((way) => way !== 'arbitrum') ? WITHDRAW_WAYS.filter((way) => way !== 'arbitrum') : WITHDRAW_WAYS;

/**
 * Sign in with an email, started once a page — only in a build with `RXN_PRIVY` (`../Root.tsx`). It loads
 * Privy's code for none of this unless there is something to do:
 *
 * - **a visit by someone signed in** (this browser's own mark): the session is found again without a word, and the
 *   wallet store connects the wallet as it does any wallet it remembers;
 * - **Google's sign-in coming back** with its words in the address: signed in, and the address left clean; a wallet with
 *   no second step is asked to be protected first, in the wallets' window (`Rows.tsx`), and one that went through Google
 *   again to show its key gets the key's window back;
 * - **Disconnect**: the person is signed out of Privy in this browser and the wallet's row taken away. The wallet stays
 *   theirs — the same email opens it again. A wallet of the browser that leaves, or gives way to another account, takes
 *   with it what it signed in to Privy for (the card way's one text);
 * - **the ways out** while an email account is connected: none that leaves money where it cannot be sent on;
 * - **RXN's own windows** for the email wallet: what is about to be signed and the codes (`Asks.tsx`), and the key's
 *   window (`KeyRow.tsx`) — on the page wherever the wallet is, whatever panel opened them.
 */
export default function PrivyRoot() {
  const t = useT('privy');

  useEffect(() => {
    let live = true;
    const name = t('row.wallet');
    const back = oauthReturn(location.search);
    if (back) {
      // A moment later, as the app's own word is taken off (lib/app-shell.ts): after the router has wrapped `history`.
      setTimeout(() => history.replaceState(null, '', withoutOAuth(location.href)), 0);
      void loginWithOAuth(back.code, back.state)
        .then(async (session) => {
          if (!live) return false;
          if (!session.second) {
            usePrivy.setState({ waiting: session });
            useConnectWindow.getState().show();
            return false;
          }
          const connected = await connectSession(session, name);
          if (connected && keyAskedAgain(session.address)) openKeyWindow();
          return connected;
        })
        .catch((e) => {
          if (!live) return;
          // Said where a wallet's refusal is said: the wallets' window, opened for it.
          useWallet.setState({ error: { kind: 'said', said: t(`errors.${problemOf(e)}`) } });
          useConnectWindow.getState().show();
        });
    } else if (privyMarked()) {
      void restore()
        .then((session) => (session && live ? connectSession(session, name) : false))
        .catch(() => {
          /* Privy did not answer: the page stays on «Connect wallet», and the next visit tries again. */
        });
    }
    const off = useWallet.subscribe((now, before) => {
      const was = isPrivyWallet(before.wallet?.info.id);
      const is = isPrivyWallet(now.wallet?.info.id);
      if (was && !is) {
        dropRow();
        void logout();
        return;
      }
      // A wallet of the browser left or changed its account: Privy no longer knows this browser by the old address.
      // Not while someone signs in with an email — that session is theirs, not the old wallet's.
      if (!was && !is && before.address && before.address.toLowerCase() !== now.address?.toLowerCase() && privySession() === null && !privyMarked()) void cardSignOut();
    });
    return () => {
      live = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once a page
  }, []);

  const emailAccount = useWallet((st) => isPrivyWallet(st.wallet?.info.id));
  useEffect(() => {
    if (!emailAccount) return;
    useWithdraw.getState().setWays(EMAIL_WITHDRAW_WAYS);
    return () => useWithdraw.getState().setWays(WITHDRAW_WAYS);
  }, [emailAccount]);

  return (
    <>
      <KeyWindow />
      <Asks />
    </>
  );
}
