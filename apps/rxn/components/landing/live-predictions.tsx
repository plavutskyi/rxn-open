'use client';

import { useEffect, useState } from 'react';
import { FRESH_EVERY_MS, miniStateOf } from '@/lib/landing-predictions';
import { startPredictions } from '@/lib/predictions/feed';
import { usePredictions } from '@/lib/predictions/store';
import { PredictionsFrame } from './frames';

/**
 * The landing's Predictions card, live: a chunk of its own, loaded once the card is near and the browser idle
 * (`slots.tsx`) — the Predictions tab's own read (`startPredictions`: the list once a minute while the page is in sight,
 * held while the card is drawn), and its first event with a price read lately (`miniStateOf`). The card looks at the
 * time every few seconds and as the page comes back in sight: prices that grew old while the reads failed, or while the
 * page slept, are never shown as «Live now».
 */
export function PredictionsMini() {
  useEffect(() => startPredictions(), []);
  const status = usePredictions((s) => s.status);
  const events = usePredictions((s) => s.events);
  const tops = usePredictions((s) => s.tops);
  const lasts = usePredictions((s) => s.lasts);
  const dayAt = usePredictions((s) => s.dayAt);
  const aggAt = usePredictions((s) => s.aggAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, FRESH_EVERY_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return <PredictionsFrame state={miniStateOf({ status, events, tops, lasts, dayAt, aggAt }, now)} />;
}
