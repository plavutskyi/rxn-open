import type { BlockId } from '@/lib/blocks';

/** Each block's glyph for its head and the «Add block» menu: one stroke on a 16 grid, in the frame's orange. */
const PATHS: Readonly<Record<BlockId, string>> = {
  chart: 'M3 13V8M7 13V3M11 13V6',
  book: 'M2 4h8M2 8h12M2 12h6',
  trade: 'M2 11l4-4 3 3 5-6',
  positions: 'M2.5 5.5h11v8h-11zM6 5.5V3h4v2.5M2.5 9h11',
  markets: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z',
  funding: 'M3.5 12.5l9-9M5 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM11 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  journal: 'M4 11V7a4 4 0 0 1 8 0v4l1.25 1.5H2.75zM6.5 14.25h3',
};

export function BlockGlyph({ id }: { id: BlockId }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[id]} />
    </svg>
  );
}
