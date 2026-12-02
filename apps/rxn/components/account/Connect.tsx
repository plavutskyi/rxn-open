'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useHref } from '@/i18n/client';
import { TERMINAL } from '@/lib/places';
import { ConnectWallet } from '../ConnectWallet';
import type { AccountState } from './useAccount';
import s from './page.module.css';

export type ConnectWords = Readonly<{
  title: string;
  line: string;
  with: (name: string) => string;
  terminal: string;
  or: string;
  lookUp: string;
  notAddress: string;
  fine: string;
}>;

/**
 * The one calm connect state of the account pages: a title, a line, a button per wallet this browser has — or,
 * with none (a phone's own browser), the terminal, where a wallet pairs by QR — and, where the page can show anyone's
 * public account, a field to look one up. A wallet's address is all it asks for.
 */
export function Connect({ account, words, lookup = true, noWallet, onConnect, aside, children }: { account: AccountState; words: ConnectWords; lookup?: boolean; noWallet?: ReactNode; onConnect?: () => void; aside?: ReactNode; children?: ReactNode }) {
  const href = useHref();
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const ok = account.lookUp(typed);
    setWrong(!ok);
  };
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 16, textAlign: 'center' }}>
      {children}
      <h2 className={s.h1} style={{ fontSize: 'clamp(18px, 2.4vw, 22px)', textWrap: 'balance' }}>
        {words.title}
      </h2>
      <p className={s.sub} style={{ margin: 0, maxWidth: 440 }}>
        {words.line}
      </p>
      <div className={s.connectRow} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
        {onConnect ? (
          // The bar's own Connect, opened in place: the same wallet window, the same button as the top bar's.
          <ConnectWallet onClick={onConnect} />
        ) : account.wallets.length > 0 ? (
          account.wallets.map((w, i) => (
            <button key={w.info.id} type="button" className={i === 0 ? s.go : s.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
              {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
              {words.with(w.info.name)}
            </button>
          ))
        ) : (
          (noWallet ?? (
            <a className={s.go} href={href(TERMINAL)} data-ref>
              {words.terminal}
            </a>
          ))
        )}
        {/* A quieter action beside the connect one, a page's own (Portfolio's «View example»). */}
        {aside}
      </div>
      {account.error && <p className={s.wrong}>{account.error}</p>}
      {lookup && (
        <>
          <p className={s.small} style={{ margin: '6px 0 0' }}>
            {words.or}
          </p>
          <form className={s.find} onSubmit={submit}>
            <input
              className={s.input}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setWrong(false);
              }}
              placeholder="0x…"
              aria-label={words.or}
              aria-invalid={wrong}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
            />
            <button type="submit" className={s.ghost}>
              {words.lookUp}
            </button>
          </form>
          {wrong && <p className={s.wrong}>{words.notAddress}</p>}
        </>
      )}
      <p className={s.small} style={{ margin: 0 }}>
        {words.fine}
      </p>
    </div>
  );
}

/** The address beside a page's title: whose account this is, copied in one tap, another one a tap away. */
export function WhoseChip({ address, looked, copy, copied, another, onAnother }: { address: string; looked: boolean; copy: string; copied: string; another: string; onAnother?: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <span className={s.chip}>
      <span className={`${s.dot} ${looked ? s.look : ''}`} aria-hidden="true" />
      <span title={address}>{`${address.slice(0, 6)}…${address.slice(-4)}`}</span>
      <button
        type="button"
        className={s.chipBtn}
        onClick={() => {
          void navigator.clipboard
            ?.writeText(address)
            .then(() => {
              setDone(true);
              setTimeout(() => setDone(false), 1400);
            })
            .catch(() => {});
        }}
      >
        {done ? copied : copy}
      </button>
      {onAnother && (
        <button type="button" className={s.chipBtn} onClick={onAnother}>
          {another}
        </button>
      )}
    </span>
  );
}
