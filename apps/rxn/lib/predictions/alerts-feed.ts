import { create } from 'zustand';
import { START_URL } from '../pwa/app.ts';
import { isAggEvent } from './agg-event.ts';
import { readAggEvent } from './agg-feed.ts';
import { aggReadDue, alertChance, alertStep, alertsWith, sanitizeAlerts, type EventAlert } from './alerts.ts';
import { holdTop } from './feed.ts';
import { usePredictions } from './store.ts';

/**
 * Alerts on an event's chance in the browser (`alerts.ts`): kept in this browser under the tab's own prefix
 * (`rxn.predictions.*`, as the Cookie Policy names it), the same in every tab, and watched while RXN is open — the
 * outcome's book held as the tab holds it (Hyperliquid's on the socket; AGG's read with its event every minute, the tab in
 * sight or not, and after a failed read from 10 s up to 10 minutes, twice as long each time — `aggReadDue`). Nothing
 * signed, nothing sent but reads: an alert only tells. Only while RXN is open in this browser: no server watches them.
 */

const KEY = 'rxn.predictions.alerts.v1';
/** How often the watch looks at the chances. */
export const ALERTS_CHECK_MS = 5_000;

function readKept(): readonly EventAlert[] {
  try {
    return sanitizeAlerts(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function writeKept(alerts: readonly EventAlert[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(alerts));
  } catch {
    // Private mode or a full store: the alerts hold for this visit.
  }
}

type State = {
  alerts: readonly EventAlert[];
  /** Read from this browser once (never on the server). */
  read: boolean;
  add(alert: EventAlert): void;
  remove(id: string): void;
  /** The alerts after a look (said, moved on, done). */
  replace(alerts: readonly EventAlert[]): void;
};

export const useEventAlerts = create<State>((set, get) => {
  const keep = (alerts: readonly EventAlert[]) => {
    set({ alerts });
    writeKept(alerts);
  };
  return {
    alerts: [],
    read: false,
    /* The newest kept; one alert of the same kind on the same outcome replaces the one before; past the most, the oldest
       goes — the form named it before this was set (`alertDropped`). */
    add: (alert) => keep(alertsWith(get().alerts, alert)),
    remove: (id) => keep(get().alerts.filter((a) => a.id !== id)),
    replace: (alerts) => keep(alerts),
  };
});

/** Reads the alerts kept in this browser, and keeps tabs in step: one set or said in a tab is the same in every other. */
export function startEventAlerts(): () => void {
  const read = () => useEventAlerts.setState({ alerts: readKept(), read: true });
  read();
  const changed = (event: StorageEvent) => event.key === KEY && read();
  window.addEventListener('storage', changed);
  return () => window.removeEventListener('storage', changed);
}

/** A short random id for an alert. */
export function alertId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

/** The event's page in the tab: a tap on a notification opens it there. */
export function eventPath(event: string): string {
  return `${START_URL}?tab=predictions&event=${encodeURIComponent(event)}`;
}

/**
 * Watches every alert while held: their books held, each looked at every `ALERTS_CHECK_MS`; an alert that speaks goes to
 * `say` with the chance it read, and the alerts after the look are kept. Returns the release.
 */
export function watchEventAlerts(say: (alert: EventAlert, chance: number) => void): () => void {
  const held = new Map<string, () => void>();
  /* Each AGG event: when it was last asked for, and how many reads in a row failed. */
  const aggRead = new Map<string, Readonly<{ at: number; failures: number }>>();
  let stopped = false;
  const sync = () => {
    if (stopped) return;
    const alerts = useEventAlerts.getState().alerts;
    const want = new Set(alerts.flatMap((a) => [a.yes, a.no]));
    for (const [coin, release] of held) if (!want.has(coin)) (release(), held.delete(coin));
    for (const coin of want) if (!held.has(coin)) held.set(coin, holdTop(coin));
    const now = Date.now();
    for (const event of new Set(alerts.filter((a) => isAggEvent({ id: a.event })).map((a) => a.event))) {
      const last = aggRead.get(event);
      if (!aggReadDue(last, now)) continue;
      const failures = last?.failures ?? 0;
      aggRead.set(event, { at: now, failures });
      void readAggEvent(event).then(
        (r) => !stopped && aggRead.set(event, { at: now, failures: r === 'error' ? failures + 1 : 0 }),
        () => !stopped && aggRead.set(event, { at: now, failures: failures + 1 }),
      );
    }
  };
  const check = () => {
    if (stopped) return;
    const now = Date.now();
    const tops = usePredictions.getState().tops;
    const before = useEventAlerts.getState().alerts;
    let changed = false;
    const after: EventAlert[] = [];
    for (const alert of before) {
      const step = alertStep(alert, alertChance(tops, alert), now);
      if (step.tell !== null) say(alert, step.tell);
      if (step.next !== alert) changed = true;
      if (step.next) after.push(step.next);
    }
    /* Read again just before writing: an alert removed meanwhile, in this tab or another, stays removed. */
    if (changed) {
      const ids = new Set(useEventAlerts.getState().alerts.map((a) => a.id));
      useEventAlerts.getState().replace(after.filter((a) => ids.has(a.id)));
    }
  };
  sync();
  const timer = setInterval(() => {
    sync();
    check();
  }, ALERTS_CHECK_MS);
  const off = useEventAlerts.subscribe((now, was) => now.alerts !== was.alerts && sync());
  return () => {
    stopped = true;
    clearInterval(timer);
    off();
    for (const release of held.values()) release();
    held.clear();
  };
}
