/**
 * The part of JSON Schema RXN's reads declare their arguments in, and the check that holds a call to it before a read
 * runs: types, required fields, no field the read did not declare, enums, bounds, lengths, patterns, lists. The schema a
 * client reads in the MCP server's `tools/list` (`apps/rxn-mcp`) and in the public REST's OpenAPI (`lib/v1/openapi.ts`)
 * is the one checked here — never a second description of the same thing.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type JsonSchema = Readonly<{
  type?: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  properties?: Readonly<Record<string, JsonSchema>>;
  required?: readonly string[];
  additionalProperties?: boolean;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  default?: unknown;
  examples?: readonly unknown[];
}>;

const kindOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/** Why `value` does not fit `schema` — the first reason, with the field's path — or null when it fits. */
export function checkValue(schema: JsonSchema, value: unknown, path = 'arguments'): string | null {
  switch (schema.type) {
    case 'object': {
      if (kindOf(value) !== 'object') return `${path} must be an object`;
      const obj = value as Record<string, unknown>;
      for (const key of schema.required ?? []) if (obj[key] === undefined) return `${path}.${key} is required`;
      for (const [key, item] of Object.entries(obj)) {
        /* Own fields only: «constructor» or «__proto__» in the arguments is not a field of any tool. */
        const sub = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined;
        if (!sub) {
          if (schema.additionalProperties === false) return `${path}.${key} is not a field of this tool`;
          continue;
        }
        if (item === undefined) continue;
        const problem = checkValue(sub, item, `${path}.${key}`);
        if (problem) return problem;
      }
      return null;
    }
    case 'string': {
      if (typeof value !== 'string') return `${path} must be a string`;
      if (schema.minLength !== undefined && value.length < schema.minLength) return `${path} is too short`;
      if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${path} is too long`;
      if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) return `${path} is not in the expected form`;
      break;
    }
    case 'number':
    case 'integer': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${path} must be a number`;
      if (schema.type === 'integer' && !Number.isInteger(value)) return `${path} must be a whole number`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${path} must be at least ${schema.minimum}`;
      if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) return `${path} must be above ${schema.exclusiveMinimum}`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${path} must be at most ${schema.maximum}`;
      break;
    }
    case 'boolean':
      if (typeof value !== 'boolean') return `${path} must be true or false`;
      break;
    case 'array': {
      if (!Array.isArray(value)) return `${path} must be a list`;
      if (schema.minItems !== undefined && value.length < schema.minItems) return `${path} needs at least ${schema.minItems} items`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path} holds at most ${schema.maxItems} items`;
      if (schema.items) {
        for (const [at, item] of value.entries()) {
          const problem = checkValue(schema.items, item, `${path}[${at}]`);
          if (problem) return problem;
        }
      }
      break;
    }
    default:
      break;
  }
  if (schema.enum && !schema.enum.includes(value as string | number)) return `${path} must be one of: ${schema.enum.join(', ')}`;
  return null;
}

/** A tool's arguments against its input schema. */
export function checkArgs(schema: JsonSchema, args: Readonly<Record<string, unknown>>): string | null {
  return checkValue(schema, args);
}

/* Small builders, so each tool's schema reads as what it asks for. */

export const obj = (properties: Readonly<Record<string, JsonSchema>>, required: readonly string[] = []): JsonSchema => ({ type: 'object', properties, required, additionalProperties: false });
export const str = (description: string, more: Omit<JsonSchema, 'type' | 'description'> = {}): JsonSchema => ({ type: 'string', description, ...more });
export const num = (description: string, more: Omit<JsonSchema, 'type' | 'description'> = {}): JsonSchema => ({ type: 'number', description, ...more });
export const int = (description: string, more: Omit<JsonSchema, 'type' | 'description'> = {}): JsonSchema => ({ type: 'integer', description, ...more });
export const bool = (description: string): JsonSchema => ({ type: 'boolean', description });
export const oneOf = (description: string, values: readonly string[]): JsonSchema => ({ type: 'string', description, enum: values });

/** A market as Hyperliquid names it: «BTC», «kPEPE», «xyz:TSLA». */
export const COIN_PATTERN = '^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$';
export const coin = (description = 'The market, as Hyperliquid names it: "BTC", "ETH", "xyz:TSLA" (HIP-3 markets carry their dex before a colon).'): JsonSchema => str(description, { pattern: COIN_PATTERN });
/** A public EVM address. */
export const ADDRESS_PATTERN = '^0x[0-9a-fA-F]{40}$';
export const address = (description = 'A public Hyperliquid account address (0x followed by 40 hex characters). Read only — nothing is signed.'): JsonSchema => str(description, { pattern: ADDRESS_PATTERN });
