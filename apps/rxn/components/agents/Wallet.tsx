'use client';

import { useEffect, useState } from 'react';
import { discoverWallets, shortAddress, type FoundWallet } from '@/lib/wallet/providers';
import { useT } from '@/i18n/client';
import agents from '@/i18n/messages/en/agents';
import type { T } from '@/i18n/t';
import type { Say } from '@/lib/agents/client';
import s from './agents.module.css';
import d from './demo.module.css';


/**
 * The agent market's wallet: the discovery half of `lib/wallet`, as the partners' cabinet does it — the browser's
 * wallets, an address, and later a `personal_sign` of words (`lib/agents/client.ts`). The terminal's key, orders and
 * approvals never load here. The wallet the terminal remembered (`rxn.wallet.v1`) is asked silently (`eth_accounts`).
 */

const REMEMBERED = 'rxn.wallet.v1';

export type Connected = Readonly<{ wallet: FoundWallet; address: string }>;

const accountOf = (value: unknown): string | null => (Array.isArray(value) && typeof value[0] === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value[0]) ? value[0] : null);

export { shortAddress };

/** What the page says when a signature goes wrong, or the server refuses, in its language. */
export function sayOf(t: T<'agents'>): Say {
  return {
    noAnswer: t('wallet.noAnswer'),
    declined: t('wallet.declined'),
    silent: t('wallet.silent'),
    // A refusal the dictionary has no words for is said as «no answer»: never the server's English on another language's page.
    refusal: (code, values) => (Object.hasOwn(agents.errors, code) ? t(`errors.${code as keyof typeof agents.errors}`, values) : null),
  };
}

/** The wallet connected now, the remembered one found without a prompt, and a change of account followed. */
export function useWallet(): readonly [Connected | null, (c: Connected | null) => void] {
  const [connected, setConnected] = useState<Connected | null>(null);
  useEffect(() => {
    let remembered: string | null = null;
    try {
      remembered = localStorage.getItem(REMEMBERED);
    } catch {
      /* nothing remembered */
    }
    let tried = false;
    return discoverWallets(window, (wallets) => {
      const wallet = remembered ? wallets.find((w) => w.info.id === remembered) : undefined;
      if (tried || !wallet) return;
      tried = true;
      void wallet.provider
        .request({ method: 'eth_accounts' })
        .then((value) => {
          const found = accountOf(value);
          if (found) setConnected((now) => now ?? { wallet, address: found });
        })
        .catch(() => {});
    });
  }, []);
  useEffect(() => {
    const provider = connected?.wallet.provider;
    if (!provider?.on) return;
    const changed = (value: unknown) => {
      const next = accountOf(value);
      setConnected((now) => (now && next ? { wallet: now.wallet, address: next } : null));
    };
    provider.on('accountsChanged', changed as (...args: never[]) => void);
    return () => provider.removeListener?.('accountsChanged', changed as (...args: never[]) => void);
  }, [connected?.wallet]);
  return [connected, setConnected] as const;
}

/** No wallet in this browser: one short line, its reason one tap away behind «i». */
function NoWallet() {
  const t = useT('agents');
  const [why, setWhy] = useState(false);
  return (
    <>
      <p className={d.info}>
        {t('wallet.noneShort')}
        <button type="button" className={d.infoButton} aria-expanded={why} aria-label={t('wallet.why')} onClick={() => setWhy((v) => !v)}>
          <span aria-hidden="true">i</span>
        </button>
      </p>
      {why ? <p className={s.hint}>{t('wallet.none')}</p> : null}
    </>
  );
}

/**
 * The browser's wallets as buttons; one tap asks for the address. `quiet` — beside another page's one orange action (the
 * new agents page's open form): the buttons stand back.
 */
export function Connect({ onConnected, quiet = false }: { onConnected: (c: Connected) => void; quiet?: boolean }) {
  const t = useT('agents');
  const [wallets, setWallets] = useState<readonly FoundWallet[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => discoverWallets(window, setWallets), []);

  const go = async (wallet: FoundWallet) => {
    setBusy(true);
    setError(null);
    try {
      const address = accountOf(await wallet.provider.request({ method: 'eth_requestAccounts' }));
      if (!address) throw new Error('none');
      onConnected({ wallet, address });
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      setError(code === 4001 || code === 'ACTION_REJECTED' ? t('wallet.declined') : t('wallet.silent'));
      setBusy(false);
    }
  };

  return (
    <>
      <div className={s.wallets}>
        {wallets === null ? null : wallets.length === 0 ? (
          <NoWallet />
        ) : (
          wallets.map((w) => (
            <button key={w.info.id} type="button" className={quiet ? s.ghost : s.go} disabled={busy} onClick={() => void go(w)}>
              {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
              {busy ? t('wallet.busy') : t('wallet.connect', { name: w.info.name })}
            </button>
          ))
        )}
      </div>
      {error && <p className={s.error}>{error}</p>}
    </>
  );
}
