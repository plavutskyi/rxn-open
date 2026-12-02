/**
 * RXN Squad Alert («Рупор») URL codec: encodes and decodes a shareable scalper setup with coin, setup tag,
 * and exact horizontal signal level prices so teammates open the Desk with the author's levels already drawn
 * on both DOM and Chart (beating Vataga's drawing-less team alerts).
 *
 * Pure module, relative imports only — runs directly under `node --test`.
 */

export const SETUP_TAGS = ['breakout', 'level', 'trendline', 'reversal', 'wall'] as const;
export type SetupTag = (typeof SETUP_TAGS)[number];

const COIN_RE = /^[A-Za-z0-9:@/_-]{1,32}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_SHARED_LEVELS = 8;

export type SharedSetup = Readonly<{
  coin: string;
  tag: SetupTag | null;
  levels: readonly number[];
  color: string | null;
}>;

export function isSetupTag(v: unknown): v is SetupTag {
  return typeof v === 'string' && (SETUP_TAGS as readonly string[]).includes(v);
}

/** Builds a clean shareable `/desk?...` URL carrying the market, setup tag, and up to 8 exact level prices. */
export function encodeSetupUrl(input: Readonly<{
  origin: string;
  path: string;
  coin: string;
  tag?: SetupTag | null;
  levels?: readonly number[];
  color?: string | null;
}>): string {
  const url = new URL(input.path, input.origin);
  url.searchParams.set('market', input.coin);
  if (input.tag && isSetupTag(input.tag)) url.searchParams.set('tag', input.tag);
  const cleanLevels = (input.levels ?? [])
    .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    .slice(0, MAX_SHARED_LEVELS);
  if (cleanLevels.length > 0) {
    url.searchParams.set('levels', cleanLevels.map((n) => String(Number(n.toPrecision(8)))).join(','));
  }
  if (input.color && HEX_RE.test(input.color)) {
    url.searchParams.set('color', input.color.slice(1).toLowerCase());
  }
  return url.toString();
}

/** Parses `?market=...&tag=...&levels=...&color=...` from `window.location.search`; returns null if no setup levels/tag present. */
export function parseSetupSearch(search: string): SharedSetup | null {
  const params = new URLSearchParams(search);
  const coin = params.get('market')?.trim() ?? '';
  if (!COIN_RE.test(coin)) return null;
  const rawTag = params.get('tag')?.trim().toLowerCase() ?? '';
  const tag = isSetupTag(rawTag) ? rawTag : null;
  const rawLevels = params.get('levels')?.trim() ?? '';
  const levels: number[] = [];
  if (rawLevels) {
    for (const part of rawLevels.split(',')) {
      if (levels.length >= MAX_SHARED_LEVELS) break;
      const n = Number(part.trim());
      if (Number.isFinite(n) && n > 0) levels.push(n);
    }
  }
  if (!tag && levels.length === 0) return null;
  const rawColor = params.get('color')?.trim() ?? '';
  const color = /^[0-9a-fA-F]{6}$/.test(rawColor) ? `#${rawColor.toLowerCase()}` : null;
  return { coin, tag, levels, color };
}
