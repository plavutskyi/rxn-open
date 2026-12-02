import { create } from 'zustand';
import { buildSampleBookSnapshot } from '../../engine/dom-snapshot.ts';
import type { PlaybookDef } from '../../engine/journal-pro.ts';
import { buildSampleJournal, type SampleJournal, type SampleTrade } from '../../engine/journal-sample.ts';
import type { JournalTradeRow } from './journal-client.ts';
import {
  cloudExtraDiffers,
  EMPTY_CLOUD_EXTRA,
  EXTRA_LIMITS,
  mergeCloudExtra,
  parseCloudExtra,
  type CloudDiaryMood,
  type CloudDiaryNote,
  type CloudExtra,
  type CloudTradeExtra,
} from './journal-extra-wire.ts';
import { KEPT_VERSION, type JournalKept, type JournalNote, type KeptWay } from './journal-kept.ts';

/**
 * Browser-side companion state for RXN Journal v2:
 * - Instant interactive Sample mode with 48 realistic multi-asset trades & bars;
 * - Diary notes for every Day / Week / Month (plan, review, mood);
 * - User Playbooks (built-in starters + custom setups);
 * - Extended trade review metadata (emotions, playbook link, compressed screenshots);
 * - Display preferences: USD vs R units, Simple vs Pro depth;
 * - Optional cross-device cloud sync via `/api/journal/extra` once a wallet device key is open.
 *
 * Keeps zero trading or signing imports; pure browser storage with graceful fallback in private mode.
 */

export type JournalUnit = 'usd' | 'r';
export type JournalDepth = 'simple' | 'pro';
export type DiaryMood = CloudDiaryMood;
export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

export const EMOTION_TAGS = ['calm', 'focused', 'fomo', 'revenge', 'impatient', 'hesitant', 'overconfident'] as const;
export type EmotionTag = (typeof EMOTION_TAGS)[number];

export type DiaryNote = CloudDiaryNote;
export type TradeExtra = CloudTradeExtra;

export const EMPTY_EXTRA: TradeExtra = { playbookId: null, emotions: [], images: [] };

export const DEFAULT_PLAYBOOKS: readonly PlaybookDef[] = [
  { id: 'pb-breakout', name: 'breakout', tag: 'breakout', rules: ['breakout1', 'breakout2', 'breakout3'] },
  { id: 'pb-trend', name: 'trend', tag: 'trend', rules: ['trend1', 'trend2', 'trend3'] },
  { id: 'pb-bounce', name: 'bounce', tag: 'bounce', rules: ['bounce1', 'bounce2', 'bounce3'] },
];

const STORE_KEY = 'rxn.journal.v2.extra';
const MAX_IMAGES = EXTRA_LIMITS.imagesMost;
const MAX_IMAGE_CHARS = EXTRA_LIMITS.imageChars;

type Persisted = {
  v: 1;
  unit: JournalUnit;
  depth: JournalDepth;
  diary: Record<string, DiaryNote>;
  meta: Record<string, TradeExtra>;
  playbooks: PlaybookDef[];
  removedPlaybooks?: string[];
  updatedAt?: number;
};

const safeStorage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

function ensureStarters(playbooks: readonly PlaybookDef[], removed: readonly string[]): PlaybookDef[] {
  const drop = new Set(removed);
  const byId = new Map<string, PlaybookDef>();
  for (const pb of playbooks) byId.set(pb.id, pb);
  if (!byId.size) {
    for (const pb of DEFAULT_PLAYBOOKS) if (!drop.has(pb.id)) byId.set(pb.id, pb);
  }
  return [...byId.values()];
}

