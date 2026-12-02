/**
 * Words of Hyperliquid's own rules on a market: English, the source. The marks beside a market's name — a
 * hyperp, isolated margin only, an account set to reduce-only or off a venue's list — one sentence behind each, why an
 * order is not sent where Hyperliquid itself would refuse it, where a HIP-3 venue takes cross margin, and a TWAP that is
 * not sending. Facts as the venue gives them, never advice: no word here says a market is safe or a trade is good.
 * `{lev}` — leverage already written («3×»), `{dex}` — a venue's short name («xyz»), `{cross}` and `{n}` — how
 * many markets.
 */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Isolated only',
    reduceOnly: 'Reduce-only',
    notPermitted: 'Not permitted',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'No outside price to follow: the oracle is an 8-hour average of its own mark, so funding can run hard against a crowded side.',
    hyperpTerms: 'Isolated margin only, up to {lev}.',
    isolated: 'Hyperliquid takes isolated margin only on this market.',
    strict: 'Isolated margin only, and margin stays in until the position closes.',
    reduceOnly: 'This account is set to reduce-only on {dex}: only orders that reduce a position go.',
    removed: '{dex} takes orders only from accounts its deployer approved, and this account’s approval was removed.',
    notApproved: '{dex} takes orders only from accounts its deployer approved, and this account is not on its list.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'Cross margin is not available on this market: Hyperliquid takes isolated margin only here.',
    marginStays: 'Margin cannot be taken out of this position: it comes back as the position closes.',
  },
  // How an order that only closes or reduces goes where the venue takes nothing that opens from this account.
  send: {
    reduceOnly: 'Goes as reduce-only: on {dex} this account may only reduce, so the order cannot open past the position.',
    rest: 'Goes as reduce-only: it closes what is held, and the part past the position does not open.',
    unread: 'Goes as reduce-only: the position was not read, so the order only closes what is held.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'The order that opens on {coin} was not sent, because this account may only reduce on {dex}; the rest of the action went.',
    notApproved: 'The order that opens on {coin} was not sent, because {dex} has not approved this account; the rest of the action went.',
    removed: 'The order that opens on {coin} was not sent, because {dex} removed this account’s approval; the rest of the action went.',
    cross: 'The order that opens on {coin} was not sent, because Hyperliquid takes isolated margin only on this market; the rest of the action went.',
    other: 'The order that opens on {coin} was not sent, because Hyperliquid’s own rules refuse it there; the rest of the action went.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Margin',
    cross: 'Cross on all markets',
    isolated: 'Isolated only',
    mixed: 'Cross on {cross} of {n, plural, one {# market} other {# markets}}',
    rest: 'isolated only on the rest',
    about: 'On a HIP-3 venue the deployer opens cross margin market by market.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Held at its price limit',
    heldNote: 'Past the limit its orders do not fill; it sends again when the price comes back.',
    waiting: 'Waiting for its trigger',
  },
};

export default venueRules;
