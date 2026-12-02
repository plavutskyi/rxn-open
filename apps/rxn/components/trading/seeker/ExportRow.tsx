'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { accountMessage } from '../../../engine/solana-account.ts';
import { isSolanaAccount, seekerSession, useSeeker } from '@/lib/wallet/solana/store';
import { useWallet } from '@/lib/wallet/store';
import { CROSS } from '../ConnectWindow';
import c from '../connect.module.css';
import s from '../trading.module.css';
import k from './seeker.module.css';

const KEY_GLYPH = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="5.5" cy="10.5" r="3" />
    <path d="M7.7 8.3L13.5 2.5M11.5 4.5l1.5 1.5M10 6l1.2 1.2" />
  </svg>
);

/**
 * «Export key» in the account: only for an account opened with a Solana wallet. A window of its own says what
 * the key is and the one rule — only into the person's own EVM wallet — shows the text the wallet will sign, and on the
 * press asks it; the key made from that signature, checked against the account, is shown once and forgotten when the
 * window closes. With it the account opens in any EVM wallet: MetaMask, Rabby.
 */
export default function ExportRow({ className, onOpen }: { className: string; onOpen?: () => void }) {
  const t = useT('seeker');
  const ours = useWallet((st) => isSolanaAccount(st.wallet?.info.id) && st.status === 'connected');
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!ours) return null;
  const hide = () => {
    setOpen(false);
    setKey(null);
    setCopied(false);
  };
  const show = async () => {
    setBusy(true);
    try {
      setKey(await seekerSession().exportKey());
    } catch {
      /* Declined, or the account did not match: the sheet says why when there is something to say. */
    } finally {
      setBusy(false);
      useSeeker.setState({ busy: false });
    }
  };

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setOpen(true);
          onOpen?.();
        }}
      >
        {KEY_GLYPH}
        {t('export.row')}
      </button>
      <dialog ref={box} className={c.window} aria-labelledby={titleId} onClose={hide}>
        {open && (
          <div className={c.body}>
            <span className={c.handle} aria-hidden="true" />
            <div className={c.head}>
              <h2 id={titleId} className={c.title}>
                {t('export.title')}
              </h2>
              <button type="button" className={c.close} aria-label={t('steps.close')} onClick={hide}>
                {CROSS}
              </button>
            </div>
            <p className={k.warn}>
              <span>{t('export.warn')}</span>
            </p>
            {key ? (
              <div className={k.card}>
                <p className={k.key} translate="no">
                  {key}
                </p>
                <div className={k.pair}>
                  <button
                    type="button"
                    className={k.quiet}
                    onClick={() =>
                      void navigator.clipboard
                        ?.writeText(key)
                        .then(() => setCopied(true))
                        .catch(() => undefined)
                    }
                  >
                    {copied ? t('export.copied') : t('export.copy')}
                  </button>
                  <button type="button" className={`${s.act} ${k.go}`} onClick={hide}>
                    {t('export.hide')}
                  </button>
                </div>
              </div>
            ) : (
              <div className={k.card}>
                <p className={k.lead}>{t('export.move')}</p>
                <figure className={k.textBox}>
                  <figcaption>{t('sign.textLabel')}</figcaption>
                  <pre className={k.text} translate="no" lang="en">
                    {accountMessage()}
                  </pre>
                </figure>
                <button type="button" className={`${s.act} ${k.go}`} disabled={busy} onClick={() => void show()}>
                  {busy ? t('steps.inWallet') : t('export.show')}
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
