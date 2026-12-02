'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { useDeposit, useWithdraw } from '@/lib/deposit/store';
import { SOLANA_WAYS, SOLANA_WITHDRAW_WAYS, WAYS, WITHDRAW_WAYS } from '@/lib/deposits';
import type { Eip1193, FoundWallet } from '@/lib/wallet/providers';
import { MWA_NAME, mobileWalletsHere, registerMobileWallets } from '@/lib/wallet/solana/mwa';
import { onAndroid, onSeeker, registerSeeker, SEEKER_CONNECT_NAME } from '@/lib/wallet/solana/seeker';
import { discoverSigners, type Signer } from '@/lib/wallet/solana/standard';
import { isSolanaAccount, rowId, seekerSession, useSeeker } from '@/lib/wallet/solana/store';
import { useWallet } from '@/lib/wallet/store';
import { Steps } from './Steps';

/** Seeker Connect over Solana Mobile's relay: only in a build that names `RXN_SEEKER_RELAY` (`lib/network.ts`). */
const RELAY = process.env.NEXT_PUBLIC_RXN_SEEKER_RELAY === 'on';

/** The phone's own wallets — reached through the phone, not found in the page: one row, Android asks which app. */
const ofPhone = (signer: Signer): boolean => signer.name === MWA_NAME || signer.name === SEEKER_CONNECT_NAME;

/**
 * Sign in with a Seeker or any Solana wallet, started once a page — only in a build that names
 * `RXN_SEEKER_CONNECT` (`../Root.tsx`). The Solana wallets come first in the wallets' window:
 *
 * - **in RXN for Android** — Mobile Wallet Adapter registers itself (`mwa.ts`: not in Chrome yet) and the window gets
 *   one row: «Seeker wallet» on a Seeker, «Solana wallet» elsewhere, with the wallets it opens named under it. A press
 *   opens the phone's wallet — the Seeker's own, Phantom, Solflare, Backpack; Android asks which when there are several;
 * - **at a desk** — every Solana wallet of the browser is a row of its own, by its name and mark, with «Solana» under
 *   the name; one that also signs for Ethereum's family (Phantom, Backpack) keeps the browser's own row as well, lower.
 *
 * The account behind a row is the one made from the wallet's signature (`lib/wallet/solana/account.ts`). The rows come
 * once the phone's wallets had their chance to register, so a returning person's account is found again without a
 * window. Disconnect drops the key and lets the wallet go; so does leaving the page.
 */
