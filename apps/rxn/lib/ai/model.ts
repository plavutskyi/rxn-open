/**
 * The model behind RXN Assistant, through Anthropic's own SDK and only with RXN's own key — one turn at a
 * time, its text streamed as it comes. The loop (`agent.ts`) asks a turn, runs the tools it calls, and asks again.
 *
 * Quick answers run on Claude Sonnet 5.5, Deep on the one Deep model (Opus 5.5 by default; no Haiku), both at effort
 * «low», with Anthropic's server-side fallback for a declined request. The system part and the tools carry the
 * cache's mark: the same bytes for everyone.
 *
 * Server only. The key is never logged, returned or written anywhere.
 */

import Anthropic from '@anthropic-ai/sdk';
import { type AiModel, type Usage } from './rates.ts';

export type Block =
  | Readonly<{ type: 'text'; text: string }>
  | Readonly<{ type: 'tool_use'; id: string; name: string; input: unknown }>
  | Readonly<{ type: string; [key: string]: unknown }>;

export type Message = Readonly<{ role: 'user' | 'assistant'; content: string | readonly unknown[] }>;

export type Turn = Readonly<{
  model: AiModel;
  system: string;
  context: string;
  tools: readonly Readonly<{ name: string; description: string; strict: true; input_schema: Record<string, unknown> }>[];
  messages: readonly Message[];
  maxTokens: number;
  /** No longer than this, in ms — the answer's deadline, so the function always lives to settle. */
  timeoutMs?: number;
  /** The answer's last turn: it must write, not call a tool (`tool_choice: none`). */
  noTools?: boolean;
}>;

export type TurnOut = Readonly<{ content: readonly Block[]; stopReason: string | null; usage: Usage; model: string }>;

export interface ModelClient {
  turn(turn: Turn, onText: (delta: string) => void): Promise<TurnOut>;
}

/**
 * A turn that did not finish: Anthropic failed (busy, down, refused the key) or the answer's deadline cut the stream.
 * `partial` is what the turn had already used by then — billed like any other turn; the person is charged
 * nothing for it only when nothing of the answer reached them.
 */
export class ModelError extends Error {
  readonly partial: Readonly<{ usage: Usage; model: string }> | null;
  readonly timedOut: boolean;
  constructor(message: string, partial: Readonly<{ usage: Usage; model: string }> | null = null, timedOut = false) {
    super(message);
    this.partial = partial;
    this.timedOut = timedOut;
  }
}

/** What a cut stream had used: its input from the start event, its output so far. */
function partialOf(stream: { currentMessage?: { usage?: unknown; model?: string } | undefined }, model: string, streamedChars = 0): Readonly<{ usage: Usage; model: string }> | null {
  const usage = stream.currentMessage?.usage as Usage | undefined;
  if (!usage) return null;
  /* The output's count comes only at the stream's end: a cut turn is billed for what streamed (on the safe side, 3 characters a token). */
  return { usage: { input_tokens: Number(usage.input_tokens ?? 0), output_tokens: Math.max(Number(usage.output_tokens ?? 0), Math.ceil(streamedChars / 3)), cache_read_input_tokens: Number(usage.cache_read_input_tokens ?? 0), cache_creation_input_tokens: Number(usage.cache_creation_input_tokens ?? 0) }, model: stream.currentMessage?.model ?? model };
}

export function anthropicClient(apiKey: string): ModelClient {
  const client = new Anthropic({ apiKey, timeout: 45_000, maxRetries: 0 });
  return {
    async turn(t, onText) {
      const params = {
        model: t.model,
        max_tokens: t.maxTokens,
        system: [
          { type: 'text' as const, text: t.system, cache_control: { type: 'ephemeral' as const } },
          { type: 'text' as const, text: t.context },
        ],
        tools: t.tools.map((tool) => ({ ...tool })) as unknown as Anthropic.Tool[],
        messages: t.messages as unknown as Anthropic.MessageParam[],
        /* «low» for both: the cost figures of the plan (and «Uses ≈ N answers») are worked out at it. */
        output_config: { effort: 'low' as const },
        ...(t.noTools ? { tool_choice: { type: 'none' as const } } : {}),
      };
      /* The whole stream — not only its first bytes — ends by the answer's deadline: the function always lives to settle. */
      const ms = t.timeoutMs ?? 45_000;
      const signal = AbortSignal.timeout(ms);
      let stream: { currentMessage?: { usage?: unknown; model?: string } | undefined } = {};
      let streamed = 0;
      /* Set only by an error our own listener threw: that failure is ours; any other is Anthropic's, billed for what it used. */
      let ours = false;
      /* A non-text block seen since the last text, and whether any text has been shown this turn. */
      let needBreak = false;
      let shown = false;
      try {
        let message;
        /* A declined request goes to Anthropic's own fallback within the same call. */
        const s = client.beta.messages.stream({ ...(params as unknown as Parameters<typeof client.beta.messages.stream>[0]), betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as Parameters<typeof client.beta.messages.stream>[0], { timeout: ms, signal });
        stream = s as unknown as typeof stream;
        s.on('text', (delta: string) => {
          streamed += delta.length;
          /* Text after a non-text block (Anthropic's fallback, a tool call) starts a new paragraph, as the final join does. */
          if (needBreak && shown && delta) onText('\n\n');
          needBreak = false;
          if (delta) shown = true;
          try {
            onText(delta);
          } catch (e) {
            ours = true;
            throw e;
          }
        });
        /* Thinking and a half-written tool call are output too: counted for a cut turn's bill. */
        s.on('streamEvent', (raw: unknown) => {
          const e = raw as { type?: string; delta?: { thinking?: string; partial_json?: string }; content_block?: { type?: string } };
          if (e.type === 'content_block_start' && e.content_block?.type !== 'text') needBreak = true;
          if (e.type === 'content_block_delta') streamed += (e.delta?.thinking?.length ?? 0) + (e.delta?.partial_json?.length ?? 0);
        });
        message = await s.finalMessage();
        return { content: message.content as unknown as Block[], stopReason: message.stop_reason ?? null, usage: message.usage as unknown as Usage, model: message.model };
      } catch (error) {
        const timedOut = signal.aborted || error instanceof Anthropic.APIUserAbortError;
        /* An error our own listener threw comes back wrapped as a plain AnthropicError with a cause: ours, not Anthropic's. */
        if (!timedOut && ours) throw (error instanceof Anthropic.AnthropicError && (error as { cause?: unknown }).cause instanceof Error ? (error as { cause: Error }).cause : error);
        /* A stream dropped mid-way surfaces as a plain AnthropicError: Anthropic's failure too, billed for what it used. */
        if (timedOut || error instanceof Anthropic.APIError || error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.AnthropicError) {
          throw new ModelError(timedOut ? 'deadline' : `anthropic ${error instanceof Anthropic.APIError ? error.status : 'connection'}`, partialOf(stream, t.model, streamed), timedOut);
        }
        throw error;
      }
    },
  };
}
