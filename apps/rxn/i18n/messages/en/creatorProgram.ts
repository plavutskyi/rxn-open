/**
 * rxn.gg/creators: the creator programme — who can be a creator, what they get, how to apply (in the partner
 * cabinet, signed by the partner link's wallet), the rules and where it does not run. A creator is paid for traders,
 * never for a post, a view or a like. «Paid Partnership» is the name of X's own label and stays as written.
 */
const creatorProgram = {
  kicker: 'Creator programme',
  title: 'Paid for traders, not for posts',
  // The page's preview and search words.
  description: 'RXN’s creator programme: make your own videos and posts about trading, and get paid for each trader who joins by your link and trades on 2 different days. Never for a post, a view or a like.',
  lead: 'Make your own videos, streams and posts about trading. RXN pays for each trader who joins by your link and trades on 2 different days.',
  apply: 'Apply in your partner cabinet',
  applyLine: 'Open Referrals, sign in with the wallet of your partner link and open «Creator programme».',
  who: {
    title: 'Who can be a creator',
    own: 'You make your own videos, streams, posts or newsletters about trading, at least once a month.',
    age: 'You are 18 or older and live where RXN is offered.',
    honest: 'How honestly you show trading counts more than followers: losses as plainly as gains.',
  },
  get: {
    title: 'What you get',
    // {amount}: «$10».
    perTrader: 'For each trader who joins by your link and trades on 2 different days: {amount} in USDC.',
    perTraderSoon: 'For each trader who joins by your link and trades on 2 different days: a fixed amount in USDC, written in your agreement.',
    // {share}: «25%»; {months}: 12.
    share: 'Your link stays a partner link: the partner share of RXN’s fee from your traders, {share} for {months} months, as for every partner.',
    never: 'Never for a post, a view or a like. Paid in USDC from RXN’s fee, by hand, once a month, after a check.',
  },
  steps: {
    title: 'How it works',
    link: 'Take your partner link',
    linkLine: 'On the Referrals page, with your wallet.',
    apply: 'Apply in your cabinet',
    applyLine: 'Your main channel, your country and how to reach you, signed by your wallet. No transaction.',
    agree: 'Sign the agreement',
    agreeLine: 'RXN answers in your cabinet. Once accepted, the cabinet counts the traders who count.',
  },
  rules: {
    title: 'Rules for creators',
    label: 'On X, every post with your link carries X’s own Paid Partnership label.',
    euAu: 'On X, the programme is not open to creators in the European Union or Australia. Other channels are.',
    own: 'TikTok and YouTube Shorts: your own videos only, never others’ clips.',
    honest: 'No promise of profit, nothing “guaranteed”, nothing “risk-free”. Show losses as plainly as gains.',
    fake: 'No bought followers, views or engagement, and no giveaways of your own in RXN’s name.',
    self: 'Your own trades, by your link or from your own wallets, never count.',
  },
  closed: {
    title: 'Where it does not run',
    line: 'The programme is not open to creators who live in, or are residents of:',
    ukraine: 'the Russian-occupied regions of Ukraine',
    law: 'The list follows our',
    link: 'Restricted Jurisdictions',
  },
  fine: 'RXN may end an agreement whose rules are broken. The partner programme’s rules apply to your link as to every partner’s.',
};

export default creatorProgram;
