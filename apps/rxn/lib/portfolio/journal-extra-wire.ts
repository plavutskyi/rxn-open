/**
 * Wire format, validation, size-budget enforcement and conflict-free multi-device merge for RXN Journal companion
 * state: daily/weekly diary entries, custom playbooks (with deletion tombstones) and per-trade review metadata
 * (playbook link, emotion tags, compressed chart screenshots).
 *
 * Shared between server (`journal-store.ts`, `journal-serve.ts`) and browser (`journal-extra.ts`).
 * Pure module, relative imports only — runs directly under `node --test`.
 */

import { KEPT_ID } from './journal-kept.ts';

export type CloudDiaryMood = 'calm' | 'focused' | 'tired' | 'tilted';

export type CloudDiaryNote = Readonly<{
  plan: string;
  review: string;
  mood: CloudDiaryMood | null;
  updatedAt: number;
}>;

export type CloudPlaybook = Readonly<{
  id: string;
  name: string;
  tag: string;
  rules: readonly string[];
}>;

export type CloudTradeExtra = Readonly<{
  playbookId: string | null;
  emotions: readonly string[];
  /** Compressed data URLs (`data:image/...`, capped per trade and overall). */
  images: readonly string[];
  updatedAt?: number;
}>;

export type CloudExtra = Readonly<{
  v: 1;
  diary: Readonly<Record<string, CloudDiaryNote>>;
  playbooks: readonly CloudPlaybook[];
  removedPlaybooks: readonly string[];
  meta: Readonly<Record<string, CloudTradeExtra>>;
  updatedAt: number;
}>;

export const EXTRA_LIMITS = {
  diaryMost: 400,
  playbooksMost: 40,
  removedMost: 80,
  metaMost: 3_000,
  textMost: 600,
  emotionsMost: 5,
  emotionLen: 24,
  imagesMost: 3,
  imageChars: 120_000,
  /** Comfortably below `BODY_MOST` (900 KB) so every cloud PUT stays fast and reliable on mobile networks. */
  jsonMost: 700_000,
} as const;

export const EMPTY_CLOUD_EXTRA: CloudExtra = {
  v: 1,
  diary: {},
  playbooks: [],
  removedPlaybooks: [],
  meta: {},
  updatedAt: 0,
};

const DIARY_KEY = /^(?:week:)?\d{4}-\d{2}-\d{2}$/;
const PB_ID = /^[A-Za-z0-9_-]{1,48}$/;
const MOODS = new Set<CloudDiaryMood>(['calm', 'focused', 'tired', 'tilted']);

const cleanText = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').slice(0, max) : '');
const cleanStamp = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

function parseDiaryEntry(raw: unknown): CloudDiaryNote | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const plan = cleanText(o.plan, EXTRA_LIMITS.textMost);
  const review = cleanText(o.review, EXTRA_LIMITS.textMost);
  const mood = typeof o.mood === 'string' && MOODS.has(o.mood as CloudDiaryMood) ? (o.mood as CloudDiaryMood) : null;
  const updatedAt = cleanStamp(o.updatedAt);
  if (!plan.trim() && !review.trim() && !mood && updatedAt === 0) return null;
  return { plan, review, mood, updatedAt };
}

function parsePlaybook(raw: unknown): CloudPlaybook | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const name = cleanText(o.name, 48).trim();
  const tag = cleanText(o.tag, 24).trim();
  if (!PB_ID.test(id) || !name) return null;
  const rules = Array.isArray(o.rules) ? o.rules.map((r) => cleanText(r, 120).trim()).filter(Boolean).slice(0, 6) : [];
  return { id, name, tag, rules };
}

