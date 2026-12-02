/**
 * The webhooks in the public API's OpenAPI 3.1 document: the subscription's addresses, the secret as a bearer
 * scheme, and — under 3.1's own `webhooks` — what RXN sends to a subscriber, with its signature's headers. Merged into
 * the document by `lib/v1/openapi.ts`; the schemas here are the ones the tests hold the answers to.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { COIN_PATTERN } from '../../reads/schema.ts';
import { MAX_EVENTS } from './events.ts';
import { WEBHOOK_LIMITS } from './http.ts';
import { ID_HEADER, SIGNATURE_HEADER, TIMESTAMP_HEADER, TOLERANCE_S } from './sign.ts';

type Schema = Readonly<Record<string, unknown>>;
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const STR = { type: 'string' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const COIN = { type: 'string', pattern: COIN_PATTERN, description: 'A market as Hyperliquid names it: `BTC`, `xyz:TSLA`.' } as const;
const LEVEL = { type: 'number', exclusiveMinimum: 0 } as const;

/** A failed try said only by its class — never the connection's own words. */
const ERROR_CLASS = { type: 'string', enum: ['timeout', 'refused', 'not-public', 'dns', 'tls', 'reset', 'http', 'failed', 'no-challenge'] } as const;

const SUB_PROPS = {
  id: { type: 'string', pattern: '^wh_[0-9a-f]{20}$' },
  url: STR,
  events: { type: 'array', items: ref('WatchEvent') },
  status: { type: 'string', enum: ['pending', 'active', 'paused'], description: '`pending` until the address answers the `verify` delivery with its challenge; `paused` after three deliveries in a row were given up (deleted 7 days later).' },
  createdAt: TIME,
  expiresAt: { ...TIME, description: 'When it ends unless renewed: 30 days from its making or its last renewal.' },
  failures: { type: 'integer', minimum: 0, description: 'Deliveries given up in a row.' },
  lastDelivery: { oneOf: [{ type: 'object', properties: { at: TIME, ok: { type: 'boolean' }, status: { type: ['integer', 'null'] }, error: ERROR_CLASS }, required: ['at', 'ok', 'status'], additionalProperties: false }, { type: 'null' }] },
} as const;
const SUB_REQUIRED = ['id', 'url', 'events', 'status', 'createdAt', 'expiresAt', 'failures', 'lastDelivery'];

export const WEBHOOK_SCHEMAS: Readonly<Record<string, Schema>> = {
  WatchEvent: {
    oneOf: [
      { type: 'object', title: 'listing', description: 'A market Hyperliquid did not list before — on any dex, or on `dex`.', properties: { type: { const: 'listing' }, dex: { type: 'string', pattern: '^(hyperliquid|[a-z0-9]{1,16})$' } }, required: ['type'], additionalProperties: false },
      { type: 'object', title: 'funding-record', description: 'Hourly funding past the highest, or below the lowest, of the market’s last seven days of settled funding (at least 48 hours of it); checked once an hour.', properties: { type: { const: 'funding-record' }, coin: COIN }, required: ['type', 'coin'], additionalProperties: false },
      { type: 'object', title: 'price above', description: 'The price at or above the level, after a minute it was not; ready again once it is back below.', properties: { type: { const: 'price' }, coin: COIN, above: LEVEL }, required: ['type', 'coin', 'above'], additionalProperties: false },
      { type: 'object', title: 'price below', description: 'The price at or below the level, after a minute it was not; ready again once it is back above.', properties: { type: { const: 'price' }, coin: COIN, below: LEVEL }, required: ['type', 'coin', 'below'], additionalProperties: false },
    ],
  },
  SubscriptionRequest: {
    type: 'object',
    properties: { url: { type: 'string', format: 'uri', maxLength: 512, description: 'An `https://` address on the public internet, on port 443; no user, password or fragment.' }, events: { type: 'array', items: ref('WatchEvent'), minItems: 1, maxItems: MAX_EVENTS } },
    required: ['url', 'events'],
    additionalProperties: false,
  },
  Subscription: { type: 'object', properties: SUB_PROPS, required: SUB_REQUIRED, additionalProperties: false },
  CreatedSubscription: {
    type: 'object',
    properties: { ...SUB_PROPS, secret: { type: 'string', pattern: '^whsec_[A-Za-z0-9_-]{43}$', description: 'Shown only now: it checks every delivery’s signature and reads, tests and deletes the subscription.' }, note: STR },
    required: [...SUB_REQUIRED, 'secret', 'note'],
    additionalProperties: false,
  },
  Queued: { type: 'object', properties: { queued: { const: true }, note: STR }, required: ['queued', 'note'], additionalProperties: false },
  WebhookDelivery: {
    type: 'object',
    properties: {
      id: { type: 'string', pattern: '^evt_[0-9a-f]{24}$', description: 'The event’s id — the same on every try: drop a repeat you already handled.' },
      type: { type: 'string', enum: ['verify', 'listing', 'funding-record', 'price', 'ping'] },
      createdAt: TIME,
      subscription: STR,
      data: { type: 'object', description: '`verify`: challenge — answer 2xx with it in the body · `listing`: coin, dex, price · `price`: coin, price, above or below · `funding-record`: coin, direction (high or low), hourlyPct, previousPct, hours · `ping`: note.' },
    },
    required: ['id', 'type', 'createdAt', 'subscription', 'data'],
    additionalProperties: false,
  },
};

