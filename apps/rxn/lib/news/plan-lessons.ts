/**
 * The lessons of the editor's plan as rxn.gg/learn places them: for each subject the editor writes a lesson from
 * (`lib/editor/built.ts`, its address `guide-<subject>`), the switch of the feature it teaches (`lib/docs/facts.ts`
 * `flagsOf`; null — said outright: no switch), its level and the screen its steps are done on. The plan says the same of
 * each subject, and a test holds the two letter for letter: a lesson the editor wrote before it put these fields in the
 * article itself is placed by this list, and the pages never load the editor's plan.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Device, Level } from './article.ts';
import type { DocFlag } from '../docs/model.ts';

export type PlanLesson = Readonly<{ flag: DocFlag | null; level: Level; device: Device }>;

export const PLAN_LESSONS: Readonly<Record<string, PlanLesson>> = {
  'how-to-deposit-usdc-to-hyperliquid': { flag: 'trading', level: 'first-trade', device: 'both' },
  'sign-in-with-a-seeker-or-solana-wallet': { flag: 'seekerConnect', level: 'first-trade', device: 'both' },
  'plan-first-my-rules-and-trend': { flag: 'plan', level: 'plan', device: 'both' },
  'grid-bot-on-rxn': { flag: 'grid', level: 'bots', device: 'desktop' },
  'a-bot-from-one-sentence': { flag: 'sentence', level: 'bots', device: 'both' },
  'ai-agents-on-rxn': { flag: 'agentMarket', level: 'bots', device: 'both' },
  'human-vs-agent-versus': { flag: 'versus', level: 'bots', device: 'both' },
  'prediction-markets-on-rxn': { flag: 'predictions', level: 'first-trade', device: 'both' },
  'follow-a-trader-under-your-mandate': { flag: 'follow', level: 'bots', device: 'desktop' },
  'autopilot-on-your-computer': { flag: 'pilot', level: 'bots', device: 'desktop' },
  'limit-and-stop-orders-on-rxn': { flag: 'trading', level: 'first-trade', device: 'both' },
  'take-profit-stop-loss-and-risk-size': { flag: 'trading', level: 'first-trade', device: 'both' },
  'size-a-trade-by-the-loss': { flag: 'trading', level: 'first-trade', device: 'both' },
  'bridge-and-swap-on-rxn': { flag: 'bridge', level: 'first-trade', device: 'both' },
  'trade-perps-on-your-phone': { flag: null, level: 'look', device: 'phone' },
  'rxn-windows-app': { flag: null, level: 'plan', device: 'desktop' },
  'hotkeys-and-the-scalp-desk': { flag: 'trading', level: 'plan', device: 'desktop' },
  'guard-stop-before-liquidation': { flag: 'trading', level: 'first-trade', device: 'both' },
  'a-key-that-trades-and-cannot-withdraw': { flag: 'trading', level: 'first-trade', device: 'both' },
  'practice-perps-on-live-prices': { flag: null, level: 'demo', device: 'both' },
  'a-way-out-always-has-room': { flag: 'trading', level: 'first-trade', device: 'both' },
  'how-to-withdraw-from-hyperliquid': { flag: 'withdraw', level: 'first-trade', device: 'both' },
  'how-to-use-guard-on-rxn': { flag: 'trading', level: 'first-trade', device: 'both' },
  'price-alerts-on-rxn': { flag: null, level: 'plan', device: 'both' },
  'event-calendar-for-stock-perps': { flag: 'trading', level: 'plan', device: 'both' },
  'chase-scale-and-twap-on-rxn': { flag: 'trading', level: 'plan', device: 'desktop' },
  'rxn-referral-link': { flag: 'partners', level: 'first-trade', device: 'both' },
  'portfolio-and-trade-history-on-rxn': { flag: null, level: 'first-trade', device: 'both' },
  'share-a-trade-card': { flag: null, level: 'first-trade', device: 'both' },
  'chart-tools-and-drawing-on-rxn': { flag: null, level: 'look', device: 'desktop' },
  'news-and-events-beside-the-chart': { flag: 'wire', level: 'look', device: 'both' },
  'account-risk-and-stress-test': { flag: 'risk', level: 'plan', device: 'both' },
  'stream-your-trades-with-an-obs-overlay': { flag: 'stream', level: 'plan', device: 'desktop' },
  'demo-path-five-steps': { flag: 'path', level: 'demo', device: 'both' },
  'funding-on-hyperliquid': { flag: null, level: 'look', device: 'both' },
  'liquidation-on-hyperliquid': { flag: null, level: 'look', device: 'both' },
  'stock-perps-on-weekends': { flag: null, level: 'look', device: 'both' },
  'how-to-read-an-order-book': { flag: null, level: 'look', device: 'both' },
  'isolated-vs-cross-margin': { flag: null, level: 'look', device: 'both' },
  'stock-index-and-gold-perps': { flag: null, level: 'look', device: 'both' },
};
