/**
 * One answer of RXN Assistant: the model's turns and the tools they call, within the action's ceilings — at
 * most `calls` turns, `maxTokens` each, the conversation cut to fit — with every turn's `usage` kept for the credits.
 *
 * The answer's text streams to the person as it comes, and code checks it (`guards.ts`): a number that no tool read and the
 * person did not say never reaches the screen — it is replaced by a mark that a figure was left out, in the stream as in
 * the final text — and an answer that tells the person what to trade or promises a result is withheld for fixed words.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { adviceIn, leaksPrompt, maskNumbers, numbersIn, numbersOf, unverifiedSpans, type Span } from './guards.ts';
import { ModelError, type Message, type ModelClient } from './model.ts';
import { costOf, LIMITS, TURN_RESULT_CHARS, TURN_TOOLS, type AiModel, type Depth, type Usage } from './rates.ts';
import { ToolFailure, type ToolName } from './tools.ts';

export type Spent = Readonly<{ model: AiModel; usage: Usage; cost: number }>;

export type AgentInput = Readonly<{
  client: ModelClient;
  model: AiModel;
  depth: Depth;
  system: string;
  context: string;
  tools: readonly Readonly<{ name: string; description: string; strict: true; input_schema: Record<string, unknown> }>[];
  /** Earlier turns, as text only; the person's question last. */
  history: readonly Readonly<{ role: 'user' | 'assistant'; text: string }>[];
  run: (name: ToolName, args: Record<string, unknown>) => Promise<Readonly<{ data: unknown }>>;
  onText: (delta: string) => void;
  onStatus: (key: string, detail?: string) => void;
  /** The person's own positions as read in this run, said as a trade — their stop said back is no signal. */
  held?: () => string;
  /** The person went away (the stream closed): no new turn is asked. */
  gone?: () => boolean;
  /** No new turn after this moment (ms) — the function's own time runs out after it. */
  deadline?: number;
  /** The clock the deadline was set by (the route's own): never mixed with another. */
  now?: () => number;
  /** Where each paid call is written as it lands — the caller settles it whatever happens after. */
  sink?: Spent[];
  /** Dollars the action may cost (what was held for it): no turn starts whose worst case would pass it. */
  budgetUsd?: number;
  /** The model called note_distress: the run stops there — RXN's own fixed words answer, not the model's. */
  care?: () => boolean;
  /** What the answer's numbers may come from, shared with the stream's own check; one of its own when not given. */
  watch?: NumberWatch;
  /** The mark a number no data verifies is replaced by on screen («n/a»). */
  mask?: string;
}>;

export type AgentOut = Readonly<{
  /** The model's words as written — what the checks read; never shown as they are. */
  text: string;
  /** The words as the person sees them: every number no data verifies replaced by the mark. */
  shown: string;
  spent: readonly Spent[];
  /** The numbers no data verified — counted for the operator's report, never shown. */
  unverified: readonly string[];
  withheld: boolean;
  /** The model declined, a call to it failed (Anthropic's error), or the answer's own deadline cut it. */
  failed: 'refusal' | 'model' | 'timeout' | null;
  calls: number;
}>;

/** A tool's answer as the model reads it: JSON, cut at this many characters. */
export const RESULT_CHARS = 6_000;
/** Bytes of UTF-8 a token is taken for when the conversation is cut to fit — on the safe side, for any script. */
const BYTES_PER_TOKEN = 1;
const bytes = (text: string) => new TextEncoder().encode(text).length;

/** A string the API accepts: half of a split emoji (a lone surrogate) becomes U+FFFD — a cut is never a broken request. */
export const wellFormed = (text: string) => text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');

/** The conversation cut to the action's input ceiling: newest kept, the question always. */
export function fitHistory(history: AgentInput['history'], maxTokens: number, fixed: number): Message[] {
  let room = maxTokens * BYTES_PER_TOKEN - fixed;
  const out: Message[] = [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const h = history[i]!;
    const text = wellFormed(h.text.slice(0, 4_000));
    if (out.length > 0 && bytes(text) > room) break;
    room -= bytes(text);
    out.unshift({ role: h.role, content: text });
  }
  while (out.length && out[0]!.role !== 'user') out.shift();
  return out;
}

/** The numbers the system part itself says — RXN's fee — which an answer may repeat. */
export const PROMPT_NUMBERS: readonly number[] = [0.02, 0.0002, 0.005, 0.00005, 0.01, 0.0001, 10, 112, 911, 988, 999, 7333, 116123];

