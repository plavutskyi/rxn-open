/**
 * The API reference at rxn.gg/docs/api: what the page adds to the REST's own document — where the page is, the
 * menu's groups, and the values each route's form opens with. Everything else about a route — its address, its
 * parameters, its answer — is read from the document the REST serves at /v1/openapi.json (`reference.ts`), so the page
 * never describes a route a second time. A test holds this list to the document: a route in one and not the other fails
 * (`api.test.mjs`).
 *
 * Pure, no imports: the server's page, the browser's form and the tests read it.
 */

/** The page's address on the English site; every language has it under its prefix. */
export const API_DOCS_PATH = '/docs/api';

/** The chapter that describes the API in words: the docs' menu lists the reference under it. */
export const API_DOCS_AFTER = 'developers' as const;

/** The day the page's words last changed: its date in the sitemap and its `dateModified`. */
export const API_DOCS_UPDATED = '2026-11-11';

/**
 * The menu's groups, in reading order, each with its routes by `operationId` — the name a route keeps in the document,
 * and its anchor on the page (`/docs/api#getFunding`). Every read route of the document stands in exactly one.
 */
export const REF_GROUPS = [
  { id: 'markets', routes: ['listMarkets', 'getMarket'] },
  { id: 'screener', routes: ['screenMarkets'] },
  { id: 'book', routes: ['getOrderBook', 'getRecentTrades', 'getCandles'] },
  { id: 'funding', routes: ['getFunding', 'getSpotBasis'] },
  { id: 'risk', routes: ['sizeForRisk', 'getEvents'] },
  { id: 'verdicts', routes: ['costToHold', 'pretradeCheck', 'bestVenue'] },
  { id: 'about', routes: ['getIndex', 'getOpenApi'] },
] as const;

export type RefGroupId = (typeof REF_GROUPS)[number]['id'];
export type RefRouteId = (typeof REF_GROUPS)[number]['routes'][number];

/** Every route of the page, in the menu's order. */
export const REF_ROUTE_IDS: readonly RefRouteId[] = REF_GROUPS.flatMap((group) => [...group.routes]);

/**
 * What each route's form opens with: a call that answers as it stands — every required parameter, and few enough rows
 * to read at a glance. Text, as a person types it; the test checks each against the route's own schema and runs it.
 */
export const REF_EXAMPLES: Readonly<Record<RefRouteId, Readonly<Record<string, string>>>> = {
  listMarkets: { limit: '5' },
  getMarket: { coin: 'BTC' },
  screenMarkets: { view: 'movers', limit: '5' },
  getOrderBook: { coin: 'BTC', levels: '5' },
  getRecentTrades: { coin: 'BTC', limit: '5' },
  getCandles: { coin: 'BTC', interval: '1h', count: '5' },
  getFunding: { coin: 'BTC' },
  getSpotBasis: { coin: 'BTC' },
  sizeForRisk: { coin: 'BTC', side: 'long', stop: '95000', riskUsd: '50' },
  getEvents: { coin: 'xyz:TSLA', days: '14' },
  costToHold: { coin: 'BTC', side: 'long', sizeUsd: '10000', days: '7' },
  pretradeCheck: { coin: 'xyz:TSLA', side: 'long', sizeUsd: '1000', leverage: '3' },
  bestVenue: { asset: 'TSLA', side: 'long', sizeUsd: '1000' },
  getIndex: {},
  getOpenApi: {},
};

/** A parameter as the page's form reads it: the document's own facts, nothing guessed. */
export type RefParam = Readonly<{
  name: string;
  in: 'path' | 'query';
  required: boolean;
  type: 'string' | 'number' | 'integer' | 'boolean';
  /** The values it takes, where the schema names them. */
  values?: readonly string[];
  /** The least it takes; `above` — it must be more than this. */
  min?: number;
  above?: number;
  max?: number;
  /** What the read takes when it is not given — the document's own word for it («default 50»). */
  fallback?: string;
  /** What the form opens with. */
  example?: string;
}>;

/** A part of an answer, as its schema says it: a field's type, its values, what it holds. */
export type RefShape = Readonly<{
  type: string;
  /** The schema's own note on the field — the document's English. */
  note?: string;
  values?: readonly string[];
  fields?: readonly RefField[];
  /** An answer that takes one of several shapes: each of them. */
  variants?: readonly RefShape[];
}>;
export type RefField = RefShape & Readonly<{ name: string; optional: boolean }>;

export type RefRoute = Readonly<{
  id: RefRouteId;
  group: RefGroupId;
  /** The address under `/v1`, its path parameters in braces: `/markets/{coin}/book`. */
  path: string;
  params: readonly RefParam[];
  answer: RefShape;
  /** Seconds a successful answer is kept on the server; null — the API's own page, which reads nothing. */
  keptS: number | null;
  /** Whether a call counts against the caller's limit. */
  counted: boolean;
  /** Described here, not served by this deployment: its switch is off. Never called from the page. */
  soon: boolean;
}>;

export type Reference = Readonly<{
  /** The API's version, as its document says it. */
  version: string;
  /** Where the samples call: `https://rxn.gg/v1`. */
  base: string;
  /** Requests a minute per caller's address. */
  perMinute: number;
  groups: readonly Readonly<{ id: RefGroupId; routes: readonly RefRoute[] }>[];
}>;

/**
 * The route an address's hash names (`#v1-markets` → `v1-markets`): percent-decoded, and a hash that is not valid
 * percent-encoding («#%E0») taken as it stands — it names no route, so the menu lights the first, never a thrown render.
 */
export function routeOfHash(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
