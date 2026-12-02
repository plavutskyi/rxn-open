'use client';

import { encode } from 'uqr';
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useT } from '@/i18n/client';
import { useAsks, type Asked, type CodeFor } from '@/lib/wallet/privy/consent';
import type { Shown } from '@/lib/wallet/privy/gate';
import { codeOf, codeTyped } from '@/lib/wallet/privy/shape';
import { CROSS } from '../ConnectWindow';
import c from '../connect.module.css';
import s from '../trading.module.css';
import k from './privy.module.css';

/** A press that is the person's own: the browser's event, never one a script made. */
const own = (event: MouseEvent): boolean => event.nativeEvent.isTrusted;

/** The authenticator's key as a code to scan: dark on light, as a camera reads it. */
function Code({ uri, label }: { uri: string; label: string }) {
  const path = useMemo(() => {
    const { size, data } = encode(uri, { ecc: 'M', border: 0 });
    let d = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y]![x]) d += `M${x} ${y}h1v1h-1z`;
    return { size, d };
  }, [uri]);
  return (
    <svg className={k.scan} viewBox={`-2 -2 ${path.size + 4} ${path.size + 4}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={path.size + 4} height={path.size + 4} fill="#fff" />
      <path d={path.d} fill="#080d13" />
    </svg>
  );
}

/** What would be signed, a line each: what it is, how much, to whom. */
function Signed({ shown }: { shown: Shown }) {
  const t = useT('privy');
  return (
    <>
      <p className={k.what}>{t(`sign.kinds.${shown.kind}`)}</p>
      <dl className={k.facts}>
        {shown.amount && (
          <div>
            <dt>{t('sign.amount')}</dt>
            <dd translate="no">{shown.amount === 'unlimited' ? t('sign.unlimited') : shown.amount}</dd>
          </div>
        )}
        {shown.to && (
          <div>
            <dt>{t('sign.to')}</dt>
            <dd className={k.address} translate="no">
              {shown.to}
            </dd>
          </div>
        )}
      </dl>
      {shown.detail && (shown.kind === 'text' ? <pre className={k.said}>{shown.detail}</pre> : <p className={k.who}>{shown.detail}</p>)}
      <p className={k.warn}>{t('sign.warn')}</p>
    </>
  );
}

/** What a code of the second step is for, above its field: the signature as RXN's window shows it, or the key. */
function Purpose({ purpose }: { purpose: CodeFor }) {
  const t = useT('privy');
  if (!purpose) return null;
  if (purpose.kind === 'key') return <p className={k.what}>{t('second.forKey')}</p>;
  const { shown } = purpose;
  return (
    <div data-testid="code-for">
      <p className={k.who}>{t('second.codeFor')}</p>
      <p className={k.what}>{t(`sign.kinds.${shown.kind}`)}</p>
      {(shown.amount || shown.to) && (
        <dl className={k.facts}>
          {shown.amount && (
            <div>
              <dt>{t('sign.amount')}</dt>
              <dd translate="no">{shown.amount === 'unlimited' ? t('sign.unlimited') : shown.amount}</dd>
            </div>
          )}
          {shown.to && (
            <div>
              <dt>{t('sign.to')}</dt>
              <dd className={k.address} translate="no">
                {shown.to}
              </dd>
            </div>
          )}
        </dl>
      )}
      {shown.detail && shown.kind !== 'text' && <p className={k.who}>{shown.detail}</p>}
    </div>
  );
}

/** Six digits typed, and the one button that sends them. */
function CodeField({ label, wrong, go, onCode }: { label: string; wrong: string | null; go: string; onCode(code: string): void }) {
  const [code, setCode] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form
      className={k.rows}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const digits = codeOf(code);
        if (digits) onCode(digits);
      }}
    >
      <input ref={field} className={`${k.input} ${k.code}`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} placeholder="000000" aria-label={label} value={code} onChange={(e) => setCode(codeTyped(e.target.value))} />
      {wrong && (
        <p className={c.problem} role="alert">
          <span>{wrong}</span>
        </p>
      )}
      <button type="submit" className={s.act} disabled={!codeOf(code)}>
        {go}
      </button>
    </form>
  );
}

/**
 * RXN's own window for the email wallet, mounted once a page (`PrivyRoot.tsx`): the wallet has no window of its
 * own, so whatever is not signed silently (`lib/wallet/privy/gate.ts`) is shown here first — what it is, how much, to
 * whom — and signed only when the person presses Confirm themselves. The same window asks the codes: the second step's
 * before money moves out or the key is shown, the inbox's before the key, and the authenticator's key when the wallet is
 * protected. Money out of a wallet not protected yet is refused here, with «Protect my wallet» as a step of its own.
 * Closing it — the cross, Escape, a phone's Back — is «no».
 */
export default function Asks() {
  const t = useT('privy');
  const asked = useAsks((st) => st.asked);
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (asked && !dialog.open) dialog.showModal();
    if (!asked && dialog.open) dialog.close();
  }, [asked]);

  const no = (now: Asked | null) => {
    if (!now) return;
    if (now.kind === 'sign' || now.kind === 'protectFirst') now.answer(false);
    else if (now.kind === 'unavailable') now.answer();
    else now.answer(null);
  };
  const title = !asked ? '' : asked.kind === 'sign' ? t('sign.title') : asked.kind === 'setup' || asked.kind === 'unavailable' ? t('protect.title') : asked.kind === 'protectFirst' ? t('protect.firstTitle') : asked.of === 'email' ? t('second.emailTitle') : t('second.codeTitle');

  return (
    <dialog
      ref={box}
      className={c.window}
      data-window="asks"
      aria-labelledby={titleId}
      // Escape, or a phone's Back: the person's «no» to what is asked now. The window's own closing says nothing — it
      // closes after every answer, and by then the next question may already stand.
      onCancel={(event) => {
        event.preventDefault();
        no(useAsks.getState().asked);
      }}
    >
      {asked && (
        <div className={c.body}>
          <span className={c.handle} aria-hidden="true" />
          <div className={c.head}>
            <h2 id={titleId} className={c.title}>
              {title}
            </h2>
            <button type="button" className={c.close} aria-label={t('sign.cancel')} onClick={() => no(asked)}>
              {CROSS}
            </button>
          </div>
          {asked.kind === 'sign' && (
            <>
              <Signed shown={asked.shown} />
              <button type="button" className={s.act} data-testid="ask-confirm" onClick={(e) => own(e) && asked.answer(true)}>
                {t('sign.confirm')}
              </button>
              <button type="button" className={k.quiet} onClick={() => asked.answer(false)}>
                {t('sign.cancel')}
              </button>
            </>
          )}
          {asked.kind === 'code' && (
            <>
              {asked.of === 'second' && <Purpose purpose={asked.purpose} />}
              <p className={k.lead}>{asked.of === 'email' ? t('email.codeSent', { email: asked.email ?? '' }) : t('second.codeLead')}</p>
              <CodeField key={`${asked.of}-${asked.wrong}`} label={t('email.codeLabel')} wrong={asked.wrong ? t(asked.of === 'email' ? 'errors.badCode' : 'second.wrong') : null} go={t('email.go')} onCode={asked.answer} />
            </>
          )}
          {asked.kind === 'setup' && (
            <>
              <p className={k.lead}>{t('second.setupLead')}</p>
              <Code uri={asked.uri} label={t('second.setupScan')} />
              <details className={k.more}>
                <summary>{t('second.setupKey')}</summary>
                <p className={k.key} translate="no">
                  {asked.secret}
                </p>
              </details>
              <CodeField key={String(asked.wrong)} label={t('email.codeLabel')} wrong={asked.wrong ? t('second.wrong') : null} go={t('email.go')} onCode={asked.answer} />
            </>
          )}
          {asked.kind === 'protectFirst' && (
            <>
              <p className={k.lead}>{t('protect.firstLead')}</p>
              <button type="button" className={s.act} data-testid="protect-first" onClick={(e) => own(e) && asked.answer(true)}>
                {t('protect.go')}
              </button>
              <button type="button" className={k.quiet} onClick={() => asked.answer(false)}>
                {t('protect.later')}
              </button>
            </>
          )}
          {asked.kind === 'unavailable' && (
            <>
              <p className={k.lead}>{t('second.unavailable')}</p>
              <button type="button" className={s.act} onClick={() => asked.answer()}>
                {t('account.close')}
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
