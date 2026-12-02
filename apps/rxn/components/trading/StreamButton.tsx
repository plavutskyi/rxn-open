'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useHref, useLocale, useT } from '@/i18n/client';
import { maskedLink } from '@/lib/stream/link';
import { changeStream, dropStream, forgetMine, makeStream, myStreamOf, streamStatus, type MyStream, type StreamError } from '@/lib/stream/mine';
import type { StreamRef } from '@/lib/stream/ref';
import { useWallet } from '@/lib/wallet/store';
import desk from '../desk/desk.module.css';
import r from '../replay/replay.module.css';
import s from '../share/share.module.css';
import own from './stream.module.css';

/** Each refusal's words in the `stream` dictionary; the rest — the server off, a body it did not take, silence — one line. */
const SAY: Readonly<Partial<Record<StreamError, 'window.busy' | 'window.unsigned' | 'window.signature' | 'window.stale' | 'window.declined' | 'window.silent'>>> = {
  busy: 'window.busy',
  unsigned: 'window.unsigned',
  signature: 'window.signature',
  stale: 'window.stale',
  declined: 'window.declined',
  silent: 'window.silent',
};

const GLYPH = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" />
    <path d="M5.2 5.2a4 4 0 0 0 0 5.6M10.8 5.2a4 4 0 0 1 0 5.6M3 3a7 7 0 0 0 0 10M13 3a7 7 0 0 1 0 10" />
  </svg>
);

/**
 * «Stream» beside the market: the connected account's overlay for OBS. One switch — the sizes, the dollars and
 * the wallet hidden, on to begin with — and «Sign and create link»: the account's wallet signs that the account is the
 * person's (words only, `lib/stream/sign.ts`), RXN's server answers the link and its key, which this browser keeps. Then
 * the link, «Copy link», «Open», how to add it to OBS, and «Turn off link». The switch changes the link in place: the
 * overlay follows within seconds. The terminal is often on the stream itself, so the link — the overlay's only key — is
 * written masked (`maskedLink`) and shown only while its field has the focus, and «Open» is a button: no address in a
 * hover's status line either. Trading code only because the terminal's wallet lives there; it reads and places nothing
 * on Hyperliquid. Drawn only where the build has the overlay (`RXN_STREAM`) and a wallet is connected.
 */
export default function StreamButton() {
  const t = useT('stream');
  const address = useWallet((st) => st.address);
  const [doc, setDoc] = useState<Document | null>(null);
  if (!address) return null;
  return (
    <>
      <button type="button" className={desk.iconButton} aria-haspopup="dialog" aria-label={t('window.buttonLabel')} title={t('window.button')} onClick={(event) => setDoc(event.currentTarget.ownerDocument)} data-testid="stream-button">
        {GLYPH}
      </button>
      {doc && createPortal(<StreamWindow address={address.toLowerCase()} onClose={() => setDoc(null)} />, doc.body)}
    </>
  );
}

