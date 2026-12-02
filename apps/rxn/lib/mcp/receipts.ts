/**
 * Receipts on an MCP server's read tools, and the tool that checks one — for the hosted server at rxn.gg/mcp
 * (`hosted.ts`) and RXN's MCP package (`apps/rxn-mcp/src/server.ts`) alike: each read tool's answer carries its signed
 * receipt (`lib/reads/receipt.ts`) — on the hosted server its short form, the whole one at its link, so an answer stays
 * within a chat's size, its length counted with the receipt before it is given — and `verify_receipt` checks one: its signature always, then the figure it names, read once from
 * Hyperliquid now (`lib/reads/verify.ts`), within a pace per caller and a budget of weight of its own. Only tools that
 * read: nothing here wraps a tool that signs or sends.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { receipted, type ReceiptDoor } from '../reads/receipt.ts';
import { VERIFY_LIMITS, VERIFY_NAME, verifyInputs, verifyReceipt, type VerifyDeps } from '../reads/verify.ts';
import { answerChars, tooLong, type CallContext, type Tool, type ToolResult } from './protocol.ts';
import { READ_ANNOTATIONS } from './read-tools.ts';

/**
 * Each tool, its answers with their receipt. With `maxChars` — the server's `maxResultChars` — the answer's length is
 * counted with its receipt, before it is given: an answer that fits only without it is given as any answer too long is
 * (`tooLong`), its receipt neither kept nor offered — so a receipt never pushes an answer past the limit.
 */
export function withReceipts(tools: readonly Tool[], door: ReceiptDoor, now: () => number, maxChars: number | null = null): Tool[] {
  const fits = maxChars === null ? undefined : (answer: Record<string, unknown>): ToolResult | null => (answerChars(answer) > maxChars ? tooLong(answerChars(answer), maxChars) : null);
  return tools.map((tool) => ({ ...tool, run: (args, context): Promise<ToolResult> => receipted(tool.name, door, args, now, () => tool.run(args, context), fits) }));
}

/** How many checks a caller has left: 0 — one more fits now; else the milliseconds until it does. */
export type VerifyPace = (key: string) => number | Promise<number>;

export function verifyTool(deps: VerifyDeps, pace: VerifyPace): Tool {
  return {
    name: VERIFY_NAME,
    title: 'Check a receipt',
    description: `Check an answer of RXN: give the \`receipt\` it carried (or the whole answer as \`answer\`). The server's Ed25519 signature is checked first, always — a receipt that was changed, or signed by a key this server does not publish or has revoked, stops there. Then the times and digests: an answer, reads or times that do not agree with a true signature come back verdict mismatch, nothing read — do not trust that answer. Then the one figure the receipt names, read again with the same question to Hyperliquid’s /info: a record that never changes (a closed candle, a funding payment, a fill) is compared — verdict same, differs or gone; a figure that moves (a price, a book, a position) is shown beside the one now and not compared — verdict moving. One read a check, at most ${VERIFY_LIMITS.perCallerPerMinute} checks a minute.`,
    inputSchema: verifyInputs(),
    annotations: READ_ANNOTATIONS,
    async run(args, context: CallContext): Promise<ToolResult> {
      const waitMs = await pace(`verify:${context.caller ?? context.session.id}`);
      if (waitMs > 0) {
        const wait = Math.max(1, Math.ceil(waitMs / 1000));
        return { data: { error: `Too many checks: ${VERIFY_LIMITS.perCallerPerMinute} a minute. Ask again in ${wait} s.`, retryInSeconds: wait }, error: true };
      }
      return verifyReceipt(deps, args);
    },
  };
}
