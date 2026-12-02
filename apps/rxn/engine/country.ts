/**
 * The one-time country confirmation before a trading key.
 *
 * Nobody is blocked by place: no IP, no country. Before
 * the person's wallet approves its first trading key, the page asks once —
 * «I'm not from the US, Ontario or a sanctioned country», the places
 * Hyperliquid's own terms do not serve (Terms 1.5 quote them) — and the
 * server keeps the date and the address. The OFAC check of the address stays.
 *
 * **What makes the record the person's.** The page sends the confirmation
 * together with the approval the wallet signed right after it: the server
 * recovers the signer from Hyperliquid's own typed data, so no one can write
 * a confirmation for an address they cannot sign for. The record keeps that
 * signature, so anyone can check it later.
 *
 * **Where it lives** is the server's choice, not this module's: one record
 * per address (`countryRecordKey`), written once — the first date is the one
 * kept. This module is the logic only; RXN's route and store come with the
 * wallet.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from "./address.ts";
import { AGENT_MAX_DAYS, AGENT_MIN_DAYS, agentNameUntil } from "./agent-key.ts";
import { recoverUserSigner, type HlSignature, type UserSignedAction } from "./signing.ts";

/** Which sentence the person ticked: a new wording gets a new id, and the rows say which one each person saw. */
export const COUNTRY_STATEMENT = "not-us-ontario-sanctioned/1" as const;

/* An approval signed within Hyperliquid's own window for a nonce — two days back, one ahead (a wallet's clock may run
   fast): a page that could not reach the server keeps the confirmation and sends it again later, but an older approval
   is no news. */
const NONCE_PAST_MS = 2 * 86_400_000;
const NONCE_AHEAD_MS = 86_400_000;
const LIFETIME_SLACK_MS = 10 * 60_000;

export type CountryRecord = Readonly<{
  address: string;
  statement: typeof COUNTRY_STATEMENT;
  /** When the server took it (ISO). */
  at: string;
  /** When the wallet signed the approval it came with: the approval's nonce, in ms. */
  signedAt: number;
  agent: string;
  agentName: string;
  signatureChainId: string;
  signature: HlSignature;
}>;

export type CountryRefusal = "SHAPE" | "STALE" | "LIFETIME" | "SIGNER";

export function countryRecordKey(address: string): string {
  return `hyperliquid:mainnet:${address.toLowerCase()}`;
}

const HEX = /^0x[0-9a-fA-F]+$/;

function readSignature(value: unknown): HlSignature | null {
  const raw = value as { r?: unknown; s?: unknown; v?: unknown } | null;
  if (!raw || typeof raw !== "object") return null;
  const { r, s, v } = raw;
  if (typeof r !== "string" || typeof s !== "string" || !HEX.test(r) || !HEX.test(s) || r.length > 66 || s.length > 66) return null;
  if (v !== 27 && v !== 28) return null;
  return { r: r as `0x${string}`, s: s as `0x${string}`, v };
}

/**
 * Read a confirmation the page sent: the person's address, the approval of a
 * trading key their wallet signed with it, and the signature. Refused unless
 * it is an approval of a Ryntra key on Hyperliquid's mainnet, signed within
 * Hyperliquid's own nonce window, for a key that lives at most seven days,
 * and signed by that very address.
 */
export async function readCountryClaim(body: unknown, now: number): Promise<Readonly<{ ok: true; record: CountryRecord }> | Readonly<{ ok: false; reason: CountryRefusal }>> {
  const fail = (reason: CountryRefusal) => ({ ok: false as const, reason });
  const raw = body as { address?: unknown; action?: Record<string, unknown>; signature?: unknown } | null;
  if (!raw || typeof raw !== "object") return fail("SHAPE");
  const address = typeof raw.address === "string" && isEvmAddress(raw.address) ? raw.address.toLowerCase() : null;
  const action = raw.action && typeof raw.action === "object" && !Array.isArray(raw.action) ? raw.action : null;
  const signature = readSignature(raw.signature);
  if (!address || !action || !signature) return fail("SHAPE");
  const { type, hyperliquidChain, signatureChainId, agentAddress, agentName, nonce } = action;
  if (type !== "approveAgent" || hyperliquidChain !== "Mainnet") return fail("SHAPE");
  if (typeof signatureChainId !== "string" || !HEX.test(signatureChainId) || signatureChainId.length > 18) return fail("SHAPE");
  if (typeof agentAddress !== "string" || !isEvmAddress(agentAddress)) return fail("SHAPE");
  const until = agentNameUntil(agentName);
  if (until === null || typeof nonce !== "number" || !Number.isSafeInteger(nonce) || nonce <= 0) return fail("SHAPE");
  if (nonce < now - NONCE_PAST_MS || nonce > now + NONCE_AHEAD_MS) return fail("STALE");
  /* A key the page makes after the tick: a day to seven. «Turn off» approves a two-minute key nobody keeps, with no tick —
     its signature confirms nothing. */
  if (until - nonce < AGENT_MIN_DAYS * 86_400_000 - LIFETIME_SLACK_MS || until - nonce > AGENT_MAX_DAYS * 86_400_000 + LIFETIME_SLACK_MS) return fail("LIFETIME");
  /* Only the fields the wallet signed: nothing else rides along into the record. */
  const signed: UserSignedAction = { type, hyperliquidChain, signatureChainId: signatureChainId.toLowerCase() as `0x${string}`, agentAddress: agentAddress.toLowerCase(), agentName: agentName as string, nonce };
  const signer = await recoverUserSigner("approveAgent", signed, signature).catch(() => null);
  if (signer !== address) return fail("SIGNER");
  return {
    ok: true,
    record: {
      address,
      statement: COUNTRY_STATEMENT,
      at: new Date(now).toISOString(),
      signedAt: nonce,
      agent: agentAddress.toLowerCase(),
      agentName: agentName as string,
      signatureChainId: signatureChainId.toLowerCase(),
      signature,
    },
  };
}