function readPersisted(): Required<Persisted> {
  const fallback: Required<Persisted> = { v: 1, unit: 'usd', depth: 'pro', diary: {}, meta: {}, playbooks: [...DEFAULT_PLAYBOOKS], removedPlaybooks: [], updatedAt: 0 };
  try {
    const raw = JSON.parse(safeStorage()?.getItem(STORE_KEY) ?? 'null') as Partial<Persisted> | null;
    if (!raw || raw.v !== 1) return fallback;
    const unit: JournalUnit = raw.unit === 'r' ? 'r' : 'usd';
    const depth: JournalDepth = raw.depth === 'simple' ? 'simple' : 'pro';
    const diary: Record<string, DiaryNote> = raw.diary && typeof raw.diary === 'object' ? (raw.diary as Record<string, DiaryNote>) : {};
    const meta: Record<string, TradeExtra> = raw.meta && typeof raw.meta === 'object' ? (raw.meta as Record<string, TradeExtra>) : {};
    const removedPlaybooks = Array.isArray(raw.removedPlaybooks) ? raw.removedPlaybooks.filter((x): x is string => typeof x === 'string') : [];
    const playbooks: PlaybookDef[] = Array.isArray(raw.playbooks) && raw.playbooks.length ? raw.playbooks : ensureStarters([], removedPlaybooks);
    const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
    return { v: 1, unit, depth, diary, meta, playbooks, removedPlaybooks, updatedAt };
  } catch {
    return fallback;
  }
}

function writePersisted(next: Persisted): void {
  try {
    safeStorage()?.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    /* Private browsing or full quota: keep in memory for this visit. */
  }
}

/* ----------------------------------------------------- Sample Dataset -- */

export type SampleBundle = Readonly<{
  rows: readonly JournalTradeRow[];
  kept: Readonly<Record<string, JournalKept>>;
  notes: Readonly<Record<string, JournalNote>>;
  ways: Readonly<Record<string, KeptWay>>;
  meta: Readonly<Record<string, TradeExtra>>;
  diary: Readonly<Record<string, DiaryNote>>;
}>;

let cachedSample: { day: number; bundle: SampleBundle } | null = null;

function sampleToRow(t: SampleTrade): JournalTradeRow {
  return {
    id: t.id,
    place: 'demo',
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    fills: t.fills,
    funding: t.funding,
    feeRxn: t.feeRxn,
    end: t.end,
    levels: t.levels,
    levelsKnown: t.levelsKnown,
    plan: t.plan,
    market: t.market,
    slippageUsd: t.slippageUsd,
    price: t.price,
    fees: t.fees,
    funding$: t.funding$,
    net: t.net,
    peak: t.peak,
    entry: t.entry,
    exit: t.exit,
    funded: true,
    unfunded: null,
    fillCount: t.fills.length,
    cut: false,
  };
}

function sampleToKept(t: SampleTrade): JournalKept {
  return {
    v: KEPT_VERSION,
    id: t.id,
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    demo: true,
    fills: t.fills,
    feeRxn: t.feeRxn,
    funding: t.funding,
    fundingRead: true,
    sums: null,
    end: t.end,
    levels: t.levels,
    levelsKnown: t.levelsKnown,
    minutes: { interval: '1m', grain: 60_000, bars: t.bars },
    seconds: null,
    drawn: [],
    plan: t.plan,
    market: t.market,
    slippageUsd: t.slippageUsd,
    way: t.way,
    books: {
      entry: buildSampleBookSnapshot(t.coin, t.entry ?? 100, t.side, 'entry', t.openedAt),
      exit: buildSampleBookSnapshot(t.coin, t.exit ?? t.entry ?? 100, t.side, 'exit', t.closedAt),
    },
    savedAt: t.closedAt,
  };
}

/** Build or reuse the deterministic 48-trade Sample Journal anchored to today's UTC day. */
export function sampleBundle(nowMs: number = Date.now()): SampleBundle {
  const day = Math.floor(nowMs / 86_400_000);
  if (cachedSample?.day === day) return cachedSample.bundle;
  const raw: SampleJournal = buildSampleJournal(day * 86_400_000 + 12 * 3_600_000);
  const rows: JournalTradeRow[] = [];
  const kept: Record<string, JournalKept> = {};
  const notes: Record<string, JournalNote> = {};
  const ways: Record<string, KeptWay> = {};
  const meta: Record<string, TradeExtra> = {};
  for (const t of raw.trades) {
    rows.push(sampleToRow(t));
    kept[t.id] = sampleToKept(t);
    notes[t.id] = { why: t.note.why, enter: t.note.enter, exit: t.note.exit, rating: t.note.rating, memo: t.note.memo, own: [], at: t.closedAt };
    ways[t.id] = t.way;
    meta[t.id] = { playbookId: t.note.playbookId, emotions: t.note.rating >= 4 ? ['focused'] : t.note.rating <= 1 ? ['revenge'] : ['hesitant'], images: [] };
  }
  const diary: Record<string, DiaryNote> = {};
  for (const [k, v] of Object.entries(raw.diary)) diary[k] = { ...v, updatedAt: day * 86_400_000 };
  const bundle: SampleBundle = { rows, kept, notes, ways, meta, diary };
  cachedSample = { day, bundle };
  return bundle;
}

