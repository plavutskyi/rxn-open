import { create } from 'zustand';
import { browserBus, browserLocks } from './bus.ts';
import { LIMITS, parseWorkspace, serialize, snapshotFrom, snapshotOf, type Action, type PageSnapshot, type Workspace } from './model.ts';
import { defaultWorkspace, isCleanDesk, presetSnapshot, withPagesSaved, type PresetId } from './presets.ts';
import { DeskFollower, DeskOwner, SYNC_CHANNEL } from './sync.ts';

/**
 * The desk in this page: who keeps it — this page (the desk), the desk in another tab (a window out on another
 * monitor), or nobody yet — and the state as it stands. The desk's page keeps it in the browser: the layout, the windows,
 * their colours and settings (`rxn.desk.v1`), the layouts saved by name (`rxn.desk.saved.v1`) and whether the desk kept
 * before the clean first desk was put away (`rxn.desk.clean.v1`); every read and write
 * goes through a try, so a browser that keeps nothing still gets a working desk for the visit.
 *
 * One desk page at a time owns the desk (a lock): a second tab on rxn.gg/desk says so and offers to take it.
 */

export const DESK_KEY = 'rxn.desk.v1';
export const SAVED_KEY = 'rxn.desk.saved.v1';
/** Cloud sync's own marks in this browser (`cloud-client.ts`): among them when the saved layouts last changed here. */
export const CLOUD_META_KEY = 'rxn.desk.cloud.meta.v1';
export const OWNER_LOCK = 'rxn.desk.owner.v1';
/** Set once the desk kept from before the clean first desk was judged: put away, or kept as already clean. */
export const CLEAN_KEY = 'rxn.desk.clean.v1';

export type Role = 'starting' | 'owner' | 'follower' | 'elsewhere' | 'taken';

export type SavedLayout = Readonly<{ id: string; snap: PageSnapshot }>;

type State = {
  role: Role;
  ws: Workspace | null;
  saved: readonly SavedLayout[];
  /** The window the person last worked in, on this page: keys and «+» act on it. */
  focused: string | null;
  dispatch: (action: Action) => void;
  focus: (id: string | null) => void;
  saveLayout: (name: string) => void;
  deleteSaved: (id: string) => void;
  openPreset: (id: PresetId, name: string, replace: boolean) => void;
  /** Back to the desk a first visit opens. */
  resetDesk: () => void;
};

const read = (key: string): unknown => {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // A full or closed store: the desk works for this visit and keeps nothing.
  }
};

/** Whether the desk holds as many pages as it may (`LIMITS.pages`): a new one opens only after one is closed. */
export const pagesFull = (): boolean => (useDesk.getState().ws?.pages.length ?? 0) >= LIMITS.pages;

/** The saved layouts changed on this device now: cloud sync then sends them on, as the newest. */
function stampSaved(): void {
  const meta = read(CLOUD_META_KEY);
  const next = meta && typeof meta === 'object' && !Array.isArray(meta) ? { ...(meta as Record<string, unknown>) } : {};
  next.savedLayoutsAt = Date.now();
  write(CLOUD_META_KEY, JSON.stringify(next));
}

/** The saved layouts read again from storage — after cloud sync wrote newer ones from another device. */
export function reloadSaved(): void {
  useDesk.setState({ saved: readSaved() });
}

function readSaved(): SavedLayout[] {
  const raw = read(SAVED_KEY);
  if (!Array.isArray(raw)) return [];
  const out: SavedLayout[] = [];
  for (const item of raw.slice(0, LIMITS.saved)) {
    const id = (item as { id?: unknown } | null)?.id;
    const snap = snapshotFrom((item as { snap?: unknown } | null)?.snap);
    if (typeof id === 'string' && /^[a-z0-9]{1,16}$/.test(id) && snap) out.push({ id, snap });
  }
  return out;
}

let owner: DeskOwner | null = null;
let follower: DeskFollower | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let names: Readonly<Record<PresetId, string>> = {
  scalp: 'Scalp',
  'two-dom-chart': '2 DOMs + Chart',
  'doms-charts': '3 DOMs + Charts',
  'perp-spot-watch': 'Perp + Spot Watch',
  pro: 'Pro',
  'perp-spot': 'Perp + spot',
  four: '4 books',
  six: '6 books',
  flow: 'Book + tape + clusters',
};

/** The desk's storage was just written from elsewhere (a profile imported) and the page reloads: nothing more is kept. */
let frozen = false;

/**
 * Before a profile is written into this browser's storage and the page reloads on it: the desk of now is kept no more —
 * neither its next save nor its last word as the page goes — so the imported pages are the ones the reload opens.
 */
export function freezeDesk(): () => void {
  frozen = true;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  /* Nothing was imported after all: the desk keeps itself again, from its state of now. */
  return () => {
    frozen = false;
    if (owner) saveSoon(owner.state);
  };
}

const saveSoon = (ws: Workspace) => {
  if (frozen) return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    write(DESK_KEY, serialize(ws));
  }, 250);
};

