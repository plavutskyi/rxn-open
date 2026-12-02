/**
 * The model's answer on the wire: the one JSON shape Structured Outputs holds Claude to (`SENTENCE_SCHEMA`), and
 * that shape laid flat for the engine (`draftOf`). Nothing is checked here: the engine's `readDraft` is the check, and it
 * takes the flat draft as it always did.
 *
 * Why this shape. A live run of the earlier schema: `count_tokens` took the request, `messages.create` answered
 * 400 «Schema is too complex» after 8–80 seconds. The schema then had 19 fields that could be left out — under the 24
 * Anthropic names as a limit, but each field that may be left out roughly doubles a part of the grammar the API compiles
 * from the schema, and the API has its own limits on that grammar's size besides the named ones (Anthropic's docs,
 * «Structured outputs», «Schema complexity limits»). So now, by the docs' own advice — make fields required, flatten:
 *
 * - **Nothing may be left out.** `required` names every field, the pair's two included: 0 optional fields of 24.
 * - **No field of two types.** No `anyOf`, no type list, no `null`: 0 unions of 16. What the person did not say is a value
 *   of its own — `"none"` for a choice, `""` for the market — and a number not said is not in the list.
 * - **The numbers in pairs.** Twelve numbers that may each be absent are one list of `{ name, value }` that may be empty.
 * - **One level down and no deeper**: the list's pair. No recursion, no `$ref`, no numeric or string constraints.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { BotFrame } from '../../engine/backtest.ts';
import { SENTENCE_ASKS, SENTENCE_EVERY, SENTENCE_FRAMES, SENTENCE_NUMBERS, SENTENCE_SIDES, SENTENCE_SIGNALS, SENTENCE_TEMPLATES, type SentenceAsk, type SentenceEvery, type SentenceNumber, type SentenceSide, type SentenceSignal, type SentenceTemplate } from '../../engine/sentence.ts';

/** A choice the person did not make: a value of its own, so that no field is ever «this or null». */
export const NOT_SAID = 'none';

/** The choices of a draft, each a field of the answer with `NOT_SAID` beside its own values. */
const CHOICES = { ask: SENTENCE_ASKS, template: SENTENCE_TEMPLATES, every: Object.keys(SENTENCE_EVERY) as SentenceEvery[], side: SENTENCE_SIDES, frame: SENTENCE_FRAMES, signal: SENTENCE_SIGNALS } as const;
type ChoiceName = keyof typeof CHOICES;
const CHOICE_NAMES = Object.keys(CHOICES) as ChoiceName[];

const choice = (values: readonly string[]) => ({ type: 'string', enum: [NOT_SAID, ...values] });

/** The one shape the model may answer in: every field always there, of one type, one level deep at most. */
export const SENTENCE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['understood', 'ask', 'template', 'market', 'numbers', 'every', 'side', 'frame', 'signal'],
  properties: {
    understood: { type: 'boolean' },
    ask: choice(CHOICES.ask),
    template: choice(CHOICES.template),
    market: { type: 'string' },
    numbers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'value'],
        properties: { name: { type: 'string', enum: [...SENTENCE_NUMBERS] }, value: { type: 'number' } },
      },
    },
    every: choice(CHOICES.every),
    side: choice(CHOICES.side),
    frame: choice(CHOICES.frame),
    signal: choice(CHOICES.signal),
  },
} as const;

type Or<T> = T | typeof NOT_SAID;

/** An answer of the schema's shape, as the model writes it. */
export type SentenceAnswer = Readonly<{
  understood: boolean;
  ask: Or<SentenceAsk>;
  template: Or<SentenceTemplate>;
  market: string;
  numbers: readonly Readonly<{ name: SentenceNumber; value: number }>[];
  every: Or<SentenceEvery>;
  side: Or<SentenceSide>;
  frame: Or<BotFrame>;
  signal: Or<SentenceSignal>;
}>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumberName = (v: unknown): v is SentenceNumber => typeof v === 'string' && (SENTENCE_NUMBERS as readonly string[]).includes(v);

/** An answer that says two things at once: nothing of it is read. */
const CONTRADICTED = { understood: false, ask: 'OTHER' } as const;

/**
 * The answer laid flat — the shape the engine's `readDraft` reads: what was not said is left out, each pair becomes its
 * number's field. Only the schema's own fields are taken; anything else is left behind, and whatever is taken is still
 * the engine's to check. A number named twice with two values is a contradiction: the whole answer is «not understood»,
 * never one of the two picked. Not an object — handed on as it is, and the engine reads it as «not understood».
 */
export function draftOf(answer: unknown): unknown {
  if (!isObject(answer)) return answer;
  const flat: Record<string, unknown> = {};
  if (typeof answer.understood === 'boolean') flat.understood = answer.understood;
  for (const name of CHOICE_NAMES) {
    const value = answer[name];
    if (typeof value === 'string' && value !== NOT_SAID) flat[name] = value;
  }
  if (typeof answer.market === 'string' && answer.market.trim() !== '') flat.market = answer.market;
  for (const pair of Array.isArray(answer.numbers) ? answer.numbers : []) {
    if (!isObject(pair) || !isNumberName(pair.name) || typeof pair.value !== 'number') continue;
    if (pair.name in flat && flat[pair.name] !== pair.value) return { ...CONTRADICTED };
    flat[pair.name] = pair.value;
  }
  return flat;
}

export type FlatDraft = Readonly<
  { understood?: boolean; ask?: SentenceAsk; template?: SentenceTemplate; market?: string } & Partial<Record<SentenceNumber, number>> & { every?: SentenceEvery; side?: SentenceSide; frame?: BotFrame; signal?: SentenceSignal }
>;

/**
 * The other way: a flat draft written as the model would answer it — for the model's stand-ins only (the tests and the
 * eyes scripts), never on the way of a request. `understood` defaults to «yes» unless a question is asked.
 */
export function answerOf(draft: FlatDraft): SentenceAnswer {
  return {
    understood: draft.understood ?? draft.ask === undefined,
    ask: draft.ask ?? NOT_SAID,
    template: draft.template ?? NOT_SAID,
    market: draft.market ?? '',
    numbers: SENTENCE_NUMBERS.flatMap((name) => (draft[name] === undefined ? [] : [{ name, value: draft[name]! }])),
    every: draft.every ?? NOT_SAID,
    side: draft.side ?? NOT_SAID,
    frame: draft.frame ?? NOT_SAID,
    signal: draft.signal ?? NOT_SAID,
  };
}
