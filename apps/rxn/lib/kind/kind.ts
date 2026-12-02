/**
 * Perpetuals and Spot as two tabs of one terminal: rxn.gg/trade and rxn.gg/spot each show the same two tabs at the same
 * place in the market's row — the one on screen lit, the other a link to the same market there — and beside them «open
 * the other in its own window», for a second monitor. A window opened so is the other's companion: it follows the
 * market picked in the window it came from, until the person picks another in it.
 *
 * Here — the pure part: the addresses, the window a companion opens in, where it stands on the screens, and what a
 * window does with what another said. Relative imports only: `node --test` imports this module directly.
 */

export type Kind = 'perps' | 'spot';

export const otherKind = (kind: Kind): Kind => (kind === 'perps' ? 'spot' : 'perps');

/**
 * The name of a companion's window: `window.open` finds the same window by it, so a second press brings the one already
 * open instead of opening another. Never the prefix of a block's own window (`lib/trading/key.ts`
 * `BLOCK_WINDOW_PREFIX`): a companion is a whole page and signs as any page does.
 */
export const WINDOW_NAME: Readonly<Record<Kind, string>> = { perps: 'rxn-kind-perps', spot: 'rxn-kind-spot' };

/** Whether a window of this name, showing `kind`, was opened as that kind's companion. */
export const isCompanion = (name: string | null | undefined, kind: Kind): boolean => name === WINDOW_NAME[kind];

/**
 * A tab's address: the terminal on a perp (`/trade?market=BTC`), the spot on a pair by the name a person knows
 * (`/spot/BTC`); with no market, the page as it opens by itself. `prefix` — the page's language (`''`, `/uk`).
 */
export function kindHref(kind: Kind, prefix: string, market: string | null): string {
  const name = market && /^[A-Za-z0-9@._:/-]{1,40}$/.test(market) ? market : null;
  if (kind === 'spot') return `${prefix}/spot${name ? `/${encodeURIComponent(name)}` : ''}`;
  return `${prefix}/trade${name ? `?market=${encodeURIComponent(name)}` : ''}`;
}

export type Area = Readonly<{ left: number; top: number; width: number; height: number }>;

/** The least a companion's window is worth opening at, and the most it takes on the screen it shares with its opener. */
const LEAST = { width: 1024, height: 640 } as const;
const MOST = { width: 1440, height: 900 } as const;

/**
 * Where a companion's window opens: on another screen when the person has one and the browser told us of it (`others`,
 * the work areas of the screens the opener is not on) — the whole of the nearest; else on the opener's own screen
 * (`here`), a window of a terminal's size, set off from its corner so both are seen to be there.
 */
export function companionArea(here: Area, others: readonly Area[] = []): Area {
  const other = [...others].filter((a) => a.width >= 800 && a.height >= 500).sort((a, b) => Math.abs(a.left - here.left) + Math.abs(a.top - here.top) - (Math.abs(b.left - here.left) + Math.abs(b.top - here.top)))[0];
  if (other) return { left: other.left, top: other.top, width: other.width, height: other.height };
  const width = Math.round(Math.min(MOST.width, Math.max(Math.min(LEAST.width, here.width), here.width - 120)));
  const height = Math.round(Math.min(MOST.height, Math.max(Math.min(LEAST.height, here.height), here.height - 80)));
  return { left: Math.round(here.left + Math.max(0, here.width - width)), top: Math.round(here.top + Math.max(0, (here.height - height) / 2)), width, height };
}

/** `window.open`'s third word for an area: a window of its own, not a tab. */
export const windowFeatures = (area: Area): string => `popup=yes,left=${area.left},top=${area.top},width=${area.width},height=${area.height}`;

/** The channel the two pages speak on, in one browser. */
export const KIND_CHANNEL = 'rxn.kind.v1';

/**
 * What a page says when its market changes, and when asked (`hello`): which page it is and the perp its market stands
 * beside — the terminal's own market, or the perp of the spot's pair; null where there is none.
 */
export type KindWord = Readonly<{ k: 'market'; kind: Kind; perp: string | null; from: string } | { k: 'hello'; kind: Kind; from: string }>;

const PERP = /^[A-Za-z0-9._-]{1,24}(?::[A-Za-z0-9._-]{1,24})?$/;

/** A word heard on the channel as one of ours; null for anything else. */
export function kindWordOf(data: unknown): KindWord | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if ((d.kind !== 'perps' && d.kind !== 'spot') || typeof d.from !== 'string' || d.from.length === 0 || d.from.length > 64) return null;
  if (d.k === 'hello') return { k: 'hello', kind: d.kind, from: d.from };
  if (d.k !== 'market') return null;
  if (d.perp !== null && (typeof d.perp !== 'string' || !PERP.test(d.perp))) return null;
  return { k: 'market', kind: d.kind, perp: d.perp as string | null, from: d.from };
}

/**
 * The perp a companion goes to on hearing `word`: only a companion that still follows (`linked`), only what the other
 * kind's page said, never its own echo, and only a market it is not already on. Null — it stays where it is.
 */
export function followOf(here: Readonly<{ kind: Kind; id: string; companion: boolean; linked: boolean; perp: string | null }>, word: KindWord | null): string | null {
  if (!word || word.k !== 'market' || !here.companion || !here.linked) return null;
  if (word.from === here.id || word.kind === here.kind || word.perp === null) return null;
  return word.perp === here.perp ? null : word.perp;
}
