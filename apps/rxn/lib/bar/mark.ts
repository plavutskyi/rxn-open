/** RXN's mark at header (28) or footer (24) size: the flat strokes of components/Mark.tsx, as markup. Pure. */
export function mark(size: 28 | 24): string {
  const [edge, short, long] = size === 28 ? [2.5, 7, 8] : [3, 8, 9];
  return `<svg width="${size}" height="${size}" viewBox="-4 -4 72 72" aria-hidden="true"><path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" stroke-width="${edge}"/><path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" stroke-width="${short}"/><path d="M12 52L62 2" stroke="#FF681C" stroke-width="${long}"/></svg>`;
}
