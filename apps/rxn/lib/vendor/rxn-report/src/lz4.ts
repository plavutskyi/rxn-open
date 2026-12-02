/**
 * The LZ4 frame format (lz4.github.io/lz4/lz4_Frame_format.html), decoded — Hyperliquid writes its daily builder files
 * as `.csv.lz4`, and the report needs no package to read them. Frames one after another and skippable frames are read;
 * blocks independent or linked; the header's checksum and the content's checksum (xxHash32) are checked when present, so a
 * file cut short on the way is an error, never a quiet half. Pure.
 */

const MAGIC = 0x184d2204;
const SKIPPABLE_MASK = 0xfffffff0;
const SKIPPABLE = 0x184d2a50;

const PRIME1 = 0x9e3779b1;
const PRIME2 = 0x85ebca77;
const PRIME3 = 0xc2b2ae3d;
const PRIME4 = 0x27d4eb2f;
const PRIME5 = 0x165667b1;

const rotl = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
const mul = (a: number, b: number) => Math.imul(a, b) >>> 0;
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** xxHash32 of `bytes[from, to)` with a seed — the checksum the LZ4 frame format uses. */
export function xxh32(bytes: Uint8Array, seed = 0, from = 0, to = bytes.length): number {
  let at = from;
  let h: number;
  if (to - from >= 16) {
    let v1 = (seed + PRIME1 + PRIME2) >>> 0;
    let v2 = (seed + PRIME2) >>> 0;
    let v3 = seed >>> 0;
    let v4 = (seed - PRIME1) >>> 0;
    const round = (v: number, input: number) => mul(rotl((v + mul(input, PRIME2)) >>> 0, 13), PRIME1);
    for (; at + 16 <= to; at += 16) {
      v1 = round(v1, u32(bytes, at));
      v2 = round(v2, u32(bytes, at + 4));
      v3 = round(v3, u32(bytes, at + 8));
      v4 = round(v4, u32(bytes, at + 12));
    }
    h = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) >>> 0;
  } else h = (seed + PRIME5) >>> 0;
  h = (h + (to - from)) >>> 0;
  for (; at + 4 <= to; at += 4) h = mul(rotl((h + mul(u32(bytes, at), PRIME3)) >>> 0, 17), PRIME4);
  for (; at < to; at += 1) h = mul(rotl((h + mul(bytes[at], PRIME5)) >>> 0, 11), PRIME1);
  h = mul(h ^ (h >>> 15), PRIME2);
  h = mul(h ^ (h >>> 13), PRIME3);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A growing output: a block's matches may reach back into earlier blocks of a linked frame. */
class Out {
  buf = new Uint8Array(1 << 16);
  len = 0;
  room(n: number) {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }
}

function fail(why: string): never {
  throw new Error(`lz4: ${why}`);
}

/** One LZ4 block's sequences into `out`. */
function block(src: Uint8Array, from: number, to: number, out: Out, floor: number): void {
  let at = from;
  for (;;) {
    if (at >= to) fail("a block ends inside a sequence");
    const token = src[at++];
    let literals = token >>> 4;
    if (literals === 15) {
      let more: number;
      do {
        if (at >= to) fail("a block ends inside a literal length");
        more = src[at++];
        literals += more;
      } while (more === 255);
    }
    if (at + literals > to) fail("literals run past the block");
    out.room(literals);
    out.buf.set(src.subarray(at, at + literals), out.len);
    out.len += literals;
    at += literals;
    if (at === to) return; // the last sequence has literals only
    if (at + 2 > to) fail("a block ends inside an offset");
    const offset = src[at] | (src[at + 1] << 8);
    at += 2;
    if (offset === 0 || out.len - offset < floor) fail("a match reaches before the frame");
    let length = (token & 15) + 4;
    if ((token & 15) === 15) {
      let more: number;
      do {
        if (at >= to) fail("a block ends inside a match length");
        more = src[at++];
        length += more;
      } while (more === 255);
    }
    out.room(length);
    let from2 = out.len - offset;
    // A match may overlap what it writes (offset < length): byte by byte then.
    if (offset >= length) {
      out.buf.copyWithin(out.len, from2, from2 + length);
      out.len += length;
    } else for (let i = 0; i < length; i += 1) out.buf[out.len++] = out.buf[from2++];
  }
}

/** Every frame of an `.lz4` file, decoded and joined. */
export function lz4Decode(input: Uint8Array): Uint8Array {
  const out = new Out();
  let at = 0;
  let frames = 0;
  while (at < input.length) {
    if (at + 4 > input.length) fail("bytes left after the last frame");
    const magic = u32(input, at);
    if ((magic & SKIPPABLE_MASK) >>> 0 === SKIPPABLE) {
      if (at + 8 > input.length) fail("a skippable frame cut short");
      at += 8 + u32(input, at + 4);
      if (at > input.length) fail("a skippable frame cut short");
      continue;
    }
    if (magic !== MAGIC) fail(frames ? "bytes after the last frame are not a frame" : "not an LZ4 frame");
    at += 4;
    const descriptor = at;
    if (at + 2 > input.length) fail("a frame header cut short");
    const flg = input[at++];
    const bd = input[at++];
    if (flg >>> 6 !== 1) fail("an LZ4 frame of an unknown version");
    if (flg & 0x02 || bd & 0x8f) fail("reserved bits set in the frame header");
    const blockChecksum = (flg & 0x10) !== 0;
    const contentSize = (flg & 0x08) !== 0;
    const contentChecksum = (flg & 0x04) !== 0;
    const dictId = (flg & 0x01) !== 0;
    const maxBlock = [0, 0, 0, 0, 64 << 10, 256 << 10, 1 << 20, 4 << 20][(bd >>> 4) & 7];
    if (!maxBlock) fail("an unknown block size in the frame header");
    let size: number | null = null;
    if (contentSize) {
      if (at + 8 > input.length) fail("a frame header cut short");
      size = u32(input, at) + u32(input, at + 4) * 2 ** 32;
      at += 8;
    }
    if (dictId) fail("a frame that needs a dictionary");
    if (at >= input.length) fail("a frame header cut short");
    const hc = input[at];
    if (((xxh32(input, 0, descriptor, at) >>> 8) & 0xff) !== hc) fail("the frame header's checksum does not match");
    at += 1;
    const start = out.len;
    for (;;) {
      if (at + 4 > input.length) fail("a frame cut short — no end mark");
      const word = u32(input, at);
      at += 4;
      if (word === 0) break;
      const raw = (word & 0x80000000) !== 0;
      const length = word & 0x7fffffff;
      if (length > maxBlock) fail("a block larger than the frame allows");
      if (at + length > input.length) fail("a block cut short");
      if (raw) {
        out.room(length);
        out.buf.set(input.subarray(at, at + length), out.len);
        out.len += length;
      } else block(input, at, at + length, out, start);
      if (blockChecksum) {
        if (at + length + 4 > input.length) fail("a block checksum cut short");
        if (xxh32(input, 0, at, at + length) !== u32(input, at + length)) fail("a block's checksum does not match");
        at += 4;
      }
      at += length;
    }
    if (size !== null && out.len - start !== size) fail("the frame's content is not the size its header says");
    if (contentChecksum) {
      if (at + 4 > input.length) fail("the content checksum cut short");
      if (xxh32(out.buf, 0, start, out.len) !== u32(input, at)) fail("the content's checksum does not match");
      at += 4;
    }
    frames += 1;
  }
  if (!frames) fail("no frame");
  return out.buf.slice(0, out.len);
}