function StreamWindow({ address, onClose }: { address: string; onClose: () => void }) {
  const t = useT('stream');
  const locale = useLocale();
  const href = useHref();
  const wallet = useWallet((st) => st.wallet);
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [mine, setMine] = useState<MyStream | null>(() => myStreamOf(address));
  const [hidden, setHidden] = useState(true);
  const [ref, setRef] = useState<StreamRef | null>(null);
  const [step, setStep] = useState<'idle' | 'signing' | 'changing'>('idle');
  const [error, setError] = useState<StreamError | 'change' | null>(null);
  const [gone, setGone] = useState(false);
  const [copied, setCopied] = useState(false);
  // The link in clear only while its field has the focus: on a stream, a glance at the window shows dots.
  const [shown, setShown] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (shown) field.current?.select();
  }, [shown]);

  // The link this browser keeps, as the server holds it now: its switch and partner link — or gone, made again elsewhere.
  useEffect(() => {
    if (!mine) return;
    let live = true;
    void streamStatus(mine.id).then((status) => {
      if (!live || status === null) return;
      if (status === 'gone') {
        forgetMine(address);
        setMine(null);
        return;
      }
      setHidden(status.hidden);
      setRef(status.ref);
    });
    return () => {
      live = false;
    };
  }, [mine, address]);

  const busy = step !== 'idle';

  const toggle = async () => {
    if (busy) return;
    const next = !hidden;
    setError(null);
    if (!mine) return setHidden(next);
    setStep('changing');
    const status = await changeStream(mine, { hidden: next, locale });
    setStep('idle');
    if (status === 'gone') {
      forgetMine(address);
      setMine(null);
      setGone(true);
      return;
    }
    if (!status) return setError('change');
    setHidden(status.hidden);
    setRef(status.ref);
  };

  const make = async () => {
    if (busy || !wallet) return;
    setError(null);
    setGone(false);
    setStep('signing');
    const got = await makeStream(wallet.provider, { address, hidden, locale });
    setStep('idle');
    if (!got.ok) return setError(got.error);
    setMine(got.mine);
  };

  const off = async () => {
    if (busy || !mine || !confirm(t('window.offAsk'))) return;
    setStep('changing');
    const done = await dropStream(mine);
    setStep('idle');
    if (!done) return setError('down');
    setMine(null);
    setRef(null);
    setGone(true);
  };

  const copy = async () => {
    if (!mine) return;
    try {
      await navigator.clipboard.writeText(mine.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      /* no clipboard here: the link stands written above, to select by hand */
    }
  };

  const errorWord = error === 'change' ? t('window.changeFailed') : error ? t(SAY[error] ?? 'window.failed') : '';

  return (
    <dialog ref={box} className={s.dialog} aria-labelledby={titleId} onClose={onClose} data-testid="stream-window">
      <div className={s.body}>
        <div className={s.head}>
          <h2 id={titleId} className={s.title}>
            {t('window.title')}
          </h2>
          <button type="button" className={s.x} aria-label={t('window.close')} onClick={() => box.current?.close()}>
            ×
          </button>
        </div>
        <p className={r.lead}>{t('window.lead')}</p>
        <button type="button" role="switch" aria-checked={hidden} className={r.switch} disabled={busy} onClick={() => void toggle()} aria-describedby={`${titleId}-hide`} data-testid="stream-hide">
          <span className={r.knob} aria-hidden="true" />
          <span className={r.switchWord}>{t('window.hide')}</span>
          <span id={`${titleId}-hide`} className={r.switchHint}>
            {t('window.hideHint')}
          </span>
        </button>
        {/* With the switch off the frame itself names the short wallet: the line that no one gets it would not be true. */}
        {hidden && (
          <p className={r.signs} data-testid="stream-server">
            {t('window.server')}
          </p>
        )}
        {mine ? (
          <>
            <p className={r.ready} role="status">
              {t('window.ready')}
            </p>
            <input
              ref={field}
              className={own.link}
              readOnly
              value={shown ? mine.link : maskedLink(mine.link)}
              aria-label={t('window.ready')}
              aria-describedby={`${titleId}-masked`}
              onFocus={() => setShown(true)}
              onBlur={() => setShown(false)}
              data-shown={shown || undefined}
              data-testid="stream-link"
            />
            <p id={`${titleId}-masked`} className={own.note}>
              {t('window.masked')}
            </p>
            <div className={own.actions}>
              <button type="button" className={s.post} onClick={() => void copy()}>
                {copied ? t('window.copied') : t('window.copy')}
              </button>
              <button type="button" className={s.quiet} onClick={() => window.open(mine.link, '_blank', 'noopener,noreferrer')} data-testid="stream-open">
                {t('window.open')}
              </button>
            </div>
            <p className={own.obs}>{t('window.obs')}</p>
            {ref && <p className={own.note}>{t('window.partner', { code: ref.code })}</p>}
            <p className={own.note}>{t('window.keep')}</p>
            <div className={own.foot}>
              <a className={own.how} href={href('/docs/portfolio#stream')} target="_blank" rel="noopener noreferrer">
                {t('window.how')}
              </a>
              <button type="button" className={s.quiet} disabled={busy} onClick={() => void off()} data-testid="stream-off">
                {t('window.off')}
              </button>
            </div>
          </>
        ) : (
          <>
            {gone && (
              <p className={own.note} role="status">
                {t('window.gone')}
              </p>
            )}
            <button type="button" className={s.post} aria-disabled={busy || !wallet} onClick={() => void make()} data-testid="stream-make">
              {step === 'signing' ? t('window.signing') : t('window.make')}
            </button>
            <p className={r.signs}>{t('window.signs')}</p>
            <p className={r.signs}>{t('window.one')}</p>
          </>
        )}
        {errorWord && (
          <p className={own.error} role="alert">
            {errorWord}
          </p>
        )}
      </div>
    </dialog>
  );
}
