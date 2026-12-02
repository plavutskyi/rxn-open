'use client';

import { useEffect, useState } from 'react';
import { useHref } from '@/i18n/client';
import { askConnect } from '@/lib/connect';
import { joinedOf, signJoin, type CupJoinError } from '@/lib/cup-pool/client';
import { TERMINAL } from '@/lib/places';
import { useAccount } from '../account/useAccount';
import { useTerminalSigner } from '../cup/signer';
import { CupSignerDoor } from '../trading/door';
import a from '../account/page.module.css';
import s from './cup-pool.module.css';

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/** The words of the join, the server's (`lib/cup-pool/page.ts`): every one in the page's language. */
export type JoinWords = Readonly<{
  connect: string;
  go: string;
  check: string;
  joined: string;
  trade: string;
  line: string;
  fine: string;
  other: string;
  errors: Readonly<Record<CupJoinError, string>>;
}>;

/**
 * The page's one action, by where the person stands: connect → join with one signature (the words say what the
 * table shows; on a community's page, that the partner's link is joined too) → in: trade on RXN. The table shows no
 * wallet that did not sign. Nothing here moves money.
 */
export function CupPoolJoin({ cup, lang, words, open }: { cup: string | null; lang: string; words: JoinWords; open: boolean }) {
  const href = useHref();
  const account = useAccount();
  const terminal = useTerminalSigner();
  const whose = account.whose;
  const address = whose?.address.toLowerCase() ?? null;
  const signer = whose?.how === 'wallet' && whose.wallet ? whose.wallet.provider : terminal.provider && address && terminal.address === address ? terminal.provider : null;
  const [state, setState] = useState<Readonly<{ joined: boolean; cup: string | null }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CupJoinError | null>(null);

  useEffect(() => {
    setState(null);
    setError(null);
    if (!address) return;
    let gone = false;
    void joinedOf(address).then((got) => !gone && setState(got));
    return () => {
      gone = true;
    };
  }, [address]);

  const join = async () => {
    if (!signer || !address) return;
    setBusy(true);
    setError(null);
    const sent = await signJoin(signer, address, cup, lang);
    setBusy(false);
    if (sent.ok) setState({ joined: true, cup });
    else setError(sent.error);
  };
  const connect = () => (TRADES ? askConnect() : account.wallets[0] && void account.connect(account.wallets[0]));

  let body;
  if (state?.joined && state.cup === cup)
    body = (
      <>
        <a className={a.go} href={href(TERMINAL)}>
          {words.trade}
        </a>
        <span className={s.joined}>{words.joined}</span>
      </>
    );
  else if (state?.joined) body = <span className={s.joined}>{words.other}</span>;
  else if (!open) body = null;
  else
    body = (
      <button type="button" className={a.go} disabled={busy || !account.ready} onClick={() => (signer ? void join() : connect())} aria-busy={busy}>
        {busy ? words.check : signer ? words.go : words.connect}
      </button>
    );

  return (
    <div className={s.join}>
      {CupSignerDoor && <CupSignerDoor />}
      <div className={s.actions}>{body}</div>
      {!state?.joined && open && <p className={s.joinLine}>{words.line}</p>}
      {error && (
        <p className={a.wrong} role="alert">
          {words.errors[error] ?? words.errors.noAnswer}
        </p>
      )}
      {!state?.joined && open && <p className={s.joinFine}>{words.fine}</p>}
    </div>
  );
}
