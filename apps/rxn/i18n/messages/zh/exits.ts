import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: '仓位止盈/止损',
  line: '止盈 {tp} · 止损 {sl}',
  add: '添加',
  change: '修改',
  forOrder: '本单止盈/止损',
} satisfies Messages['exits'];

export default exits;
