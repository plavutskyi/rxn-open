/**
 * A raw DEFLATE stream (RFC 1951) read back — no zlib or gzip wrapper, the way Hyperliquid packs its `fastAssetCtxs`
 * messages (docs, «Subscriptions»: base64, then raw DEFLATE, then UTF-8 JSON).
 *
 * Read here, in the page's own thread and in one step, rather than through the browser's `DecompressionStream`: that one
 * answers later, a stream and a promise for each message, and these messages come every second and must be applied in
 * the order they came. A message is a few kilobytes; the first one, every market at once, some twenty-five.
 *
 * It reads every block the format has — stored, fixed codes, dynamic codes — and refuses anything else by throwing: a
 * stream that ends early, a code no table has, a distance before the start, an answer past `limit`. The caller treats a
 * throw as a stream it cannot read (`streams.ts`). Held by `inflate.test.mjs` to what Node's own zlib packs.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const MAX_BITS = 15;
const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
/** The order the code lengths of a dynamic block's own alphabet are written in. */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** The most an answer may unpack to, bytes: far past any message of the stream, far under what would hurt a phone. */
export const INFLATE_LIMIT = 8 * 1024 * 1024;

/** A canonical Huffman code: how many codes of each length, and the symbols in the order of their codes. */
type Code = Readonly<{ count: Uint16Array; symbol: Uint16Array }>;

function codeOf(lengths: ArrayLike<number>, n: number): Code {
  const count = new Uint16Array(MAX_BITS + 1);
  for (let i = 0; i < n; i += 1) count[lengths[i]!]! += 1;
  /* More codes of a length than the lengths before it leave room for is not a code. */
  let left = 1;
  for (let len = 1; len <= MAX_BITS; len += 1) {
    left = left * 2 - count[len]!;
    if (left < 0) throw new Error('inflate: a code table that is not a code');
  }
  const offset = new Uint16Array(MAX_BITS + 2);
  for (let len = 1; len <= MAX_BITS; len += 1) offset[len + 1] = offset[len]! + count[len]!;
  const symbol = new Uint16Array(n);
  for (let i = 0; i < n; i += 1) {
    const len = lengths[i]!;
    if (len !== 0) symbol[offset[len]!++] = i;
  }
  return { count, symbol };
}

let fixed: Readonly<{ lengths: Code; distances: Code }> | null = null;

/** The format's own fixed codes, built once. */
function fixedCodes(): Readonly<{ lengths: Code; distances: Code }> {
  if (!fixed) {
    const lengths = new Uint8Array(288);
    lengths.fill(8, 0, 144);
    lengths.fill(9, 144, 256);
    lengths.fill(7, 256, 280);
    lengths.fill(8, 280, 288);
    fixed = { lengths: codeOf(lengths, 288), distances: codeOf(new Uint8Array(30).fill(5), 30) };
  }
  return fixed;
}

