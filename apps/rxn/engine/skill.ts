/**
 * An agent's skill: a versioned file of rules — what it is called, its version, its rules in plain lines, the
 * markets it is for, its limits (the most leverage, a stop on every trade) and its author — and the hash of its content.
 * A skill does nothing by itself: it is words an agent takes through RXN's MCP and is checked against afterwards, in its
 * passport (`skill-passport.ts`), from public fills only.
 *
 * **The format** `rxn-skill/1`, one JSON object, nothing more in it than `SKILL_SCHEMA` says (the JSON Schema the MCP
 * package ships as `schemas/skill.schema.json`; a test holds the two equal):
 *
 *   format     «rxn-skill/1»
 *   name       3–40 of a–z, 0–9 and hyphens, starting with a letter: «trend-breakout»
 *   version    a whole number from 1; a new version is a new file, its passport row starts from nothing
 *   previous   the hash of the version before it; null only at version 1 — the versions are a chain, so one cannot
 *              be left out without the chain saying so
 *   author     «rxn» for RXN's own, or the author's wallet (0x and 40 hex digits, lower case)
 *   markets    Hyperliquid's names («BTC», «xyz:TSLA»), at most 24, or «*» — any perp
 *   rules      1–12 lines of plain words, 3–200 characters each: no link, no handle, no promise of profit
 *   limits     { maxLeverage: 1–50, stopRequired: true } — every skill asks for a stop on every trade
 *
 * **The hash** is SHA-256 over the file's canonical JSON (`canonical-json.ts`: keys in order, nothing else) — the same
 * bytes wherever it is taken. **The mark** is the hash's first 4 bytes: what an agent's orders carry in their `cloid`,
 * so its fills say which skill and version they ran under.
 *
 * **The order's id** with a skill — the agent's tag (`apps/rxn/lib/agents/tag.ts`) with a byte that says «with a skill»:
 *
 *   72 78 6e 61 («rxna») · 01 · the agent's number, 3 bytes · the mark, 4 bytes · 3 random bytes · leg
 *
 * An order of an agent without a skill has `00` where this has `01`, and seven random bytes. A bracket (`rxnexits` · a6 ·
 * the number · 3 random bytes · leg) has no room for a mark: what it opens counts for the agent, under no skill.
 *
 * Pure. Relative imports only: `node --test`, `apps/rxn` and `apps/rxn-mcp` import this module directly.
 */

import { canonicalJson } from './canonical-json.ts';
import { sha256Hex } from './sha256.ts';

export const SKILL_FORMAT = 'rxn-skill/1';

export const SKILL_LIMITS = {
  name: [3, 40],
  version: 9_999,
  rules: [1, 12],
  rule: [3, 200],
  markets: 24,
  maxLeverage: 50,
} as const;

export type Skill = Readonly<{
  format: typeof SKILL_FORMAT;
  name: string;
  version: number;
  /** The hash of the version before it; null at version 1. */
  previous: string | null;
  /** «rxn», or the author's wallet in lower case. */
  author: string;
  markets: readonly string[] | '*';
  rules: readonly string[];
  limits: Readonly<{ maxLeverage: number; stopRequired: true }>;
}>;

const NAME = /^[a-z][a-z0-9-]{2,39}$/;
const HASH = /^0x[0-9a-f]{64}$/;
const WALLET = /^0x[0-9a-f]{40}$/;
const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;
/** Words a skill never says: a link, a handle, a promise of profit (the agent market's own, `lib/agents/listing.ts`). */
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|io|gg|xyz|net|org|app|fi|co|me|ly|to|so)\b|t\.me\/|discord\.gg/i;
const HANDLE = /(^|\s)@[A-Za-z0-9_]{2,}/;
const PROMISE = /guarantee|risk[\s-]?free|no[\s-]risk|can'?t lose|cannot lose|sure (?:profit|win)|get rich|passive income|\b\d{2,}\s?x\b|\bx\s?\d{2,}\b|\d{3,}\s?%\s*(?:a|per|\/)\s*(?:day|week|month)/i;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;

const FIELDS = ['format', 'name', 'version', 'previous', 'author', 'markets', 'rules', 'limits'] as const;

