import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL của vị thế',
  line: 'TP {tp} · SL {sl}',
  add: 'Thêm',
  change: 'Đổi',
  forOrder: 'TP/SL cho lệnh này',
} satisfies Messages['exits'];

export default exits;
