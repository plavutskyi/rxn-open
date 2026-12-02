import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL позиции',
  line: 'TP {tp} · SL {sl}',
  add: 'Добавить',
  change: 'Изменить',
  forOrder: 'TP/SL для этого ордера',
} satisfies Messages['exits'];

export default exits;
