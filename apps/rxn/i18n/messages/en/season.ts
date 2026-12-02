/**
 * The points season before it opens: until a first day is named, rxn.gg says «soon» wherever it
 * speaks of the season — no dates, no week's number, no standings, no tables, and no word on trades made before it
 * opens. Said only while the build names no first day (`lib/network.ts` `RXN_SEASON_START`).
 */
const season = {
  // {n}: the season's number. The season's one name until it opens: the bar, the footer, the pages.
  soon: 'Season {n} — soon',
  // Where the season's name already stands beside it: the figures at the top of the phone's More.
  word: 'Soon',
  // rxn.gg/points and rxn.gg/leaderboard: what it will be, in a line; one way in under it (`points.openTerminal`).
  points: 'Points will follow the fees you pay on RXN, once the season opens.',
  leaderboard: 'RXN traders ranked by volume and PnL, once the season opens.',
  // To a search and a preview, in place of `meta.points` and `meta.leaderboard`; `alt` is the soon picture's words (`scripts/og.mjs`).
  meta: {
    points: {
      title: 'RXN Points | Season 1 — soon',
      description: 'RXN Points, Season 1: soon. Points will follow the builder fee paid on RXN. Points have no cash value.',
      alt: 'RXN Points — Season 1, soon: points will follow the builder fee paid on RXN. Points have no cash value.',
    },
    leaderboard: {
      title: 'RXN Leaderboard | Season 1 — soon',
      description: 'The RXN leaderboard, Season 1: soon. RXN traders ranked by volume and PnL, from Hyperliquid’s public data.',
      alt: 'RXN Leaderboard — Season 1, soon: RXN traders ranked by volume and PnL.',
    },
  },
};

export default season;
