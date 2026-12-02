'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import { exportKey, SIGN_IN_AGAIN } from '@/lib/wallet/privy/export';
import { protect } from '@/lib/wallet/privy/second';
import { googleAgain, privySession, usePrivy } from '@/lib/wallet/privy/session';
import { isPrivyWallet, maskedEmail } from '@/lib/wallet/privy/shape';
import { useWallet } from '@/lib/wallet/store';
import { CROSS } from '../ConnectWindow';
import c from '../connect.module.css';
import s from '../trading.module.css';
import k from './privy.module.css';

const KEY_GLYPH = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="5.5" cy="10.5" r="3" />
    <path d="M7.7 8.3L13.5 2.5M11.5 4.5l1.5 1.5M10 6l1.2 1.2" />
  </svg>
);

const SHIELD = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 1.75l5 2v4c0 3-2.1 5.4-5 6.5-2.9-1.1-5-3.5-5-6.5v-4l5-2z" />
    <path d="M5.75 8.1l1.6 1.6 2.9-3.1" />
  </svg>
);

/** How long the key stays on screen before the window hides it by itself. */
const SHOWN_MS = 60_000;
/** How long a copied key stays in the clipboard before the page clears it. */
const CLIPBOARD_MS = 30_000;

/** Whether the key's window is open: the row that opens it may be gone from the page before the window is done. */
const useKeyWindow = create<{ open: boolean }>(() => ({ open: false }));

/** The key's window opened: from the row, or when Google's sign-in made for it comes back (`PrivyRoot.tsx`). */
export const openKeyWindow = (): void => useKeyWindow.setState({ open: true });

/**
 * The clipboard cleared of a copied key: at once when the page has the focus — a browser lets only a page in focus write
 * to it — or else the moment the person comes back to the page.
 */
function wipeClipboard(): void {
  const wipe = () => void navigator.clipboard?.writeText('').catch(() => undefined);
  if (document.hasFocus()) void navigator.clipboard?.writeText('').catch(() => window.addEventListener('focus', wipe, { once: true }));
  else window.addEventListener('focus', wipe, { once: true });
}

/**
 * «Export key» in the account: only for an account opened with an email. The row opens the key's window
 * (`KeyWindow`), which lives with the page rather than with the row — the account's panel may close under it. A wallet
 * not protected yet has no key to show: its row is «Protect your wallet», the second step set up on the press.
 */
export default function KeyRow({ className, onOpen }: { className: string; onOpen?: () => void }) {
  const t = useT('privy');
  const ours = useWallet((st) => isPrivyWallet(st.wallet?.info.id) && st.status === 'connected');
  const second = usePrivy((st) => st.second);
  if (!ours) return null;
  if (second === false) {
    return (
      <button type="button" className={className} data-testid="protect-row" onClick={(e) => e.nativeEvent.isTrusted && void protect()}>
        {SHIELD}
        {t('protect.title')}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        useKeyWindow.setState({ open: true });
        onOpen?.();
      }}
    >
      {KEY_GLYPH}
      {t('account.exportKey')}
    </button>
  );
}

/**
 * The key's window, mounted once a page (`PrivyRoot.tsx`). It says whose the wallet is and the rules — whoever sees the
 * key can take the money; never on a computer that is not yours — and on the press the person proves it is them, now: a
 * fresh code from the inbox — or, for an account opened with Google, a sign-in with Google made a few minutes ago, which
 * the window sends them through when it is older — then the second step's (`lib/wallet/privy/export.ts`). Only then is
 * the key asked of Privy, sealed to this page alone.
 *
 * The key is on screen for a minute at most and in this window's memory no longer than that; closing the window, or the
 * page going to the background, takes it away at once. Copied, it is cleared from the clipboard half a minute later — or,
 * when the person is on another tab by then, the moment they come back.
 */
export function KeyWindow() {
  const t = useT('privy');
  const ours = useWallet((st) => isPrivyWallet(st.wallet?.info.id) && st.status === 'connected');
  const open = useKeyWindow((st) => st.open) && ours;
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  /* An account opened with Google whose sign-in is not fresh: it signs in with Google again before the key is asked. */
  const [again, setAgain] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const clear = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  /* The key leaves the screen by itself: after a minute, or the moment the page is no longer in front of the person. */
  useEffect(() => {
    if (!key) return;
    const gone = () => {
      setKey(null);
      setCopied(false);
    };
    const timer = setTimeout(gone, SHOWN_MS);
    const hidden = () => document.visibilityState === 'hidden' && gone();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', gone);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', gone);
    };
  }, [key]);

  /* The account left: its key's window goes with it, and whatever it showed. */
  useEffect(() => {
    if (ours) return;
    useKeyWindow.setState({ open: false });
    setKey(null);
  }, [ours]);

  if (!ours) return null;
  const email = privySession()?.email ?? null;
  const hide = () => {
    useKeyWindow.setState({ open: false });
    setKey(null);
    setFailed(false);
    setCopied(false);
    setAgain(false);
  };
  const show = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setKey(await exportKey());
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === SIGN_IN_AGAIN) setAgain(true);
      // The person's own «no» in a window on the way is no failure to say.
      else setFailed(code !== 4001);
    } finally {
      setBusy(false);
    }
  };
  const google = async () => {
    setBusy(true);
    try {
      location.assign(await googleAgain());
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };
  const copy = (value: string) =>
    void navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(true);
        if (clear.current) clearTimeout(clear.current);
        // Cleared whatever becomes of this window: a key left in the clipboard is a key any page pasted into can read.
        clear.current = setTimeout(wipeClipboard, CLIPBOARD_MS);
      })
      .catch(() => undefined);

  return (
    <>
      <dialog ref={box} className={c.window} aria-labelledby={titleId} onClose={hide}>
        {open && (
          <div className={c.body}>
            <span className={c.handle} aria-hidden="true" />
            <div className={c.head}>
              <h2 id={titleId} className={c.title}>
                {t('account.exportTitle')}
              </h2>
              <button type="button" className={c.close} aria-label={t('account.close')} onClick={hide}>
                {CROSS}
              </button>
            </div>
            <p className={k.warn}>
              {t('account.exportWarn')} {t('account.exportShared')}
            </p>
            {key ? (
              <>
                <p className={k.key} translate="no">
                  {key}
                </p>
                <button type="button" className={s.act} onClick={() => copy(key)}>
                  {copied ? t('account.exportCopied') : t('account.exportCopy')}
                </button>
                <p className={k.who}>{t('account.exportGone')}</p>
              </>
            ) : again ? (
              <>
                <p className={k.lead}>{t('account.exportAgain')}</p>
                <button type="button" className={s.act} disabled={busy} onClick={(e) => e.nativeEvent.isTrusted && void google()}>
                  {t('account.exportAgainGo')}
                </button>
              </>
            ) : (
              <>
                <p className={k.lead}>{t('account.exportLead')}</p>
                {email && <p className={k.who}>{t('account.signedIn', { email: maskedEmail(email) })}</p>}
                <button type="button" className={s.act} disabled={busy} onClick={(e) => e.nativeEvent.isTrusted && void show()}>
                  {busy ? t('account.exportAsking') : t('account.exportShow')}
                </button>
                {failed && (
                  <p className={s.bad} role="alert">
                    {t('account.exportFailed')}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