/* ----------------------------------------------------------- Zustand -- */

type ExtraState = {
  hydrated: boolean;
  unit: JournalUnit;
  depth: JournalDepth;
  diary: Readonly<Record<string, DiaryNote>>;
  meta: Readonly<Record<string, TradeExtra>>;
  playbooks: readonly PlaybookDef[];
  removedPlaybooks: readonly string[];
  updatedAt: number;
  cloudState: CloudSyncState;
  hydrate(): void;
  setUnit(unit: JournalUnit): void;
  setDepth(depth: JournalDepth): void;
  saveDiary(key: string, entry: Omit<DiaryNote, 'updatedAt'>): void;
  saveMeta(tradeId: string, patch: Partial<TradeExtra>): void;
  addPlaybook(pb: PlaybookDef): void;
  removePlaybook(id: string): void;
  /** Bind or clear the active synced Live account (null in Demo / Sample / lookup). */
  bindCloud(address: string | null, key: string | null): void;
  /** Pull, merge and (if local has newer data) push companion state for the signed-in account. */
  syncCloud(address: string, key: string, opts?: Readonly<{ force?: boolean }>): Promise<void>;
};

let activeCloud: Readonly<{ address: string; key: string }> | null = null;
let lastSynced: Readonly<{ address: string; key: string; at: number }> | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let editSeq = 0;

const persist = (st: ExtraState) =>
  writePersisted({
    v: 1,
    unit: st.unit,
    depth: st.depth,
    diary: { ...st.diary },
    meta: { ...st.meta },
    playbooks: [...st.playbooks],
    removedPlaybooks: [...st.removedPlaybooks],
    updatedAt: st.updatedAt,
  });

function snapshotOf(st: ExtraState): CloudExtra {
  return (
    parseCloudExtra({
      v: 1,
      diary: st.diary,
      playbooks: st.playbooks,
      removedPlaybooks: st.removedPlaybooks,
      meta: st.meta,
      updatedAt: st.updatedAt,
    }) ?? EMPTY_CLOUD_EXTRA
  );
}

