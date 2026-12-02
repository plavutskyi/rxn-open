'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { inAndroidApp } from '@/lib/app-shell';
import { connectSession } from '@/lib/wallet/privy/connect';
import { protect } from '@/lib/wallet/privy/second';
import { googleUrl, loginWithCode, sendCode, usePrivy, type PrivySession } from '@/lib/wallet/privy/session';
import { codeOf, codeTyped, emailOf, problemOf } from '@/lib/wallet/privy/shape';
import { useWallet } from '@/lib/wallet/store';
import c from '../connect.module.css';
import s from '../trading.module.css';
import k from './privy.module.css';

const MAIL = (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.25" y="3.75" width="13.5" height="10.5" rx="2" />
    <path d="M2.75 5.25L9 9.75l6.25-4.5" />
  </svg>
);

/** Google's mark in one ink: the page loads no picture from another site. */
const GOOGLE = (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <path d="M15 9.2c0 3.4-2.4 6-6 6a6.2 6.2 0 110-12.4c1.6 0 3 .6 4.1 1.5M9.2 9.2H15" />
  </svg>
);

const CHEVRON = (
  <svg className={c.chev} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3.5L10.5 8 6 12.5" />
  </svg>
);

/** How long before the code may be sent again. */
const AGAIN_AFTER_S = 30;

type Step = 'rows' | 'email' | 'code' | 'opening';

/**
 * «Continue with email» in the wallets' window, only in a build with `RXN_PRIVY` (`../parts.tsx`): the first
 * rows, above every wallet. A press asks for the email, a second for the six digits from the inbox — and the person has
 * a wallet of their own and is connected like anyone: the same four steps follow. Google signs in by its own page and
 * comes back here (`PrivyRoot.tsx`); in RXN for Android only the email is offered — Google does not sign people in
 * inside an app's own window.
 *
 * A wallet without a second step is asked, right after the sign-in, to be protected — one sentence, one button, the why
 * folded under it (`Protect`). «Not now» connects it as it is; until it is protected no money comes into it on any way of
 * the page (`lib/wallet/funds-in.ts`), none leaves it, and its key is not shown.
 *
 * While the email or the code is asked the wallets under it step aside (`privy.module.css`): one question on screen.
 * Privy's code is loaded on the first press, never before.
 */
