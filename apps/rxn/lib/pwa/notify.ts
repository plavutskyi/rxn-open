import { create } from 'zustand';
import { BADGE, ICONS } from './app';
import { PRICE_LIMIT, QUIET_MS, newPriceAlert, sanitizePriceAlerts, type Note, type PriceAlert } from './notes';
import { keptState, pushOff, pushOn, pushSync, type PushState } from './push';
import { pushKinds, terminalTakes } from './routes';

/**
 * Notifications on this device: whether the person turned them on, what the browser allows, the price alerts
 * they set — kept in this browser — and the one way a notification is shown. The open tab says them itself through the
 * service worker, so a tap opens the market; with push set up on the server (an owner's step), the server says them
 * with no tab open too.
 */

export type Permission = NotificationPermission | 'unsupported';

const STORE = 'rxn.alerts.v1';
const QUIET = 'rxn.alerts.said.v1';

type Kept = Readonly<{ on: boolean; prices: readonly PriceAlert[] }>;

function readKept(): Kept {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Record<string, unknown> | null;
    return { on: raw?.on === true, prices: sanitizePriceAlerts(raw?.prices) };
  } catch {
    return { on: false, prices: [] };
  }
}

function writeKept(kept: Kept) {
  try {
    localStorage.setItem(STORE, JSON.stringify(kept));
  } catch {
    // Private mode or a full store: the choice holds for this visit.
  }
}

/** What the browser allows: notifications at all, and the person's answer. */
export function permissionNow(): Permission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** A short random id for a price alert. */
function alertId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

type State = {
  on: boolean;
  permission: Permission;
  prices: readonly PriceAlert[];
  /** The account whose Guard, positions and funding the server watches, once push is set up. */
  address: string | null;
  /** What RXN's server said of this browser's push (`lib/pwa/push.ts`); null — not asked, or push not in this build. */
  push: PushState | null;
  /** Asks the browser once (a tap), then turns notifications on: true when they are on. */
  turnOn: () => Promise<boolean>;
  turnOff: () => void;
  /** A price alert on a market at a level, against the price now; turns notifications on first if they are off. */
  addPrice: (coin: string, level: number, price: number) => Promise<PriceAlert | null>;
  removePrice: (id: string) => void;
  /** The connected account, told to the server's watch when push is set up. */
  setAddress: (address: string | null) => void;
  /** Tells the server what this device watches now (push on): it answers with the price alerts it said. */
  sync: () => void;
};

export const useAlerts = create<State>((set, get) => {
  /* Price alerts push has said already (the server names them back): gone here too, as one this device said itself. */
  const said = (ids: readonly string[]) => {
    const prices = get().prices.filter((p) => !ids.includes(p.id));
    if (prices.length === get().prices.length) return;
    set({ prices });
    writeKept({ on: get().on, prices });
  };
  /*
   * What the server said of this browser — the alerts row says it when push could not take it. `later` (too many asks
   * just now) changed nothing on the server: what it said before still holds, and the next change or visit asks again.
   */
  const told = (state: PushState | null) => {
    const push = keptState(get().push, state);
    if (push !== get().push) set({ push });
  };
  const keep = () => {
    const { on, prices } = get();
    writeKept({ on, prices });
    void pushSync({ on, prices, address: get().address, said, kinds: pushKinds() }).then(told);
  };
  return {
    on: false,
    permission: 'unsupported',
    prices: [],
    address: null,
    push: null,
    turnOn: async () => {
      if (permissionNow() === 'unsupported') return false;
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      set({ permission, on: permission === 'granted' });
      writeKept({ on: get().on, prices: get().prices });
      if (permission === 'granted') void pushOn({ prices: get().prices, address: get().address, said, kinds: pushKinds() }).then(told);
      return permission === 'granted';
    },
    turnOff: () => {
      set({ on: false, push: null });
      writeKept({ on: false, prices: get().prices });
      void pushOff();
    },
    addPrice: async (coin, level, price) => {
      if (!get().on && !(await get().turnOn())) return null;
      const alert = newPriceAlert({ coin, level, price, now: Date.now(), id: alertId() });
      if (!alert) return null;
      set({ prices: [...get().prices.filter((p) => !(p.coin === coin && p.level === level)), alert].slice(-PRICE_LIMIT) });
      keep();
      return alert;
    },
    removePrice: (id) => {
      set({ prices: get().prices.filter((p) => p.id !== id) });
      keep();
    },
    sync: () => void pushSync({ on: get().on, prices: get().prices, address: get().address, said, kinds: pushKinds() }).then(told),
    setAddress: (address) => {
      if (address === get().address) return;
      set({ address });
      if (get().on) void pushSync({ on: true, prices: get().prices, address, said, kinds: pushKinds() }).then(told);
    },
  };
});

