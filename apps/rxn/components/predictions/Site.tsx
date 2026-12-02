'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FirstList } from '@/lib/predict-browse/first';
import { firstFace } from '@/lib/predictions/agg-feed';
import { firstState, seedFirst, startPredictions } from '@/lib/predictions/feed';
import { predictionsFirst } from '@/lib/predictions/store';
import { BOARD_PARAM, EVENT_PARAM, useEventInLink } from './link';
import { useMounted } from './parts';
import { DeskPage, PhonePage } from './Predictions';
import s from './predictions.module.css';

/** The width from which the section is a desk's, as the terminal's: a phone's page below 900 px. */
const DESK = '(min-width: 900px)';

/**
 * A desk or a phone: first the server's guess from the request (`guess`), so the browser's first drawing is the server's;
 * then the window's own width, and again as it changes.
 */
function useDesk(guess: boolean): boolean {
  const [desk, setDesk] = useState(guess);
  useEffect(() => {
    const query = matchMedia(DESK);
    const read = () => setDesk(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return desk;
}

/**
 * The Predictions section on its own page, rxn.gg/predictions: drawn by the server from the first screen it
 * read (`first`, `lib/predict-browse/first.ts`) — the cards with their prices in the page's own markup — then the
 * browser's: its reads start from that list (`seedFirst`), the socket takes the prices over, and the event, the board
 * and the view a link names open as on the terminal's tab. `start` — when the server drew it, so both drawings say the
 * same times; `v2` — the clean face, as the status will say it.
 */
export function PredictionsSite({ first, desk: guess, start, v2 }: { first: FirstList | null; desk: boolean; start: number; v2: boolean }) {
  /* The state the server drew from, the same in the browser's first drawing; the store itself starts from it too. */
  const [drawn] = useState(() => {
    if (!first) return null;
    seedFirst(first);
    return firstState(first);
  });
  const desk = useDesk(guess);
  useEffect(() => startPredictions(), []);
  useEventInLink();
  /* An event or another board a link names is the browser's to draw: until it stands, their place — never the grid first. */
  const params = useSearchParams();
  const mounted = useMounted();
  const linked = !mounted && (params.has(EVENT_PARAM) || (params.get(BOARD_PARAM) ?? 'markets') !== 'markets');
  const First = predictionsFirst();
  const Face = firstFace();
  return (
    <First.Provider value={drawn}>
      <Face.Provider value={v2}>
        {linked ? (
          <div className={s.skeletonCard} aria-hidden="true" data-loading="link">
            <i className={s.skeleton} style={{ height: 68, width: 68, borderRadius: 16 }} />
            <i className={s.skeleton} style={{ height: 28, width: '60%' }} />
            <i className={s.skeleton} style={{ height: 280 }} />
          </div>
        ) : desk ? (
          <DeskPage site start={start} />
        ) : (
          <PhonePage site start={start} />
        )}
      </Face.Provider>
    </First.Provider>
  );
}
