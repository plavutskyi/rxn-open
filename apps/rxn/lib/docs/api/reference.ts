/**
 * The API reference at rxn.gg/docs/api as data, read from the document the REST itself serves at
 * /v1/openapi.json (`lib/v1/openapi.ts`): each route's address, parameters and answer are the document's own — the
 * page is a view of it, never a second description. The document is taken whole, with every set of routes a switch
 * holds back, so a route the deployment does not serve yet is still described — as `soon`, and never called.
 *
 * Server only (it reaches the REST's code); the browser's half takes what this returns as plain data. Relative
 * imports only: `node --test` imports this module directly.
 */

import { openApiOf } from '../../v1/openapi.ts';
import { V1_LIMITS, V1_ROUTES, VERDICT_ROUTES } from '../../v1/routes.ts';
import { REF_EXAMPLES, REF_GROUPS, type Reference, type RefField, type RefParam, type RefRoute, type RefRouteId, type RefShape } from './catalog.ts';

type Json = Readonly<Record<string, unknown>>;

/** The switches of the deployment the page is drawn for (`lib/docs/facts.ts` `flagsOf`). */
export type RefSwitches = Readonly<{
  /** The REST itself (`RXN_API`): off — every route is `soon`. */
  api: boolean;
  /** The verdicts' routes (`RXN_VERDICTS`). */
  verdicts: boolean;
}>;

/** The whole document: every route the code has, whatever this deployment serves. */
export const wholeDocument = (origin = 'https://rxn.gg'): Json => openApiOf(origin, { verdicts: true }) as Json;

/** The document's read routes — `GET`, not the webhooks' — by `operationId`: its path and its operation. */
export function readOperations(doc: Json): ReadonlyMap<string, Readonly<{ path: string; operation: Json }>> {
  const out = new Map<string, { path: string; operation: Json }>();
  for (const [path, item] of Object.entries(doc.paths as Record<string, Json>)) {
    if (path === '/webhooks' || path.startsWith('/webhooks/')) continue;
    const operation = item.get as Json | undefined;
    if (operation) out.set(String(operation.operationId), { path, operation });
  }
  return out;
}

/** «default 50», «default "volume"» in a parameter's own description: what the read takes when it is not given. */
export function fallbackOf(description: string | undefined): string | undefined {
  return /\(default "?([^",)]+)"?[,)]/.exec(description ?? '')?.[1];
}

function paramOf(raw: Json, example: string | undefined): RefParam {
  const schema = (raw.schema ?? {}) as Json;
  const type = schema.type === 'number' || schema.type === 'integer' || schema.type === 'boolean' ? schema.type : 'string';
  const fallback = fallbackOf(raw.description as string | undefined);
  return {
    name: String(raw.name),
    in: raw.in === 'path' ? 'path' : 'query',
    required: raw.required === true,
    type,
    ...(Array.isArray(schema.enum) ? { values: schema.enum.map(String) } : {}),
    ...(typeof schema.minimum === 'number' ? { min: schema.minimum } : {}),
    ...(typeof schema.exclusiveMinimum === 'number' ? { above: schema.exclusiveMinimum } : {}),
    ...(typeof schema.maximum === 'number' ? { max: schema.maximum } : {}),
    ...(fallback !== undefined ? { fallback } : {}),
    ...(example !== undefined ? { example } : {}),
  };
}

const isNull = (schema: Json) => schema.type === 'null';

