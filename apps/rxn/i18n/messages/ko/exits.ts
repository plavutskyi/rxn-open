import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: '포지션 TP/SL',
  line: '익절 {tp} · 손절 {sl}',
  add: '추가',
  change: '변경',
  forOrder: '이 주문의 TP/SL',
} satisfies Messages['exits'];

export default exits;