async function extraApi(method: 'GET' | 'PUT', key: string, body?: unknown): Promise<Readonly<{ status: number; extra: CloudExtra | null }>> {
  if (typeof fetch === 'undefined') return { status: 0, extra: null };
  try {
    const res = await fetch('/api/journal/extra', {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Journal-Key': key },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const json = (await res.json().catch(() => null)) as { extra?: unknown } | null;
    return { status: res.status, extra: json?.extra ? parseCloudExtra(json.extra) : null };
  } catch {
    return { status: 0, extra: null };
  }
}

export const useJournalExtra = create<ExtraState>((set, get) => {
  const applyCloud = (merged: CloudExtra) => {
    const playbooks = ensureStarters(merged.playbooks, merged.removedPlaybooks);
    set({
      diary: merged.diary,
      meta: merged.meta,
      playbooks,
      removedPlaybooks: merged.removedPlaybooks,
      updatedAt: merged.updatedAt,
    });
    persist(get());
  };

  const pushNow = async (target: Readonly<{ address: string; key: string }>, sentSeq: number) => {
    if (!activeCloud || activeCloud.address !== target.address || activeCloud.key !== target.key) return;
    set({ cloudState: 'syncing' });
    const payload = snapshotOf(get());
    const res = await extraApi('PUT', target.key, { extra: payload });
    if (!activeCloud || activeCloud.address !== target.address) return;
    if (res.status === 200) {
      if (res.extra && editSeq === sentSeq) applyCloud(res.extra);
      set({ cloudState: 'synced' });
    } else if (res.status === 401 || res.status === 404 || res.status === 503) {
      activeCloud = null;
      set({ cloudState: 'idle' });
    } else {
      set({ cloudState: 'error' });
    }
  };

  const schedulePush = () => {
    editSeq += 1;
    const target = activeCloud;
    if (!target) return;
    const seq = editSeq;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      void pushNow(target, seq);
    }, 450);
  };

  return {
    hydrated: false,
    unit: 'usd',
    depth: 'pro',
    diary: {},
    meta: {},
    playbooks: DEFAULT_PLAYBOOKS,
    removedPlaybooks: [],
    updatedAt: 0,
    cloudState: 'idle',

    hydrate() {
      if (get().hydrated) return;
      const p = readPersisted();
      set({ hydrated: true, unit: p.unit, depth: p.depth, diary: p.diary, meta: p.meta, playbooks: p.playbooks, removedPlaybooks: p.removedPlaybooks, updatedAt: p.updatedAt });
    },

    setUnit(unit) {
      set({ unit });
      persist(get());
    },

    setDepth(depth) {
      set({ depth });
      persist(get());
    },

    saveDiary(key, entry) {
      const now = Date.now();
      const clean: DiaryNote = {
        plan: entry.plan.slice(0, EXTRA_LIMITS.textMost),
        review: entry.review.slice(0, EXTRA_LIMITS.textMost),
        mood: entry.mood,
        updatedAt: now,
      };
      const diary = { ...get().diary };
      const empty = !clean.plan.trim() && !clean.review.trim() && !clean.mood;
      /* Keep a lightweight timestamped tombstone when clearing so deletions sync to other devices. */
      if (empty && !activeCloud) delete diary[key];
      else diary[key] = clean;
      set({ diary, updatedAt: now });
      persist(get());
      schedulePush();
    },

    saveMeta(tradeId, patch) {
      const now = Date.now();
      const cur = get().meta[tradeId] ?? EMPTY_EXTRA;
      const images = (patch.images ?? cur.images).filter((x) => typeof x === 'string' && x.startsWith('data:image/') && x.length <= MAX_IMAGE_CHARS).slice(0, MAX_IMAGES);
      const next: TradeExtra = {
        playbookId: patch.playbookId !== undefined ? patch.playbookId : cur.playbookId,
        emotions: patch.emotions !== undefined ? [...new Set(patch.emotions)].slice(0, EXTRA_LIMITS.emotionsMost) : cur.emotions,
        images,
        updatedAt: now,
      };
      set({ meta: { ...get().meta, [tradeId]: next }, updatedAt: now });
      persist(get());
      schedulePush();
    },

    addPlaybook(pb) {
      const now = Date.now();
      const clean: PlaybookDef = {
        id: pb.id || `pb-${now.toString(36)}`,
        name: pb.name.trim().slice(0, 48),
        tag: pb.tag.trim().slice(0, 24),
        rules: pb.rules.map((r) => r.trim().slice(0, 120)).filter(Boolean).slice(0, 6),
      };
      if (!clean.name) return;
      const playbooks = [...get().playbooks.filter((x) => x.id !== clean.id), clean];
      const removedPlaybooks = get().removedPlaybooks.filter((id) => id !== clean.id);
      set({ playbooks, removedPlaybooks, updatedAt: now });
      persist(get());
      schedulePush();
    },

    removePlaybook(id) {
      const now = Date.now();
      const playbooks = get().playbooks.filter((x) => x.id !== id);
      const removedPlaybooks = [...new Set([...get().removedPlaybooks, id])].slice(0, EXTRA_LIMITS.removedMost);
      set({ playbooks, removedPlaybooks, updatedAt: now });
      persist(get());
      schedulePush();
    },

    bindCloud(address, key) {
      if (!address || !key) {
        if (pushTimer) {
          clearTimeout(pushTimer);
          pushTimer = null;
        }
        activeCloud = null;
        set({ cloudState: 'idle' });
        return;
      }
      activeCloud = { address: address.toLowerCase(), key };
    },

    async syncCloud(address, key, opts) {
      get().hydrate();
      const who = address.toLowerCase();
      activeCloud = { address: who, key };
      const now = Date.now();
      if (!opts?.force && lastSynced && lastSynced.address === who && lastSynced.key === key && now - lastSynced.at < 15_000) {
        set({ cloudState: 'synced' });
        return;
      }
      set({ cloudState: 'syncing' });
      const startedSeq = editSeq;
      const pulled = await extraApi('GET', key);
      if (!activeCloud || activeCloud.address !== who || activeCloud.key !== key) return;
      if (pulled.status !== 200) {
        if (pulled.status === 401 || pulled.status === 404 || pulled.status === 503) activeCloud = null;
        set({ cloudState: pulled.status === 401 || pulled.status === 404 || pulled.status === 503 ? 'idle' : 'error' });
        return;
      }
      const local = snapshotOf(get());
      const merged = mergeCloudExtra(pulled.extra, local);
      if (editSeq === startedSeq) applyCloud(merged);
      lastSynced = { address: who, key, at: Date.now() };
      if (cloudExtraDiffers(pulled.extra, merged)) {
        const pushSeq = editSeq;
        const pushed = await extraApi('PUT', key, { extra: merged });
        if (!activeCloud || activeCloud.address !== who) return;
        if (pushed.status === 200) {
          if (pushed.extra && editSeq === pushSeq) applyCloud(pushed.extra);
          set({ cloudState: 'synced' });
          return;
        }
        set({ cloudState: 'error' });
        return;
      }
      set({ cloudState: 'synced' });
    },
  };
});