/** The file read: the skill, or why it is not one — in words a person or an agent can act on. */
export function parseSkill(raw: unknown): Readonly<{ skill: Skill } | { problem: string }> {
  const no = (problem: string) => ({ problem });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('a skill is one JSON object');
  const o = raw as Record<string, unknown>;
  const extra = Object.keys(o).filter((k) => !(FIELDS as readonly string[]).includes(k));
  if (extra.length > 0) return no(`a skill has no field ${extra.map((k) => `«${k}»`).join(', ')}`);
  if (o.format !== SKILL_FORMAT) return no(`format is «${SKILL_FORMAT}»`);
  if (typeof o.name !== 'string' || !NAME.test(o.name)) return no('name is 3–40 of a–z, 0–9 and hyphens, starting with a letter');
  if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1 || o.version > SKILL_LIMITS.version) return no(`version is a whole number from 1 to ${SKILL_LIMITS.version}`);
  if (o.version === 1 ? o.previous !== null : typeof o.previous !== 'string' || !HASH.test(o.previous)) return no('previous is null at version 1, and the hash of the version before it (0x and 64 hex digits, lower case) after it');
  if (typeof o.author !== 'string' || !(o.author === 'rxn' || WALLET.test(o.author))) return no('author is «rxn» or the author’s wallet: 0x and 40 hex digits, lower case');
  const markets = o.markets;
  if (markets !== '*') {
    if (!Array.isArray(markets) || markets.length < 1 || markets.length > SKILL_LIMITS.markets) return no(`markets is «*» or 1 to ${SKILL_LIMITS.markets} of Hyperliquid’s names`);
    if (!markets.every((m) => typeof m === 'string' && COIN.test(m))) return no('markets are Hyperliquid’s names, as «BTC» or «xyz:TSLA»');
    if (new Set(markets).size !== markets.length) return no('markets name each market once');
  }
  const rules = o.rules;
  if (!Array.isArray(rules) || rules.length < SKILL_LIMITS.rules[0] || rules.length > SKILL_LIMITS.rules[1]) return no(`rules are ${SKILL_LIMITS.rules[0]} to ${SKILL_LIMITS.rules[1]} lines`);
  for (const [i, rule] of rules.entries()) {
    if (typeof rule !== 'string') return no(`rule ${i + 1} is a line of words`);
    if (rule.trim() !== rule || rule.length < SKILL_LIMITS.rule[0] || rule.length > SKILL_LIMITS.rule[1]) return no(`rule ${i + 1} is ${SKILL_LIMITS.rule[0]}–${SKILL_LIMITS.rule[1]} characters, with no space at either end`);
    if (CONTROL.test(rule)) return no(`rule ${i + 1} is one line: no line break or control character`);
    if (LINK.test(rule)) return no(`rule ${i + 1} holds a link`);
    if (HANDLE.test(rule)) return no(`rule ${i + 1} holds a handle`);
    if (PROMISE.test(rule)) return no(`rule ${i + 1} promises profit`);
  }
  const limits = o.limits as Record<string, unknown> | null;
  if (!limits || typeof limits !== 'object' || Array.isArray(limits)) return no('limits is { maxLeverage, stopRequired }');
  const extraLimits = Object.keys(limits).filter((k) => k !== 'maxLeverage' && k !== 'stopRequired');
  if (extraLimits.length > 0) return no(`limits has no field ${extraLimits.map((k) => `«${k}»`).join(', ')}`);
  if (typeof limits.maxLeverage !== 'number' || !Number.isInteger(limits.maxLeverage) || limits.maxLeverage < 1 || limits.maxLeverage > SKILL_LIMITS.maxLeverage) return no(`limits.maxLeverage is a whole number from 1 to ${SKILL_LIMITS.maxLeverage}`);
  if (limits.stopRequired !== true) return no('limits.stopRequired is true: every skill asks for a stop on every trade');
  return {
    skill: {
      format: SKILL_FORMAT,
      name: o.name,
      version: o.version,
      previous: (o.previous as string | null) ?? null,
      author: o.author,
      markets: markets === '*' ? '*' : [...(markets as string[])],
      rules: [...(rules as string[])],
      limits: { maxLeverage: limits.maxLeverage, stopRequired: true },
    },
  };
}

/** The hash of a skill's content: SHA-256 of its canonical JSON, 0x and 64 hex digits. */
export const skillHashOf = (skill: Skill): string => sha256Hex(canonicalJson(skill));

/** A hash's mark: its first 4 bytes, 0x and 8 hex digits — what the agent's orders carry. */
export const markOfHash = (hash: string): string => hash.slice(0, 10).toLowerCase();

/** A skill's mark. */
export const skillMarkOf = (skill: Skill): string => markOfHash(skillHashOf(skill));

/** The skill's markets let it trade `coin`. */
export const skillAllows = (skill: Skill, coin: string): boolean => skill.markets === '*' || skill.markets.includes(coin);

/* ---------------------------------------------------------------- cloid -- */

/** «rxna» in hex, and the byte after it: `00` — an agent's order alone, `01` — with a skill's mark. */
export const AGENT_TAG = '72786e61';
export const PLAIN = '00';
export const WITH_SKILL = '01';
/** «rxnexits» and the byte that marks an agent's bracket; «rxnguard» — RXN's Guard (`lib/trading/tools/{exits,guard}.ts`). */
const EXIT_TAG = '72786e6578697473';
const EXIT_MARK = 'a6';
const GUARD_TAG = '72786e6775617264';
const CLOID = /^0x[0-9a-f]{32}$/;
const MARK = /^0x[0-9a-f]{8}$/;
export const MAX_AGENT_N = 0xff_ffff;

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
type Random = (bytes: Uint8Array) => Uint8Array;
const RANDOM: Random = (bytes) => globalThis.crypto.getRandomValues(bytes);

