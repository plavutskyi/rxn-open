'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import type { ServerMode, StepState, Steps } from '@/lib/bots/server';
import { rereadServer, useServerBots, type Said } from '@/lib/bots/server-state';
import x from './server.module.css';

/**
 * What both bots' pages share of RXN's server: the mode the server handed the page, the read of the account's
 * bots on it (again every 20 s while the tab is seen), a refusal in the page's words, and the list of a run's steps.
 */

/** The page's mode toward RXN's server, as its server drew it: kept in the store the parts read. */
export function useServerMode(mode: ServerMode, mm = false): void {
  useEffect(() => {
    useServerBots.setState({ mode, mm });
  }, [mode, mm]);
}

/** The server read for the connected account now and every `ms` while the tab is seen; nothing while the mode is off. */
export function useServerRead(ms = 20_000): void {
  const mode = useServerBots((st) => st.mode);
  const account = useServerBots((st) => st.account);
  useEffect(() => {
    if (mode === 'off' || !account) return;
    void rereadServer();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void rereadServer();
    }, ms);
    const seen = () => {
      if (document.visibilityState === 'visible') void rereadServer();
    };
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [mode, account, ms]);
}

/** A refusal in the page's words: its code's own, or the server's words where the page has none. */
export function useSaid(): (said: Said) => string {
  const t = useT('bots');
  return (said) => t('page.server.said', { code: said.code, words: said.words ?? '' });
}

/** A run's steps in order, each with its state: a number to do, a turn while asked, a tick when done or not needed. */
export function StepList<S extends string>({ order, steps, label, note }: { order: readonly S[]; steps: Steps<S>; label: (step: S) => string; note: (step: S, state: StepState) => string | null }) {
  return (
    <ol className={x.steps} aria-live="polite">
      {order.map((step, at) => {
        const state = steps[step];
        const said = note(step, state);
        return (
          <li key={step} className={x.step} data-state={state} data-step={step}>
            <span className={x.mark} aria-hidden="true">
              {state === 'done' || state === 'skip' ? (
                <svg viewBox="0 0 16 16">
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              ) : state === 'failed' ? (
                '!'
              ) : state === 'doing' ? null : (
                at + 1
              )}
            </span>
            <span className={x.stepWords}>
              <b>{label(step)}</b>
              {said && <small>{said}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
