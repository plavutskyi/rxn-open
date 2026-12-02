import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL posisi',
  line: 'TP {tp} · SL {sl}',
  add: 'Tambah',
  change: 'Ubah',
  forOrder: 'TP/SL untuk order ini',
} satisfies Messages['exits'];

export default exits;