export default function EmailRows({ onPicked }: { onPicked?: () => void }) {
  const t = useT('privy');
  const status = useWallet((st) => st.status);
  const [step, setStep] = useState<Step>('rows');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [app, setApp] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const emailId = useId();
  const codeId = useId();
  const trying = useRef(false);

  // Read after the first draw: the server knows nothing of the tab.
  useEffect(() => setApp(inAndroidApp()), []);
  useEffect(() => {
    if (step === 'email' || step === 'code') field.current?.focus();
  }, [step]);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((n) => n - 1), 1_000);
    return () => clearTimeout(timer);
  }, [wait]);

  const address = emailOf(email);

  const send = async () => {
    if (!address || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await sendCode(address);
      setCode('');
      setWait(AGAIN_AFTER_S);
      setStep('code');
    } catch (e) {
      setProblem(t(`errors.${problemOf(e)}`));
    } finally {
      setBusy(false);
    }
  };

  /** The signed-in wallet handed to the page and connected — after the protection's answer, when it was asked. */
  const open = async (session: PrivySession) => {
    setStep('opening');
    usePrivy.setState({ waiting: null });
    if (await connectSession(session, t('row.wallet'))) onPicked?.();
    else setStep('rows');
  };

  const enter = async (typed: string) => {
    const digits = codeOf(typed);
    if (!address || !digits || trying.current) return;
    trying.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const session = await loginWithCode(address, digits);
      // No second step yet: the wallet is asked to be protected before it is connected.
      if (!session.second) {
        setStep('rows');
        usePrivy.setState({ waiting: session });
        return;
      }
      await open(session);
    } catch (e) {
      setStep('code');
      setProblem(t(`errors.${problemOf(e)}`));
    } finally {
      trying.current = false;
      setBusy(false);
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      location.assign(await googleUrl(`${location.origin}${location.pathname}`));
    } catch (e) {
      setBusy(false);
      setProblem(t(`errors.${problemOf(e)}`));
    }
  };

  const waiting = usePrivy((st) => st.waiting);

  if (status === 'connected') return null;

  if (waiting) return <Protect onAnswer={() => void open(waiting)} />;

  if (step === 'rows') {
    return (
      <div className={k.rows}>
        <button type="button" className={c.row} disabled={busy || status === 'connecting'} onClick={() => setStep('email')}>
          <span className={`${c.blank} ${k.mark}`}>{MAIL}</span>
          <span className={c.name}>
            {t('row.email')}
            <small className={c.note}>{t('row.emailNote')}</small>
          </span>
          {CHEVRON}
        </button>
        {!app && (
          <button type="button" className={c.row} data-busy={busy ? '' : undefined} disabled={busy || status === 'connecting'} onClick={() => void google()}>
            <span className={`${c.blank} ${k.mark}`}>{GOOGLE}</span>
            <span className={c.name}>{t('row.google')}</span>
            {busy ? <span className={c.spin} aria-hidden="true" /> : CHEVRON}
          </button>
        )}
        {problem && (
          <p className={c.problem} role="alert">
            <span>{problem}</span>
          </p>
        )}
        <p className={c.or} aria-hidden="true">
          {t('row.or')}
        </p>
      </div>
    );
  }

  if (step === 'opening') {
    return (
      <div className={k.rows} data-active="">
        <p className={c.status} role="status">
          {t('email.opening')}
        </p>
      </div>
    );
  }

  return (
    <form
      className={k.rows}
      data-active=""
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void (step === 'email' ? send() : enter(code));
      }}
    >
      {step === 'email' ? (
        <>
          <label className={k.label} htmlFor={emailId}>
            {t('email.label')}
          </label>
          <input ref={field} id={emailId} className={k.input} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="name@example.com" value={email} disabled={busy} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className={s.act} disabled={!address || busy}>
            {busy ? t('email.sending') : t('email.send')}
          </button>
          <p className={k.who}>{t('email.inbox')}</p>
        </>
      ) : (
        <>
          <label className={k.label} htmlFor={codeId}>
            {t('email.codeSent', { email: address ?? '' })}
          </label>
          <input
            ref={field}
            id={codeId}
            className={`${k.input} ${k.code}`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="000000"
            aria-label={t('email.codeLabel')}
            value={code}
            disabled={busy}
            onChange={(e) => {
              const typed = codeTyped(e.target.value);
              setCode(typed);
              // The sixth digit is the press: nothing more to do on a phone's keyboard.
              if (typed.length === 6) void enter(typed);
            }}
          />
          <button type="submit" className={s.act} disabled={!codeOf(code) || busy}>
            {busy ? t('email.checking') : t('email.go')}
          </button>
        </>
      )}
      {problem && (
        <p className={c.problem} role="alert">
          <span>{problem}</span>
        </p>
      )}
      <p className={k.under}>
        {step === 'code' && (
          <button type="button" className={c.wcText} disabled={busy || wait > 0} onClick={() => void send()}>
            {wait > 0 ? t('email.againIn', { n: wait }) : t('email.again')}
          </button>
        )}
        <button
          type="button"
          className={c.wcText}
          disabled={busy}
          onClick={() => {
            setProblem(null);
            setStep(step === 'code' ? 'email' : 'rows');
          }}
        >
          {step === 'code' ? t('email.change') : t('email.back')}
        </button>
      </p>
    </form>
  );
}

/**
 * «Protect your wallet», right after a sign-in that found no second step: one sentence, one button, the why folded under
 * it. The button sets the second step up in RXN's own window (`lib/wallet/privy/second.ts`) — the authenticator's key to
 * scan, its first code — and the wallet is connected protected. «Not now» connects it as it is (`onAnswer`): a wallet
 * that takes no money in until it is protected.
 */
function Protect({ onAnswer }: { onAnswer(): void }) {
  const t = useT('privy');
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  const secure = async () => {
    if (busy) return;
    setBusy(true);
    const done = await protect();
    setBusy(false);
    if (done) onAnswer();
  };

  return (
    <section className={k.rows} data-active="" aria-labelledby={titleId} data-step="protect">
      <p id={titleId} className={k.what}>
        {t('protect.title')}
      </p>
      <p className={k.lead}>{t('protect.lead')}</p>
      <button type="button" className={s.act} disabled={busy} data-testid="protect-go" onClick={(e) => e.nativeEvent.isTrusted && void secure()}>
        {t('protect.go')}
      </button>
      <details className={k.more}>
        <summary>{t('protect.why')}</summary>
        <p>{t('protect.whyText')}</p>
      </details>
      <button type="button" className={k.quiet} disabled={busy} onClick={onAnswer}>
        {t('protect.later')}
      </button>
    </section>
  );
}
