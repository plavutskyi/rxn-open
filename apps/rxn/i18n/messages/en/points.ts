/** rxn.gg/points and the season's shared parts: the page, the season switch, the empty season, the share window. */
const points = {
  title: 'Points',
  season: 'Season {n}',
  // The note wherever points show: its force stays in every language.
  disclaimer: 'Points have no cash value. Rules may change.',
  // How points are earned, behind the season's «i» and in the docs.
  rules: {
    fee: 'Points follow the builder fee you pay on RXN: 1 point for every $0.001. Volume alone counts for nothing.',
    guard: 'Opening with Guard on, and closing on RXN a position opened on RXN five minutes or more before, count 1.25×.',
    postOnly: 'Post-only fills with no fee count a tenth, up to 500 a day.',
    washed: 'Trades against yourself or another RXN wallet, ping-pong with one counterparty, or a big share of a thin market get none — also when found later, so a total can go down.',
    source: 'Counted from Hyperliquid’s public data on RXN’s fills.',
    referrals: 'Referrals are not live yet.',
  },
  // The snapshot's week: {from} and {to} are short dates, «Nov 2»; {day} a short day, «Mon, Nov 9».
  week: 'Week {week} of {weeks} · {from} – {to}',
  firstOn: 'Week {week} of {weeks} · first standings {day}',
  firstSoon: 'Week {week} of {weeks} · first standings soon',
  // The post that goes with a points card. No promise.
  post: 'Season {season} on RXN: {points, plural, other {# points}}, rank #{rank} of {of} after week {week} of {weeks}.',
  how: 'How points work',
  points: 'Points',
  leaderboard: 'Leaderboard',
  emptyLine: 'Trade on RXN this week and you are on the first table.',
  openTerminal: 'Open the terminal',
  yourPoints: 'Your points',
  wallet: 'Wallet',
  check: 'Check',
  notAddress: 'That is not a wallet address.',
  unit: 'points',
  // Beside a wallet's points: the word for that many.
  unitOf: '{count, plural, one {point} other {points}}',
  rank: 'Rank',
  of: 'of {n}',
  thisWeek: 'This week',
  share: 'Share',
  none: 'No points for {who} in this snapshot yet.',
  top: 'Top wallets',
  card: {
    // The card's own lines: {gain} like «+1,250».
    kicker: 'SEASON {season} · POINTS',
    rank: 'Rank #{rank} of {of}',
    gain: '{gain} this week',
    about: 'About this card',
    aboutLine: 'Drawn in your browser; nothing is sent to RXN. The card never names your wallet, but the standings are public by address, so its numbers can be matched to it.',
    close: 'Close',
    shape: 'Shape',
    postX: 'Post on X',
    copy: 'Copy image',
    download: 'Download',
    failed: 'The picture could not be made in this browser',
    copied: 'Image copied',
    pasteIt: 'Image copied — paste it into your post',
    addIt: 'Download the image and add it to your post',
    noCopy: 'Copy did not work here — use Download',
    saved: 'Saved',
  },
};

export default points;