/** A schema of the document as the page shows it: references followed, «or null» said in the type, variants kept apart. */
export function shapeOf(schema: Json, doc: Json): RefShape {
  if (typeof schema.$ref === 'string') {
    const name = schema.$ref.replace('#/components/schemas/', '');
    return shapeOf(((doc.components as Json).schemas as Record<string, Json>)[name]!, doc);
  }
  const note = typeof schema.description === 'string' ? { note: schema.description } : {};
  if (Array.isArray(schema.oneOf)) {
    const variants = (schema.oneOf as Json[]).filter((s) => !isNull(s)).map((s) => shapeOf(s, doc));
    const orNull = (schema.oneOf as Json[]).some(isNull);
    if (variants.length === 1) return { ...variants[0]!, ...note, type: orNull ? `${variants[0]!.type} | null` : variants[0]!.type };
    /* Variants that are all plain values read as one type: `string | null`. */
    if (variants.every((v) => !v.fields && !v.variants)) return { ...note, type: [...new Set(variants.map((v) => v.type)), ...(orNull ? ['null'] : [])].join(' | ') };
    return { ...note, type: orNull ? 'one of | null' : 'one of', variants };
  }
  if ('const' in schema) return { ...note, type: JSON.stringify(schema.const) };
  const types = (Array.isArray(schema.type) ? schema.type : [schema.type]).filter((t): t is string => typeof t === 'string');
  /* A field that is only ever null (`spot` where a market has no spot pair) is said so, not «any». */
  if (types.length > 0 && types.every((t) => t === 'null')) return { ...note, type: 'null' };
  const base = types.find((t) => t !== 'null') ?? 'any';
  const orNull = types.includes('null') ? ' | null' : '';
  const values = Array.isArray(schema.enum) ? { values: schema.enum.filter((v) => v !== null).map(String) } : {};
  if (base === 'array') {
    const items = schema.items ? shapeOf(schema.items as Json, doc) : null;
    if (!items) return { ...note, type: `array${orNull}` };
    return { ...note, type: `${items.type.includes(' ') ? `(${items.type})` : items.type}[]${orNull}`, ...(items.values ? { values: items.values } : {}), ...(items.fields ? { fields: items.fields } : {}), ...(items.variants ? { variants: items.variants } : {}) };
  }
  if (base === 'object') {
    const required = new Set((schema.required as string[] | undefined) ?? []);
    const fields: RefField[] = Object.entries((schema.properties as Record<string, Json> | undefined) ?? {}).map(([name, field]) => ({ ...shapeOf(field, doc), name, optional: !required.has(name) }));
    /* A map — any key, one shape of value (`classes`): said as its value's fields under `*`. */
    if (schema.additionalProperties && typeof schema.additionalProperties === 'object') fields.push({ ...shapeOf(schema.additionalProperties as Json, doc), name: '*', optional: true });
    return { ...note, type: `object${orNull}`, ...(fields.length ? { fields } : {}) };
  }
  const format = typeof schema.format === 'string' ? ` (${schema.format})` : '';
  return { ...note, type: `${base}${format}${orNull}`, ...values };
}

const TABLE = [...V1_ROUTES, ...VERDICT_ROUTES];
const VERDICT_IDS = new Set(VERDICT_ROUTES.map((route) => route.operationId));

/** The reference for a deployment with these switches: every group, every route, each said `soon` where it is not served. */
export function referenceOf(on: RefSwitches, origin = 'https://rxn.gg'): Reference {
  const doc = wholeDocument(origin);
  const operations = readOperations(doc);
  const routeOf = (id: RefRouteId, group: (typeof REF_GROUPS)[number]['id']): RefRoute => {
    const found = operations.get(id);
    if (!found) throw new Error(`docs/api: the document has no route named ${id}`);
    const { path, operation } = found;
    const example = REF_EXAMPLES[id];
    const answer = ((((operation.responses as Json)['200'] as Json).content as Json)['application/json'] as Json).schema as Json;
    const row = TABLE.find((route) => route.operationId === id);
    return {
      id,
      group,
      path,
      params: ((operation.parameters as Json[] | undefined) ?? []).map((raw) => paramOf(raw, example[String(raw.name)])),
      answer: shapeOf(answer, doc),
      keptS: row ? Math.max(1, Math.floor(row.ttlMs / 1000)) : null,
      counted: row !== undefined,
      soon: !on.api || (VERDICT_IDS.has(id) && !on.verdicts),
    };
  };
  return {
    version: String((doc.info as Json).version),
    base: String(((doc.servers as Json[])[0] as Json).url),
    perMinute: V1_LIMITS.perMinute,
    groups: REF_GROUPS.map((group) => ({ id: group.id, routes: group.routes.map((id) => routeOf(id, group.id)) })),
  };
}

/** Every route of a reference, in the menu's order. */
export const routesIn = (reference: Reference): RefRoute[] => reference.groups.flatMap((group) => [...group.routes]);