/** The bytes a raw DEFLATE stream unpacks to; throws on anything that is not one, or on an answer past `limit` bytes. */
export function inflateRaw(input: Uint8Array, limit: number = INFLATE_LIMIT): Uint8Array {
  let at = 0;
  let held = 0;
  let bits = 0;
  let out = new Uint8Array(Math.min(limit, Math.max(1024, input.length * 4)));
  let size = 0;

  const need = (n: number): number => {
    while (bits < n) {
      if (at >= input.length) throw new Error('inflate: the stream ends early');
      held |= input[at++]! << bits;
      bits += 8;
    }
    const value = held & ((1 << n) - 1);
    held >>>= n;
    bits -= n;
    return value;
  };

  const room = (more: number) => {
    if (size + more > limit) throw new Error('inflate: the answer is too long');
    if (size + more <= out.length) return;
    const grown = new Uint8Array(Math.min(limit, Math.max(out.length * 2, size + more)));
    grown.set(out.subarray(0, size));
    out = grown;
  };

  const symbolOf = (code: Code): number => {
    let value = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= MAX_BITS; len += 1) {
      value |= need(1);
      const count = code.count[len]!;
      if (value - count < first) return code.symbol[index + (value - first)]!;
      index += count;
      first = (first + count) << 1;
      value <<= 1;
    }
    throw new Error('inflate: a code no table has');
  };

  const block = (lengths: Code, distances: Code) => {
    for (;;) {
      const symbol = symbolOf(lengths);
      if (symbol < 256) {
        room(1);
        out[size++] = symbol;
        continue;
      }
      if (symbol === 256) return;
      const l = symbol - 257;
      if (l >= LENGTH_BASE.length) throw new Error('inflate: a length the format has not');
      const length = LENGTH_BASE[l]! + need(LENGTH_EXTRA[l]!);
      const d = symbolOf(distances);
      if (d >= DISTANCE_BASE.length) throw new Error('inflate: a distance the format has not');
      const distance = DISTANCE_BASE[d]! + need(DISTANCE_EXTRA[d]!);
      if (distance > size) throw new Error('inflate: a distance before the start');
      room(length);
      /* Byte by byte: a copy may run over what it is writing (a run of one byte is a distance of 1). */
      for (let i = 0; i < length; i += 1, size += 1) out[size] = out[size - distance]!;
    }
  };

  for (;;) {
    const last = need(1);
    const type = need(2);
    if (type === 0) {
      /* Stored: the rest of the byte is dropped, then a length, its complement and the bytes themselves. */
      held = 0;
      bits = 0;
      if (at + 4 > input.length) throw new Error('inflate: the stream ends early');
      const length = input[at]! | (input[at + 1]! << 8);
      const check = input[at + 2]! | (input[at + 3]! << 8);
      at += 4;
      if ((length ^ 0xffff) !== check) throw new Error('inflate: a stored block whose length does not check');
      if (at + length > input.length) throw new Error('inflate: the stream ends early');
      room(length);
      out.set(input.subarray(at, at + length), size);
      size += length;
      at += length;
    } else if (type === 1) {
      const codes = fixedCodes();
      block(codes.lengths, codes.distances);
    } else if (type === 2) {
      const nLengths = need(5) + 257;
      const nDistances = need(5) + 1;
      const nCodes = need(4) + 4;
      if (nLengths > 286 || nDistances > 30) throw new Error('inflate: more codes than the format has');
      const own = new Uint8Array(19);
      for (let i = 0; i < nCodes; i += 1) own[ORDER[i]!] = need(3);
      const ownCode = codeOf(own, 19);
      const lengths = new Uint8Array(nLengths + nDistances);
      for (let i = 0; i < lengths.length; ) {
        const symbol = symbolOf(ownCode);
        if (symbol < 16) {
          lengths[i++] = symbol;
          continue;
        }
        let repeat: number;
        let value = 0;
        if (symbol === 16) {
          if (i === 0) throw new Error('inflate: a repeat of nothing');
          value = lengths[i - 1]!;
          repeat = 3 + need(2);
        } else if (symbol === 17) repeat = 3 + need(3);
        else repeat = 11 + need(7);
        if (i + repeat > lengths.length) throw new Error('inflate: more lengths than codes');
        lengths.fill(value, i, i + repeat);
        i += repeat;
      }
      if (lengths[256] === 0) throw new Error('inflate: a block with no end');
      block(codeOf(lengths.subarray(0, nLengths), nLengths), codeOf(lengths.subarray(nLengths), nDistances));
    } else {
      throw new Error('inflate: a block type the format has not');
    }
    if (last) break;
  }
  return out.subarray(0, size);
}

/** The bytes of a base64 text; throws on text that is not base64. */
export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** The text of a message packed as Hyperliquid packs it: base64 of a raw DEFLATE stream of UTF-8. Throws on anything else. */
export function unpackText(payload: string, limit: number = INFLATE_LIMIT): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(inflateRaw(fromBase64(payload), limit));
}
