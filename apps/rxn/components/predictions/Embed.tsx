'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { codeOf } from '@/lib/partners/code';
import { eventIframe } from '@/lib/predict-embed/link';
import b from './browse.module.css';

/** Whether this deployment serves the event widget (`/api/predictions/embed`): asked once a page, never again. */
let asked: Promise<boolean> | null = null;
function widgetOn(): Promise<boolean> {
  asked ??= fetch('/api/predictions/embed', { cache: 'force-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<{ on?: unknown }>) : { on: false }))
    .then((body) => body.on === true)
    .catch(() => false);
  return asked;
}

/**
 * «Embed» on an event's page: a quiet icon beside the star — only where the deployment serves the widget
 * (`RXN_PREDICT_EMBED`). It opens one line to paste into a site or a blog: a sandboxed frame with the event's chance, a
 * small chart and «Trade on RXN», in the page's language; a partner's code, if the person has one, rides in it.
 */
export function EmbedAction({ id, title }: { id: string; title: string }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const locale = useLocale();
  const t = useT('predictBrowse');
  const p = useT('predictions');
  useEffect(() => {
    let gone = false;
    void widgetOn().then((yes) => !gone && setOn(yes));
    return () => {
      gone = true;
    };
  }, []);
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  const line = useMemo(() => (typeof window === 'undefined' ? '' : eventIframe(window.location.origin, { id, code: codeOf(code.trim()), locale }, title)), [id, code, locale, title]);
  useEffect(() => setCopied(false), [line]);
  if (!on) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
    } catch {
      /* No clipboard here (an old browser, a frame): the line stands selected for the person to copy. */
      field.current?.select();
    }
    setCopied(true);
  };
  return (
    <>
      <button type="button" className={b.embedButton} data-embed-action="" aria-label={t('embed.title')} title={t('embed.action')} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
        </svg>
      </button>
      {/* Only its own close: a dialog's close event reaches every dialog around it. */}
      <dialog ref={box} className={b.embedDialog} aria-label={t('embed.title')} onClose={(e) => e.target === e.currentTarget && setOpen(false)} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
        {open && (
          <div className={b.embedInner}>
            <div className={b.embedTop}>
              <b>{t('embed.title')}</b>
              <button type="button" className={b.embedClose} aria-label={p('tab.close')} onClick={() => setOpen(false)}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            </div>
            <p className={b.embedLine}>{t('embed.line')}</p>
            <textarea ref={field} className={b.embedCode} data-embed-line="" readOnly value={line} aria-label={t('embed.title')} onFocus={(e) => e.currentTarget.select()} />
            <label className={b.embedField}>
              {`${t('embed.code')} · ${t('embed.optional')}`}
              <input type="text" inputMode="text" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={32} value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <button type="button" className={b.embedCopy} onClick={() => void copy()}>
              {copied ? t('embed.copied') : t('embed.copy')}
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