const ERR = (description: string) => ({ description, content: { 'application/json': { schema: ref('Error') } } });
const ID_PARAM = { name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^wh_[0-9a-f]{20}$' } } as const;
const SECRET = [{ webhookSecret: [] }];

export const WEBHOOK_SECURITY = { webhookSecret: { type: 'http', scheme: 'bearer', description: 'The subscription’s secret, as it was shown when it was made: `Authorization: Bearer whsec_…`.' } } as const;

export function webhookPaths(): Readonly<Record<string, unknown>> {
  return {
    '/webhooks': {
      post: {
        operationId: 'createWebhook',
        summary: 'Subscribe to market events',
        description: `Make a subscription: RXN sends each event to \`url\` as a signed POST — a listing or a price within about three minutes of it (a market on a new dex, within about a quarter of an hour), a funding record within the hour it is set. No key; server to server — no CORS. It starts \`pending\`: the address gets a \`verify\` delivery and switches it on by answering 2xx with its challenge in the body. At most ${WEBHOOK_LIMITS.perCaller} subscriptions per address (IPv4 by its /24, IPv6 by its /48) and ${WEBHOOK_LIMITS.createdPerHour} made an hour, ${MAX_EVENTS} events each; it lasts 30 days unless renewed. The answer carries the secret once.`,
        tags: ['Webhooks'],
        requestBody: { required: true, content: { 'application/json': { schema: ref('SubscriptionRequest') } } },
        responses: { '201': { description: 'Made. Keep `secret`.', content: { 'application/json': { schema: ref('CreatedSubscription') } } }, '400': ERR('A field it does not take, an address that is not a public HTTPS one, an event it cannot read.'), '413': ERR(`Larger than ${WEBHOOK_LIMITS.bodyBytes} bytes.`), '415': ERR('Not JSON.'), '429': ERR('Too many requests, too many made in the last hour, or this address already has its subscriptions.'), '503': ERR('Webhooks are not available on this deployment, or RXN takes no more subscriptions for now.') },
      },
    },
    '/webhooks/{id}': {
      get: { operationId: 'getWebhook', summary: 'A subscription and its last delivery', tags: ['Webhooks'], security: SECRET, parameters: [ID_PARAM], responses: { '200': { description: 'The subscription.', content: { 'application/json': { schema: ref('Subscription') } } }, '404': ERR('No such subscription for this secret.'), '429': ERR('Too many requests.') } },
      delete: { operationId: 'deleteWebhook', summary: 'Delete a subscription', tags: ['Webhooks'], security: SECRET, parameters: [ID_PARAM], responses: { '204': { description: 'Deleted, with the deliveries it was waiting for.' }, '404': ERR('No such subscription for this secret.'), '429': ERR('Too many requests.') } },
    },
    '/webhooks/{id}/ping': {
      post: { operationId: 'pingWebhook', summary: 'Send a test delivery', description: 'Queues a `ping` event, sent within a minute and signed as every delivery is. One waits at a time, a few an hour.', tags: ['Webhooks'], security: SECRET, parameters: [ID_PARAM], responses: { '202': { description: 'Queued.', content: { 'application/json': { schema: ref('Queued') } } }, '404': ERR('No such subscription for this secret.'), '409': ERR('Not verified yet, paused, or a ping already waiting.'), '429': ERR('Too many requests or pings this hour.') } },
    },
    '/webhooks/{id}/renew': {
      post: { operationId: 'renewWebhook', summary: 'Keep a subscription another 30 days', tags: ['Webhooks'], security: SECRET, parameters: [ID_PARAM], responses: { '200': { description: 'Renewed.', content: { 'application/json': { schema: ref('Subscription') } } }, '404': ERR('No such subscription for this secret.'), '409': ERR('The subscription is paused.'), '429': ERR('Too many requests.') } },
    },
  };
}

/** What RXN sends a subscriber: OpenAPI 3.1's `webhooks`. */
export function webhookDeliveries(): Readonly<Record<string, unknown>> {
  const header = (description: string, schema: Schema) => ({ name: '', in: 'header', required: true, description, schema });
  return {
    marketEvent: {
      post: {
        summary: 'A market event, signed',
        description: `RXN POSTs each event to the subscription’s address: a listing or a price within about three minutes of it (the markets are read once a minute from a shared copy up to two minutes old; the list of dexes, up to ten minutes old), a funding record within the hour it is set (each coin is checked once an hour). Check it: compute HMAC-SHA256 of \`<${TIMESTAMP_HEADER}>.<raw body>\` with the secret, hex, and compare it in constant time with \`${SIGNATURE_HEADER}\` (\`v1=<hex>\`); refuse a timestamp more than ${TOLERANCE_S} seconds from your clock. Answer 2xx within 5 seconds; anything else is tried again after 1, 2, 5, 15 and 30 minutes, then 1 and 2 hours, under the same id — drop an id you already handled. Three events given up in a row pause the subscription.`,
        parameters: [
          { ...header('The event’s id, the same on every try.', { type: 'string' }), name: ID_HEADER },
          { ...header('When this try was signed, in seconds.', { type: 'string', pattern: '^\\d+$' }), name: TIMESTAMP_HEADER },
          { ...header('`v1=` and the hex HMAC-SHA256.', { type: 'string', pattern: '^v1=[0-9a-f]{64}$' }), name: SIGNATURE_HEADER },
        ],
        requestBody: { required: true, content: { 'application/json': { schema: ref('WebhookDelivery') } } },
        responses: { '2XX': { description: 'Received.' } },
      },
    },
  };
}
