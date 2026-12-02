/**
 * The schema of an agent's skill passport in the public REST's OpenAPI document (`engine/skill-passport.ts`),
 * drawn into the document only while the deployment serves it (`openapi.ts`, `skills`). A test answers the route on
 * recorded Hyperliquid data and checks it against this.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { SKILL_SCHEMA } from '../../engine/skill.ts';

type Schema = Readonly<Record<string, unknown>>;

const NUM = { type: 'number' } as const;
const INT = { type: 'integer' } as const;
const STR = { type: 'string' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const N_TIME = { type: ['string', 'null'], format: 'date-time' } as const;
const HASH = { type: 'string', pattern: '^0x[0-9a-f]{64}$' } as const;
const LIST = (items: Schema) => ({ type: 'array', items });
const obj = (properties: Readonly<Record<string, unknown>>, optional: readonly string[] = []): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
/** A figure a row has only with enough trades: else the words «not enough fills». */
const ENOUGH = (schema: Schema): Schema => ({ oneOf: [schema, { const: 'not enough fills' }] });

export const SKILLS_TAG = { name: 'Agents', description: 'Agents’ skill passports: what each skill and version did, recounted from public fills — anyone can make the same requests and compare.' } as const;

const { $schema: _schema, $id: _id, ...SKILL_FILE } = SKILL_SCHEMA;

export const SKILL_SCHEMAS: Readonly<Record<string, Schema>> = {
  SkillFile: SKILL_FILE as Schema,
  PassportFill: obj({
    user: STR,
    time: INT,
    coin: STR,
    side: { type: 'string', enum: ['B', 'A'] },
    px: NUM,
    sz: NUM,
    hash: { type: ['string', 'null'] },
    tid: { type: ['integer', 'null'] },
    oid: { type: ['integer', 'null'] },
    link: { type: ['string', 'null'], format: 'uri', description: 'The fill’s transaction on Hyperliquid’s explorer.' },
  }),
  PassportRow: obj({
    skill: {
      oneOf: [
        obj({ name: STR, version: INT, hash: HASH, author: STR, markets: { oneOf: [{ const: '*' }, LIST(STR)] }, maxLeverage: INT, previous: { type: ['string', 'null'] }, previousShown: { type: ['boolean', 'null'] } }),
        { type: 'null' },
      ],
      description: 'The skill as its file says; null — the file of this mark is not shown, and the row stays.',
    },
    mark: { type: 'string', pattern: '^0x[0-9a-f]{8}$', description: 'The first 4 bytes of the skill file’s hash, as its orders carry it.' },
    file: { type: 'string', enum: ['shown', 'not shown'] },
    firstFill: N_TIME,
    lastFill: N_TIME,
    ageDays: { type: ['integer', 'null'] },
    trades: { ...INT, description: 'Closed trades.' },
    open: { ...INT, description: 'Trades still open at the window’s end.' },
    fills: INT,
    markets: LIST(obj({ coin: STR, trades: INT })),
    feesUsd: NUM,
    builderFeesUsd: NUM,
    fundingUsd: NUM,
    netUsd: NUM,
    openPnlUsd: { type: ['number', 'null'], description: 'The open trades’ PnL still open, at the price of the window’s last whole hour; null — a market’s price not read.' },
    losingShare: { ...ENOUGH(NUM), description: 'Of the closed trades and the open ones valued at the last hour’s price.' },
    worstTrade: ENOUGH(
      obj({
        coin: STR,
        side: { type: 'string', enum: ['long', 'short'] },
        openedAt: TIME,
        closedAt: { ...N_TIME, description: 'Null — still open, valued at `px`.' },
        netUsd: NUM,
        exit: STR,
        px: { type: ['number', 'null'], description: 'The price an open trade is valued at.' },
        fills: LIST(ref('PassportFill')),
      }),
    ),
    drawdownUsd: ENOUGH(NUM),
    avgHoldMinutes: ENOUGH(INT),
    outsideLimits: { type: 'string', enum: ['yes', 'no'] },
    breaches: LIST(obj({ rule: { type: 'string', enum: ['market', 'liquidation'] }, coin: STR, at: TIME, fill: ref('PassportFill') })),
    notChecked: LIST(STR),
  }),
  Passport: obj({
    format: { const: 'rxn-passport/1' },
    agent: obj({ id: STR, n: INT, tag: STR }),
    network: { type: 'string', enum: ['mainnet', 'testnet'] },
    window: obj({ from: TIME, to: TIME }),
    runs: { ...LIST(obj({ account: STR, from: TIME, until: TIME })), description: 'Every signed run it was counted for: an account counts only the trades opened within its own.' },
    accounts: { ...LIST(STR), description: 'The accounts read, the earliest runs first.' },
    notRead: { ...LIST(STR), description: 'Accounts that ran it, past the most one passport reads.' },
    cut: { ...LIST(STR), description: 'Accounts read only in part.' },
    history: obj({
      whole: { type: 'boolean', description: 'False — part of history: an account not read, read in part, or seen only from a moment (Hyperliquid answers an account’s last 10,000 fills).' },
      seenFrom: LIST(obj({ account: STR, from: TIME, fills: INT })),
    }),
    prices: obj({ at: TIME, px: { type: 'object', additionalProperties: NUM, description: 'Each market an open trade is on: its close of the hour that ends at `at`.' } }),
    minTrades: INT,
    files: LIST(ref('SkillFile')),
    rows: LIST(ref('PassportRow')),
    unmarked: obj({ trades: INT, open: INT, fills: INT }),
    notCounted: obj({ withoutBuilderFee: INT }),
    says: STR,
    requests: LIST(obj({ url: { type: 'string', format: 'uri' }, body: { type: 'object' }, answerSha256: HASH })),
    hash: { ...HASH, description: 'SHA-256 of the passport’s canonical JSON, this field left out.' },
  }),
};
