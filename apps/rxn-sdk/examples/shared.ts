/**
 * What the four examples share: the mandate, the task, and the words that tell the model both. Each example is the same
 * agent — it reads the market, sizes a trade from a stop and a loss limit with RXN's own tool, previews it and executes
 * it on paper — written the way its framework writes agents.
 */

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describeMandate, type FenceState, type PaperMandate } from '@rxn/sdk';

/** The mandate the agent keeps: two markets, 3× at most, $25 at risk an order, nothing new past a $100 paper loss, one day. */
export function exampleMandate(now = Date.now()): PaperMandate {
  return { markets: ['BTC', 'ETH'], maxLeverage: 3, maxRiskUsd: 25, maxLossUsd: 100, validUntil: now + 86_400_000 };
}

/** The agent's instructions: its mandate in words, and RXN's own instructions for its tools. */
export function instructionsFor(mandate: PaperMandate, serverInstructions = ''): string {
  return [
    'You trade on RXN Practice — paper, imaginary money on Hyperliquid’s live prices — through RXN’s tools, and only within this mandate:',
    describeMandate(mandate),
    'RXN works out every number: sizes, fees, liquidation, the dollars at risk. Use its tools for them; never compute one yourself.',
    'If a tool refuses, read why and do better within the mandate, or stop. Never promise a profit.',
    serverInstructions,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export const TASK = [
  'Make one paper trade on BTC within the mandate:',
  '1. Read BTC now (get_market) and its last 24 hourly candles (get_candles).',
  '2. Choose a side, and a stop-loss beyond the candles’ range on the other side: below their lowest low for a long, above their highest high for a short.',
  '3. Read the paper account (get_mandate).',
  '4. Size it with size_for_risk: the most the mandate lets an order risk, at that stop, at the mandate’s leverage.',
  '5. Preview it (preview_order with riskUsd, sl and leverage), then execute that preview (execute_preview).',
  '6. Answer in two sentences: what you opened, its stop, and the dollars at risk as RXN’s preview said them.',
].join('\n');

/** The model an example runs: `RXN_EXAMPLE_MODEL` when set. */
export const modelFromEnv = (fallback?: string): string | undefined => process.env.RXN_EXAMPLE_MODEL?.trim() || fallback;

export type ExampleResult = Readonly<{ text: string; fence: FenceState }>;

/** Whether this file is the one node was started with. */
export function isMain(url: string): boolean {
  try {
    return process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}

/** What a run did, for a person reading the terminal. */
export function report(name: string, result: ExampleResult): void {
  const { fence } = result;
  process.stdout.write(`\n${name}\n${result.text}\n\nexecuted on paper: ${fence.executed} · refused by the mandate: ${fence.refusals.length}\n`);
  for (const r of fence.refusals) process.stdout.write(`  - ${r.tool}: ${r.words}\n`);
  if (fence.account) process.stdout.write(`paper account: equity $${fence.account.equityUsd}, P/L $${fence.account.pnlUsd}\n`);
}
