/**
 * Skills, memory and the passport — read only. Four tools over the engine's own functions
 * (`apps/rxn/engine/skill.ts`, `skill-recall.ts`, `skill-passport.ts`), the same the public REST's
 * `/v1/agents/{id}/passport` counts with:
 *
 * - `get_skill` — the skill this server runs under (`RXN_SKILL`), RXN's published skills, or one of them: a versioned file
 *   of rules the agent follows and is checked against afterwards. A skill does nothing by itself.
 * - `check_skill` — a skill file checked against the format, with its hash and the mark its orders would carry.
 * - `recall_trades` — the agent's own past trades on one account in like conditions, losses first, each with how it
 *   ended, its fees and funding and the ids of its fills. Facts from fills: no conclusion, no advice.
 * - `get_passport` — an agent's passport from rxn.gg, recounted here from Hyperliquid (unless `verify: false`) by the
 *   requests its own window and runs make — never the requests it names: the same hash, or where it parts.
 *
 * Nothing signs, nothing sends, no key is read. Only when the server was started with `RXN_SKILLS` on — in any build,
 * the catalog's too, since they only read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseSkill, skillHashOf, skillMarkOf, SKILL_FORMAT, type Skill } from '../../../rxn/engine/skill.ts';
import { readRecall, RECALL, type RecallBody } from '../../../rxn/engine/skill-recall.ts';
import { PASSPORT_FORMAT, SKILL_PASSPORT, verifyPassport, type Passport } from '../../../rxn/engine/skill-passport.ts';
import { houseSkill, houseSkillList } from '../../../rxn/lib/skills/house.ts';
import { ReadError } from '../../../rxn/lib/reads/error.ts';
import type { Hl } from '../hl.ts';
import type { Tool, ToolResult } from '../protocol.ts';

export const SKILL_TOOL_NAMES = ['get_skill', 'check_skill', 'recall_trades', 'get_passport'] as const;

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;
const ADDRESS = '^0x[0-9a-fA-F]{40}$';
const AGENT_ID = '^[a-z0-9-]{3,20}$';

export type SkillDeps = Readonly<{
  hl: Hl;
  now: () => number;
  fetch?: typeof fetch;
  /** rxn.gg, where passports are served. */
  site: string;
  /** The skill this server runs under (`RXN_SKILL`), or null. */
  running: Skill | null;
  /** The market agent this server runs (`RXN_MCP_AGENT`): its number, the memory's default. */
  agentN: number | null;
}>;

const said = (skill: Skill) => ({ skill, hash: skillHashOf(skill), mark: skillMarkOf(skill) });

