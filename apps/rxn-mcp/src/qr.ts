/**
 * A QR code of `connect`'s link, drawn in the terminal: the person scans it with the phone that holds their
 * wallet and opens rxn.gg/agents/connect there. Only the link is in it — the key's public address, never the key.
 *
 * ISO/IEC 18004 in its smallest useful part: byte mode, error correction M (15 % of the code may be lost), versions 1
 * to 6 (up to 106 bytes — the link is under 100), the mask with the lowest penalty. Nothing to install: a terminal draws
 * it with half blocks and its own two colours.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** Data codewords, error-correction codewords per block, and blocks — level M, versions 1 to 6. */
const VERSIONS: readonly (readonly [data: number, ecPerBlock: number, blocks: number])[] = [
  [16, 10, 1],
  [28, 16, 1],
  [44, 26, 1],
  [64, 18, 2],
  [86, 24, 2],
  [108, 16, 4],
];

/** Level M's two bits in the format information. */
const LEVEL_M = 0;

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j]!, root);
      if (j + 1 < degree) result[j]! ^= result[j + 1]!;
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => (result[i]! ^= gfMultiply(coef, factor)));
  }
  return result;
}

/** The codewords of a text in byte mode, with their error correction, interleaved as the code holds them. */
function codewords(bytes: Uint8Array, version: number): number[] {
  const [dataCount, ecPerBlock, blocks] = VERSIONS[version - 1]!;
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, dataCount * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataCount; pad ^= 0xec ^ 0x11) data.push(pad);

  const perBlock = dataCount / blocks;
  const divisor = rsDivisor(ecPerBlock);
  const chunks = Array.from({ length: blocks }, (_, i) => data.slice(i * perBlock, (i + 1) * perBlock));
  const ecc = chunks.map((chunk) => rsRemainder(chunk, divisor));
  const out: number[] = [];
  for (let i = 0; i < perBlock; i++) for (const chunk of chunks) out.push(chunk[i]!);
  for (let i = 0; i < ecPerBlock; i++) for (const ec of ecc) out.push(ec[i]!);
  return out;
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The 15 bits of the format information: level M and the mask, with their BCH code. */
export function formatBits(mask: number): number {
  const data = (LEVEL_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
}

type Grid = { size: number; dark: boolean[][]; fixed: boolean[][] };

function blank(version: number): Grid {
  const size = 17 + 4 * version;
  const g: Grid = { size, dark: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)), fixed: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)) };
  const set = (x: number, y: number, dark: boolean) => {
    g.dark[y]![x] = dark;
    g.fixed[y]![x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const)
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
  if (version >= 2) {
    const at = size - 7;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(at + dx, at + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  drawFormat(g, 0);
  return g;
}

function drawFormat(g: Grid, mask: number): void {
  const bits = formatBits(mask);
  const bit = (i: number) => ((bits >>> i) & 1) === 1;
  const set = (x: number, y: number, dark: boolean) => {
    g.dark[y]![x] = dark;
    g.fixed[y]![x] = true;
  };
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(g.size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, g.size - 15 + i, bit(i));
  set(8, g.size - 8, true);
}

function placeData(g: Grid, data: readonly number[]): void {
  let i = 0;
  for (let right = g.size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < g.size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? g.size - 1 - vert : vert;
        if (g.fixed[y]![x] || i >= data.length * 8) continue;
        g.dark[y]![x] = ((data[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
  }
}

function masked(g: Grid, mask: number): boolean[][] {
  const out = g.dark.map((row, y) => row.map((dark, x) => (!g.fixed[y]![x] && MASKS[mask]!(x, y) ? !dark : dark)));
  const copy: Grid = { size: g.size, dark: out, fixed: g.fixed.map((r) => [...r]) };
  drawFormat(copy, mask);
  return copy.dark;
}

/** The standard's penalty of a masked code: runs, blocks, finder look-alikes, and the balance of dark and light. */
function penalty(m: readonly (readonly boolean[])[]): number {
  const size = m.length;
  let score = 0;
  const lines = [...m.map((row) => [...row]), ...Array.from({ length: size }, (_, x) => m.map((row) => row[x]!))];
  const finder = [true, false, true, true, true, false, true];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    for (let i = 0; i + 7 <= size; i++) {
      if (!finder.every((v, k) => line[i + k] === v)) continue;
      const lightBefore = i >= 4 && line.slice(i - 4, i).every((v) => !v);
      const lightAfter = i + 11 <= size && line.slice(i + 7, i + 11).every((v) => !v);
      if (lightBefore || lightAfter) score += 40;
    }
  }
  for (let y = 0; y + 1 < size; y++)
    for (let x = 0; x + 1 < size; x++) {
      const c = m[y]![x];
      if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) score += 3;
    }
  const dark = m.reduce((n, row) => n + row.filter(Boolean).length, 0);
  score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  return score;
}

/** The modules of a QR code of `text` — true is dark — without the quiet zone; null when it is too long for version 6. */
export function qrModules(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const version = VERSIONS.findIndex(([data]) => data * 8 - 12 >= bytes.length * 8) + 1;
  if (version === 0) return null;
  const g = blank(version);
  placeData(g, codewords(bytes, version));
  let best: boolean[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const m = masked(g, mask);
    const score = penalty(m);
    if (score < bestScore) {
      best = m;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The code drawn for a terminal: two rows of modules a line, in half blocks, dark on light whatever the terminal's own
 * colours (ANSI black on bright white), with a quiet zone of four modules. Null when the text does not fit.
 */
export function qrTerminal(text: string, indent = ''): string | null {
  const modules = qrModules(text);
  if (!modules) return null;
  const quiet = 4;
  const size = modules.length + quiet * 2;
  const dark = (x: number, y: number) => x >= quiet && y >= quiet && x < size - quiet && y < size - quiet && modules[y - quiet]![x - quiet]!;
  const lines: string[] = [];
  for (let y = 0; y < size; y += 2) {
    let line = indent;
    for (let x = 0; x < size; x++) {
      const top = dark(x, y);
      const bottom = y + 1 < size ? dark(x, y + 1) : false;
      /* ▀ in the top's colour over the bottom's: 30 black, 97 bright white as the foreground; 40 and 107 behind. */
      line += `\u001b[${top ? 30 : 97};${bottom ? 40 : 107}m▀`;
    }
    lines.push(`${line}\u001b[0m`);
  }
  return lines.join('\n');
}