/** A clock and the answer's day: the date the answer may name, as «станом на 06.11» — the request gave it, not a tool. */
type Clock = () => number;

/**
 * What an answer's numbers may come from, growing as the tools read: the person's own words, the figures RXN's own words
 * give the model (`PROMPT_NUMBERS`), today's date and every number a tool returned so far. The stream checks each sentence
 * against what was read before it — a number written before its data was read is the model's memory.
 */
export type NumberWatch = Readonly<{ add: (data: unknown) => void; spans: (text: string) => readonly Span[] }>;

export function numberWatch(history: AgentInput['history'], now: Clock): NumberWatch {
  const personal = history.filter((h) => h.role === 'user').flatMap((h) => numbersOf(h.text).flatMap((t) => [t.value * t.scale, t.percent ? t.value / 100 : t.value]));
  const read: unknown[] = [];
  return {
    add: (data) => {
      read.push(data);
    },
    spans: (text) => {
      if (!text) return [];
      const { numbers, strings } = numbersIn(read);
      return unverifiedSpans(text, [...numbers, ...personal, ...PROMPT_NUMBERS], [...strings, new Date(now()).toISOString()]);
    },
  };
}

/** The mark a number no data verifies is replaced by, when the caller names none. */
export const MASK = 'n/a';

export async function runAgent(input: AgentInput): Promise<AgentOut> {
  const limits = LIMITS[input.depth];
  const fixed = Math.round((input.system.length + input.context.length + JSON.stringify(input.tools).length) / 4);
  const messages: Message[] = fitHistory(input.history, limits.inputTokens, fixed);
  const spent: Spent[] = input.sink ?? [];
  const watch = input.watch ?? numberWatch(input.history, input.now ?? Date.now);
  let text = '';
  let calls = 0;
  let failed: AgentOut['failed'] = null;
  const allowed = new Set(input.tools.map((t) => t.name));
  const deadline = input.deadline ?? Number.POSITIVE_INFINITY;
  const clock = input.now ?? Date.now;

  /* The same ceiling a reservation holds (`reserveOf`): a turn's input at the cache-write price. */
  const worstTurn = costOf(input.model, { input_tokens: 0, cache_creation_input_tokens: limits.inputTokens, output_tokens: limits.outputTokens });
  while (calls < limits.calls && !input.gone?.() && clock() < deadline - 3_000) {
    /* A turn whose worst case would pass what was held for the action is not started. */
    if (calls > 0 && input.budgetUsd !== undefined && spent.reduce((s, x) => s + x.cost, 0) + worstTurn > input.budgetUsd) break;
    calls += 1;
    let out;
    try {
      const timeoutMs = Number.isFinite(deadline) ? Math.max(3_000, deadline - clock()) : undefined;
      /* The last turn the ceiling allows — or the last the budget allows — writes the answer: no tool call is left hanging. */
      const lastBudget = input.budgetUsd !== undefined && spent.reduce((s, x) => s + x.cost, 0) + 2 * worstTurn > input.budgetUsd;
      const noTools = calls >= limits.calls || (calls > 1 && lastBudget);
      /* A later turn's words start a new paragraph on screen exactly as in the final text: the stream's checks see the same
         sentence starts as the final one. */
      let first = true;
      out = await input.client.turn({ model: input.model, system: input.system, context: input.context, tools: input.tools, messages, maxTokens: limits.outputTokens, timeoutMs, noTools }, (d) => {
        if (first && d && text) input.onText(text.endsWith('\n') ? '\n' : '\n\n');
        if (d) first = false;
        input.onText(d);
      });
    } catch (error) {
      if (error instanceof ModelError) {
        /* Our deadline cutting the stream is no error of Anthropic's: it is never refunded as one. */
        failed = error.timedOut ? 'timeout' : 'model';
        /* A cut turn still cost what it used: billed (the operator's report sees it), charged only if part of the answer showed. */
        if (error.partial) spent.push({ model: error.partial.model as AiModel, usage: error.partial.usage, cost: costOf(error.partial.model, error.partial.usage) });
      } else if (!input.gone?.()) throw error;
      break;
    }
    /* Each attempt billed on the model that served it — a server-side fallback's at its own price, its declined try too. */
    const iterations = (out.usage as { iterations?: readonly Record<string, unknown>[] }).iterations;
    if (Array.isArray(iterations) && iterations.length > 0) {
      for (const it of iterations) {
        const usage = { input_tokens: Number(it.input_tokens ?? 0), output_tokens: Number(it.output_tokens ?? 0), cache_read_input_tokens: Number(it.cache_read_input_tokens ?? 0), cache_creation_input_tokens: Number(it.cache_creation_input_tokens ?? 0) };
        const model = typeof it.model === 'string' ? it.model : out.model;
        spent.push({ model: model as AiModel, usage, cost: costOf(model, usage) });
      }
    } else spent.push({ model: out.model as AiModel, usage: out.usage, cost: costOf(out.model, out.usage) });
    /* Served by another model (Anthropic's fallback, priced past the hold): no further turn — the budget held for one model only. */
    const bare = (id: string) => id.replace(/-\d{8}$/, '');
    const servedElsewhere = spent.some((x) => bare(x.model) !== bare(input.model));
    /* The words are the turn's final blocks, not what streamed: a fallback mid-stream starts its answer again. */
    /* Text blocks a non-text block separates (Anthropic's fallback, a tool call) are separate paragraphs, as on the stream. */
    let said = '';
    let gap = false;
    for (const b of out.content) {
      if (b.type !== 'text') {
        gap = true;
        continue;
      }
      const t = String((b as { text?: unknown }).text ?? '');
      if (t) said += (said && gap ? '\n\n' : '') + t;
      if (t) gap = false;
    }
    if (said) text += (text && !text.endsWith('\n') ? '\n\n' : '') + said;
    if (out.stopReason === 'refusal') {
      failed = 'refusal';
      break;
    }
    const uses = (out.content.filter((b) => b.type === 'tool_use') as readonly { type: 'tool_use'; id: string; name: string; input: unknown }[]);
    if (out.stopReason !== 'tool_use' || uses.length === 0 || servedElsewhere) break;
    if (calls >= limits.calls) break;
    /* Reads of Hyperliquid take seconds: none start when the answer's time is nearly out — the function must live to settle. */
    if (clock() > deadline - 15_000) {
      failed = 'timeout';
      break;
    }
    messages.push({ role: 'assistant', content: out.content as readonly unknown[] });
    let room = TURN_RESULT_CHARS;
    const results = await Promise.all(
      uses.map(async (u, i) => {
        const args = u.input && typeof u.input === 'object' && !Array.isArray(u.input) ? (u.input as Record<string, unknown>) : {};
        if (i >= TURN_TOOLS) return { type: 'tool_result', tool_use_id: u.id, content: `At most ${TURN_TOOLS} tools a turn.`, is_error: true };
        if (!allowed.has(u.name)) return { type: 'tool_result', tool_use_id: u.id, content: 'This tool is not available in this answer.', is_error: true };
        input.onStatus(u.name, typeof args.market === 'string' ? args.market : undefined);
        try {
          /* A tool's reads end by the answer's deadline too: the function always lives to settle and tally. */
          const left = Number.isFinite(deadline) ? Math.max(1_000, deadline - clock() - 5_000) : 30_000;
          let timer: ReturnType<typeof setTimeout> | undefined;
          const { data } = await Promise.race([
            input.run(u.name as ToolName, args),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new ToolFailure('The read took too long; say you could not read it now.')), left);
            }),
          ]).finally(() => clearTimeout(timer));
          watch.add(data);
          const json = wellFormed(JSON.stringify(data).slice(0, Math.min(RESULT_CHARS, Math.max(500, room))));
          room -= json.length;
          return { type: 'tool_result', tool_use_id: u.id, content: json };
        } catch (error) {
          const said = error instanceof ToolFailure ? error.message : 'The read failed; say you could not read it now.';
          return { type: 'tool_result', tool_use_id: u.id, content: wellFormed(said), is_error: true };
        }
      }),
    );
    messages.push({ role: 'user', content: results });
    /* Distress noticed: no further turn — RXN's own words answer (the model gets no free, unchecked turns after it). */
    if (input.care?.()) break;
  }

  /* Stopped by the answer's own time with nothing written: a timeout, as when the stream is cut. */
  if (!failed && !text.trim() && calls > 0 && clock() >= deadline - 15_000) failed = 'timeout';
  const spans = watch.spans(text);
  const unverified = spans.map((x) => x.text);
  /* The person's own words: their trade said back is no order. */
  const said = input.history.filter((h) => h.role === 'user').slice(-3).map((h) => h.text).join('\n');
  const withheld = adviceIn(text, said, input.held?.() ?? '').length > 0 || leaksPrompt(text, input.system);
  return { text: text.trim(), shown: maskNumbers(text, spans, input.mask ?? MASK).trim(), spent, unverified, withheld, failed, calls };
}
