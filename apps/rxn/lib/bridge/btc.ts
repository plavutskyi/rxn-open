/**
 * A Bitcoin mainnet address, checked by its own checksum before Relay is asked to pay it: SegWit `bc1q…`
 * (bech32, BIP-173) and Taproot `bc1p…` (bech32m, BIP-350), and the older `1…` and `3…` (base58check). A typo is caught
 * here, never sent: Bitcoin cannot take back a payment to an address nobody holds.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { sha256 } from 'viem';
import { base58Decode } from '../deposit/solana-tx.ts';

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values: readonly number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = (((chk & 0x1ffffff) << 5) ^ v) >>> 0;
    for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) chk = (chk ^ GEN[i]!) >>> 0;
  }
  return chk;
}

const hrpExpand = (hrp: string) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

/** 5-bit groups back to bytes; null when the padding is not zero. */
function fromWords(words: readonly number[]): number[] | null {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  for (const w of words) {
    acc = (acc << 5) | w;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  if (bits >= 5 || ((acc << (8 - bits)) & 0xff) !== 0) return null;
  return out;
}

function segwit(text: string): boolean {
  if (text !== text.toLowerCase() && text !== text.toUpperCase()) return false;
  const s = text.toLowerCase();
  if (!s.startsWith('bc1') || s.length < 14 || s.length > 90) return false;
  const data = [...s.slice(3)].map((c) => CHARSET.indexOf(c));
  if (data.some((d) => d < 0) || data.length < 7) return false;
  const check = polymod([...hrpExpand('bc'), ...data]);
  const version = data[0]!;
  const program = fromWords(data.slice(1, -6));
  if (!program || program.length < 2 || program.length > 40 || version > 16) return false;
  /* Version 0 is bech32 and 20 or 32 bytes; later versions (Taproot) are bech32m. */
  if (version === 0) return check === 1 && (program.length === 20 || program.length === 32);
  return check === 0x2bc830a3;
}

function base58check(text: string): boolean {
  if (!/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(text)) return false;
  let bytes: Uint8Array;
  try {
    bytes = base58Decode(text);
  } catch {
    return false;
  }
  if (bytes.length !== 25 || (bytes[0] !== 0x00 && bytes[0] !== 0x05)) return false;
  const body = bytes.subarray(0, 21);
  const twice = sha256(sha256(body, 'bytes'), 'bytes');
  return twice.subarray(0, 4).every((b, i) => b === bytes[21 + i]);
}

export function isBitcoinAddress(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 90 && (segwit(value) || base58check(value));
}
