import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'Pozisyon TP/SL',
  line: 'TP: {tp} · SL: {sl}',
  add: 'Ekle',
  change: 'Değiştir',
  forOrder: 'Bu emrin TP/SL’si',
} satisfies Messages['exits'];

export default exits;
