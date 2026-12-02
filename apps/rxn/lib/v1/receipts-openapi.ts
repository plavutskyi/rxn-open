/**
 * The receipts in the public REST's OpenAPI document, only while the deployment makes them (`RXN_RECEIPTS` on
 * and its key): the signed receipt every answer carries (`lib/reads/receipt.ts`), its check and `POST /v1/verify`
 * (`lib/reads/verify.ts`).
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { MAX_RECEIPT_READS, RECEIPT_FORMAT } from '../reads/receipt.ts';
import { VERIFY_LIMITS } from '../reads/verify.ts';
import { RECEIPT_KEYS_PATH } from '../reads/receipts.ts';

type Schema = Readonly<Record<string, unknown>>;

const STR = { type: 'string' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const N_NUM = { type: ['number', 'null'] } as const;
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const obj = (properties: Readonly<Record<string, unknown>>, optional: readonly string[] = [], open = false): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: open,
});

const VERDICTS = ['same', 'differs', 'gone', 'moving', 'nothing-to-check', 'mismatch', 'bad-signature', 'unknown-key', 'revoked-key', 'unsigned'] as const;

const CHECK: Schema = {
  ...obj(
    {
      pick: { type: 'string', enum: ['market', 'book', 'trades', 'candle', 'funding', 'fill', 'position', 'maintenance'], description: 'What the one question reads: a market’s list (`metaAndAssetCtxs`), a book, the latest trades, one candle, one funding payment (`fundingHistory`), one fill (`userFillsByTime`), an account’s position or its maintenance margin (`clearinghouseState`).' },
      kind: { type: 'string', enum: ['fixed', 'moving'], description: '`fixed` — a record Hyperliquid gives the same every time: a candle closed before it was read, a funding payment, a fill; checked against Hyperliquid again. `moving` — a price, a book, the latest trade, a position, funding now: shown beside the figure now, never compared.' },
      coin: STR,
      field: { type: 'string', enum: ['price', 'mark', 'funding'] },
      interval: STR,
      time: { type: 'integer', description: 'The candle’s open time, the payment’s or the fill’s time, ms.' },
      tid: { type: 'integer', description: 'The fill’s trade id.' },
      user: { type: 'string', description: 'The address the answer was asked about — no other.' },
      path: { type: ['string', 'null'], description: 'Where the figure stands in the answer: `price`, `candles[2].close`; null — a record of one of the receipt’s reads the answer does not print.' },
      value: { type: 'number', description: 'The figure as the answer — or Hyperliquid’s answer to the read — says it.' },
      form: { type: 'string', enum: ['sig8', 'sig6', 'pct5', 'usd', 'raw'], description: 'How the answer writes it: 8 or 6 significant digits, a percent with 5 decimals, dollars and cents, as Hyperliquid gives it.' },
      request: { type: 'object', description: 'The body to send to Hyperliquid’s `/info` for it again.' },
    },
    ['coin', 'field', 'interval', 'time', 'tid', 'user'],
  ),
  description: 'One figure and the one question to Hyperliquid that answers it again.',
};

export const RECEIPT_SCHEMAS: Readonly<Record<string, Schema>> = {
  Receipt: {
    ...obj(
      {
        format: { type: 'string', const: RECEIPT_FORMAT },
        tool: { type: 'string', description: 'The MCP tool of the same read.' },
        network: { type: 'string', enum: ['mainnet', 'testnet'] },
        sources: { type: 'array', items: STR, description: '`hyperliquid-info`, `rxn-engine` (RXN’s own arithmetic on it), `rxn-calendar`, `rxn-skills`, or a source the answer names.' },
        api: { type: ['string', 'null'], description: 'Hyperliquid’s `/info`, when the answer read it.' },
        reads: { type: 'array', maxItems: MAX_RECEIPT_READS, items: obj({ request: { type: 'object' }, readAt: TIME, cached: { type: 'boolean' } }), description: 'Each question asked of `/info`, when Hyperliquid answered it, and whether it was kept rather than asked for this answer.' },
        readsMore: { type: 'integer', description: `Reads past the first ${MAX_RECEIPT_READS}, not listed.` },
        readsDigest: { type: 'string', pattern: '^sha256:[0-9a-f]{64}$', description: 'SHA-256 over the RFC 8785 JSON of `reads`: what the signature holds of them.' },
        readAt: { ...TIME, description: 'When the oldest read was answered.' },
        venueTime: { type: ['string', 'null'], format: 'date-time', description: 'Hyperliquid’s own time in the answer: a book’s, the latest trade’s, the last candle’s.' },
        block: { type: ['integer', 'null'], description: 'A chain’s block height the answer stands on (Elysium’s).' },
        servedAt: TIME,
        fresh: obj({ ageSeconds: { type: 'number' }, cached: { type: 'boolean' }, staleAfterSeconds: { type: 'number' }, stale: { type: 'boolean' } }),
        digest: { type: 'string', pattern: '^sha256:[0-9a-f]{64}$', description: 'SHA-256 over the answer’s RFC 8785 canonical JSON without `receipt`.' },
        check: { oneOf: [ref('ReceiptCheck'), { type: 'null' }] },
        verify: { type: 'string', description: 'Where to check it.' },
        key: { type: 'string', pattern: '^ed25519-[0-9a-f]{16}$', description: `The id of the key that signed it, in the JWK set at ${RECEIPT_KEYS_PATH}.` },
        signature: { type: 'string', pattern: '^[A-Za-z0-9_-]{86}$', description: 'Ed25519, base64url, over the UTF-8 bytes of `format`, a line feed, and the RFC 8785 JSON of the receipt without `signature`, `reads` (held by `readsDigest`) and `full` (the short form’s link). The call’s arguments are not signed: only the questions they made of Hyperliquid, in `reads` and `check`, and the answer, by `digest`.' },
      },
      ['readsMore'],
    ),
    description: 'Where the answer’s numbers come from, how fresh it is, its digest, one figure to check, and the server’s signature over all of it.',
  },
  ReceiptCheck: CHECK,
  VerifyRequest: { ...obj({ receipt: { type: 'object', description: 'The receipt an answer carried.' }, answer: { type: 'object', description: 'The whole answer, its receipt inside — to recount its digest too.' } }, ['receipt', 'answer']), description: 'A receipt, or an answer with its receipt, or both.' },
  Verification: obj(
    {
      tool: { type: ['string', 'null'] },
      verdict: { type: 'string', enum: [...VERDICTS], description: '`same` / `differs` / `gone` — a fixed record read again; `moving` — a figure that moves, shown not compared; `nothing-to-check`; `mismatch` — the signature holds but the answer’s digest, the reads’ digest or the times do not agree with the receipt (`mismatches`), and nothing was read; `bad-signature`, `unknown-key`, `revoked-key`, `unsigned` — the signature is not the server’s word, and nothing was read.' },
      mismatches: { type: 'array', items: { type: 'string', enum: ['digest', 'reads', 'time'] }, description: 'With `mismatch`: what did not agree with the receipt.' },
      signature: obj({ valid: { type: 'boolean' }, key: { type: ['string', 'null'] }, known: { type: 'boolean', description: 'Whether this server publishes the key.' }, revoked: { type: 'boolean', description: 'Whether this server revoked the key: its signature is never accepted.' } }),
      time: obj({ readAt: { type: ['string', 'null'], format: 'date-time' }, servedAt: { type: ['string', 'null'], format: 'date-time' }, checkedAt: TIME, inOrder: { type: 'boolean', description: 'Read, served, checked in that order, and `fresh.ageSeconds` the time between the first two.' } }),
      digest: { oneOf: [obj({ inReceipt: { type: ['string', 'null'] }, ofAnswer: STR, matches: { type: 'boolean' } }), { type: 'null' }] },
      reads: { oneOf: [obj({ listed: { type: 'integer' }, matches: { type: 'boolean' } }), { type: 'null' }] },
      checked: { type: 'boolean', description: 'Whether the figure was read again from Hyperliquid.' },
      kind: { type: 'string', enum: ['fixed', 'moving'] },
      same: { type: 'boolean', description: 'A fixed record only: whether Hyperliquid gives it the same now.' },
      figure: obj({ path: { type: ['string', 'null'] }, inReceipt: { type: 'number' }, now: N_NUM, difference: N_NUM, differencePct: N_NUM, inAnswer: N_NUM, receiptMatchesAnswer: { type: 'boolean' } }, ['inAnswer', 'receiptMatchesAnswer']),
      secondsBetween: N_NUM,
      request: { type: 'object' },
      api: STR,
      note: STR,
    },
    ['mismatches', 'kind', 'same', 'figure', 'secondsBetween', 'request', 'api'],
  ),
};

/** Each answer of these schemas may carry its receipt. */
export function withReceipts(schemas: Readonly<Record<string, Schema>>, names: readonly string[]): Record<string, Schema> {
  /* An answer of one shape gets the field; one of several shapes (`oneOf`) gets it in each. */
  const add = (schema: Schema): Schema => {
    const s = schema as { properties?: Record<string, unknown>; oneOf?: Schema[] };
    if (s.properties) return { ...schema, properties: { ...s.properties, receipt: ref('Receipt') } };
    if (Array.isArray(s.oneOf)) return { ...schema, oneOf: s.oneOf.map(add) };
    return schema;
  };
  const out: Record<string, Schema> = { ...schemas };
  for (const name of names) if (out[name]) out[name] = add(out[name]!);
  return out;
}

