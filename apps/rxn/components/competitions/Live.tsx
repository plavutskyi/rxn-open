'use client';

import { useEffect, useState } from 'react';
import { useHref } from '@/i18n/client';
import { signCompetition, type JoinError } from '@/lib/competitions/client';
import type { JoinWords } from '@/lib/competitions/page';
import { shortOf, type PageView, type RowView } from '@/lib/competitions/view';
import { TERMINAL } from '@/lib/places';
import { Connect } from '../account/Connect';
import { useAccount } from '../account/useAccount';
import s from '../account/page.module.css';
import c from './community.module.css';

/**
 * The part of rxn.gg/c/<code> the browser adds: the wallet. «Join» has the server write the words, the wallet
 * sign them and the page send them back — no transaction, no money — and then loads the page again; a wallet already on
 * it finds its row marked and may leave. Every figure is the server's (`lib/competitions/view.ts`).
 */

type Busy = 'join' | 'leave' | null;

/** A wallet to add, or the wallet app's own browser on a phone: a signature needs the wallet itself. */
function NoWallet({ code, words }: { code: string; words: JoinWords }) {
  const [phone, setPhone] = useState<boolean | null>(null);
  useEffect(() => setPhone(window.matchMedia('(pointer: coarse)').matches), []);
  const here = `rxn.gg/c/${code}`;
  if (phone === null) return null;
  return (
    <div className={c.apps}>
      {phone ? (
        <>
          <a className={s.go} href={`https://metamask.app.link/dapp/${here}`}>
            MetaMask
          </a>
          <a className={s.ghost} href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://${here}`)}`}>
            Coinbase Wallet
          </a>
        </>
      ) : (
        <>
          <a className={s.go} href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
            MetaMask ↗
          </a>
          <a className={s.ghost} href="https://rabby.io/" target="_blank" rel="noopener noreferrer">
            Rabby ↗
          </a>
        </>
      )}
      <p className={c.fine}>{words.noWallet}</p>
    </div>
  );
}

/** The figures, in the table's order; on a phone only the rule's own stands beside the trader. */
const COLUMNS = ['return', 'pnl', 'volume', 'drawdown'] as const;

function Row({ row, you, label, rank }: { row: RowView; you: boolean; label: string; rank: PageView['rank'] }) {
  const tone = row.up === true ? s.up : row.up === false ? s.down : '';
  return (
    <tr className={you ? c.you : undefined} data-unranked={row.why ? '' : undefined}>
      <td className={c.rankCell}>{row.rank}</td>
      <td className={c.left}>
        <span className={c.trader}>{row.trader}</span>
        {you && <span className={c.youTag}>{label}</span>}
        {row.why && <span className={c.why}>{row.why}</span>}
      </td>
      {COLUMNS.map((k) => (
        <td key={k} className={`${k === rank ? c.lead : c.wide} ${k === 'return' || k === 'pnl' ? tone : ''}`}>
          {row[k]}
        </td>
      ))}
    </tr>
  );
}

export function Live({ view, words }: { view: PageView; words: JoinWords }) {
  const href = useHref();
  const account = useAccount();
  const whose = account.whose;
  const who = whose?.how === 'wallet' && whose.wallet ? { address: whose.address, wallet: whose.wallet } : null;
  // Whose row: the connected wallet's, or the account the terminal remembers — shown, never signed for.
  const mine = whose ? shortOf(whose.address.toLowerCase()) : null;
  const listed = mine !== null && view.rows.some((r) => r.trader === mine);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<JoinError | null>(null);

  useEffect(() => setError(null), [who?.address]);

  const act = async (kind: 'join' | 'leave') => {
    if (!who) return;
    setBusy(kind);
    setError(null);
    const sent = await signCompetition(who.wallet.provider, kind, view.code, who.address);
    setBusy(null);
    if (!sent.ok) return setError(sent.error);
    // Every way between pages here is a page load (tests/csp.test.mjs): the table is read again with its own nonce.
    location.reload();
  };

  const signed = who !== null && listed;
  let card;
  if (!view.joinable && !signed) {
    card = (
      <div className={c.center}>
        <h2 className={c.h2}>{view.block === 'lastDay' ? words.lastDay : view.phase === 'ended' ? words.over : words.closedLine}</h2>
      </div>
    );
  } else if (!account.ready) {
    card = <div className={s.wait} style={{ height: 120, margin: 0 }} />;
  } else if (!who) {
    card = (
      <Connect
        account={account}
        lookup={false}
        noWallet={<NoWallet code={view.code} words={words} />}
        words={{ title: words.joinTitle, line: words.joinLine, with: (name) => words.connectWith.replace('{name}', name), terminal: words.openTerminal, or: '', lookUp: '', notAddress: '', fine: words.fine }}
      />
    );
  } else if (signed) {
    card = (
      <div className={c.center}>
        <h2 className={c.h2}>{words.joined}</h2>
        <p className={s.sub}>{view.phase === 'ended' ? words.over : words.joinedLine}</p>
        <div className={c.actions}>
          {view.phase !== 'ended' && (
            <a className={s.go} href={href(TERMINAL)} data-ref>
              {words.trade}
            </a>
          )}
          <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void act('leave')}>
            {busy === 'leave' ? words.checkWallet : words.leave}
          </button>
        </div>
        {view.phase !== 'soon' && <p className={c.fine}>{words.leaveLine}</p>}
      </div>
    );
  } else {
    card = (
      <div className={c.center}>
        <h2 className={c.h2}>{words.joinTitle}</h2>
        <p className={s.sub}>{view.host ? words.joinPartner : words.joinLine}</p>
        <button type="button" className={`${s.go} ${c.join}`} disabled={busy !== null} onClick={() => void act('join')}>
          {busy === 'join' ? words.checkWallet : words.join}
        </button>
        <p className={c.fine}>
          {words.fine} {view.host ? words.joinLine : ''}
        </p>
      </div>
    );
  }

  return (
    <>
      <section className={`${s.card} ${c.joinCard}`} aria-label={words.joinTitle}>
        {card}
        {error && (
          <p className={s.wrong} role="alert" style={{ textAlign: 'center' }}>
            {words.errors[error] ?? words.errors.noAnswer}
          </p>
        )}
      </section>

      <section className={`${s.card} ${c.board}`}>
        {view.rows.length === 0 ? (
          <div className={s.empty}>
            <p className={s.emptyTitle}>{view.empty.title}</p>
            <p>{view.empty.line}</p>
          </div>
        ) : (
          <div className={s.scroll}>
            <table className={c.table}>
              <thead>
                <tr>
                  <th className={c.rankCell}>{view.head.rank}</th>
                  <th className={c.left}>{view.head.trader}</th>
                  {COLUMNS.map((k) => (
                    <th key={k} className={k === view.rank ? c.lead : c.wide} aria-sort={k === view.rank ? 'descending' : undefined}>
                      {view.head[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.rows.map((row) => (
                  <Row key={row.trader} row={row} you={row.trader === mine} label={words.you} rank={view.rank} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {view.notes.length > 0 && <p className={c.notes}>{view.notes.join(' · ')}</p>}
      </section>
    </>
  );
}
