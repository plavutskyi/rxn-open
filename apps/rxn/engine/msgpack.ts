/**
 * MessagePack, only as far as a Hyperliquid action needs it.
 *
 * An action is hashed as Python's `msgpack.packb(action)` writes it
 * (`hyperliquid-python-sdk`, `utils/signing.py` → `action_hash`): maps keep
 * their key order, integers take the smallest form, strings are UTF-8 with
 * the `str 8` form allowed. A signature over any other bytes recovers a
 * different signer and Hyperliquid answers «User or API Wallet … does not
 * exist» without saying why — so this encoder writes exactly those forms and
 * refuses anything an action never carries (fractions, `undefined`, binary).
 * The tests hold it to bytes Python's msgpack 1.x wrote.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type PackValue =
  | null
  | boolean
  | number
  | bigint
  | string
  | readonly PackValue[]
  | Readonly<{ [key: string]: PackValue }>;

const UTF8 = new TextEncoder();
const MAX_U64 = (1n << 64n) - 1n;
const MIN_I64 = -(1n << 63n);

class Writer {
  private chunks: number[] = [];

  byte(value: number) {
    this.chunks.push(value & 0xff);
  }

  big(value: bigint, bytes: number) {
    for (let shift = BigInt((bytes - 1) * 8); shift >= 0n; shift -= 8n) this.byte(Number((value >> shift) & 0xffn));
  }

  bytes(values: Uint8Array) {
    for (const value of values) this.byte(value);
  }

  done(): Uint8Array {
    return Uint8Array.from(this.chunks);
  }
}

function writeInteger(out: Writer, value: bigint) {
  if (value > MAX_U64 || value < MIN_I64) throw new Error("msgpack: integer out of range.");
  if (value >= 0n) {
    if (value < 0x80n) return out.byte(Number(value));
    if (value <= 0xffn) return out.byte(0xcc), out.big(value, 1);
    if (value <= 0xffffn) return out.byte(0xcd), out.big(value, 2);
    if (value <= 0xffffffffn) return out.byte(0xce), out.big(value, 4);
    return out.byte(0xcf), out.big(value, 8);
  }
  if (value >= -32n) return out.byte(Number(value & 0xffn));
  const twos = (bytes: number) => (value + (1n << BigInt(bytes * 8))) & ((1n << BigInt(bytes * 8)) - 1n);
  if (value >= -0x80n) return out.byte(0xd0), out.big(twos(1), 1);
  if (value >= -0x8000n) return out.byte(0xd1), out.big(twos(2), 2);
  if (value >= -0x80000000n) return out.byte(0xd2), out.big(twos(4), 4);
  return out.byte(0xd3), out.big(twos(8), 8);
}

function writeLength(out: Writer, length: number, fix: number, fixMax: number, forms: readonly [number, number][]) {
  if (length <= fixMax) return out.byte(fix | length);
  for (const [code, bytes] of forms) {
    if (length < 2 ** (bytes * 8)) {
      out.byte(code);
      out.big(BigInt(length), bytes);
      return;
    }
  }
  throw new Error("msgpack: too long.");
}

function write(out: Writer, value: PackValue) {
  if (value === null) return out.byte(0xc0);
  if (value === false) return out.byte(0xc2);
  if (value === true) return out.byte(0xc3);
  if (typeof value === "bigint") return writeInteger(out, value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("msgpack: an action carries whole numbers only.");
    return writeInteger(out, BigInt(value));
  }
  if (typeof value === "string") {
    const bytes = UTF8.encode(value);
    writeLength(out, bytes.length, 0xa0, 31, [[0xd9, 1], [0xda, 2], [0xdb, 4]]);
    return out.bytes(bytes);
  }
  if (Array.isArray(value)) {
    writeLength(out, value.length, 0x90, 15, [[0xdc, 2], [0xdd, 4]]);
    for (const item of value as readonly PackValue[]) write(out, item);
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Readonly<Record<string, PackValue>>);
    for (const [, item] of entries) if (item === undefined) throw new Error("msgpack: undefined is not a value.");
    writeLength(out, entries.length, 0x80, 15, [[0xde, 2], [0xdf, 4]]);
    for (const [key, item] of entries) {
      write(out, key);
      write(out, item);
    }
    return;
  }
  throw new Error("msgpack: unsupported value.");
}

/** The bytes Python's `msgpack.packb` writes for the same value, keys in insertion order. */
export function packb(value: PackValue): Uint8Array {
  const out = new Writer();
  write(out, value);
  return out.done();
}
