'use client';

import { useState } from 'react';
import { askConnect } from '@/lib/connect';
import { claimCup, type CupError } from '@/lib/cup/client';
import type { ClaimView } from '@/lib/cup/page';
import { useAccount } from '../account/useAccount';
import { CupSignerDoor } from '../trading/door';
import s from '../account/page.module.css';
import k from '../competitions/community.module.css';
import c from './cup.module.css';
import { useTerminalSigner } from './signer';

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * A winner's claim on rxn.gg/cup, once the table is final: the connected wallet, if it holds a prize, signs the
 * claim's words — no transaction — and the payout goes by hand, in USDC on Hyperliquid, to that same address. The server
 * checks the prize again; the page only knows the winners by their shortened address.
 */
export function CupClaim({ view }: { view: ClaimView }) {
  const account = useAccount();
  const terminal = useTerminalSigner();
  const address = account.whose?.address.toLowerCase() ?? null;
  const signer = account.whose?.how === 'wallet' && account.whose.wallet ? account.whose.wallet.provider : terminal.provider && address && terminal.address === address ? terminal.provider : null;
  const sum = address ? view.winners[`${address.slice(0, 6)}…${address.slice(-4)}`] : undefined;
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<CupError | null>(null);

  const claim = async () => {
    if (!signer || !address) return;
    setBusy(true);
    setError(null);
    const sent = await claimCup(signer, address);
    setBusy(false);
    if (sent.ok) setDone(true);
    else setError(sent.error);
  };

  if (!account.ready) return null;
  return (
    <section className={`${s.card} ${c.joinCard} ${c.section}`} aria-label={view.title}>
      {CupSignerDoor && <CupSignerDoor />}
      <div className={k.center}>
        <h2 className={k.h2}>{view.title}</h2>
        {done ? (
          <p className={s.sub}>{view.done}</p>
        ) : !address || !signer ? (
          <>
            <p className={s.sub}>{view.connect}</p>
            <button type="button" className={s.go} onClick={() => (TRADES ? askConnect() : account.wallets[0] && void account.connect(account.wallets[0]))}>
              {view.connect}
            </button>
          </>
        ) : sum ? (
          <>
            <p className={s.sub}>{view.line.replace('{sum}', sum)}</p>
            <button type="button" className={`${s.go} ${k.join}`} disabled={busy} onClick={() => void claim()}>
              {busy ? view.check : view.go}
            </button>
          </>
        ) : (
          <p className={s.sub}>{view.errors.noPrize}</p>
        )}
        <p className={k.fine}>{view.window}</p>
        {error && (
          <p className={s.wrong} role="alert">
            {view.errors[error] ?? view.errors.noAnswer}
          </p>
        )}
      </div>
    </section>
  );
}
