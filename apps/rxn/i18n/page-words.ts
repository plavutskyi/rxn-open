// Written by scripts/page-words.mjs from the code: run `node scripts/page-words.mjs` after a page's words change.
import type { Namespace } from './messages/index.ts';

/** The words the root of every page and the site's bar say: every page hands them to the browser. */
export const ROOT_WORDS = [
  'chrome', 'common', 'cup', 'limit', 'monitor', 'notify', 'phone', 'plan', 'points', 'pwa', 'safety', 'today',
  'wallet',
] as const satisfies readonly Namespace[];

/** What each section's `<Words at>` adds for its pages, beyond the root's words and the sections' around it. */
export const PAGE_WORDS = {
  '/': [
    'landing',
  ],
  '/agents': [
    'agents', 'botsWhere', 'bridge', 'connect', 'demo', 'follow', 'hlReferral', 'partners', 'pilot', 'practice',
    'privy', 'results', 'risk', 'seeker', 'share', 'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/apps': [
    'apps',
  ],
  '/autopilot': [
    'bots', 'botsWhere', 'bridge', 'demo', 'desk', 'follow', 'grid', 'hlReferral', 'partners', 'pilot', 'practice',
    'privy', 'risk', 'seeker', 'sentence', 'shadow', 'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/bots': [
    'agents', 'algos', 'bots', 'botsNext', 'botsWhere', 'bridge', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid',
    'hlReferral', 'mode', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker', 'simple', 'smart',
    'subBuilders', 'trade', 'venue', 'venueRules', 'walletBrowser',
  ],
  '/bridge': [
    'botsWhere', 'bridge', 'demo', 'hlReferral', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker',
    'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/c': [
    'botsWhere', 'bridge', 'demo', 'hlReferral', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker',
    'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/cup': [
    'botsWhere', 'bridge', 'demo', 'hlReferral', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker',
    'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/desk': [
    'algos', 'bots', 'botsNext', 'botsWhere', 'bridge', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid', 'hlReferral',
    'journal', 'levels', 'marketWire', 'mode', 'movers', 'partners', 'path', 'pilot', 'playbook', 'portfolio',
    'practice', 'privy', 'prodom', 'quotes', 'receipt', 'replay', 'results', 'risk', 'scalp', 'seeker', 'share',
    'simple', 'smart', 'spotTicket', 'subBuilders', 'tape', 'trade', 'traderJournal', 'venue', 'venueRules',
    'walletBrowser', 'workspace',
  ],
  '/docs': [
    'docs',
  ],
  '/journal': [
    'botsWhere', 'bridge', 'demo', 'hlReferral', 'journalInsight', 'movers', 'partners', 'pilot', 'portfolio',
    'practice', 'privy', 'risk', 'seeker', 'subBuilders', 'trade', 'traderJournal', 'venueRules', 'walletBrowser',
  ],
  '/leaderboard': [
    'leaderboard', 'season',
  ],
  '/points': [
    'season',
  ],
  '/portfolio': [
    'algos', 'botsWhere', 'bridge', 'demo', 'follow', 'hlReferral', 'journal', 'meter', 'mode', 'partners', 'pilot',
    'portfolio', 'practice', 'privy', 'receipt', 'replay', 'results', 'risk', 'seeker', 'share', 'subBuilders',
    'trade', 'venueRules', 'walletBrowser',
  ],
  '/predictions': [
    'algos', 'bots', 'botsNext', 'botsWhere', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid', 'hlReferral',
    'journal', 'ladderBot', 'levels', 'marketWire', 'mode', 'movers', 'partners', 'path', 'playbook', 'portfolio',
    'practice', 'predictBots', 'predictBrief', 'predictBrowse', 'predictDay', 'predictEvent', 'predictMine',
    'predictMoney', 'predictPro', 'predictScreener', 'predictions', 'privy', 'radar', 'receipt', 'replay', 'results',
    'risk', 'scalp', 'seeker', 'share', 'simple', 'smart', 'spotTicket', 'subBuilders', 'trade', 'traderJournal',
    'venue', 'venueRules', 'walletBrowser',
  ],
  '/referrals': [
    'partners', 'referrals',
  ],
  '/rewards/cashback': [
    'cashback',
  ],
  '/rewards/missions': [
    'botsWhere', 'bridge', 'demo', 'hlReferral', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker',
    'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/score': [
    'score',
  ],
  '/screener': [
    'chart', 'desk', 'levels', 'movers', 'workspace',
  ],
  '/spot': [
    'botsWhere', 'bridge', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid', 'hlReferral', 'mode', 'partners', 'pilot',
    'practice', 'privy', 'risk', 'seeker', 'simple', 'smart', 'spot', 'spotTicket', 'subBuilders', 'trade', 'venue',
    'venueRules', 'walletBrowser',
  ],
  '/today': [
    'botsWhere', 'bridge', 'demo', 'desk', 'hlReferral', 'partners', 'pilot', 'practice', 'privy', 'risk', 'seeker',
    'subBuilders', 'trade', 'venueRules', 'walletBrowser',
  ],
  '/trade': [
    'algos', 'bots', 'botsNext', 'botsWhere', 'bridge', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid', 'hlReferral',
    'journal', 'ladderBot', 'levels', 'marketWire', 'mode', 'movers', 'partners', 'path', 'pilot', 'playbook',
    'portfolio', 'practice', 'predictBots', 'predictBrief', 'predictBrowse', 'predictDay', 'predictEvent',
    'predictMine', 'predictMoney', 'predictPro', 'predictScreener', 'predictions', 'privy', 'radar', 'receipt',
    'replay', 'results', 'risk', 'scalp', 'seeker', 'sentence', 'share', 'simple', 'smart', 'spotTicket', 'stream',
    'subBuilders', 'trade', 'traderJournal', 'venue', 'venueRules', 'walletBrowser',
  ],
  '/window': [
    'algos', 'bots', 'botsNext', 'botsWhere', 'chart', 'demo', 'desk', 'dom', 'exits', 'grid', 'hlReferral',
    'journal', 'levels', 'marketWire', 'mode', 'movers', 'partners', 'path', 'playbook', 'portfolio', 'practice',
    'privy', 'receipt', 'replay', 'results', 'risk', 'scalp', 'seeker', 'share', 'simple', 'smart', 'spotTicket',
    'subBuilders', 'trade', 'traderJournal', 'venue', 'venueRules', 'walletBrowser',
  ],
} as const satisfies Readonly<Record<string, readonly Namespace[]>>;

/** A section with words of its own. */
export type WordsAt = keyof typeof PAGE_WORDS;
