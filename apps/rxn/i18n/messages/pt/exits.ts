import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL da posição',
  line: 'TP {tp} · SL {sl}',
  add: 'Adicionar',
  change: 'Alterar',
  forOrder: 'TP/SL desta ordem',
} satisfies Messages['exits'];

export default exits;