/** `POST /v1/verify` as the document says it. */
export function verifyPath(failure: (description: string) => unknown): Schema {
  return {
    description: 'A receipt checked: `POST` only (and `OPTIONS` for a browser).',
    post: {
      operationId: 'verifyReceipt',
      summary: 'Check a receipt',
      description: `Give the receipt an answer carried — or the whole answer with it. The Ed25519 signature is checked first, always: a receipt changed after it was signed, or signed by a key this server does not publish (${RECEIPT_KEYS_PATH}), stops there, nothing read. Then the times and digests, and the one figure it names, read with the same question to Hyperliquid’s \`/info\`: a fixed record (a closed candle, a funding payment, a fill) is compared — \`same\`, \`differs\` or \`gone\`; a moving figure (a price, a book, a position) is shown beside the one now, not compared — \`moving\`. One read a check; at most ${VERIFY_LIMITS.perCallerPerMinute} checks a minute per address, within a budget of Hyperliquid’s weight of the checks’ own (${VERIFY_LIMITS.weightPerMinute} a minute); a body of at most ${VERIFY_LIMITS.bodyBytes.toLocaleString('en-US')} bytes.`,
      tags: ['About'],
      requestBody: { required: true, content: { 'application/json': { schema: ref('VerifyRequest') } } },
      responses: {
        '200': { description: 'The check.', content: { 'application/json': { schema: ref('Verification') } } },
        '400': failure('Not a receipt this check can read, its question not its figure’s, or another network’s.'),
        '413': failure('The body is too large: send the receipt alone.'),
        '429': failure('More checks from this address this minute than it may make, or more requests.'),
        '502': failure('Hyperliquid did not answer; ask again.'),
        '503': failure('The checks’ share of Hyperliquid’s request weight is spent for now; `Retry-After` says when to ask again.'),
      },
    },
  };
}