export function skillTools(deps: SkillDeps): readonly Tool[] {
  const post = (body: unknown) => deps.hl.info(body);
  return [
    {
      name: 'get_skill',
      title: 'Get a skill',
      description: `A skill is a versioned file of rules (format ${SKILL_FORMAT}): a name, a version, plain rules, the markets it is for, its limits (the most leverage, a stop on every trade) and its author, with the hash of its content. It does nothing by itself: an agent follows it, and its passport later shows from public fills what each version did. With no name: the skill this server runs under (if any) and RXN's published skills. With a name: that skill's file, the latest version or the one asked for.`,
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', pattern: '^[a-z][a-z0-9-]{2,39}$', description: 'A published skill’s name, e.g. "trend-rider-4h".' },
          version: { type: 'integer', minimum: 1, maximum: 9_999, description: 'Its version; the latest when left out.' },
        },
        additionalProperties: false,
      },
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        if (typeof args.name !== 'string') {
          return { data: { running: deps.running ? said(deps.running) : null, published: houseSkillList(), format: SKILL_FORMAT, note: 'A skill does nothing by itself. Its orders carry its mark (the first 4 bytes of its hash) when placed alone; get_passport shows what each version did, from fills.' } };
        }
        const skill = houseSkill(args.name, typeof args.version === 'number' ? args.version : undefined);
        if (!skill) throw new ReadError(`RXN publishes no skill «${args.name}»${typeof args.version === 'number' ? ` version ${args.version}` : ''}. get_skill with no name lists them.`, undefined, 404);
        return { data: said(skill) };
      },
    },
    {
      name: 'check_skill',
      title: 'Check a skill file',
      description: `A skill file checked against the format ${SKILL_FORMAT} — every field, plain rules with no link, handle or promise of profit, a stop on every trade — with its hash and the mark the agent's orders would carry. Use it before running a new skill or a new version (a new version names the hash of the one before it in \`previous\`).`,
      inputSchema: { type: 'object', properties: { skill: { type: 'object', description: 'The skill file, as JSON.' } }, required: ['skill'], additionalProperties: false },
      annotations: { ...READ, openWorldHint: false },
      run: async (args): Promise<ToolResult> => {
        const parsed = parseSkill(args.skill);
        if ('problem' in parsed) return { data: { ok: false, problem: parsed.problem, hash: null, mark: null } };
        return { data: { ok: true, problem: null, hash: skillHashOf(parsed.skill), mark: skillMarkOf(parsed.skill) } };
      },
    },
    {
      name: 'recall_trades',
      title: 'Recall past trades',
      description: `An agent's memory, from its own fills only: its past trades on one public account in conditions like the ones given — the market, the side, the UTC hour (±${RECALL.hours} h), the market's volatility (the mean hourly range of the day before, in bps, ±${RECALL.volatility}×), the size (±${RECALL.size}×, and against the budget when given) — losses first, the deepest first. Each trade: how it ended (stop, take-profit, liquidation, hand, agent — its own order — or open), its PnL, fees and funding, and the ids and explorer links of every fill. Hyperliquid answers only an account's last 10,000 fills: when it no longer answers all of the days asked, \`history.whole\` is false and \`history.says\` says from when it sees the account. No conclusion and no advice: facts from the chain, with every request made. Use it before an entry to read what such trades did.`,
      inputSchema: {
        type: 'object',
        properties: {
          account: { type: 'string', pattern: ADDRESS, description: 'The account the agent traded: 0x and 40 hex digits.' },
          agent: { type: 'integer', minimum: 1, maximum: 0xff_ffff, description: 'The agent’s number on rxn.gg (its tag); the agent this server runs when left out.' },
          coin: { type: 'string', minLength: 1, maxLength: 40, description: 'The market, as Hyperliquid names it: "BTC", "xyz:TSLA".' },
          side: { type: 'string', enum: ['long', 'short'] },
          hourUtc: { type: 'integer', minimum: 0, maximum: 23 },
          volatilityBps: { type: 'number', exclusiveMinimum: 0, maximum: 100_000, description: 'The market’s mean hourly range now, in bps.' },
          sizeUsd: { type: 'number', exclusiveMinimum: 0, maximum: 1e9, description: 'The size of the trade in mind, in dollars.' },
          budgetUsd: { type: 'number', exclusiveMinimum: 0, maximum: 1e9, description: 'The budget, in dollars: each trade’s size is said against it.' },
          days: { type: 'integer', minimum: 1, maximum: RECALL.maxDays, description: `Days back; ${RECALL.days} when left out.` },
          limit: { type: 'integer', minimum: 1, maximum: RECALL.maxLimit, description: `Trades in the answer; ${RECALL.limit} when left out.` },
        },
        required: ['account'],
        additionalProperties: false,
      },
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const n = typeof args.agent === 'number' ? args.agent : deps.agentN;
        if (n === null) throw new ReadError('Name the agent’s number (agent): this server runs no market agent.', undefined, 400);
        const pick = <T>(key: string) => (args[key] === undefined ? {} : { [key]: args[key] as T });
        const found = await readRecall((body: RecallBody) => post(body), {
          network: deps.hl.network,
          account: String(args.account),
          n,
          now: deps.now(),
          days: typeof args.days === 'number' ? args.days : undefined,
          limit: typeof args.limit === 'number' ? args.limit : undefined,
          conditions: { ...pick('coin'), ...pick('side'), ...pick('hourUtc'), ...pick('volatilityBps'), ...pick('sizeUsd'), ...pick('budgetUsd') },
        });
        const facts = 'Facts from this account’s own fills on Hyperliquid, losses first. No conclusion and no advice.';
        return { data: { ...found, says: found.history.says ? `${found.history.says} ${facts}` : facts } };
      },
    },
    {
      name: 'get_passport',
      title: 'Get an agent’s passport',
      description: `An agent's skill passport from rxn.gg: per skill and version, its trades, markets, the share that lost, the worst trade, the deepest fall, the average time in a position, the fees and funding, whether a trade went outside the skill's limits (with the fill), and the skill's age — counted only from public fills of the accounts that signed a run of the agent, within their runs, that paid a builder fee (a fill does not name its builder: not checked) and carry the agent's tag; an open trade at the last whole hour's price. Fewer than ${SKILL_PASSPORT.minTrades} trades: «not enough fills», not a number. Hyperliquid answers only an account's last 10,000 fills: when it no longer answers all of a run, or not every account is read, \`history.whole\` is false and \`says\` names «Part of history». No rating or score. Unless verify is false, this server makes the requests itself — from the passport's window and runs, not the requests it names — and recounts it: the same hash, or where it parts. The past; it promises nothing.`,
      inputSchema: {
        type: 'object',
        properties: {
          agent: { type: 'string', pattern: AGENT_ID, description: 'The agent’s address on rxn.gg: "trend-rider" for rxn.gg/agents/trend-rider.' },
          verify: { type: 'boolean', description: 'Recount it from Hyperliquid here (true when left out).' },
        },
        required: ['agent'],
        additionalProperties: false,
      },
      annotations: READ,
      run: async (args): Promise<ToolResult> => {
        const passport = await fetchPassport(String(args.agent), deps);
        if (passport.network !== deps.hl.network) throw new ReadError(`This passport is counted on Hyperliquid's ${passport.network}; this server reads ${deps.hl.network}.`, undefined, 400);
        const verified = args.verify === false ? null : await verifyPassport(passport, (body) => post(body));
        return { data: { passport, verified } };
      },
    },
  ];
}

/** An agent's passport as rxn.gg serves it, or a failure in words. */
export async function fetchPassport(agent: string, deps: Pick<SkillDeps, 'fetch' | 'site'>): Promise<Passport> {
  const url = `${deps.site.replace(/\/$/, '')}/v1/agents/${agent}/passport`;
  let response: Response;
  try {
    response = await (deps.fetch ?? fetch)(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new ReadError(`rxn.gg did not answer for «${agent}»: ${error instanceof Error ? error.message : String(error)}`, undefined, 502);
  }
  const body = (await response.json().catch(() => null)) as (Passport & { error?: string }) | null;
  if (response.status === 404) throw new ReadError(`rxn.gg serves no passport for «${agent}»: ${body?.error ?? 'no such agent, or passports are not switched on there yet'}.`, undefined, 404);
  if (!response.ok || !body || body.format !== PASSPORT_FORMAT) throw new ReadError(`rxn.gg answered «${agent}» with no passport (HTTP ${response.status})${body?.error ? `: ${body.error}` : ''}.`, undefined, 502);
  return body;
}
