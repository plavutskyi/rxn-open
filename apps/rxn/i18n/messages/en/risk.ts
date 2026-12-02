/**
 * The risk of the whole account: a card on rxn.gg/portfolio and a mark beside the account's value in the
 * terminal. Every figure is the engine's (`engine/risk.ts`); the words say facts at the prices a move lands on — no
 * advice, no word on what to do.
 */
const risk = {
  title: 'Risk',
  // The chip: the account's state, from the first liquidation.
  state: { none: 'No positions', clear: 'Clear', watch: 'Watch', near: 'Near liquidation', ratio: 'By margin ratio', partial: 'Incomplete' },
  // The one number: how far prices may move before anything is liquidated.
  room: 'Until the first liquidation',
  // {what}: a market, «BTC»; {move}: «−7.4%».
  roomPosition: 'if {what} alone moves {move}',
  // {what}: a class, «Crypto».
  roomClass: 'if {what} prices move {move} together',
  roomAll: 'if every price moves {move} together',
  roomNone: 'No price move of up to 100% liquidates a position.',
  roomUnknown: 'Some positions’ terms did not load: their liquidation is not counted yet.',
  noPositions: 'No open positions on any venue.',
  // {ratio}: «95%».
  ratioLine: 'Portfolio margin has no liquidation price: past a {ratio} margin ratio, Hyperliquid liquidates the account part by part.',
  // The account at a glance.
  exposure: 'Exposure',
  net: 'Net',
  fundingDay: 'Funding a day',
  // The stress test.
  stress: 'Stress test',
  scopePick: 'What moves',
  movePick: 'By how much',
  all: 'All prices',
  change: 'Change',
  after: 'Account after',
  liquidated: 'Liquidated',
  nothing: 'Nothing',
  unsaid: 'Unknown',
  // {what}: «Crypto», «All prices»; {move}: «−10%».
  stressLine: '{what} {move}: at these prices, before any liquidation.',
  // Tables.
  classes: 'By class',
  positions: 'By position',
  col: { cls: 'Class', market: 'Market', long: 'Long', short: 'Short', net: 'Net', share: 'Share', value: 'Value', distance: 'To liquidation', funding: 'Funding a day', alone: '{move} alone' },
  side: { long: 'Long', short: 'Short' },
  fate: { holds: 'Holds', liquidated: 'Liquidated', unsaid: 'Unknown', apart: '—' },
  noLiquidation: 'None',
  // {usd}: «$2,500.00».
  spot: 'Spot tokens {usd}',
  cls: { crypto: 'Crypto', stocks: 'Stocks', indices: 'Indices', preipo: 'Pre-IPO', commodities: 'Commodities', fx: 'FX', rates: 'Rates', other: 'Other', unread: 'Not classified' },
  // Behind the tap: how it is counted.
  details: 'How it is counted',
  how1: 'Liquidation prices are Hyperliquid’s own, each position with the rest standing still.',
  how2: 'Cross positions share their venue’s balance (on a unified account, their token’s) and are liquidated together.',
  how3: 'The stress test moves every price you pick at once and counts that shared balance whole.',
  how4: 'Maintenance margin follows each market’s margin tiers; an isolated position stands on its own margin.',
  how5: 'Funding is this hour’s rate for 24 hours, on the oracle price. Spot tokens count in Crypto; dollars do not.',
  how6: 'Figures are at the moved prices, before any liquidation, which can cost all the margin behind a position.',
  pools: 'Shared balances',
  pool: 'Balance',
  headroom: 'Can lose now',
  // {move}: «−10%».
  headroomAfter: 'Left at {move}',
  // {venue}: «Hyperliquid», «XYZ».
  poolVenue: '{venue} cross',
  // {token}: «USDC».
  poolToken: '{token}, every venue',
  // A unified account's balance whose token has no name in the read.
  poolUnified: 'Unified balance',
  unknown: 'Unknown',
  unread: 'Not every venue answered: positions there are not counted.',
  notesUnread: 'Hyperliquid’s notes on HIP-3 markets did not load: their class waits for the next read.',
  marketsUnread: 'Not every market’s terms loaded: funding and the stress test there wait for the next read.',
  // The terminal: beside the account's value.
  // {state}: «Watch».
  badge: 'Risk: {state}',
  open: 'Risk on Portfolio',
};

export default risk;
