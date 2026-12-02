/**
 * rxn.gg/rewards/missions: missions, XP and levels. Every word the page says of its own. Honest words only: XP
 * is never for the number of trades or volume, a click credits nothing until the server has checked the fact, nothing of
 * money is given — AI credits, USDC and chests are «soon» — and «not yet» is said with its reason as plainly as «done».
 * «XP», «Verify», «Guard», «Daily Call», «Demo» and «Telegram» are names and stay as written.
 */
const missions = {
  kicker: 'Missions',
  title: 'Learn, protect, keep at it',
  // The page's preview and search words.
  description: 'Missions on RXN: XP for lessons, Daily Call and protecting your trades — a stop from the opening, Guard, a week with no liquidation. Never for the number of trades or volume.',
  lead: 'XP for lessons, Daily Call and protected trades. Never for volume.',
  // The level card.
  level: 'Level {n}',
  // {n}: the level; {have}, {need}: XP so far and the next level's threshold — for a screen reader, in one line.
  levelLine: 'Level {n} · {have} of {need} XP',
  // {have}, {need}: XP so far and the next level's threshold.
  bar: '{have} of {need} XP',
  // {n}: XP left; {level}: the next level's number.
  toNext: '{n} XP to level {level}',
  top: 'The top level',
  xp: '{n} XP',
  streak: 'Daily Call streak: {n, plural, one {# day} other {# days}}',
  freezes: '{n, plural, one {# freeze} other {# freezes}}',
  // Sign-in, once a season on a browser.
  sign: 'Sign in with wallet',
  checkWallet: 'Check your wallet…',
  // The wallet is connected and not signed in yet: one press asks it for the one signature.
  continueSign: 'Continue — sign in',
  // {name}: the wallet's name.
  connectWith: 'Connect {name}',
  noWallet: 'No wallet found in this browser. Install one, or open this page in your wallet’s browser.',
  signFine: 'No transaction, no approval, no gas.',
  // {wallet}: «0x7777…7777».
  signedAs: 'Signed in as {wallet}',
  // Missions in their groups; «Invite» is also the invitation's button.
  groups: {
    start: 'Start',
    learn: 'Learn',
    daily: 'Daily',
    demo: 'Demo',
    invite: 'Invite',
  },
  // A group's count of missions done. {have}, {need}: numbers.
  count: '{have} of {need}',
  // The missions RXN cannot check from the server yet, in one quiet line.
  demoSoon: 'Soon: XP for a Demo trade with a stop and for a plan before one.',
  list: {
    'first-stop': 'First stop from the opening',
    'first-stopLine': 'Close a trade whose own stop stood from the moment it opened. Guard does not count as your stop.',
    'first-guard': 'First trade with Guard',
    'first-guardLine': 'Open a trade with RXN’s Guard set from the opening.',
    telegram: 'Join RXN on Telegram',
    // {channel}: «@rxn_gg».
    telegramLine: 'Be in the {channel} channel. Log in with Telegram to check it.',
    'lesson-first-trade': 'Lesson: your first perp trade',
    'lesson-stop': 'Lesson: a stop sized by risk',
    'lesson-costs': 'Lesson: what a trade costs',
    lessonLine: 'Read the lesson, then answer three questions. Passing also adds a Daily Call freeze.',
    'daily-today': 'Answer today’s Daily Call',
    'daily-todayLine': 'Once a day, with this wallet signed in on Daily Call.',
    'daily-7': 'A 7-day Daily Call streak',
    'daily-7Line': 'Answer 7 days in a row, right or wrong.',
    'week-clean': 'A week with no liquidation',
    'week-cleanLine': 'Last week, Monday to Sunday UTC: at least one trade closed, none liquidated.',
    'demo-stop': 'A Demo trade with a stop',
    'demo-stopLine': 'Open a trade in Demo with a stop from the opening.',
    'demo-plan': 'A plan before a Demo trade',
    'demo-planLine': 'Write the three lines of a plan before a trade in Demo.',
    invite: 'Invite a friend',
    inviteLine: 'A friend who takes your link, deposits $100 or more and trades on 2 different days. Up to 5 friends.',
  },
  // How often a mission counts.
  once: 'Once',
  daily: 'Every day',
  weekly: 'Every week',
  perFriend: 'Per friend',
  // The states of Verify.
  verify: 'Verify',
  checking: 'Checking…',
  done: 'Done',
  doneToday: 'Done today',
  doneWeek: 'Done this week',
  // {n}: XP written.
  credited: 'Counted: +{n} XP',
  creditedFreeze: 'Counted: +{n} XP and a Daily Call freeze',
  already: 'Already counted.',
  notYet: 'Not yet',
  openLesson: 'Open the lesson',
  answer: 'Check my answers',
  // The reasons of «not yet», each in words. {have}, {need}: numbers.
  reasons: {
    'no-trades': 'No trades on Hyperliquid from this wallet yet.',
    'no-closed': 'No closed trade yet: the mission counts once a trade is closed.',
    'no-stop': 'No closed trade had its own stop from the opening.',
    'orders-unread': 'Hyperliquid did not give this wallet’s orders. Try again in a minute.',
    'orders-old': 'Your trades are older than the orders Hyperliquid keeps. A new trade with a stop will count.',
    'no-guard': 'No trade had Guard set from its opening.',
    'no-week-trades': 'No trade closed last week.',
    liquidated: 'A trade was liquidated last week.',
    'wrong-answers': '{have} of {need} right. Read the lesson again and try once more.',
    'no-answer-today': 'No Daily Call answer from this wallet today.',
    'streak-short': 'Your best streak is {have} of {need} days.',
    'not-member': 'This Telegram account is not in the channel.',
    'no-friend': 'That is not a wallet address.',
    self: 'That is your own wallet.',
    'deposit-short': 'Your friend has deposited ${have} of ${need} since taking your link.',
    'days-short': 'Your friend has traded on {have} of {need} days since taking your link. Trades between you two do not count.',
    'friends-most': 'You have {need} friends counted, the most there is.',
    device: 'This mission lives on your device: RXN cannot check it yet.',
  },
  // A lesson's three questions, each with three answers.
  lessons: {
    'lesson-first-trade': {
      q1: 'What does a leverage of 5 do with $100 of margin?',
      q1a0: 'Holds a $500 position',
      q1a1: 'Makes $500 of profit',
      q1a2: 'Cuts the fees five times',
      q2: 'What is the liquidation price?',
      q2a0: 'The price of an hourly payment between longs and shorts',
      q2a1: 'Where losses have eaten your margin and Hyperliquid closes the position',
      q2a2: 'The price a limit order waits at',
      q3: 'Which margin mode risks only the position’s own margin?',
      q3a0: 'Cross',
      q3a1: 'Isolated',
      q3a2: 'Both are the same',
    },
    'lesson-stop': {
      q1: 'With Risk, what does the ticket work out?',
      q1a0: 'The best price to enter',
      q1a1: 'A stop that can never slip',
      q1a2: 'The size, from your stop loss and the loss you accept',
      q2: 'Does a stop promise its price?',
      q2a0: 'Yes, always',
      q2a1: 'No: in a fast market it fills at the next price there is',
      q2a2: 'Only when Guard is turned on',
      q3: 'How many take-profits or stops can one position have in parts?',
      q3a0: 'One',
      q3a1: 'Up to 5, their shares adding up to 100%',
      q3a2: 'As many as you like',
    },
    'lesson-costs': {
      q1: 'What is RXN’s fee on most markets?',
      q1a0: '2 bps (0.02%)',
      q1a1: '0.5%',
      q1a2: 'Nothing',
      q2: 'A $10,000 market order on a crypto perp at Hyperliquid’s base rate pays in fees…',
      q2a0: '$0.45',
      q2a1: '$6.50 before slippage',
      q2a2: '$65',
      q3: 'Which of your orders pays no RXN fee?',
      q3a0: 'A market order',
      q3a1: 'A stop',
      q3a2: 'A post-only limit order',
    },
  },
  // Invitations.
  inviteMake: 'Make my link',
  // The invitation row's button: opens its link and friends.
  inviteButton: 'Invite',
  // {until}: a date.
  inviteUntil: 'Your link, valid until {until}:',
  copy: 'Copy',
  copied: 'Copied',
  friends: 'Your friends',
  noFriends: 'No friend has taken your link yet.',
  counted: 'Counted',
  // {wallet}: the inviter, shortened.
  invitedBy: 'You took the invitation of {wallet}.',
  acceptLine: 'A friend invited you to RXN missions.',
  accept: 'Take the invitation',
  // Behind one disclosure under the missions: what levels unlock, the rewards and the journal.
  moreTitle: 'Levels, rewards and your XP journal',
  // What levels unlock: a description, nothing is on.
  unlocksTitle: 'What levels will unlock',
  unlocks: {
    'bot-slot': 'One more bot',
    'autopilot-hours': 'Hours of the server autopilot',
    'ai-credits': 'AI credits',
  },
  unlocksAt: 'Level {n}',
  // Beside a level's unlock that is not on yet: a quiet mark.
  unlockSoon: 'Soon',
  soonTitle: 'Rewards',
  soonLine: 'AI credits, USDC and chests with a known content: soon. Nothing of money is given now, and XP is not money.',
  levels: {
    1: 'Rookie',
    2: 'Learner',
    3: 'Planner',
    4: 'Steady',
    5: 'Disciplined',
    6: 'Veteran',
    7: 'Mentor',
    8: 'Hyper',
  },
  // The journal.
  journal: 'Your XP journal',
  journalLine: 'Entries are only ever added: none is changed or taken out.',
  journalEmpty: 'Nothing yet. Pick a mission and press Verify.',
  // The rules behind «i».
  rules: 'How missions work',
  rule1: 'XP is never for the number of trades or for volume. One trade and a thousand count the same.',
  rule2: 'Pressing Verify credits nothing by itself: RXN checks the fact first, from public Hyperliquid data or from your answers.',
  rule3: 'A trade mission reads this wallet’s public fills and orders on Hyperliquid, only when you press Verify.',
  rule4: 'A wallet whose first trade is under 14 days old gets XP, never anything of money.',
  rule5: 'Each mission counts once for its period. A changed rule is a new version; what was counted stays as it was.',
  errors: {
    off: 'Missions are not open yet.',
    bad: 'That did not work. Reload the page and try again.',
    busy: 'Too many checks. Try again in a few minutes.',
    nobody: 'Sign in with your wallet first.',
    stale: 'The signature is too old. Sign again.',
    signer: 'The signature is not from this wallet.',
    unsigned: 'The wallet did not sign.',
    device: 'This mission lives on your device: RXN cannot check it yet.',
    hidden: 'This mission is not open here.',
    venue: 'Hyperliquid did not answer. Try again in a minute.',
    'daily-off': 'Daily Call is not open yet.',
    code: 'That invitation is not valid any more.',
    self: 'That is your own invitation.',
    invited: 'This wallet already took an invitation.',
    circle: 'You invited this wallet yourself.',
    login: 'Telegram did not confirm the login. Try again.',
    taken: 'This Telegram account already counts for another wallet.',
    friend: 'That wallet is not one of your friends here.',
    declined: 'You declined in your wallet.',
    noAnswer: 'RXN did not answer. Check your connection.',
  },
};

export default missions;