/** A new operation id of agent `n` under the skill of `mark`: an order alone, whose fills name both. */
export function skillOperationId(n: number, mark: string, random: Random = RANDOM): `0x${string}` {
  if (!Number.isInteger(n) || n < 1 || n > MAX_AGENT_N) throw new Error('An agent number is a whole number from 1.');
  const m = mark.toLowerCase();
  if (!MARK.test(m)) throw new Error('A skill’s mark is 0x and 8 hex digits.');
  return `0x${AGENT_TAG}${WITH_SKILL}${n.toString(16).padStart(6, '0')}${m.slice(2)}${hex(random(new Uint8Array(3)))}00`;
}

/** What a fill's `cloid` says, read as the passport reads it. */
export type CloidMarks = Readonly<{
  /** The agent its order names, or null — the person's own, the Guard's, another frontend's. */
  agent: number | null;
  /** The skill's mark it carries, or null — none, or no room for one (a bracket). */
  mark: string | null;
  /** A protective exit: RXN's Guard, or a TP or SL — a leg of the exits' shape other than an agent bracket's opening one. */
  protective: 'guard' | 'exit' | null;
}>;

const NONE: CloidMarks = { agent: null, mark: null, protective: null };

/** A `cloid` read: the agent, the skill's mark, a protective exit — the same reading as `lib/agents/tag.ts` (a test holds them equal). */
export function cloidMarks(cloid: unknown): CloidMarks {
  if (typeof cloid !== 'string') return NONE;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c)) return NONE;
  const number = (at: number) => {
    const n = Number.parseInt(c.slice(at, at + 6), 16);
    return n >= 1 ? n : null;
  };
  if (c.startsWith(`0x${AGENT_TAG}${PLAIN}`)) return { agent: number(12), mark: null, protective: null };
  if (c.startsWith(`0x${AGENT_TAG}${WITH_SKILL}`)) {
    const agent = number(12);
    return { agent, mark: agent === null ? null : `0x${c.slice(18, 26)}`, protective: null };
  }
  if (c.startsWith(`0x${GUARD_TAG}`)) return { agent: null, mark: null, protective: 'guard' };
  if (!c.startsWith(`0x${EXIT_TAG}`)) return NONE;
  const agentBracket = c.startsWith(`0x${EXIT_TAG}${EXIT_MARK}`);
  const opening = agentBracket && c.endsWith('00');
  return { agent: agentBracket ? number(20) : null, mark: null, protective: opening ? null : 'exit' };
}

/* --------------------------------------------------------------- schema -- */

/** The format as JSON Schema (draft 2020-12): what the MCP package ships, `schemas/skill.schema.json`. */
export const SKILL_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://rxn.gg/schemas/skill.schema.json',
  title: 'RXN skill',
  description: 'An agent’s skill on RXN: a versioned file of rules an agent takes through RXN’s MCP and is checked against afterwards, from public fills. It does nothing by itself. Its hash is SHA-256 over its canonical JSON (keys sorted, no spaces); the first 4 bytes of the hash are the mark the agent’s orders carry.',
  type: 'object',
  additionalProperties: false,
  required: [...FIELDS],
  properties: {
    format: { const: SKILL_FORMAT },
    name: { type: 'string', pattern: NAME.source, description: 'The skill’s name: 3–40 of a–z, 0–9 and hyphens.' },
    version: { type: 'integer', minimum: 1, maximum: SKILL_LIMITS.version, description: 'A new version starts its passport row from nothing; the old one stays.' },
    previous: { type: ['string', 'null'], pattern: HASH.source, description: 'The hash of the version before; null only at version 1.' },
    author: { type: 'string', pattern: '^(rxn|0x[0-9a-f]{40})$', description: '«rxn», or the author’s wallet in lower case.' },
    markets: {
      oneOf: [
        { const: '*', description: 'Any perp.' },
        { type: 'array', minItems: 1, maxItems: SKILL_LIMITS.markets, uniqueItems: true, items: { type: 'string', pattern: COIN.source }, description: 'Hyperliquid’s names: BTC, xyz:TSLA.' },
      ],
    },
    rules: { type: 'array', minItems: SKILL_LIMITS.rules[0], maxItems: SKILL_LIMITS.rules[1], items: { type: 'string', minLength: SKILL_LIMITS.rule[0], maxLength: SKILL_LIMITS.rule[1] }, description: 'Plain lines: no link, no handle, no promise of profit.' },
    limits: {
      type: 'object',
      additionalProperties: false,
      required: ['maxLeverage', 'stopRequired'],
      properties: {
        maxLeverage: { type: 'integer', minimum: 1, maximum: SKILL_LIMITS.maxLeverage },
        stopRequired: { const: true },
      },
    },
  },
  allOf: [{ if: { properties: { version: { const: 1 } } }, then: { properties: { previous: { type: 'null' } } }, else: { properties: { previous: { type: 'string' } } } }],
} as const;
