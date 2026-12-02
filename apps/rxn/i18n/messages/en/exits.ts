/**
 * Words of a position's own TP and SL in the ticket: English, the source. With a position held on the ticket's market, the
 * ticket offers its TP and SL — on all of it or in parts, no new order and no free margin needed — beside the new order's
 * own box, named for the order. `{tp}`, `{sl}` — prices already written, or «—».
 */
const exits = {
  // Over the position's TP and SL in the ticket: they are the position's, not the order's.
  label: 'Position TP/SL',
  // The TP and SL standing on the position now: «TP 112,000 · SL —».
  line: 'TP {tp} · SL {sl}',
  // Opens the editor: none set yet, or some standing.
  add: 'Add',
  change: 'Change',
  // The new order's box while a position is held here: its TP and SL go with this order only.
  forOrder: 'TP/SL for this order',
};

export default exits;
