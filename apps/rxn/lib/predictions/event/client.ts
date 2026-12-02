import { useEffect } from 'react';
import { create } from 'zustand';

/**
 * The event page's switch as the page reads it: `/api/predictions/event` once a visit, the answer kept for the
 * page's life. Off until it answers, and off when it does not: a page that cannot ask is the page as it was.
 */

export const usePredictEventSwitch = create<{ on: boolean }>(() => ({ on: false }));

let asked: Promise<boolean> | null = null;

/** Asks the server once a visit; every later call shares the answer. */
export function readPredictEvent(): Promise<boolean> {
  asked ??= fetch('/api/predictions/event', { cache: 'no-store' })
    .then((res) => (res.ok ? (res.json() as Promise<{ on?: unknown }>) : { on: false }))
    .then((body) => body.on === true)
    .catch(() => false)
    .then((on) => {
      usePredictEventSwitch.setState({ on });
      return on;
    });
  return asked;
}

/** Whether the event page draws its new parts here: asks once, then follows the answer. */
export function usePredictEvent(): boolean {
  const on = usePredictEventSwitch((st) => st.on);
  useEffect(() => void readPredictEvent(), []);
  return on;
}
