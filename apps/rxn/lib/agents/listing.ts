/**
 * An agent on the market: what its creator published — a name, one line on what it does, the strategy in words
 * the person's own AI agent follows, and the limits it runs under: the markets, the highest leverage, the budget and the
 * days it suggests. The person's mandate (`apps/rxn-mcp`) holds every one of them before each signature; the
 * strategy is only words — it can ask for nothing the mandate does not allow.
 *
 * - **Its address** is a word, as a partner's code is (`../partners/code.ts`): `rxn.gg/agents/<id>`, never an address,
 *   never one that passes for RXN.
 * - **Its words** hold no link, no handle and no promise of profit: a page of rxn.gg says them. What passes for someone
 *   the operator takes down (`HIDDEN_AGENTS`, `rules.ts`).
 * - **Its number** (`n`) is the store's, given once at publishing: the tag its orders carry (`tag.ts`).
 * - **Its mode**, the creator's word: it trades through the person's own MCP (`trade`, and any listing from
 *   before modes), or it places no orders — `practice` on RXN Practice with paper money, `research` only. Only a `trade`
 *   agent takes a run, and only its runs are read on Hyperliquid.
 * - **Withdrawn** (`withdrawnAt`) by its creator: it takes no new run, and keeps its page and its record.
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import { isCode } from '../partners/code.ts';
import { AGENT } from './rules.ts';

export type Listing = Readonly<{
  id: string;
  /** The tag its orders carry; given by the store. */
  n: number;
  name: string;
  /** One line: what it does. */
  pitch: string;
  /** The strategy in words, for the person's AI agent. */
  strategy: string;
  /** Hyperliquid's names (`BTC`, `xyz:TSLA`), or «*» — any perp. */
  markets: readonly string[] | '*';
  maxLeverage: number;
  /** The budget it suggests: the most a run may lose, in dollars. */
  lossUsd: number;
  /** The days a run it suggests. */
  days: number;
  /** How it works, the creator's word; absent — it trades. */
  mode?: AgentMode;
  /** The creator's wallet, lower case; null for RXN's own (house) agents, which earn nobody a share. */
  creator: string | null;
  at: number;
  /** When its creator withdrew it: no new run from then; its page and record stay. */
  withdrawnAt?: number;
  /** RXN's own agent rewritten to the house plan (`house.ts` `housePlanned`): its words are the arena's dictionary's. */
  plan?: boolean;
}>;

/** What an agent does with a person's account: trades through their own MCP, practises, or only researches. */
export type AgentMode = 'trade' | 'practice' | 'research';
export const MODES: readonly AgentMode[] = ['trade', 'practice', 'research'];
export const modeOf = (l: Readonly<{ mode?: AgentMode }>): AgentMode => l.mode ?? 'trade';

/**
 * Why a draft is refused: a code and its numbers, which the page says in its language (`i18n/messages/<lang>/agents.ts`,
 * `errors`). No word of a refusal is written here.
 */
export type ProblemCode = 'notAgent' | 'address' | 'nameLength' | 'nameOfficial' | 'pitchLength' | 'strategyLength' | 'link' | 'handle' | 'promise' | 'plain' | 'markets' | 'leverage' | 'budget' | 'days' | 'mode';
export type Problem = Readonly<{ code: ProblemCode; values?: Readonly<Record<string, number>> }>;

/** What a creator sends to publish: everything but what the store gives. */
export type Draft = Omit<Listing, 'n' | 'creator' | 'at' | 'withdrawnAt' | 'plan'>;

const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;

export const LIMITS = { name: [3, 32], pitch: [10, 90], strategy: [40, 1_200], markets: 12 } as const;

/** Words a page of rxn.gg never says for a creator: a link, a handle, a promise of profit. */
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|io|gg|xyz|net|org|app|fi|co|me|ly|to|so)\b|t\.me\/|discord\.gg/i;
const HANDLE = /(^|\s)@[A-Za-z0-9_]{2,}/;
const PROMISE = /guarantee|risk[\s-]?free|no[\s-]risk|can'?t lose|cannot lose|sure (?:profit|win)|get rich|passive income|\b\d{2,}\s?x\b|\bx\s?\d{2,}\b|\d{3,}\s?%\s*(?:a|per|\/)\s*(?:day|week|month)/i;
/** What passes for RXN, the venue or its staff, in a name. */
const OFFICIAL = /rxn|ryntra|hyperliquid|official|support|admin|verified/i;

/** Why a creator's words cannot be shown — a code the page says in its language (`agents.errors`) — or null. */
export function wordsProblem(text: string): ProblemCode | null {
  if (LINK.test(text)) return 'link';
  if (HANDLE.test(text)) return 'handle';
  if (PROMISE.test(text)) return 'promise';
  // Control characters and the invisible ones a name could hide behind.
  if (/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/.test(text)) return 'plain';
  return null;
}

/**
 * Addresses under rxn.gg/agents/ the site's own pages hold: an agent is never published there («Connect an
 * agent»; the arena; `creator/<address>`, a creator's page). One published before a page took its
 * address is still read back (`listingOf`): its record stays.
 */
