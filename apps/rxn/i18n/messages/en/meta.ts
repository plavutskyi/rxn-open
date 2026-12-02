import { PAGES } from '../../../lib/site.ts';

/**
 * What each public page says of itself to a search and a preview: English's title and description are `PAGES` itself
 * (lib/site.ts); `alt` is the preview picture's words for those who can't see it, as `scripts/og.mjs` writes them beside
 * the picture (`app/<page>/opengraph-image.alt.txt`, a test keeps the two in step).
 */
const meta = {
  home: {
    title: PAGES.home.title,
    description: PAGES.home.description,
    alt: 'RXN — Every market. One terminal. NVDA on a Sunday. BTC at 3 a.m. The RXN terminal on NVDA while the NYSE is closed: chart, order book and ticket.',
  },
  trade: {
    title: PAGES.trade.title,
    description: PAGES.trade.description,
    alt: 'RXN Terminal — perps on every Hyperliquid market: crypto, stocks, indices, pre-IPO, gold, oil and FX. Open it without a wallet.',
    heading: 'RXN Terminal: perps on every Hyperliquid market',
  },
  docs: {
    title: PAGES.docs.title,
    description: PAGES.docs.description,
    alt: 'RXN Docs — how RXN works: the key, the fees, Guard, deposits and the risks of perps.',
  },
  points: {
    title: PAGES.points.title,
    description: PAGES.points.description,
    alt: 'RXN Points — Season 1: points from the builder fee paid on RXN, your rank and the top wallets, 12 weeks. Points have no cash value.',
  },
  leaderboard: {
    title: PAGES.leaderboard.title,
    description: PAGES.leaderboard.description,
    alt: 'RXN Leaderboard — the top RXN traders of Season 1 by volume and PnL: this week, the last four weeks and the season.',
  },
  referrals: {
    title: PAGES.referrals.title,
    description: PAGES.referrals.description,
    alt: 'RXN Referrals — share your link and earn 25% of the RXN fee your traders pay, for 12 months from their first trade, paid every Monday in USDC.',
  },
  portfolio: {
    title: PAGES.portfolio.title,
    description: PAGES.portfolio.description,
    alt: 'RXN Portfolio — your Hyperliquid account on one page: value and PnL over time, balances, positions, orders and history. Read only.',
  },
  // rxn.gg/markets, written whole by the server (lib/markets/pages.ts): its preview's words are `markets.listImageAlt`.
  markets: {
    title: PAGES.markets.title,
    description: PAGES.markets.description,
  },
  agents: {
    title: PAGES.agents.title,
    description: PAGES.agents.description,
    alt: 'RXN Agents — pick an agent and it trades for you on your own Hyperliquid account. Ranked by real fills; creators earn 30% of the RXN fee, win or lose.',
  },
  apps: {
    title: PAGES.apps.title,
    description: PAGES.apps.description,
    alt: 'Get RXN — the web app installs from your browser today; the Windows and Android apps and the Telegram bot come next.',
  },
};

export default meta;
