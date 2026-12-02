/**
 * Canonical JSON — the exact bytes a hash or a signature is taken over, by the JSON Canonicalization Scheme (RFC 8785):
 *
 * - **Object keys** in the order of their UTF-16 code units, every key — `"1"` and `"10"` too, never JavaScript's
 *   «integer keys first» (§3.2.3);
 * - **Numbers** as ECMAScript writes them (`Number.prototype.toString`, §3.2.2.3): `4.50` → `4.5`, `1E30` → `1e+30`,
 *   `-0` → `0`; NaN and the infinities are refused;
 * - **Strings** as ECMAScript's `JSON.stringify` writes them (§3.2.2.2); a lone surrogate is not I-JSON and is refused;
 * - **No whitespace**; `undefined` in an object left out, in an array refused — JSON has neither.
 * - **Plain values only**: an object is a plain one (`{}`, `Object.create(null)`, JSON's own) or an array; a `Date`, a
 *   `Map`, a `Set`, a class's instance is refused, never written `{}` — two different dates would hash the same. Give
 *   its JSON value instead: a date's ISO text, a map's entries as an object.
 *
 * Any RFC 8785 library — `canonicalize` on npm, `jcs` in Python, `gowebpki/jcs` in Go — writes the same bytes for the
 * same value: the tests hold the RFC's own vectors (`canonical-json.test.mjs`). An object whose keys are all names (a
 * journal entry, a skill, a mandate) writes the same bytes as before; one with keys that are integers now sorts them as
 * text.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** Locale-independent UTF-16 code-unit order for hashes and lock acquisition. */
export function compareCanonicalStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function text(value: string): string {
  if (LONE_SURROGATE.test(value)) throw new TypeError("A lone surrogate is not canonical JSON (RFC 8785 takes I-JSON only).");
  return JSON.stringify(value);
}

function number(value: number): string {
  if (!Number.isFinite(value)) throw new TypeError("Non-finite number is not canonical JSON.");
  /* ECMAScript's own shortest round-trip form — RFC 8785 §3.2.2.3 names it; `-0` is written `0`. */
  return Object.is(value, -0) ? "0" : String(value);
}

function write(value: unknown, inArray: boolean): string | undefined {
  if (value === null) return "null";
  if (value === true) return "true";
  if (value === false) return "false";
  if (typeof value === "string") return text(value);
  if (typeof value === "number") return number(value);
  if (value === undefined) {
    if (inArray) throw new TypeError("An array cannot hold undefined in canonical JSON.");
    return undefined;
  }
  if (Array.isArray(value)) return `[${value.map((item) => write(item, true)).join(",")}]`;
  if (typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      const name = typeof (proto as { constructor?: { name?: unknown } }).constructor?.name === "string" ? (proto as { constructor: { name: string } }).constructor.name : "This object";
      throw new TypeError(`${name || "This object"} is not canonical JSON: give its plain JSON value (a date as its ISO text, a map as an object).`);
    }
    const parts: string[] = [];
    for (const key of Object.keys(value).sort(compareCanonicalStrings)) {
      const written = write((value as Record<string, unknown>)[key], false);
      if (written !== undefined) parts.push(`${text(key)}:${written}`);
    }
    return `{${parts.join(",")}}`;
  }
  throw new TypeError("Value is not canonical JSON.");
}

/** The exact bytes every hasher and signer digests — RFC 8785. */
export function canonicalJson(value: unknown): string {
  const written = write(value, false);
  if (written === undefined) throw new TypeError("undefined is not canonical JSON.");
  return written;
}

/**
 * The value as canonical JSON reads back: keys sorted, `undefined` gone, non-finite numbers refused. JavaScript puts
 * integer-like keys first in any object it builds, so only `canonicalJson`'s bytes are canonical; this is the value.
 */
export function canonicalize(value: unknown): JsonValue {
  return JSON.parse(canonicalJson(value)) as JsonValue;
}