export const useDesk = create<State>((set, get) => ({
  role: 'starting',
  ws: null,
  saved: [],
  focused: null,
  dispatch: (action) => {
    if (owner) owner.dispatch(action);
    else follower?.dispatch(action);
  },
  focus: (id) => {
    if (get().focused !== id) set({ focused: id });
  },
  saveLayout: (name) => {
    const ws = get().ws;
    if (!ws || !owner) return;
    const snap = snapshotOf(ws, ws.active, name);
    if (!snap) return;
    const saved = [{ id: Date.now().toString(36), snap }, ...get().saved].slice(0, LIMITS.saved);
    set({ saved });
    write(SAVED_KEY, JSON.stringify(saved));
    stampSaved();
  },
  deleteSaved: (id) => {
    const saved = get().saved.filter((s) => s.id !== id);
    set({ saved });
    write(SAVED_KEY, JSON.stringify(saved));
    stampSaved();
  },
  openPreset: (id, name, replace) => {
    const ws = get().ws;
    if (!ws) return;
    get().dispatch({ t: 'open', snap: presetSnapshot(id, name), replace: replace ? ws.active : null });
  },
  resetDesk: () => {
    if (!owner) return;
    owner.replace(defaultWorkspace(names));
  },
}));

/**
 * A desk's pages put first among the saved layouts. Whether they are kept is read back: a store that refused them (or
 * no room for them) leaves the desk as it was.
 */
function putAway(ws: Workspace): boolean {
  const saved = readSaved();
  const next = withPagesSaved(ws, saved, Date.now());
  if (!next) return false;
  write(SAVED_KEY, JSON.stringify(next));
  return readSaved().length === next.length;
}

/**
 * The desk this browser kept before the first desk became one chart and one book — the earlier first desks and
 * whatever was built on them, ten windows of «Pro» among them — gives way once to the clean desk, its pages first among the
 * saved layouts; a desk that already is clean stays. After that once (`CLEAN_KEY`) the desk is the person's, as it was.
 */
function keptDesk(found: Workspace | null): Workspace | null {
  if (read(CLEAN_KEY) === 1) return found;
  const kept = found && !isCleanDesk(found) && putAway(found) ? null : found;
  write(CLEAN_KEY, '1');
  return kept;
}

function own(): void {
  const bus = browserBus(SYNC_CHANNEL);
  const kept = keptDesk(parseWorkspace(read(DESK_KEY)));
  const start = kept ?? defaultWorkspace(names);
  owner = new DeskOwner(bus, start, (ws) => {
    useDesk.setState({ ws });
    saveSoon(ws);
  });
  useDesk.setState({ role: 'owner', ws: owner.state, saved: readSaved() });
  if (!kept) saveSoon(start);
  window.addEventListener('pagehide', () => {
    if (saveTimer !== null) clearTimeout(saveTimer);
    if (owner && !frozen) write(DESK_KEY, serialize(owner.state));
  });
}

function letGo(role: Role): void {
  owner?.dispose();
  owner = null;
  useDesk.setState({ role });
}

let stopLock: (() => void) | null = null;

/**
 * This page as the desk: it owns the desk at once when no other tab does; otherwise it says so (`elsewhere`) until the
 * person takes it here (`takeDesk`). `presetNames` — the ready layouts' names in the page's words.
 */
export function startDesk(presetNames: Readonly<Record<PresetId, string>>): () => void {
  names = presetNames;
  const locks = browserLocks();
  if (!locks) {
    own();
    return () => letGo('starting');
  }
  let granted = false;
  stopLock = locks.hold(
    OWNER_LOCK,
    () => {
      granted = true;
      own();
    },
    () => letGo('taken'),
  );
  // The lock answers at once when it is free: a moment without it means another tab holds the desk.
  const timer = setTimeout(() => {
    if (!granted && useDesk.getState().role === 'starting') useDesk.setState({ role: 'elsewhere' });
  }, 400);
  return () => {
    clearTimeout(timer);
    stopLock?.();
    letGo('starting');
  };
}

/** The desk taken from the tab that holds it: that tab says it moved here. */
export function takeDesk(): void {
  const locks = browserLocks();
  if (!locks) return;
  stopLock?.();
  stopLock = locks.hold(OWNER_LOCK, own, () => letGo('taken'), { steal: true });
}

/** This page as a window out on another monitor (`pop`): the desk's state as it says it, changes sent to it. */
export function startPopout(pop: string, closed: () => void): () => void {
  const bus = browserBus(SYNC_CHANNEL);
  if (!bus) {
    closed();
    return () => undefined;
  }
  follower = new DeskFollower(
    bus,
    pop,
    (ws) => {
      useDesk.setState({ role: 'follower', ws });
      // The desk took this window's windows back (or they are gone): nothing is left to show.
      if (!ws.popouts[pop]) closed();
    },
    closed,
  );
  const leave = () => follower?.leave();
  window.addEventListener('pagehide', leave);
  return () => {
    window.removeEventListener('pagehide', leave);
    follower?.dispose();
    follower = null;
  };
}
