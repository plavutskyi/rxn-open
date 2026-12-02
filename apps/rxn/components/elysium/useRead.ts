'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Answer, Refusal } from './types';

export type ReadState<T> = Readonly<{ data: T | null; refusal: Refusal | null; loading: boolean; failed: boolean; reload: () => void }>;

/**
 * One of the section's reads (`/api/elysium?read=…`): asked when shown, asked again every `everyMs` while the page is
 * visible, and — when the server says why it has nothing — asked again when it says to. What was read stays on screen
 * while the next is asked; a refusal is shown in words, never as zeros.
 */
export function useRead<T>(read: 'radar' | 'board' | 'balance', params: string | null, everyMs: number | null): ReadState<T> {
  const [data, setData] = useState<T | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [loading, setLoading] = useState(params !== null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef<string | null>(null);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (params === null) {
      setData(null);
      setLoading(false);
      return;
    }
    /* Another question (another address): the last answer is not this one's. */
    const key = `${read}|${params}`;
    if (shown.current !== key) {
      shown.current = key;
      setData(null);
      setRefusal(null);
    }
    const controller = new AbortController();
    let live = true;
    const again = (ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (document.visibilityState === 'visible') setTick((n) => n + 1);
        else again(ms);
      }, ms);
    };
    setLoading(true);
    fetch(`/api/elysium?read=${read}${params ? `&${params}` : ''}`, { signal: controller.signal, headers: { accept: 'application/json' } })
      .then(async (response) => (response.ok ? ((await response.json()) as Answer<T>) : null))
      .then((answer) => {
        if (!live) return;
        setLoading(false);
        if (!answer) {
          setFailed(true);
          again(60_000);
          return;
        }
        setFailed(false);
        if (answer.ok) {
          setData(answer.data);
          setRefusal(null);
          if (everyMs) again(everyMs);
        } else {
          setRefusal(answer);
          if (answer.code !== 'off') again(Math.max(5, answer.retryInSec) * 1000);
        }
      })
      .catch(() => {
        if (!live) return;
        setLoading(false);
        setFailed(true);
        again(60_000);
      });
    return () => {
      live = false;
      controller.abort();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [read, params, everyMs, tick]);

  return { data, refusal, loading, failed, reload };
}