/** Compress a pasted or uploaded screenshot to a crisp, lightweight WebP/JPEG data URL for local storage. */
export async function compressImageFile(file: Blob): Promise<string | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    const bmp = await createImageBitmap(file);
    const maxW = 960;
    const scale = bmp.width > maxW ? maxW / bmp.width : 1;
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const webp = canvas.toDataURL('image/webp', 0.72);
    if (webp.length <= MAX_IMAGE_CHARS) return webp;
    const jpg = canvas.toDataURL('image/jpeg', 0.55);
    return jpg.length <= MAX_IMAGE_CHARS ? jpg : null;
  } catch {
    return null;
  }
}

/** Render a crisp 1200×675 obsidian-glass RXN Trade Share Card PNG (optional Privacy mask hides USD while keeping R & %). */
export function renderShareCard(args: Readonly<{
  coin: string;
  side: 'long' | 'short';
  sideLabel: string;
  netText: string;
  rText: string | null;
  pctText: string | null;
  entryText: string;
  exitText: string;
  durationText: string;
  tags: readonly string[];
  curve: readonly number[];
  hideUsd: boolean;
  strategyLabel?: string | null;
  feesText?: string | null;
  bidSharePct?: number | null;
}>): string | null {
  if (typeof document === 'undefined') return null;
  const w = 1200;
  const h = 675;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep obsidian background + violet/accent ambient glow
  ctx.fillStyle = '#06050c';
  ctx.fillRect(0, 0, w, h);
  const g1 = ctx.createRadialGradient(260, 120, 20, 260, 120, 560);
  g1.addColorStop(0, 'rgba(153, 69, 255, 0.24)');
  g1.addColorStop(1, 'rgba(6, 5, 12, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const isUp = !args.netText.startsWith('-') && !args.netText.startsWith('−');
  const accent = isUp ? '#14f195' : '#ff4b3a';
  const g2 = ctx.createRadialGradient(980, 520, 20, 980, 520, 480);
  g2.addColorStop(0, isUp ? 'rgba(20, 241, 149, 0.16)' : 'rgba(255, 75, 58, 0.16)');
  g2.addColorStop(1, 'rgba(6, 5, 12, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Outer glass card frame
  ctx.strokeStyle = 'rgba(153, 69, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 36, w - 72, h - 72, 20);
  ctx.fillStyle = 'rgba(22, 18, 40, 0.72)';
  ctx.fill();
  ctx.stroke();

  // Brand mark top-left
  ctx.fillStyle = '#eef1ff';
  ctx.font = '900 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('RXN', 80, 102);
  ctx.fillStyle = 'rgba(238, 241, 255, 0.45)';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('JOURNAL · rxn.gg', 158, 101);

  // Coin & Side
  ctx.fillStyle = '#eef1ff';
  ctx.font = '800 56px system-ui, -apple-system, sans-serif';
  ctx.fillText(args.coin, 80, 198);
  const coinW = ctx.measureText(args.coin).width;
  ctx.fillStyle = args.side === 'long' ? '#14f195' : '#ff4b3a';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(args.sideLabel.toUpperCase(), 80 + coinW + 22, 196);

  // Hero PnL / R
  const primary = args.hideUsd ? (args.rText ?? args.pctText ?? '•••') : args.netText;
  ctx.fillStyle = accent;
  ctx.font = '800 84px system-ui, -apple-system, sans-serif';
  ctx.fillText(primary, 80, 310);

  // Secondary metric line (honest post-fee breakdown)
  const subParts = [
    !args.hideUsd && args.rText ? args.rText : null,
    args.pctText,
    args.durationText,
    !args.hideUsd && args.feesText ? args.feesText : null,
  ].filter(Boolean);
  ctx.fillStyle = 'rgba(238, 241, 255, 0.72)';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(subParts.join('  ·  '), 80, 360);

  // Entry -> Exit strip (+ optional Entry DOM imbalance)
  const domPart = typeof args.bidSharePct === 'number' ? `  ·  DOM ${args.bidSharePct}% bids` : '';
  ctx.fillStyle = 'rgba(238, 241, 255, 0.52)';
  ctx.font = '500 21px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${args.entryText}  →  ${args.exitText}${domPart}`, 80, 412);

  // Strategy + Tags
  const pills = [...(args.strategyLabel ? [`⚑ ${args.strategyLabel}`] : []), ...args.tags].slice(0, 4);
  let tx = 80;
  for (let idx = 0; idx < pills.length; idx++) {
    const tag = pills[idx]!;
    const isStrat = idx === 0 && Boolean(args.strategyLabel);
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    const tw = ctx.measureText(tag).width + 28;
    if (tx + tw > 620) break;
    ctx.fillStyle = isStrat ? 'rgba(20, 241, 149, 0.14)' : 'rgba(153, 69, 255, 0.2)';
    ctx.strokeStyle = isStrat ? 'rgba(20, 241, 149, 0.45)' : 'rgba(153, 69, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(tx, 448, tw, 36, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isStrat ? '#9bf7d1' : '#eef1ff';
    ctx.fillText(tag, tx + 14, 472);
    tx += tw + 10;
  }

  // Mini PnL Curve on right
  if (args.curve.length >= 2) {
    const cx = 640;
    const cy = 140;
    const cw = 480;
    const ch = 360;
    const lo = Math.min(0, ...args.curve);
    const hi = Math.max(0, ...args.curve);
    const span = hi - lo || 1;
    const yOf = (v: number) => cy + ((hi - v) / span) * ch;
    const xOf = (i: number) => cx + (i / (args.curve.length - 1)) * cw;

    // Zero line
    ctx.strokeStyle = 'rgba(238, 241, 255, 0.16)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, yOf(0));
    ctx.lineTo(cx + cw, yOf(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Area fill
    ctx.beginPath();
    args.curve.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.lineTo(xOf(args.curve.length - 1), yOf(0));
    ctx.lineTo(xOf(0), yOf(0));
    ctx.closePath();
    const areaG = ctx.createLinearGradient(0, cy, 0, cy + ch);
    areaG.addColorStop(0, isUp ? 'rgba(20, 241, 149, 0.28)' : 'rgba(255, 75, 58, 0.12)');
    areaG.addColorStop(1, isUp ? 'rgba(20, 241, 149, 0.02)' : 'rgba(255, 75, 58, 0.28)');
    ctx.fillStyle = areaG;
    ctx.fill();

    // Stroke
    ctx.beginPath();
    args.curve.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  // Footer
  ctx.fillStyle = 'rgba(238, 241, 255, 0.36)';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('Every market. One terminal. Verified from Hyperliquid fills.', 80, 594);

  return canvas.toDataURL('image/png');
}
