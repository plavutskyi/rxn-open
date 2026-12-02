import dynamic from 'next/dynamic';

/**
 * Prediction AI Analyst doors behind `NEXT_PUBLIC_RXN_PREDICT_AI` (`lib/network.ts` `predictAiOn`):
 * - `BriefAiDoor`: AI Market Scan panel on the Prediction Screener
 * - `EventAiDoor`: Plain-English AI Deep Research card on every Hyperliquid Event Page
 *
 * Conditions stay inline so the bundler drops both chunks when the switch is off.
 */
export const PREDICT_AI_ON = process.env.NEXT_PUBLIC_RXN_PREDICT_AI === 'on';

export const BriefAiDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICT_AI === 'on'
    ? dynamic(() => import('./PredictAiBrief').then((m) => m.PredictAiBrief), { ssr: false })
    : null;

export const EventAiDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICT_AI === 'on'
    ? dynamic(() => import('./EventAiResearch').then((m) => m.EventAiResearch), { ssr: false })
    : null;

export const CopilotAiDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICT_AI === 'on'
    ? dynamic(() => import('./PredictCopilot').then((m) => m.PredictCopilot), { ssr: false })
    : null;
