/**
 * The switch of the receipts, `RXN_RECEIPTS`: on — `1`, `true`, `yes` or `on` in any case — and with the key
 * that signs them (`RXN_RECEIPT_KEY`, `receipt-key.ts`), every answer of the public REST under `/v1` and of the hosted
 * MCP server at rxn.gg/mcp carries its signed receipt, `POST /v1/verify` and the MCP tool `verify_receipt` check one,
 * and the OpenAPI document describes both; off — unset, empty, `0`, `false`, `no`, `off`, or any other word — or no key,
 * the answers are as they were, the check is no route (404) and no tool. The MCP package
 * reads the same name with its own strict switches (`apps/rxn-mcp/src/cli.ts`). Read on the server where the answers
 * are made: no build carries it. Off wherever a deployment does not name it.
 *
 * And the checks' limits, said once here so the servers, the OpenAPI document and rxn.gg/docs name the same numbers.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const RECEIPTS_FLAG = 'RXN_RECEIPTS';

/** Where a deployment publishes the public keys of its receipts, under its own address (`receipt-key.ts`). */
export const RECEIPT_KEYS_PATH = '/.well-known/rxn-receipt-keys.json';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment puts a receipt on its answers: on only when its word says on. */
export const receiptsOn = (env: Env = process.env): boolean => ON.has((env[RECEIPTS_FLAG] ?? '').trim().toLowerCase());

/**
 * A check's limits (`verify.ts`): `perCallerPerMinute` checks a minute per caller (an address over HTTP, a connection
 * over stdio), and `weightPerMinute` of Hyperliquid's weight a minute for every check together — a book weighs 2, a
 * market's list or a candle 20 — apart from what the reads spend, and counted inside their shared budget as well; a
 * check's body at most `bodyBytes`.
 */
export const VERIFY_LIMITS = { perCallerPerMinute: 10, weightPerMinute: 120, bodyBytes: 131_072 } as const;

/** The daily check of the receipts (`receipt-audit.ts`): its sample, its runs, its history, and how long a whole receipt is kept behind a short one. */
export const AUDIT = {
  /** Receipts checked a run: one read of Hyperliquid each — a candle or a funding payment weighs 20, so five fit the checks' 120 a minute. */
  perRun: 5,
  /** Receipts waiting at most; past it, the oldest go. */
  sample: 50,
  /** Days the history keeps. */
  days: 30,
  /** One receipt set aside a minute per instance, at most. */
  offerEveryMs: 60_000,
  /** How long a whole receipt is kept behind its short form's link. */
  shelfMs: 86_400_000,
} as const;