function parseTradeExtra(raw: unknown): CloudTradeExtra | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const playbookId = typeof o.playbookId === 'string' && PB_ID.test(o.playbookId.trim()) ? o.playbookId.trim() : null;
  const emotions = Array.isArray(o.emotions)
    ? [...new Set(o.emotions.map((e) => cleanText(e, EXTRA_LIMITS.emotionLen).trim()).filter(Boolean))].slice(0, EXTRA_LIMITS.emotionsMost)
    : [];
  const images = Array.isArray(o.images)
    ? o.images
        .filter((img): img is string => typeof img === 'string' && img.startsWith('data:image/') && img.length <= EXTRA_LIMITS.imageChars)
        .slice(0, EXTRA_LIMITS.imagesMost)
    : [];
  const updatedAt = cleanStamp(o.updatedAt);
  if (!playbookId && !emotions.length && !images.length && updatedAt === 0) return null;
  return updatedAt > 0 ? { playbookId, emotions, images, updatedAt } : { playbookId, emotions, images };
}

/**
 * Keep the serialized cloud payload within `EXTRA_LIMITS.jsonMost`.
 * If screenshots push total size past budget, oldest trade images are dropped first while diary text,
 * playbooks, tags and emotions stay intact.
 */
export function trimExtraToBudget(extra: CloudExtra, maxBytes = EXTRA_LIMITS.jsonMost): CloudExtra {
  if (JSON.stringify(extra).length <= maxBytes) return extra;
  const meta: Record<string, CloudTradeExtra> = { ...extra.meta };
  const withImages = Object.entries(meta)
    .filter(([, m]) => m.images.length > 0)
    .sort((a, b) => (a[1].updatedAt ?? 0) - (b[1].updatedAt ?? 0));
  for (const [id, cur] of withImages) {
    meta[id] = cur.updatedAt !== undefined ? { playbookId: cur.playbookId, emotions: cur.emotions, images: [], updatedAt: cur.updatedAt } : { playbookId: cur.playbookId, emotions: cur.emotions, images: [] };
    const candidate: CloudExtra = { ...extra, meta };
    if (JSON.stringify(candidate).length <= maxBytes) return candidate;
  }
  const diaryEntries = Object.entries(extra.diary).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const slimDiary: Record<string, CloudDiaryNote> = {};
  for (const [k, v] of diaryEntries.slice(0, 120)) slimDiary[k] = v;
  return { ...extra, diary: slimDiary, meta };
}

/** Strict validation and sanitization of untrusted cloud extra JSON (from network or browser storage). */
export function parseCloudExtra(raw: unknown): CloudExtra | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;

  const diaryPairs: [string, CloudDiaryNote][] = [];
  if (o.diary && typeof o.diary === 'object' && !Array.isArray(o.diary)) {
    for (const [k, val] of Object.entries(o.diary as Record<string, unknown>)) {
      if (!DIARY_KEY.test(k)) continue;
      const entry = parseDiaryEntry(val);
      if (entry) diaryPairs.push([k, entry]);
    }
  }
  diaryPairs.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const diary: Record<string, CloudDiaryNote> = Object.fromEntries(diaryPairs.slice(0, EXTRA_LIMITS.diaryMost));

  const seenPb = new Set<string>();
  const playbooks: CloudPlaybook[] = [];
  if (Array.isArray(o.playbooks)) {
    for (const item of o.playbooks) {
      if (playbooks.length >= EXTRA_LIMITS.playbooksMost) break;
      const pb = parsePlaybook(item);
      if (!pb || seenPb.has(pb.id)) continue;
      seenPb.add(pb.id);
      playbooks.push(pb);
    }
  }

  const removedPlaybooks = Array.isArray(o.removedPlaybooks)
    ? [...new Set(o.removedPlaybooks.filter((id): id is string => typeof id === 'string' && PB_ID.test(id.trim())).map((id) => id.trim()))]
        .filter((id) => !seenPb.has(id))
        .slice(0, EXTRA_LIMITS.removedMost)
    : [];

  const metaPairs: [string, CloudTradeExtra][] = [];
  if (o.meta && typeof o.meta === 'object' && !Array.isArray(o.meta)) {
    for (const [id, val] of Object.entries(o.meta as Record<string, unknown>)) {
      if (!KEPT_ID.test(id)) continue;
      const m = parseTradeExtra(val);
      if (m) metaPairs.push([id, m]);
    }
  }
  metaPairs.sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0));
  const meta: Record<string, CloudTradeExtra> = Object.fromEntries(metaPairs.slice(0, EXTRA_LIMITS.metaMost));

  const updatedAt = cleanStamp(o.updatedAt);
  return trimExtraToBudget({ v: 1, diary, playbooks, removedPlaybooks, meta, updatedAt });
}

