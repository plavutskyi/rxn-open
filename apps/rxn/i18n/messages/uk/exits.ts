import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL позиції',
  line: 'TP {tp} · SL {sl}',
  add: 'Додати',
  change: 'Змінити',
  forOrder: 'TP/SL для цього ордера',
} satisfies Messages['exits'];

export default exits;
