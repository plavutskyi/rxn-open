import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'ポジションのTP/SL',
  line: 'TP {tp} · SL {sl}',
  add: '追加',
  change: '変更',
  forOrder: 'この注文のTP/SL',
} satisfies Messages['exits'];

export default exits;