export const SITE_PAGES_UNDER_AGENTS: ReadonlySet<string> = new Set(['arena', 'connect', 'creator']);

const clean = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
const one = (v: unknown): string => clean(v).replace(/\s+/g, ' ');

/** A draft as the form sent it, checked; words for the creator when it is not one. */
export function draftOf(raw: unknown, sitePages: ReadonlySet<string> = SITE_PAGES_UNDER_AGENTS): Readonly<{ draft: Draft } | { problem: Problem }> {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!r) return { problem: { code: 'notAgent' } };
  const id = typeof r.id === 'string' ? r.id.trim().toLowerCase() : '';
  const name = one(r.name);
  const pitch = one(r.pitch);
  const strategy = clean(r.strategy).replace(/\n{3,}/g, '\n\n');
  const list = r.markets === '*' ? '*' : Array.isArray(r.markets) ? r.markets.map((m) => (typeof m === 'string' ? m.trim() : '')) : typeof r.markets === 'string' ? r.markets.split(',').map((m) => m.trim()).filter(Boolean) : null;
  const maxLeverage = Number(r.maxLeverage);
  const lossUsd = Number(r.lossUsd);
  const days = Number(r.days);
  if (!isCode(id) || sitePages.has(id)) return { problem: { code: 'address' } };
  if (name.length < LIMITS.name[0] || name.length > LIMITS.name[1]) return { problem: { code: 'nameLength', values: { min: LIMITS.name[0], max: LIMITS.name[1] } } };
  if (OFFICIAL.test(name)) return { problem: { code: 'nameOfficial' } };
  if (pitch.length < LIMITS.pitch[0] || pitch.length > LIMITS.pitch[1]) return { problem: { code: 'pitchLength', values: { min: LIMITS.pitch[0], max: LIMITS.pitch[1] } } };
  if (strategy.length < LIMITS.strategy[0] || strategy.length > LIMITS.strategy[1]) return { problem: { code: 'strategyLength', values: { min: LIMITS.strategy[0], max: LIMITS.strategy[1] } } };
  for (const text of [name, pitch, strategy]) {
    const why = wordsProblem(text);
    if (why) return { problem: { code: why } };
  }
  if (list === null || (list !== '*' && (list.length === 0 || list.length > LIMITS.markets || !list.every((c) => COIN.test(c)) || new Set(list).size !== list.length))) {
    return { problem: { code: 'markets', values: { max: LIMITS.markets } } };
  }
  if (!Number.isInteger(maxLeverage) || maxLeverage < 1 || maxLeverage > AGENT.maxLeverage) return { problem: { code: 'leverage', values: { max: AGENT.maxLeverage } } };
  if (!Number.isInteger(lossUsd) || lossUsd < AGENT.minLossUsd || lossUsd > AGENT.maxLossUsd) return { problem: { code: 'budget', values: { min: AGENT.minLossUsd, max: AGENT.maxLossUsd } } };
  if (!Number.isInteger(days) || days < 1 || days > AGENT.maxDays) return { problem: { code: 'days', values: { max: AGENT.maxDays } } };
  const mode = r.mode === undefined || r.mode === null || r.mode === '' ? 'trade' : r.mode;
  if (!MODES.includes(mode as AgentMode)) return { problem: { code: 'mode' } };
  // A trading agent's words say no mode: a listing from before modes reads the same, and signs the same digest.
  return { draft: { id, name, pitch, strategy, markets: list, maxLeverage, lossUsd, days, ...(mode === 'trade' ? {} : { mode: mode as AgentMode }) } };
}

/** A listing as the store keeps it, or null — what a page and the weekly job read back. */
export function listingOf(raw: unknown): Listing | null {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!r) return null;
  const n = r.n;
  const creator = r.creator;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) return null;
  // The store keeps creators' agents only: RXN's own live in `house.ts`.
  if (!(typeof creator === 'string' && /^0x[0-9a-f]{40}$/.test(creator))) return null;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at)) return null;
  const parsed = draftOf(r, new Set());
  if ('problem' in parsed) return null;
  const withdrawnAt = typeof r.withdrawnAt === 'number' && Number.isFinite(r.withdrawnAt) && r.withdrawnAt >= r.at ? r.withdrawnAt : undefined;
  return { ...parsed.draft, n, creator, at: r.at, ...(withdrawnAt === undefined ? {} : { withdrawnAt }) };
}

/** The words a digest is made of: the draft's fields in one fixed order. */
export function canonicalOf(d: Draft): string {
  const words = [d.id, d.name, d.pitch, d.strategy, d.markets === '*' ? '*' : [...d.markets], d.maxLeverage, d.lossUsd, d.days];
  return JSON.stringify(modeOf(d) === 'trade' ? words : [...words, modeOf(d)]);
}

/** Markets in words: «BTC, ETH» or «Any market». */
export const marketsOf = (markets: Listing['markets']): string => (markets === '*' ? 'Any market' : markets.join(', '));
