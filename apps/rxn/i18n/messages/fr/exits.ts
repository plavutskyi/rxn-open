import type { Messages } from '../index.ts';

/** A position's own TP and SL in the ticket: the same keys as English's (`../en/exits.ts`). */
const exits = {
  label: 'TP/SL de la position',
  line: 'TP {tp} · SL {sl}',
  add: 'Ajouter',
  change: 'Modifier',
  forOrder: 'TP/SL de cet ordre',
} satisfies Messages['exits'];

export default exits;
