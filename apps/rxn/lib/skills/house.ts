/**
 * RXN's own skills: the files RXN publishes for its own agents, in the format `rxn-skill/1`
 * (`engine/skill.ts`). The MCP server hands them out (`get_skill`) and the passport names its rows by them
 * (`/v1/agents/{id}/passport`). A new version is a new entry here — the old one stays, its `previous` chained to it:
 * a version is never taken out, and its passport row would stay even if it were (the rows come from the fills' marks).
 *
 * Trend Rider's first skill is the house plan (`i18n/messages/en/arena.ts`, `house.trend-rider`) in rules, with one
 * change the mark needs: the entry goes as an order alone and the stop right after it — a bracket's id has no room for
 * the skill's mark (`engine/skill.ts`).
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-mcp` import this module directly.
 */

import { parseSkill, skillHashOf, skillMarkOf, type Skill } from '../../engine/skill.ts';

/** RXN's skills, each with the house agent it was written for. */
export const HOUSE_SKILLS: readonly Readonly<{ agent: string; skill: Skill }>[] = [
  {
    agent: 'trend-rider',
    skill: {
      format: 'rxn-skill/1',
      name: 'trend-rider-4h',
      version: 1,
      previous: null,
      author: 'rxn',
      markets: ['BTC', 'ETH'],
      rules: [
        'Every hour, read get_candles at 4h for BTC and ETH, the last 60 candles, and their 14-candle ATR.',
        'Long when the close is above the 20 and the 50 average and the 20 is rising; short in the mirror case.',
        'Nothing otherwise, and one position a market.',
        'Before each entry, call recall_trades for this market and side and read the losses first.',
        'Enter at market (IOC) as an order alone, then at once set the stop on the exchange 2 ATR away with preview_protection.',
        'Risk a tenth of the budget per trade, at most 3x leverage.',
        'Once price is 1.5 times the risk in profit, move the stop to the entry, then keep it 2 ATR behind.',
        'Close when the close crosses the 20 average.',
      ],
      limits: { maxLeverage: 3, stopRequired: true },
    },
  },
];

for (const { skill } of HOUSE_SKILLS) {
  const parsed = parseSkill(skill);
  if ('problem' in parsed) throw new Error(`RXN's skill ${skill.name} v${skill.version}: ${parsed.problem}`);
}

/** The skills shown for an agent: RXN's own for a house agent; none yet for a creator's (their marks still make rows). */
export const skillsOfAgent = (agent: string): readonly Skill[] => HOUSE_SKILLS.filter((h) => h.agent === agent).map((h) => h.skill);

/** RXN's skills as a list: name, version, hash, mark, author, the agent it is for. */
export const houseSkillList = () => HOUSE_SKILLS.map(({ agent, skill }) => ({ name: skill.name, version: skill.version, hash: skillHashOf(skill), mark: skillMarkOf(skill), author: skill.author, agent }));

/** One of RXN's skills by name: the version asked for, or the latest. */
export function houseSkill(name: string, version?: number): Skill | null {
  const all = HOUSE_SKILLS.map((h) => h.skill).filter((s) => s.name === name);
  if (version !== undefined) return all.find((s) => s.version === version) ?? null;
  return all.sort((a, b) => b.version - a.version)[0] ?? null;
}