/**
 * Conflict-free merge between two device snapshots (`base` and `incoming`):
 * - Diary: per-key latest `updatedAt` wins (empty entries with a newer `updatedAt` clear older text).
 * - Trade meta: per-trade latest `updatedAt` (falling back to snapshot `updatedAt`) wins.
 * - Playbooks: union by `id`, honoring explicit `removedPlaybooks` tombstones so deletions sync cleanly across devices.
 */
export function mergeCloudExtra(base: CloudExtra | null, incoming: CloudExtra): CloudExtra {
  if (!base) return trimExtraToBudget(incoming);

  const diaryKeys = new Set([...Object.keys(base.diary), ...Object.keys(incoming.diary)]);
  const diaryPairs: [string, CloudDiaryNote][] = [];
  for (const key of diaryKeys) {
    const a = base.diary[key];
    const b = incoming.diary[key];
    if (a && !b) diaryPairs.push([key, a]);
    else if (b && !a) diaryPairs.push([key, b]);
    else if (a && b) diaryPairs.push([key, b.updatedAt >= a.updatedAt ? b : a]);
  }
  diaryPairs.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const diary: Record<string, CloudDiaryNote> = Object.fromEntries(diaryPairs.slice(0, EXTRA_LIMITS.diaryMost));

  const metaKeys = new Set([...Object.keys(base.meta), ...Object.keys(incoming.meta)]);
  const metaPairs: [string, CloudTradeExtra][] = [];
  for (const id of metaKeys) {
    const a = base.meta[id];
    const b = incoming.meta[id];
    if (a && !b) metaPairs.push([id, a]);
    else if (b && !a) metaPairs.push([id, b]);
    else if (a && b) {
      const ta = a.updatedAt ?? base.updatedAt;
      const tb = b.updatedAt ?? incoming.updatedAt;
      metaPairs.push([id, tb >= ta ? b : a]);
    }
  }
  metaPairs.sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0));
  const meta: Record<string, CloudTradeExtra> = Object.fromEntries(metaPairs.slice(0, EXTRA_LIMITS.metaMost));

  const baseRemoved = new Set(base.removedPlaybooks);
  const incRemoved = new Set(incoming.removedPlaybooks);
  const incomingNewer = incoming.updatedAt >= base.updatedAt;

  const pbById = new Map<string, CloudPlaybook>();
  const primary = incomingNewer ? incoming.playbooks : base.playbooks;
  const secondary = incomingNewer ? base.playbooks : incoming.playbooks;
  const primaryRemoved = incomingNewer ? incRemoved : baseRemoved;
  const secondaryRemoved = incomingNewer ? baseRemoved : incRemoved;

  for (const pb of primary) {
    if (!pbById.has(pb.id)) pbById.set(pb.id, pb);
  }
  for (const pb of secondary) {
    if (pbById.has(pb.id) || primaryRemoved.has(pb.id)) continue;
    pbById.set(pb.id, pb);
  }
  const playbooks = [...pbById.values()].slice(0, EXTRA_LIMITS.playbooksMost);
  const liveIds = new Set(playbooks.map((p) => p.id));
  const removedPlaybooks = [...new Set([...primaryRemoved, ...secondaryRemoved])].filter((id) => !liveIds.has(id)).slice(0, EXTRA_LIMITS.removedMost);

  return trimExtraToBudget({
    v: 1,
    diary,
    playbooks,
    removedPlaybooks,
    meta,
    updatedAt: Math.max(base.updatedAt, incoming.updatedAt),
  });
}

/** True when `next` carries anything different from `prev` (avoids redundant PUTs on unchanged loads). */
export function cloudExtraDiffers(prev: CloudExtra | null, next: CloudExtra): boolean {
  if (!prev) {
    return Object.keys(next.diary).length > 0 || Object.keys(next.meta).length > 0 || next.playbooks.length > 0 || next.removedPlaybooks.length > 0;
  }
  return JSON.stringify(prev) !== JSON.stringify(next);
}
