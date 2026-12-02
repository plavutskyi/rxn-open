/**
 * The account's mode on Hyperliquid, said plainly: a card on rxn.gg/portfolio and a line at the ticket's foot.
 * Facts of Hyperliquid's own docs only (`engine/account-mode.ts`): no advice to switch, no word on which mode is better.
 */
const mode = {
  title: 'Account mode',
  // Hyperliquid's three modes, as its docs name them.
  name: { standard: 'Standard', unified: 'Unified account', portfolio: 'Portfolio margin' },
  // One sentence each: what the mode means for the account's margin.
  means: {
    standard: 'Each perp venue keeps its own balance, apart from spot: a position draws margin only from its venue’s balance.',
    unified: 'One balance per token, in spot: its USDC is the margin for Hyperliquid’s perps and for every venue that settles in USDC.',
    portfolio: 'Spot and perps are margined as one portfolio: tokens such as HYPE and BTC count toward margin, at part of their value.',
    // {name}: Hyperliquid's own word for a mode RXN does not describe, «dexAbstraction».
    other: 'Hyperliquid calls this mode “{name}”. RXN counts its margin as a standard account’s, venue by venue.',
  },
  // The facts of the account's own mode, as rows.
  fact: {
    venues: 'HIP-3 and predictions',
    venuesApart: 'Each HIP-3 venue keeps its own balance; predictions are bought from spot.',
    venuesShared: 'Venues and predictions in USDC share the one USDC balance; one in another token uses that token.',
    liquidation: 'Liquidation',
    byVenue: 'Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin.',
    // {ratio}: «95%».
    byAccount: 'Part by part, past a {ratio} margin ratio',
    actions: 'Actions a day',
    // {n}: «50,000».
    upTo: 'Up to {n}',
    noCap: 'No daily cap',
    limits: 'Limits',
    capped: 'When Hyperliquid’s caps are hit, the account falls back to margining without portfolio margin.',
  },
  // One tap away: the three modes side by side — this account's facts, what each other mode would change.
  others: 'How the modes differ',
  this: 'this account',
  change: {
    money: {
      venue: 'Each perp venue keeps its own balance, apart from spot.',
      token: 'One balance per token, in spot, for every venue in that token.',
      portfolio: 'Spot and perps are margined as one portfolio.',
    },
    collateral: {
      none: 'Only a venue’s own token counts toward its margin.',
      some: 'Tokens such as HYPE and BTC count toward margin, at part of their value.',
    },
    liquidation: {
      venue: 'Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin.',
      // {ratio}: «95%».
      account: 'Past a {ratio} margin ratio, the account can be liquidated, part by part.',
    },
    actions: {
      none: 'No daily cap on actions.',
      // {n}: «50,000».
      limit: 'Up to {n} actions a day.',
    },
  },
  set: 'A setting of the account on Hyperliquid, read here. RXN’s keys never change it.',
  docs: 'Hyperliquid’s docs',
  // The ticket's foot: «Account mode» beside the name, its sentence behind the «i».
  about: 'What this mode means',
  more: 'Your mode on Portfolio',
};

export default mode;
