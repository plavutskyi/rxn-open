/**
 * Words of an order held for RXN's fee shares: English, the source. When this site shares RXN's fee with an
 * author, an agent's creator or a partner and the shares set for an order come to more than the ceiling the site set
 * (or the whole fee), an order that opens is not sent — sent without the shares, whoever they were for would lose them
 * and nobody would see. A close, TP and SL, every order that only reduces and a sale of spot or of an outcome's shares
 * still go; of one action that both closes and opens, what closes goes and what opens is held (`split`). `{who}` — whose
 * shares, already said from `who`; `{total}` and `{limit}` — percent of RXN's fee, numbers. No promise: nothing here says
 * what anyone earns.
 */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Not sent: shares of RXN’s fee for {who} come to {total}%, over the {limit}% ceiling set for this site. Sent without them, the shares would be lost unseen. Closing a position and selling what you hold still work.',
    whole: 'Not sent: shares of RXN’s fee for {who} come to {total}%, more than the whole fee. Sent without them, the shares would be lost unseen. Closing a position and selling what you hold still work.',
    // Of one action: its orders that close went, its orders that open were held — `{held}` is `ceiling` or `whole`, said already.
    split: 'The orders that close went, without the shares; the orders that open were held. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'the author',
    agent: 'the agent’s creator',
    partner: 'the partner',
    order: 'this order',
    two: '{a} and {b}',
    three: '{a}, {b} and {c}',
  },
};

export default subBuilders;
