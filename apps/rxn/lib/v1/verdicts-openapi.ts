/**
 * The schemas of the verdicts' answers in the public REST's OpenAPI document — `cost_to_hold`,
 * `pretrade_check`, `best_venue` (`lib/reads/verdicts.ts`) — drawn into the document only while the deployment serves
 * them (`openapi.ts`, `verdicts`). A test answers each route on recorded Hyperliquid data and checks it against these.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

type Schema = Readonly<Record<string, unknown>>;

const NUM = { type: 'number' } as const;
const INT = { type: 'integer' } as const;
const STR = { type: 'string' } as const;
const BOOL = { type: 'boolean' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const N_NUM = { type: ['number', 'null'] } as const;
const N_STR = { type: ['string', 'null'] } as const;
const SIDE = { type: 'string', enum: ['long', 'short'] } as const;
const LIST = (items: Schema) => ({ type: 'array', items });
const obj = (properties: Readonly<Record<string, unknown>>, optional: readonly string[] = []): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});
const orNull = (schema: Schema): Schema => ({ oneOf: [schema, { type: 'null' }] });
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });

/** What every verdict ends with: when its data was read, and where from. */
const STAMP = {
  notes: { ...LIST(STR), description: 'What the figures are and what they leave out.' },
  asOf: { ...TIME, description: 'When the data the answer stands on was read: the oldest of the market lists and the books.' },
  source: ref('VerdictSource'),
} as const;

export const VERDICT_SCHEMAS: Readonly<Record<string, Schema>> = {
  VerdictSource: obj({
    name: STR,
    network: { type: 'string', enum: ['mainnet', 'testnet'] },
    url: { type: 'string', format: 'uri', description: 'Hyperliquid’s info API the reads went to.' },
    reads: { ...LIST(STR), description: 'The kinds of Hyperliquid read the answer stands on.' },
    computedBy: STR,
  }),
  CostToHold: obj({
    coin: STR,
    dex: STR,
    side: SIDE,
    coins: NUM,
    days: NUM,
    valueUsd: { ...N_NUM, description: 'The position’s value at the oracle price, which funding is paid on; every percent is of it.' },
    verdict: { ...STR, description: 'The answer in one sentence.' },
    trade: orNull(obj({ inAndOutUsd: N_NUM, pct: N_NUM, hyperliquidFeesUsd: N_NUM, rxnFeesUsd: N_NUM, slippageUsd: N_NUM, entryPrice: N_NUM, exitPrice: N_NUM, rxnFeeBps: N_NUM })),
    funding: obj({
      nowHourlyPct: N_NUM,
      nowUsd: N_NUM,
      nowPct: N_NUM,
      perDayUsd: N_NUM,
      predictedHourlyPct: N_NUM,
      predictedUsd: N_NUM,
      predictedPct: N_NUM,
      pastWeek: orNull(obj({ hours: INT, lowUsd: N_NUM, middleUsd: N_NUM, highUsd: N_NUM })),
      settledHours: INT,
    }),
    totalUsd: obj({ atNow: N_NUM, atPredicted: N_NUM, low: N_NUM, high: N_NUM }),
    totalPct: obj({ atNow: N_NUM, atPredicted: N_NUM }),
    problem: { ...N_STR, description: 'Why the trade has no figure (a book too thin for the size), in words; null when it has one.' },
    ...STAMP,
  }),
  PretradeCheck: obj({
    coin: STR,
    dex: STR,
    side: SIDE,
    coins: NUM,
    valueUsd: N_NUM,
    leverage: NUM,
    rxnMaxLeverage: NUM,
    margin: { type: 'string', enum: ['isolated'] },
    ok: { ...BOOL, description: 'No blocking problem: RXN’s ticket takes the order at these figures.' },
    verdict: STR,
    blocking: LIST(obj({ code: { type: 'string', enum: ['NO_BOOK', 'BOOK_THIN', 'NO_PRICE', 'NO_AMOUNT', 'BELOW_MINIMUM', 'ABOVE_CEILING', 'COST_TOO_HIGH'] }, words: STR })),
    warnings: LIST(obj({ code: { type: 'string', enum: ['LIQUIDATION_NEAR', 'FUNDING_HIGH', 'MARK_ORACLE_GAP', 'OI_CAP', 'EVENT_LEVERAGE'] }, words: STR, value: N_NUM })),
    price: orNull(obj({ fill: N_NUM, mid: N_NUM, spreadBps: N_NUM, slippageUsd: N_NUM, hyperliquidFeeUsd: N_NUM, rxnFeeUsd: N_NUM, rxnFeeBps: N_NUM, allInUsd: N_NUM, allInBps: N_NUM })),
    marginUsd: N_NUM,
    liquidation: orNull(obj({ price: N_NUM, distancePct: N_NUM })),
    roundTrip: orNull(obj({ usd: N_NUM, shareOfMarginPct: N_NUM, rxnLimitPct: NUM })),
    funding: obj({ hourlyPct: N_NUM, usdPerHour: N_NUM, usdPerDay: N_NUM }),
    oracle: obj({ price: N_NUM, mark: N_NUM, markVsOracleBps: N_NUM, setBy: STR, updater: N_STR }),
    market: obj({ dex: STR, dexName: STR, deployer: N_STR, growthMode: BOOL, deployerFeeShare: N_NUM, isolatedOnly: BOOL, maxLeverage: NUM, openInterestUsd: N_NUM, oiCapUsd: N_NUM, oiCapSharePct: N_NUM }),
    events: LIST(
      obj({
        kind: { type: 'string', enum: ['earnings', 'cpi', 'jobs', 'fomc', 'eia', 'opec', 'closed'] },
        title: STR,
        at: TIME,
        until: { oneOf: [TIME, { type: 'null' }] },
        soon: BOOL,
        suggestedMaxLeverage: NUM,
        source: STR,
      }),
    ),
    ...STAMP,
  }),
  BestVenue: obj({
    asset: STR,
    name: STR,
    side: SIDE,
    comparedFrom: { ...STR, description: 'The venue every other is compared with: the market named, or the busiest venue of the asset named.' },
    coins: NUM,
    sizeUsd: N_NUM,
    referencePrice: { ...N_NUM, description: 'The oracle price of `comparedFrom`: every venue is counted from it.' },
    best: N_STR,
    verdict: STR,
    saving: orNull(obj({ bps: NUM, usd: NUM, why: { type: 'string', enum: ['price', 'book', 'fees', 'growth'] } })),
    next: orNull(obj({ coin: STR, dearerBps: NUM, dearerUsd: N_NUM })),
    ranked: LIST(STR),
    venues: LIST(
      obj({
        coin: STR,
        dex: STR,
        dexName: STR,
        state: { type: 'string', enum: ['ok', 'reading', 'stale', 'apart', 'margin'] },
        why: N_STR,
        price: N_NUM,
        entryBps: N_NUM,
        entryUsd: N_NUM,
        feesBps: N_NUM,
        feesUsd: N_NUM,
        slippageBps: N_NUM,
        gapBps: N_NUM,
        fundingBpsPerHour: N_NUM,
        fundingUsdPerHour: N_NUM,
        depthUsd: N_NUM,
        growthMode: BOOL,
        problem: N_STR,
      }),
    ),
    unread: INT,
    ...STAMP,
  }),
};

export const VERDICTS_TAG = { name: 'Verdicts', description: 'A ready answer in one call, over every dex at once: what holding a position costs, an order checked before anyone signs it, the cheapest venue of an asset. Read only.' } as const;
