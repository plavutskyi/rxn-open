/**
 * rxn.gg/giveaway: the monthly giveaway on X — how to enter, the month's dates and prize, how the winner is
 * drawn by a formula anyone can check, the past winners with their protocol, where it does not run, and the rules.
 * Honest words only: free to enter, never tied to a trade, the prize said only once it is set. {x} is RXN's X handle.
 * SHA-256 and the formula's names (seed, listHash) are shown as they are computed.
 */
const giveaway = {
  kicker: 'Giveaway on X',
  title: 'Monthly giveaway',
  // The page's preview and search words.
  description: 'Follow RXN on X, repost the giveaway post and mention it. One entry a day, free to enter, no trade. The winner is drawn by a public formula anyone can check.',
  lead: 'Follow {x}, repost the giveaway post and mention {x}. One entry a day. Free to enter: no purchase, no trade.',
  openX: 'Open {x} on X',
  current: 'This giveaway',
  noRound: 'The next giveaway, its dates and its prize are announced by {x}.',
  // {from}, {to}: «Dec 1», «Dec 31».
  dates: '{from} – {to}, UTC',
  // {time}: «Dec 31, 23:59 UTC».
  closes: 'Entries close {time}',
  freezes: 'List freezes {time}',
  phase: {
    soon: 'Opens soon',
    open: 'Open',
    closed: 'Closed · list freezes soon',
    frozen: 'List frozen · draw soon',
    drawn: 'Drawn',
  },
  prize: 'Prize',
  prizeSoon: 'Prize announced by {x}',
  entries: '{entries, plural, one {# entry} other {# entries}} from {accounts, plural, one {# account} other {# accounts}}',
  entriesSoFar: '{n, plural, one {# entry so far} other {# entries so far}}',
  commit: 'Seed hash, published before the start',
  seed: 'Seed, opened at the draw',
  listHash: 'Hash of the list',
  list: 'Every entry (text file)',
  beacon: 'Beacon, named before the start',
  beaconRound: 'drand quicknet round {round} · {time}',
  beaconValue: 'Beacon value, out after the freeze',
  check: 'Check this draw',
  winner: 'Winner',
  winners: 'Winners',
  // {n}: 1, 2…
  place: 'Place {n}',
  // {handle}: «@name»; {reason}: one of `reasons`.
  passed: '{handle} is out ({reason}); the place passed to the next one drawn.',
  // The link beside a place that passed on: the winner's own post or reply on X that took them out.
  proof: 'The winner’s post on X',
  how: {
    title: 'How to enter',
    follow: 'Follow {x}',
    followLine: 'On X. An account that does not follow at the draw is out.',
    repost: 'Repost the giveaway post',
    repostLine: 'The month’s post, pinned on {x}.',
    mention: 'Mention {x}',
    mentionLine: 'In a reply to the post or a quote of it.',
    oneDay: 'One entry per account a day: enter again on another day for one more entry. One account per person.',
  },
  fair: {
    title: 'How the winner is drawn',
    line1: 'Before the giveaway opens, RXN makes a secret seed and publishes its SHA-256 hash. From then on the seed cannot be changed.',
    line2: 'After the close the list of entries freezes and is published whole with its hash. Only then comes the beacon: the random number of a drand round (League of Entropy), named before the start, that no one, RXN included, can know in advance.',
    line3: 'The formula draws from the seed, the beacon and the list together: anyone who runs it gets the same result. No one can steer it: the seed was fixed before the first entry, and the list before the beacon came out.',
    line4: 'RXN reads nothing from X by machine. Entries are copied by hand from the post’s reposts and replies, and the whole list is published, so you can find yours.',
    formula: 'The formula',
    check: 'Check it yourself',
    checkLine: 'Download the list, put the seed, the beacon, the hash of the list and the number of places in, and run:',
  },
  past: {
    title: 'Past winners',
    none: 'No giveaway has been drawn yet.',
    protocol: 'Protocol',
    holds: 'Each note carries the hash of the one before. The chain checks.',
    broken: 'The chain of hashes does not check.',
  },
  closed: {
    title: 'Where it does not run',
    line: 'You cannot enter or win if you live in, or are a resident of:',
    ukraine: 'the Russian-occupied regions of Ukraine',
    law: 'or anywhere the law does not allow a giveaway like this. The list follows our',
    link: 'Restricted Jurisdictions',
  },
  rules: {
    title: 'Rules',
    free: 'Free to enter: no purchase, no deposit, no trade. Trading on RXN does not raise your chances.',
    age: '18 or older. One account per person: if one person enters with more, all of them are out.',
    staff: 'RXN and its team cannot win.',
    winner: 'The winner is announced by {x} and asked for a wallet address in a reply on X. With no answer in 7 days, the place passes to the next one drawn.',
    out: 'After the draw a winner is out only for what anyone can check on X: no answer in 7 days, the prize declined, or their own word that they live where the giveaway does not run. For the last two, the winner’s post, made after the giveaway opened, is linked beside the place passed on.',
    safe: 'RXN never asks for a seed phrase, a private key or a payment to send a prize. Anyone who does is not RXN.',
    checked: 'The prize is sent once the winner is checked against these rules.',
    x: 'This giveaway is run by RXN. It is not sponsored, endorsed or administered by X.',
  },
  reasons: {
    rules: 'did not follow the rules',
    accounts: 'more than one account',
    country: 'lives where it does not run',
    staff: 'RXN team',
    answer: 'no answer in 7 days',
    declined: 'declined the prize',
  },
  // The protocol: each step of a round, as facts. {commit}, {listHash}, {seed}, {beacon}: 64 hex digits; {round}: drand’s round number.
  protocol: {
    open: 'Opened for {from} – {to}, {winners, plural, one {# winner} other {# winners}}. Seed hash {commit}.',
    beacon: 'Beacon: drand round {round}.',
    prize: 'Prize set: {prize}.',
    prizeNone: 'Prize cleared.',
    entries: 'Entries for {day}: {added} added, {repeats} repeats (paste {batch}).',
    undo: 'Paste {batch} taken back: {removed} entries removed.',
    out: '{handle} taken out: {reason}.',
    outPlace: '{handle} out of place {place}: {reason}.',
    // {url}: the winner's post on X, as x.com/<handle>/status/<number>.
    proof: 'The winner’s post on X: {url}.',
    back: '{handle} back in.',
    freeze: 'List frozen: {entries} entries of {accounts} accounts. Hash of the list {listHash}.',
    draw: 'Drawn with the seed {seed} and the beacon of drand round {round}, {beacon}.',
    more: 'Place {place} drawn: {handle}.',
  },
};

export default giveaway;
