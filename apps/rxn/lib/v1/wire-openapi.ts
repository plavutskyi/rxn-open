/**
 * The schema of the market wire's answer in the public REST's OpenAPI document (`lib/reads/wire.ts`), drawn into
 * the document only while the deployment serves the route (`openapi.ts`, `wire`). A test answers the route on recorded
 * Hyperliquid data and checks it against this.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { WIRE_KINDS } from '../calendar/wire.ts';

type Schema = Readonly<Record<string, unknown>>;

const NUM = { type: 'number' } as const;
const STR = { type: 'string' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const LIST = (items: Schema) => ({ type: 'array', items });
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });

export const WIRE_SCHEMAS: Readonly<Record<string, Schema>> = {
  WireItem: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: [...WIRE_KINDS], description: 'What it is: `earnings`, `macro` (CPI, jobs, the Fed, oil’s EIA and OPEC+), `holiday` (a US market holiday), `listing`, `funding` (a record of the week), `move` (the day’s move), `filing` (SEC), `news` (rxn.gg/news).' },
      title: { ...STR, description: 'One plain line in English, from the source.' },
      at: { ...TIME, description: 'When it happens or happened.' },
      timed: { type: 'string', enum: ['event', 'read'], description: '`event` — the moment of the thing itself; `read` — when RXN read it (a day’s move, this hour’s funding, a filing RXN’s editor read).' },
      inHours: { ...NUM, description: 'Hours until it, for a scheduled item.' },
      hoursAgo: { ...NUM, description: 'Hours since it, for one that happened.' },
      source: { type: 'object', properties: { name: STR, url: { type: ['string', 'null'] } }, required: ['name', 'url'], additionalProperties: false },
      fundingHourlyPct: { ...NUM, description: 'Funding this hour (or the hour settled), percent; positive — longs pay shorts.' },
      fundingYearlyPct: { ...NUM, description: 'The same rate a year.' },
      pays: { type: 'string', enum: ['longs', 'shorts'] },
      change24hPct: { ...NUM, description: 'The move over the 24 hours behind the read, percent.' },
    },
    required: ['kind', 'title', 'at', 'timed', 'source'],
    additionalProperties: false,
  },
  MarketWire: {
    type: 'object',
    properties: {
      coin: STR,
      network: { type: 'string', enum: ['mainnet', 'testnet'] },
      asOf: TIME,
      line: { oneOf: [ref('WireItem'), { type: 'null' }], description: 'The one that matters most now: due or done within a day first; null — nothing new.' },
      items: { ...LIST(ref('WireItem')), description: 'Scheduled soonest first, then what happened newest first.' },
      unread: { ...LIST({ type: 'string', enum: ['calendar', 'listing', 'funding', 'move', 'news', 'filings'] }), description: 'Parts that could not be read this time: the rest still answers.' },
      read: { type: 'object', properties: { calendar: STR, hyperliquid: STR, news: STR }, required: ['calendar', 'hyperliquid', 'news'], additionalProperties: false },
      note: STR,
    },
    required: ['coin', 'network', 'asOf', 'line', 'items', 'read', 'note'],
    additionalProperties: false,
  },
};
