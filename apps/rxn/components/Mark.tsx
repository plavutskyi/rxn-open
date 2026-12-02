import { useId } from 'react';

/**
 * RXN's mark, «the cross» without a dot: a tile with cut corners on the 64 grid, a short violet leg (the short) broken
 * in the middle, and a long orange leg (the long) that leaves the tile up and to the right. Large, the edge and both
 * legs are gradients; at header size and below the same paths stand in flat colour, and at 16 px the short leg goes.
 */

const TILE = 'M14 4H60V50L50 60H4V14Z';
const SHORT = 'M17 17L27 27M37 37L47 47';
const LONG = 'M12 52L62 2';

type Variant = 'full' | 'head' | 'small' | 'tiny';

function variantFor(size: number): Variant {
  if (size >= 40) return 'full';
  if (size >= 26) return 'head';
  if (size >= 18) return 'small';
  return 'tiny';
}

/** Flat strokes per size, from the brand sheet: tile edge, short leg, long leg. */
const FLAT: Record<Exclude<Variant, 'full'>, readonly [number, number, number]> = {
  head: [2.5, 7, 8],
  small: [3, 8, 9],
  tiny: [4, 0, 11],
};

export function Mark({ size = 28, title }: { size?: number; title?: string }) {
  const id = useId().replace(/:/g, '');
  const variant = variantFor(size);
  const a11y = title ? { role: 'img' as const, 'aria-label': title } : { 'aria-hidden': true as const };
  if (variant === 'full') {
    return (
      <svg width={size} height={size} viewBox="-4 -4 72 72" {...a11y}>
        <defs>
          <linearGradient id={`${id}e`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#9945FF" />
            <stop offset=".6" stopColor="#C9A2FF" />
            <stop offset="1" stopColor="#FFE7C2" />
          </linearGradient>
          <linearGradient id={`${id}l`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#FF681C" />
            <stop offset=".7" stopColor="#FFB23F" />
            <stop offset="1" stopColor="#FFE7C2" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#C9A2FF" />
            <stop offset="1" stopColor="#9945FF" />
          </linearGradient>
        </defs>
        <path d={TILE} fill="#0B0A14" stroke={`url(#${id}e)`} strokeWidth="2" />
        <path d={SHORT} stroke={`url(#${id}s)`} strokeWidth="6.5" strokeLinecap="square" />
        <path d={LONG} stroke={`url(#${id}l)`} strokeWidth="7.5" strokeLinecap="square" />
      </svg>
    );
  }
  const [edge, short, long] = FLAT[variant];
  return (
    <svg width={size} height={size} viewBox="-4 -4 72 72" {...a11y}>
      <path d={TILE} fill="#0B0A14" stroke="#C9A2FF" strokeWidth={edge} />
      {short > 0 && <path d={SHORT} stroke="#9945FF" strokeWidth={short} />}
      <path d={LONG} stroke="#FF681C" strokeWidth={long} />
    </svg>
  );
}

