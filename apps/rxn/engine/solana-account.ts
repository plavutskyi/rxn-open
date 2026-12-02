/**
 * The key of an RXN trading account made from a Solana wallet's signature: a Seeker or any
 * Solana wallet opens a Hyperliquid account without an EVM wallet.
 *
 * Hyperliquid takes only EVM signatures (EIP-712, secp256k1); a Solana wallet signs only Ed25519. So the person's Solana
 * wallet signs one fixed text, and the account's key is made from that signature on the person's device:
 *
 *   text      — `accountMessage`: English, names the domain (`rxn.gg`) and says that the signature creates the key;
 *   check     — the signature is the wallet's own over that text (Ed25519, its Solana address), or nothing is made;
 *   key       — HKDF-SHA256 (RFC 5869) of the signature: salt `rxn.gg/solana-account/v1` (the version's label),
 *               info the domain, the text's SHA-256, the Solana address' 32 bytes and a counter; the first 32 bytes
 *               that are a secp256k1 key (1 … n−1) are the key;
 *   account   — that key's EVM address: the person's Hyperliquid account.
 *
 * The same wallet signing the same text gives the same signature (Ed25519 is deterministic, RFC 8032), so the same
 * key and the same account on any device — the account can always be made again from the wallet alone, with this
 * open formula, and exported to any EVM wallet. Another domain, another version or another text gives another account.
 *
 * Said plainly: the signature is the key. Whoever gets the same wallet's signature of the same text — another site that
 * shows the same text, a script on this page — has the account's key, and the key may withdraw. The page keeps the key
 * in memory only while a master action needs it and never stores it (`apps/rxn/lib/wallet/solana/account.ts`).
 *
 * WebCrypto only (HKDF, SHA-256, Ed25519) and viem for the EVM address: the same bytes in the browser and in Node.
 * Relative imports only: `node --test` imports this module directly.
 */

import { bytesToHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

/** The site the text names. Another domain is another account, never this one. */
export const SOLANA_ACCOUNT_DOMAIN = "rxn.gg";
/** The formula's version: a new text or derivation is a new version, and a new account. */
export const SOLANA_ACCOUNT_VERSION = 1;

/** secp256k1's group order: a key is a number from 1 to n − 1. */
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export type SolanaAccountProblem = "NOT_SOLANA_ADDRESS" | "BAD_SIGNATURE" | "NO_ED25519" | "NO_KEY";

/** Why no account was made: the address is not Solana's, the signature is not the wallet's own over the text, the browser cannot check Ed25519. */
export class SolanaAccountError extends Error {
  readonly code: SolanaAccountProblem;
  constructor(code: SolanaAccountProblem) {
    super(`solana account: ${code}`);
    this.code = code;
  }
}

/**
 * The text the person's Solana wallet signs: fixed, English, with the domain and the version. Plain ASCII only — a
 * wallet's own window, and a hardware screen behind it (a Seeker's Seed Vault, a Ledger), shows every character as
 * written; a dash or a curly quote some of them cannot draw would be a text the person cannot read before signing.
 */
export function accountMessage(input: Readonly<{ domain?: string; version?: number }> = {}): string {
  const domain = input.domain ?? SOLANA_ACCOUNT_DOMAIN;
  const version = input.version ?? SOLANA_ACCOUNT_VERSION;
  return [
    `${domain} asks you to sign this text.`,
    "",
    `This signature creates the key of your RXN trading account. Sign it only on ${domain}.`,
    "",
    "Whoever has this signature controls the account and its money. Signing sends nothing and costs nothing.",
    "",
    `Key version: ${version}`,
  ].join("\n");
}

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** A Solana address' 32 bytes, or null when it is not one. */
export function solanaAddressBytes(address: unknown): Uint8Array<ArrayBuffer> | null {
  if (typeof address !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return null;
  let n = 0n;
  for (const c of address) n = n * 58n + BigInt(ALPHABET.indexOf(c));
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const c of address) {
    if (c !== "1") break;
    bytes.unshift(0);
  }
  return bytes.length === 32 ? Uint8Array.from(bytes) : null;
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new SolanaAccountError("NO_ED25519");
  return s;
}

const utf8 = (text: string) => new TextEncoder().encode(text);
const copy = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => Uint8Array.from(bytes);

/** Whether `signature` is the Solana address' own Ed25519 signature over the text's UTF-8 bytes. */
export async function verifySolanaSignature(input: Readonly<{ solanaAddress: string; message: string; signature: Uint8Array }>): Promise<boolean> {
  const key = solanaAddressBytes(input.solanaAddress);
  if (!key) throw new SolanaAccountError("NOT_SOLANA_ADDRESS");
  if (!(input.signature instanceof Uint8Array) || input.signature.length !== 64) return false;
  let pub: CryptoKey;
  try {
    pub = await subtle().importKey("raw", key, { name: "Ed25519" }, false, ["verify"]);
  } catch {
    /* A browser without Ed25519 in WebCrypto (Chrome before 137): no account is made unchecked. */
    throw new SolanaAccountError("NO_ED25519");
  }
  try {
    return await subtle().verify({ name: "Ed25519" }, pub, copy(input.signature), utf8(input.message));
  } catch {
    return false;
  }
}

/**
 * The key's 32 bytes from a signature, unchecked — HKDF-SHA256 as the module's head says. Exposed for the vectors: the
 * same signature under another domain, version or text gives another key. Pages call `deriveSolanaAccount`.
 */
export async function accountKeyBytes(input: Readonly<{ signature: Uint8Array; message: string; solanaAddress: string; domain?: string; version?: number }>): Promise<Uint8Array<ArrayBuffer>> {
  const domain = input.domain ?? SOLANA_ACCOUNT_DOMAIN;
  const version = input.version ?? SOLANA_ACCOUNT_VERSION;
  const address = solanaAddressBytes(input.solanaAddress);
  if (!address) throw new SolanaAccountError("NOT_SOLANA_ADDRESS");
  const ikm = await subtle().importKey("raw", copy(input.signature), "HKDF", false, ["deriveBits"]);
  const textHash = new Uint8Array(await subtle().digest("SHA-256", utf8(input.message)));
  const label = utf8(`${domain}|`);
  for (let counter = 0; counter < 256; counter += 1) {
    const info = new Uint8Array(label.length + 32 + 32 + 1);
    info.set(label, 0);
    info.set(textHash, label.length);
    info.set(address, label.length + 32);
    info[info.length - 1] = counter;
    const bits = new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt: utf8(`${domain}/solana-account/v${version}`), info }, ikm, 256));
    const n = BigInt(bytesToHex(bits));
    if (n > 0n && n < SECP256K1_N) return bits;
    bits.fill(0);
  }
  /* 256 misses in a row: the chance is below 2⁻³⁰⁰⁰⁰ — said only so the function always ends. */
  throw new SolanaAccountError("NO_KEY");
}

export type SolanaAccount = Readonly<{ key: Hex; address: string; solanaAddress: string; version: number }>;

/**
 * The account a Solana wallet's signature makes: checked first — the signature must be that address' own over this
 * site's text — then the key and its address (lower case). Throws `SolanaAccountError` and makes nothing otherwise.
 */
export async function deriveSolanaAccount(input: Readonly<{ solanaAddress: string; signature: Uint8Array; domain?: string; version?: number }>): Promise<SolanaAccount> {
  const domain = input.domain ?? SOLANA_ACCOUNT_DOMAIN;
  const version = input.version ?? SOLANA_ACCOUNT_VERSION;
  const message = accountMessage({ domain, version });
  if (!(await verifySolanaSignature({ solanaAddress: input.solanaAddress, message, signature: input.signature }))) throw new SolanaAccountError("BAD_SIGNATURE");
  const bytes = await accountKeyBytes({ signature: input.signature, message, solanaAddress: input.solanaAddress, domain, version });
  const key = bytesToHex(bytes);
  bytes.fill(0);
  return { key, address: privateKeyToAccount(key).address.toLowerCase(), solanaAddress: input.solanaAddress, version };
}

/**
 * Whether a key made now is the account the person connected: the address remembered at connection, against the one
 * made from this signature. Not the same — another wallet, another seed, a wallet that does not sign the same way twice
 * — and no master action goes.
 */
export function sameAccount(made: Readonly<{ address: string }>, remembered: string | null | undefined): boolean {
  return typeof remembered === "string" && /^0x[0-9a-fA-F]{40}$/.test(remembered) && made.address.toLowerCase() === remembered.toLowerCase();
}