/** Reads this device's choice and keeps tabs in step: an alert set or said in one tab is the same in every other. */
export function startAlerts(): () => void {
  const read = () => {
    const kept = readKept();
    const permission = permissionNow();
    useAlerts.setState({ permission, on: kept.on && permission === 'granted', prices: kept.prices });
  };
  read();
  // Once a visit, with push on: the server hears this device is here and names the price alerts it has said meanwhile.
  if (useAlerts.getState().on) useAlerts.getState().sync();
  const changed = (event: StorageEvent) => event.key === STORE && read();
  // The person may allow or block notifications in the browser's settings while the page is open.
  const looked = () => document.visibilityState === 'visible' && useAlerts.setState({ permission: permissionNow(), on: useAlerts.getState().on && permissionNow() === 'granted' });
  window.addEventListener('storage', changed);
  document.addEventListener('visibilitychange', looked);
  return () => {
    window.removeEventListener('storage', changed);
    document.removeEventListener('visibilitychange', looked);
  };
}

/** The tags said lately on this device, by any tab: tag → when. */
function saidTags(): Record<string, number> {
  try {
    const said = JSON.parse(localStorage.getItem(QUIET) ?? '{}') as unknown;
    return said && typeof said === 'object' ? (said as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** Whether a note's tag was said lately — on this device, by any tab. */
export function saidLately(note: Pick<Note, 'tag' | 'kind'>, now: number = Date.now()): boolean {
  const last = saidTags()[note.tag];
  return typeof last === 'number' && now - last < QUIET_MS[note.kind];
}

/** Marks a note's tag said — before it is shown, and taken back (`unmark`) if it could not be, so it is tried again. */
export function markSaid(note: Pick<Note, 'tag'>, now: number = Date.now()): void {
  try {
    const said = saidTags();
    said[note.tag] = now;
    // A day is the longest any kind stays quiet: older marks go.
    for (const [tag, at] of Object.entries(said)) if (typeof at !== 'number' || now - at > 24 * 3_600_000) delete said[tag];
    localStorage.setItem(QUIET, JSON.stringify(said));
  } catch {
    // Private mode or a full store: the tag goes unmarked, the device's own tag still keeps one notification.
  }
}

/** The tags this tab is saying now. */
const saying = new Set<string>();

/** A mark taken back: the one before it, or none. */
function unmark(tag: string, before: number | undefined): void {
  try {
    const said = saidTags();
    if (typeof before === 'number') said[tag] = before;
    else delete said[tag];
    localStorage.setItem(QUIET, JSON.stringify(said));
  } catch {
    // Not kept: nothing to take back.
  }
}

/** The service worker once it is active — the one that shows notifications — or null if it does not come soon. */
async function activeWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  if (!(await navigator.serviceWorker.getRegistration())) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000))]);
}

/**
 * Says a note on this device if notifications are on and it was not said lately; true once it is shown. Through the
 * service worker where there is one, so a tap opens its market; a computer's browser without one shows it itself.
 */
export async function notify(note: Note): Promise<boolean> {
  const { on } = useAlerts.getState();
  // The notifications screen: a kind the person keeps out of the terminal is not said here.
  if (!on || permissionNow() !== 'granted' || !terminalTakes(note) || saying.has(note.tag) || saidLately(note)) return false;
  /* Taken before the first wait: two producers of one event (the order gone, its fills) in this tab, and another tab
     through the shared mark, find it said. A note that could not be shown is let go, to be tried again. */
  saying.add(note.tag);
  const before = saidTags()[note.tag];
  markSaid(note);
  const options: NotificationOptions & { renotify?: boolean } = {
    body: note.body,
    tag: note.tag,
    icon: ICONS[0].src,
    badge: BADGE,
    data: { url: note.url },
    // A new event under a tag already on screen is said again, not swapped in silently.
    renotify: true,
    requireInteraction: note.urgent,
  };
  try {
    const registration = await activeWorker();
    if (registration) {
      await registration.showNotification(note.title, options);
    } else {
      const shown = new Notification(note.title, options);
      shown.onclick = () => {
        window.focus();
        shown.close();
      };
    }
    return true;
  } catch {
    // A phone's browser shows notifications only through a service worker; without one there is nothing to show now.
    unmark(note.tag, before);
    return false;
  } finally {
    saying.delete(note.tag);
  }
}
