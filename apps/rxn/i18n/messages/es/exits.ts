import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL de la posición',
  line: 'TP {tp} · SL {sl}',
  add: 'Añadir',
  change: 'Cambiar',
  forOrder: 'TP/SL de esta orden',
} satisfies Messages['exits'];

export default exits;
