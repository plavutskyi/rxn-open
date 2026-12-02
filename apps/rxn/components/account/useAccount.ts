'use client';

import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { keptMe, useMe } from '@/lib/points/me';
import { addressOf } from '@/lib/points/view';
import { discoverWallets, type FoundWallet } from '@/lib/wallet/providers';

/**
 * Whose account the site's own pages show (/portfolio, /leaderboard, /referrals): a public address, never a key.
 * In order — the wallet this browser connected on the terminal (asked silently, `eth_accounts`), the account the terminal
 * last had (`rxn.me.v1`, one paired over WalletConnect too), an address the person looked up here. «Connect» asks a wallet
 * of the browser for its address (`eth_requestAccounts`) — the discovery half of `lib/wallet`: nothing here signs.
 */

/** The wallet the terminal remembered (`lib/wallet/store.ts`). */
const REMEMBERED = 'rxn.wallet.v1';
/** An address looked up on /points, /leaderboard or /portfolio: one key for the three. */
export const LOOKED_UP = 'rxn.points.address.v1';

const accountOf = (value: unknown): string | null => (Array.isArray(value) && typeof value[0] === 'string' ? addressOf(value[0]) : null);

export type Whose = Readonly<{ address: string; how: 'wallet' | 'terminal' | 'lookup'; wallet: FoundWallet | null }>;

export type AccountState = Readonly<{
  /** null until the browser was asked; then the account, or none. */
  whose: Whose | null;
  ready: boolean;
  wallets: readonly FoundWallet[];
  busy: boolean;
  error: string | null;
  connect(wallet: FoundWallet): Promise<void>;
  /** Shows a typed address; false when it is not one. */
  lookUp(typed: string): boolean;
  /** Back to the connect state: the looked-up address forgotten. */
  clear(): void;
}>;

export function useAccount(): AccountState {
  const t = useT('common');
  const [whose, setWhose] = useState<Whose | null>(null);
  const [ready, setReady] = useState(false);
  const [wallets, setWallets] = useState<readonly FoundWallet[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let remembered: string | null = null;
    let looked: string | null = null;
    try {
      remembered = localStorage.getItem(REMEMBERED);
      looked = addressOf(localStorage.getItem(LOOKED_UP) ?? '');
    } catch {
      /* private mode */
    }
    const kept = keptMe();
    const fallback = (): Whose | null => (kept ? { address: kept, how: 'terminal', wallet: null } : looked ? { address: looked, how: 'lookup', wallet: null } : null);
    let tried = false;
    // No remembered wallet in this browser: the kept account (if any) at once.
    const settle = setTimeout(() => {
      if (tried) return;
      tried = true;
      setWhose((now) => now ?? fallback());
      setReady(true);
    }, remembered ? 900 : 0);
    const stop = discoverWallets(window, (found) => {
      setWallets(found);
      const wallet = remembered ? found.find((w) => w.info.id === remembered) : undefined;
      if (tried || !wallet) return;
      tried = true;
      clearTimeout(settle);
      void wallet.provider
        .request({ method: 'eth_accounts' })
        .then((value) => {
          const address = accountOf(value);
          setWhose((now) => now ?? (address ? { address, how: 'wallet', wallet } : fallback()));
        })
        .catch(() => setWhose((now) => now ?? fallback()))
        .finally(() => setReady(true));
    });
    return () => {
      clearTimeout(settle);
      stop();
    };
  }, []);

  // The terminal's account, live: a wallet connected through the bar's window on this page lands here at once and
  // the page reads it in place; once the bar lets it go, so does the page (a looked-up address stays as it was).
  const me = useMe((st) => st.address);
  useEffect(() => {
    if (me) setWhose((now) => (now?.address === me ? now : { address: me, how: 'terminal', wallet: null }));
    else setWhose((now) => (now?.how === 'terminal' && !keptMe() ? null : now));
  }, [me]);

  // A change of account in the connected wallet is followed; a wallet let go is let go here.
  useEffect(() => {
    const provider = whose?.how === 'wallet' ? whose.wallet?.provider : null;
    if (!provider?.on) return;
    const changed = (value: unknown) => {
      const next = accountOf(value);
      setWhose((now) => (now?.how === 'wallet' ? (next ? { ...now, address: next } : null) : now));
    };
    provider.on('accountsChanged', changed as (...args: never[]) => void);
    return () => provider.removeListener?.('accountsChanged', changed as (...args: never[]) => void);
  }, [whose?.how, whose?.wallet]);

  const connect = useCallback(async (wallet: FoundWallet) => {
    setBusy(true);
    setError(null);
    try {
      const address = accountOf(await wallet.provider.request({ method: 'eth_requestAccounts' }));
      if (!address) throw new Error('none');
      setWhose({ address, how: 'wallet', wallet });
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      setError(code === 4001 || code === 'ACTION_REJECTED' ? t('wallet.declined') : t('wallet.silent'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  const lookUp = useCallback((typed: string) => {
    const address = addressOf(typed);
    if (!address) return false;
    try {
      localStorage.setItem(LOOKED_UP, address);
    } catch {
      /* not kept */
    }
    setWhose({ address, how: 'lookup', wallet: null });
    return true;
  }, []);

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(LOOKED_UP);
    } catch {
      /* nothing kept */
    }
    setWhose(null);
  }, []);

  return { whose, ready, wallets, busy, error, connect, lookUp, clear };
}
