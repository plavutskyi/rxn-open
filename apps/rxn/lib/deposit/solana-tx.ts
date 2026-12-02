/**
 * One Solana transaction (version 0) from the instructions a router returns, for the person's Solana wallet to sign and
 * send: the server reads a recent blockhash and the router's address lookup tables and compiles the message the way
 * Solana's own library does (`MessageV0.compile`, @solana/web3.js 1.98 — the tests compare byte for byte), with every
 * signature slot left empty. The wallet signs it; nothing here holds a key.
 *
 * Only the person's address may sign: an instruction that asks for another signer is refused before anything compiles.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Decode(text: string): Uint8Array {
  if (!/^[1-9A-HJ-NP-Za-km-z]*$/.test(text)) throw new Error('Not base58.');
  let n = 0n;
  for (const c of text) n = n * 58n + BigInt(ALPHABET.indexOf(c));
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const c of text) {
    if (c !== '1') break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

export function base58Encode(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = `1${out}`;
  }
  return out;
}

/** A Solana address: 32 bytes in base58. */
export function isSolanaAddress(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  try {
    return base58Decode(value).length === 32;
  } catch {
    return false;
  }
}

export type SolanaKey = Readonly<{ pubkey: string; isSigner: boolean; isWritable: boolean }>;
export type SolanaInstruction = Readonly<{ programId: string; keys: readonly SolanaKey[]; data: string }>;
export type LookupTable = Readonly<{ key: string; addresses: readonly string[] }>;

/** An address lookup table's addresses from its account data: a 56-byte header, then 32 bytes each. */
export function lookupAddresses(data: Uint8Array): readonly string[] {
  if (data.length < 56 || (data.length - 56) % 32 !== 0) throw new Error('Not an address lookup table.');
  const out: string[] = [];
  for (let at = 56; at < data.length; at += 32) out.push(base58Encode(data.subarray(at, at + 32)));
  return out;
}

/** Solana's compact-u16 length. */
function shortVec(n: number): number[] {
  const out: number[] = [];
  let rest = n;
  for (;;) {
    const byte = rest & 0x7f;
    rest >>= 7;
    if (rest === 0) {
      out.push(byte);
      return out;
    }
    out.push(byte | 0x80);
  }
}

const hexBytes = (hex: string): number[] => {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(clean)) throw new Error('Instruction data is not hex.');
  return Array.from({ length: clean.length / 2 }, (_, i) => Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16));
};

/**
 * The unsigned transaction, serialized: the payer first and the only signer, the lookup tables used where an account is
 * neither a signer nor a program, Solana's account order (writable signers, read-only signers, writable, read-only).
 */
export function compileV0(input: Readonly<{ payer: string; instructions: readonly SolanaInstruction[]; lookupTables: readonly LookupTable[]; recentBlockhash: string }>): Uint8Array {
  const { payer, instructions } = input;
  type Meta = { isSigner: boolean; isWritable: boolean; isInvoked: boolean };
  const metas = new Map<string, Meta>();
  const meta = (key: string) => {
    let m = metas.get(key);
    if (!m) {
      m = { isSigner: false, isWritable: false, isInvoked: false };
      metas.set(key, m);
    }
    return m;
  };
  Object.assign(meta(payer), { isSigner: true, isWritable: true });
  for (const ix of instructions) {
    meta(ix.programId).isInvoked = true;
    for (const k of ix.keys) {
      if (k.isSigner && k.pubkey !== payer) throw new Error('Only your own address may sign.');
      const m = meta(k.pubkey);
      m.isSigner ||= k.isSigner;
      m.isWritable ||= k.isWritable;
    }
  }

  /* Each lookup table drains the accounts it holds that are neither signers nor programs: the writable, then the read-only. */
  const lookups: { key: string; writable: number[]; readonly: number[]; writableKeys: string[]; readonlyKeys: string[] }[] = [];
  for (const table of input.lookupTables) {
    const take = (writable: boolean) => {
      const indexes: number[] = [];
      const keys: string[] = [];
      for (const [key, m] of [...metas]) {
        if (m.isSigner || m.isInvoked || m.isWritable !== writable) continue;
        const index = table.addresses.indexOf(key);
        if (index < 0 || index > 255) continue;
        indexes.push(index);
        keys.push(key);
        metas.delete(key);
      }
      return { indexes, keys };
    };
    const w = take(true);
    const r = take(false);
    if (w.indexes.length || r.indexes.length) lookups.push({ key: table.key, writable: w.indexes, readonly: r.indexes, writableKeys: w.keys, readonlyKeys: r.keys });
  }

  const entries = [...metas];
  const group = (signer: boolean, writable: boolean) => entries.filter(([, m]) => m.isSigner === signer && m.isWritable === writable).map(([k]) => k);
  const writableSigners = group(true, true);
  const readonlySigners = group(true, false);
  const writable = group(false, true);
  const readonly = group(false, false);
  const staticKeys = [...writableSigners, ...readonlySigners, ...writable, ...readonly];
  if (staticKeys[0] !== payer) throw new Error('The payer must come first.');
  const allKeys = [...staticKeys, ...lookups.flatMap((l) => l.writableKeys), ...lookups.flatMap((l) => l.readonlyKeys)];
  if (allKeys.length > 256) throw new Error('Too many accounts.');
  const indexOf = (key: string) => {
    const i = allKeys.indexOf(key);
    if (i < 0) throw new Error('An account is missing.');
    return i;
  };

  const key32 = (key: string) => {
    const bytes = base58Decode(key);
    if (bytes.length !== 32) throw new Error('Not a 32-byte address.');
    return [...bytes];
  };
  const message: number[] = [0x80, writableSigners.length + readonlySigners.length, readonlySigners.length, readonly.length];
  message.push(...shortVec(staticKeys.length));
  for (const k of staticKeys) message.push(...key32(k));
  message.push(...key32(input.recentBlockhash));
  message.push(...shortVec(instructions.length));
  for (const ix of instructions) {
    const data = hexBytes(ix.data);
    message.push(indexOf(ix.programId), ...shortVec(ix.keys.length), ...ix.keys.map((k) => indexOf(k.pubkey)), ...shortVec(data.length), ...data);
  }
  message.push(...shortVec(lookups.length));
  for (const l of lookups) message.push(...key32(l.key), ...shortVec(l.writable.length), ...l.writable, ...shortVec(l.readonly.length), ...l.readonly);

  const signatures = writableSigners.length + readonlySigners.length;
  const tx = Uint8Array.from([...shortVec(signatures), ...new Array<number>(signatures * 64).fill(0), ...message]);
  /* Solana's packet limit. */
  if (tx.length > 1232) throw new Error('The transaction is too large.');
  return tx;
}
