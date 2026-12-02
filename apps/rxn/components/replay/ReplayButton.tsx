'use client';

import dynamic from 'next/dynamic';
import { Component, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import type { ReplayTarget } from '@/engine/replay';
import { symbolOf } from '@/lib/share/card';
import type { AccountState } from '../account/useAccount';
import r from './replay.module.css';

/** A wallet of this browser, as the account pages' hook finds it (`useAccount`: discovery and an address). */
type Wallet = AccountState['wallets'][number];

/**
 * Whose trades these are, as the window needs it to sign: the account (one's own, never one looked up), the wallet of
 * this browser that has it open — null when the page has the account from the terminal — and the browser's wallets,
 * one of which may hold it.
 */
export type ReplayOwner = Readonly<{ address: string; wallet: Wallet | null; wallets: readonly Wallet[] }>;

/** The window comes only when a replay is asked for. */
const ReplayDialog = dynamic(() => import('./ReplayDialog'), { ssr: false });

/** A window that cannot come (a tab open across a new deployment: its chunk is gone) closes and stays that small. */
class Guard extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onFail();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * «Replay» on the fill that closed a trade, on one's own account only: one tap opens the window that makes the
 * trade's replay link — signed by the account's wallet, read from Hyperliquid by RXN's server, the wallet hidden unless
 * the person shows it.
 */
export function ReplayButton({ owner, target }: { owner: ReplayOwner; target: ReplayTarget }) {
  const t = useT('replay');
  const [doc, setDoc] = useState<Document | null>(null);
  const label = t('share.buttonLabel', { symbol: symbolOf(target.coin), side: target.side });
  return (
    <>
      <button type="button" className={r.button} aria-haspopup="dialog" aria-label={label} title={label} onClick={(event) => setDoc(event.currentTarget.ownerDocument)} data-testid="replay-button">
        <span className={r.glyph} aria-hidden="true" />
        <span>{t('share.button')}</span>
      </button>
      {doc &&
        createPortal(
          <Guard onFail={() => setDoc(null)}>
            <ReplayDialog owner={owner} target={target} onClose={() => setDoc(null)} />
          </Guard>,
          doc.body,
        )}
    </>
  );
}
