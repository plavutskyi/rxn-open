/**
 * rxn.gg/roadmap: what is live, what is being built, what comes next — no dates, the order is what each step
 * needs. Each line names the features of `lib/docs/features.ts` it stands for, and its stage is read from their states on
 * the deployment, as the product map reads them: the roadmap never says more, or less, than rxn.gg/docs/map. The words
 * for each line are in the dictionaries (`i18n/messages/*\/company.ts`, `roadmap.items`, under the same ids). Pure.
 * Relative imports only.
 *
 * A module of its own, apart from `model.ts`, because it reads the whole feature registry: only the server-built roadmap
 * page imports it, and the status board — browser code that imports `model.ts` — never carries the registry.
 */

import { FEATURES, leastReadyOf, stateOf, type FeatureState } from '../docs/features.ts';

export type RoadmapStage = 'live' | 'building' | 'next';
export const ROADMAP_STAGES: readonly RoadmapStage[] = ['live', 'building', 'next'];

/**
 * A line of the roadmap and the features of rxn.gg/docs/map it stands for (`lib/docs/features.ts` ids) — or, for the
 * site itself, why it names none. The line's stage is never written here: it is read from those features' states on
 * the deployment the page is built into, so the roadmap cannot lag the product map.
 */
export type RoadmapLine = Readonly<{ id: string } & ({ features: readonly string[] } | { site: string })>;

/** Every line, in the order a person reads them. No dates: a line is a plan, never a promise. */
export const ROADMAP_LINES: readonly RoadmapLine[] = [
  { id: 'terminal', features: ['markets', 'ticket'] },
  { id: 'guard', features: ['guard', 'ticket'] },
  { id: 'simpleTicket', features: ['simple-ticket'] },
  { id: 'smartOrder', features: ['smart-order'] },
  { id: 'scalpDesk', features: ['scalp', 'ladder', 'multi-market'] },
  { id: 'practice', features: ['practice'] },
  { id: 'predictions', features: ['hip4', 'agg'] },
  { id: 'money', features: ['deposit', 'bridge'] },
  { id: 'portfolioWeek', features: ['fee-meter'] },
  /* The points season opens when it is switched on: its line is apart from the referrals, which pay today. */
  { id: 'season', features: ['points', 'leaderboard'] },
  { id: 'referrals', features: ['referrals'] },
  { id: 'phone', features: ['phone'] },
  { id: 'publicApi', features: ['rest', 'webhooks'] },
  { id: 'languages', site: 'the site itself — its languages, its docs and its blog — is no feature of the map' },
  /* Early access is not Live: an agent joins Live when anyone can run one (the changelog's own words). */
  { id: 'agents', features: ['run-agent'] },
  { id: 'agentConnect', features: ['connect-agent'] },
  { id: 'bots', features: ['dca-trend', 'backtest'] },
  { id: 'alerts', features: ['monitor', 'push'] },
  { id: 'assistant', features: ['assistant'] },
  { id: 'autopilot', features: ['autopilot'] },
  { id: 'arena', features: ['arena'] },
  { id: 'push', features: ['push'] },
  { id: 'apps', features: ['android', 'desktop'] },
  { id: 'botSentence', features: ['sentence-bot'] },
  /* Next: what the product map holds as Planned, a line each, read from the same registry — no date. */
  { id: 'copy', features: ['copy'] },
  { id: 'autopilotServer', features: ['autopilot-server'] },
  { id: 'hostedMcp', features: ['hosted-mcp'] },
  { id: 'eventHedge', features: ['event-hedge'] },
  { id: 'baskets', features: ['baskets'] },
  { id: 'spotTicket', features: ['spot-ticket'] },
  { id: 'botMarket', features: ['bot-market'] },
  { id: 'leagues', features: ['practice-league', 'model-league'] },
  { id: 'workspaces', features: ['workspaces'] },
];

/**
 * A line's stage from its features' states on this deployment: Live when every one of them is live; Next while every
 * one is still planned; Building in between — being built, in early access or in Practice only.
 */
export function roadmapStage(line: RoadmapLine, flags: Readonly<Record<string, boolean>>): RoadmapStage {
  if ('site' in line) return 'live';
  const states = line.features.map((id) => {
    const feature = FEATURES.find((f) => f.id === id);
    if (!feature) throw new Error(`roadmap: no feature named ${id}`);
    return stateOf(feature, flags);
  });
  if (states.every((state) => state === 'live')) return 'live';
  if (states.every((state) => state === 'planned')) return 'next';
  return 'building';
}

/** Each stage's lines on this deployment (`lib/docs/facts.ts` `flagsOf`), in the lines' own order. */
export function roadmapOf(flags: Readonly<Record<string, boolean>>): Readonly<Record<RoadmapStage, readonly string[]>> {
  const at = (stage: RoadmapStage) => ROADMAP_LINES.filter((line) => roadmapStage(line, flags) === stage).map((line) => line.id);
  return { live: at('live'), building: at('building'), next: at('next') };
}

/**
 * Whether a line stands where it does because another switch took its feature's place (`unless` in the registry): the simple ticket, once the new ticket trades real money and the simple one opens in Demo alone. Its stage
 * and its mark stay the registry's, honest; the page adds one plain line of why (`roadmap.why.<id>` in the
 * dictionaries), so the step reads as what it is, not as a step back.
 */
export function roadmapWhy(id: string, flags: Readonly<Record<string, boolean>>): boolean {
  const line = ROADMAP_LINES.find((l) => l.id === id);
  if (!line || 'site' in line) return false;
  return line.features.some((fid) => {
    const feature = FEATURES.find((f) => f.id === fid);
    return Boolean(feature?.flag && feature.unless && flags[feature.flag.name] && flags[feature.unless.name]);
  });
}

/**
 * The word beside a Building line whose features already work for some: «Early access» or «In Demo», the
 * registry's own — so /roadmap says of «AI agents» what /docs/agents and /status say. None for a line being built, live
 * or next.
 */
export function roadmapMark(id: string, flags: Readonly<Record<string, boolean>>): Extract<FeatureState, 'early' | 'practice'> | null {
  const line = ROADMAP_LINES.find((l) => l.id === id);
  if (!line || 'site' in line || roadmapStage(line, flags) !== 'building') return null;
  const state = leastReadyOf(line.features, flags);
  return state === 'early' || state === 'practice' ? state : null;
}
