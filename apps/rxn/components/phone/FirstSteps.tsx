'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { useDelisted, useMarket } from '@/lib/market/store';
import { PRACTICE_START } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { enterPractice } from '../practice/PracticeFrame';
import { close, FIRST_KEY, FRESH, parseFirst, serializeFirst, stepNow, STEPS, take, takeUpTo, type First, type Step } from './first';
import s from './phone.module.css';

const read = (): First => {
  try {
    return parseFirst(localStorage.getItem(FIRST_KEY));
  } catch {
    return FRESH;
  }
};

const keep = (first: First): void => {
  try {
    localStorage.setItem(FIRST_KEY, serializeFirst(first));
  } catch {
    /* private mode: the steps are shown again next visit */
  }
};

/**
 * Where the person stands among the first steps: the step to show now, or null. Whatever the page can see is taken by
 * itself — another market picked is the look, Long or Short tapped the sides (`seen`), Demo on the whole path; closed, or
 * done, the steps never come back, nor for anyone with an account here (`account`: a wallet connected now, or before on
 * this device).
 */
export function useFirstStep(account: boolean): Readonly<{ step: Step | null; first: First; set: (next: First) => void; seen: (step: Step) => void }> {
  // Drawn in the browser only (the terminal's `ready`): the device's memory is read before the first drawing.
  const [first, setFirst] = useState<First>(read);
  const practice = usePractice((st) => st.on);
  const practiceReady = usePractice((st) => st.ready);
  const coin = useMarket((st) => st.coin);
  const gone = useDelisted(coin);
  const startCoin = useRef<string | null>(null);

  const set = (next: First) => {
    setFirst(next);
    keep(next);
  };
  const seen = (step: Step) => {
    const next = takeUpTo(first, step);
    if (next !== first) set(next);
  };

  // A market picked is the market looked at.
  useEffect(() => {
    if (startCoin.current === null) startCoin.current = coin;
    else if (coin !== startCoin.current && !first.done.includes('look')) set(take(first, 'look'));
  }, [coin, first]);
  // Demo on is every step taken.
  useEffect(() => {
    if (practice && !first.done.includes('practice')) set(takeUpTo(first, 'practice'));
  }, [practice, first]);

  const step = practiceReady ? stepNow(first, { practice, account, gone }) : null;
  return { step, first, set, seen };
}

/**
 * The phone's first visit: three steps — the market, Long or Short, Demo — one at a time, as one light strip
 * at the foot of the book's room: «1/3», the step's title and one line, one button and the close. It covers a
 * few of the book's rows and nothing else — the chart above it and Long and Short under it stay whole, the book's tabs in
 * reach; the last button turns Demo on, and the close puts the steps away for good.
 */
export function FirstSteps({ step, first, set, market }: { step: Step; first: First; set: (next: First) => void; market: string }) {
  const t = useT('phone');
  // A market its venue delisted: the look says its price is the last one and nothing is live, never «Live price and chart».
  const gone = useDelisted();
  const amount = `$${PRACTICE_START.toLocaleString('en-US')}`;
  const index = STEPS.indexOf(step);
  const go = () => {
    if (step === 'practice') enterPractice();
    else set(take(first, step));
  };
  return (
    <section className={s.first} data-step={step} data-first-sheet="" aria-label={t('first.label')}>
      <span className={s.firstDot} aria-hidden="true">
        {index + 1}/{STEPS.length}
      </span>
      <p className={s.firstText}>
        <span className="sr-only">{t('first.step', { n: index + 1, total: STEPS.length })} · </span>
        <b className={s.firstTitle}>{t(`first.${step}.title`)}</b> {t(step === 'look' && gone ? 'first.look.lineGone' : `first.${step}.line`, { market, amount })}
      </p>
      <button type="button" className={s.firstGo} data-step={step} onClick={go}>
        {t(`first.${step}.go`)}
      </button>
      <button type="button" className={s.firstClose} aria-label={t('first.close')} onClick={() => set(close(first))}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </section>
  );
}
