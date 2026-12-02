import type { LinkColor } from './contract.ts';

/**
 * The desk's one language of colour: what each colour means is the same in every window — the order book, its tape and
 * cluster columns, the tape and clusters windows, the chart, the quotes and the alerts — and no two meanings share one.
 *
 * | Meaning | Colour |
 * | --- | --- |
 * | a buy, a bid, a price going up | the site's long green |
 * | a sale, an ask, a price going down | the site's short red |
 * | the person's own position (its line, its entry, its dot in a list) | amber |
 * | the person's own resting orders | white |
 * | a large resting order (a wall) and a large trade | cyan |
 *
 * The link groups' colours (`LINK_HEX`) are none of these: a colour on a tab never reads as a side, a position or a wall.
 * Pure: a canvas reads the hex values, a stylesheet the same values as its custom properties (`--desk-*`).
 */
export const DESK_COLORS = {
  buy: '#14f195',
  sell: '#ff4b3a',
  position: '#ffb23f',
  orders: '#eef1ff',
  big: '#4fd1ff',
} as const;

export type DeskColor = keyof typeof DESK_COLORS;

/** The link groups' colours, by name. */
export const LINK_HEX: Readonly<Record<LinkColor, string>> = {
  orange: '#ff681c',
  violet: '#9945ff',
  pink: '#ff4fd8',
  blue: '#4c6bff',
  steel: '#8592b5',
  sand: '#c9b28f',
};

/** A colour with an alpha, for a canvas: «#14f195» and 0.2 → «rgba(20, 241, 149, 0.2)». */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = Number.parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, alpha))})`;
}