export default function SeekerRoot() {
  const t = useT('seeker');
  const signers = useSeeker((st) => st.signers);
  const seeker = useSeeker((st) => st.seeker);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const nav = navigator as unknown as Parameters<typeof onAndroid>[0];
    void onSeeker(nav).then((yes) => useSeeker.setState({ seeker: yes }));
    const stop = discoverSigners(window, (list) => useSeeker.setState({ signers: list }));
    const asks: Promise<boolean>[] = [];
    if (mobileWalletsHere(navigator, window.isSecureContext)) asks.push(registerMobileWallets(location.origin));
    if (RELAY && onAndroid(nav)) asks.push(registerSeeker(location.origin));
    void Promise.allSettled(asks).finally(() => setSettled(true));
    return stop;
  }, []);

  useEffect(() => {
    if (!settled || signers.length === 0) return;
    const session = seekerSession();
    const solana: FoundWallet['solana'] = () => {
      const side = session.side();
      return side ? { wallet: side.signer, address: side.address } : null;
    };
    // A row's own provider: the session's, told first which wallet the person pressed.
    const through = (want: string | null): Eip1193 => ({
      request(args) {
        if (args.method === 'eth_requestAccounts') useSeeker.setState({ want });
        return session.provider.request(args);
      },
      on: session.provider.on,
      removeListener: session.provider.removeListener,
    });
    const rows: FoundWallet[] = [];
    const phone = signers.filter(ofPhone);
    if (phone.length > 0) {
      const own = phone.find((s) => s.name === SEEKER_CONNECT_NAME) ?? phone[0]!;
      rows.push({ info: { id: rowId(), name: t(seeker ? 'row.seeker' : 'row.solana'), icon: own.icon, note: t(seeker ? 'row.seekerNote' : 'row.solanaNote') }, provider: through(null), solana });
    }
    // Every Solana wallet of the browser, also one the browser announced for Ethereum's family under the same name
    // (Phantom, Backpack): its Solana row opens the account the person made with it on a phone — hidden, that account
    // could not be reached from a desk. The row says «Solana» under the name, so the two are told apart.
    for (const signer of signers) {
      if (ofPhone(signer)) continue;
      rows.push({ info: { id: rowId(signer), name: signer.name, icon: signer.icon, note: t('row.solanaTag') }, provider: through(signer.id), solana });
    }
    if (rows.length === 0) return;
    return useWallet.getState().addWallets(rows);
  }, [settled, signers, seeker, t]);

  // An account opened with a Solana wallet adds money by the ways that need no EVM wallet (`lib/deposits.ts`
  // `SOLANA_WAYS`): the bridge's card and Hyperliquid's bridge from Arbitrum are not this account's to pay. Its money goes
  // back the same way: SOL to that wallet through Unit first (`SOLANA_WITHDRAW_WAYS`), never to an Arbitrum address it
  // does not hold.
  const solanaAccount = useWallet((st) => isSolanaAccount(st.wallet?.info.id));
  useEffect(() => {
    useDeposit.getState().setWays(solanaAccount ? SOLANA_WAYS : WAYS);
    useWithdraw.getState().setWays(solanaAccount ? SOLANA_WITHDRAW_WAYS : WITHDRAW_WAYS);
    return () => {
      useDeposit.getState().setWays(WAYS);
      useWithdraw.getState().setWays(WITHDRAW_WAYS);
    };
  }, [solanaAccount]);

  /** A check before a deposit is being asked of the wallet right now: a second one is not started beside it. */
  const asking = useRef(false);

  // Disconnect: the key in memory is dropped and the Solana wallet let go; the next visit starts on «Connect wallet».
  // A check still asked of the wallet is let go with it — a wallet's answer may never come after that.
  useEffect(
    () =>
      useWallet.subscribe((now, before) => {
        if (isSolanaAccount(before.wallet?.info.id) && !isSolanaAccount(now.wallet?.info.id)) {
          asking.current = false;
          void seekerSession().forget();
        }
      }),
    [],
  );

  // The page goes away: the key goes with it, whatever was left of its time.
  useEffect(() => {
    const drop = () => seekerSession().dropKey();
    window.addEventListener('pagehide', drop);
    return () => window.removeEventListener('pagehide', drop);
  }, []);

  /**
   * Before the first money goes in: the wallet must have given the same account from two separate signatures, or the
   * account's key could never be made again (`confirmSame`). The three steps ask it on their own press (`Steps.tsx`);
   * the deposit window opened any other way — the account's «Deposit» — steps aside for the same question first.
   */
  useEffect(
    () =>
      useDeposit.subscribe((now, before) => {
        if (!now.open || before.open) return;
        // Only an account opened with a Solana wallet has this question; every other wallet's deposit is untouched.
        if (!isSolanaAccount(useWallet.getState().wallet?.info.id)) return;
        const session = seekerSession();
        if (!session.side() || session.checked()) return;
        // Not checked: the window never stays open — also while a check is already asked (a second press on Deposit).
        useDeposit.getState().hide();
        if (asking.current) return;
        asking.current = true;
        void session
          .confirmSame()
          .then((same) => {
            if (same && session.checked()) useDeposit.getState().show();
          })
          .catch(() => {
            /* Said on the sheet: nothing was sent. */
          })
          .finally(() => {
            asking.current = false;
          });
      }),
    [],
  );

  return <Steps />;
}
