/**
 * What RXN Assistant costs: Anthropic's prices, and the credits a person pays for
 * an action. One credit is one cent of price; RXN pays Anthropic at most ⅔ of a cent for it — the price is 1.5× the cost.
 * Every action is counted from the tokens Anthropic reports (`usage`), each kind at its own price: input, cache read,
 * cache write, output. Credits = cost × 150, up to the next tenth.
 *
 * Unlike the editor's counter (`lib/editor/claude.ts` `costOf`, which takes a cache read at the input price), a cache
 * read is counted here at its own price: a person must never pay for a read as if it were new input.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** No Haiku: Sonnet answers questions, tickets and checks; Opus thinks in Deep. */
export const QUICK_MODEL = 'claude-sonnet-5-5';
/** The models a Deep answer may run on — one, picked by eval (`RXN_AI_DEEP_MODEL`), the same for trial and bought credits. */
export const DEEP_MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5'] as const;
export type DeepModel = (typeof DEEP_MODELS)[number];
export const DEFAULT_DEEP_MODEL: DeepModel = 'claude-opus-5-5';
export type AiModel = typeof QUICK_MODEL | DeepModel;

/** Dollars per million tokens (Anthropic's list; one price over the whole context): a 5-minute cache write is 1.25× input, a cache read 0.05×. */
export type Price = Readonly<{ input: number; cacheRead: number; cacheWrite: number; output: number }>;

export const PRICES: Readonly<Record<AiModel, Price>> = {
  'claude-sonnet-5-5': { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
  'claude-opus-5-5': { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 },
};

/**
 * Models Anthropic's server-side fallback may answer a declined Deep request on (`fallbacks: "default"`), at their own
 * prices — an answer is billed on the model that served it. A model not listed is priced as the dearest here, never the
 * cheapest.
 */
export const FALLBACK_PRICES: Readonly<Record<string, Price>> = {
  'claude-opus-5': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
  'claude-opus-4-8': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
  'claude-sonnet-5': { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
  'claude-fable-5-1': { input: 10, cacheRead: 0.25, cacheWrite: 12.5, output: 50 },
};
const DEAREST: Price = { input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50 };

/** The price of whatever model served a call — by its id, a date suffix aside. */
export function priceOf(model: string): Price {
  const id = model.replace(/-\d{8}$/, '');
  return (PRICES as Readonly<Record<string, Price>>)[id] ?? FALLBACK_PRICES[id] ?? DEAREST;
}

/** One credit's price in dollars, and the share of it RXN may pay: the price is 1.5× the cost. */
export const CREDIT_USD = 0.01;
export const MARKUP = 1.5;

export type Usage = Readonly<{
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}>;

export const isModel = (value: unknown): value is AiModel => typeof value === 'string' && Object.hasOwn(PRICES, value);

/** What one call cost RXN, in dollars. */
export function costOf(model: string, usage: Usage): number {
  const p = priceOf(model);
  return (usage.input_tokens * p.input + (usage.cache_read_input_tokens ?? 0) * p.cacheRead + (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite + usage.output_tokens * p.output) / 1e6;
}

/** Credits for a cost: × 150, up to the next tenth — never below a tenth for a call that cost anything. */
export function creditsOf(cost: number): number {
  if (!(cost > 0)) return 0;
  return Math.ceil(Number(((cost * MARKUP) / CREDIT_USD).toFixed(6)) * 10) / 10;
}

/**
 * The ceilings of one action: the context RXN builds, the tool calls, the answer. `reservedTurns`: the turns at their ceiling
 * held before the first call. The agent starts no turn that could pass what is held, so a Quick answer's fourth call is
 * covered by the three: real answers cost a tenth of that (3.1 credits at most in the live eval), and holding all four
 * would shut out anyone with under 33 credits.
 */
export const LIMITS = {
  quick: { inputTokens: 16_000, outputTokens: 1_500, calls: 4, reservedTurns: 3 },
  deep: { inputTokens: 16_000, outputTokens: 2_000, calls: 3, reservedTurns: 3 },
} as const;
export type Depth = keyof typeof LIMITS;

/**
 * The most an action can cost — its reserved turns at the ceiling of input as new input, and of output — in credits: what
 * is reserved before the first call, so a balance never goes below zero.
 */
export function reserveOf(model: AiModel, depth: Depth): number {
  const l = LIMITS[depth];
  /* At the requested model's price: a rare fallback that costs more is RXN's to absorb (settlement never takes more than was held). */
  const worst = costOf(model, { input_tokens: 0, cache_creation_input_tokens: l.inputTokens * l.reservedTurns, output_tokens: l.outputTokens * l.reservedTurns });
  return creditsOf(worst);
}

/** Tool calls one turn may make, and the characters their results may take together — the input ceiling held. */
export const TURN_TOOLS = 3;
export const TURN_RESULT_CHARS = 12_000;

/** What an answer costs as a person counts it — the price of a ticket or a check on Sonnet, 1.8 and 1.6 in the live eval («≈ N answers left»). */
export const ANSWER_CREDITS = 2;
/** A Deep answer, as said before it is asked: «Uses ≈ 25 answers». */
export const DEEP_ESTIMATE: Readonly<Record<DeepModel, number>> = { 'claude-sonnet-5-5': 7.5, 'claude-opus-5-5': 13.5 };

export const answersLeft = (credits: number): number => Math.max(0, Math.floor(credits / ANSWER_CREDITS));
export const answersOf = (credits: number): number => Math.max(1, Math.round(credits / ANSWER_CREDITS));
