import { NextResponse, type NextRequest } from 'next/server';
import { isEvmAddress } from '../../../../engine/address.ts';
import { isSolanaAddress } from '@/lib/deposit/solana-tx';
import { givenAddress, unitAssets, UnitError } from '@/lib/deposit/unit';
import { HL } from '@/lib/network';
import { build, check, isSignature, look, nodeOf, nodesOf, NodeError, type Limits } from '@/lib/wallet/solana/send';
import { MAX_LAMPORTS } from '@/lib/wallet/solana/transfer';

/**
 * SOL into an RXN account in one signature, made safe to sign (`lib/wallet/solana/send.ts`). One route, three
 * asks, each a `POST`:
 *
 * - `{ owner, from }` — **look**: the wallet's balance and what may go (Unit's minimum; all but the fee and a reserve);
 * - `{ owner, from, lamports, to, signatures }` — **build**: one unsigned transaction, a System Program transfer from
 *   the person's Solana address to the account's own Unit address, **simulated on a Solana node before it is given** —
 *   a transfer that would fail is refused with why (`problem`) and the wallet is never asked. The address comes from
 *   the page with Unit's guardians' signatures and is checked here, 2 of 3, for this very account (`givenAddress`):
 *   nothing is asked of Unit, whose `/gen` refuses the US, where this function runs (seen 15.11.2026: every transfer
 *   failed with 502 before this). With the transaction: the slot its blockhash was read at (`minContextSlot`, for the
 *   wallet) and the blockhash's last valid height (for `check`);
 * - `{ check, until }` — **check**: where a sent transfer is — confirmed, failed, on its way, or expired.
 *
 * This route signs nothing and holds nothing. Only in a build that trades and names the Seeker's sign-in
 * (`RXN_SEEKER_CONNECT`): otherwise a 404 and nothing read. A few asks a minute for each address of the internet (more
 * for `check`, which the page asks every two seconds while a transfer lands); a body over 2 KB is refused.
 */

export const dynamic = 'force-dynamic';

const NO_STORE = { 'cache-control': 'no-store' } as const;
const PER_MINUTE = { make: 20, check: 90 } as const;
const seen = new Map<string, number[]>();
const NODES = nodesOf(HL.network, HL.network === 'testnet' ? process.env.RXN_SOLANA_DEVNET_RPC : process.env.RXN_SOLANA_RPC);

const closed = () => NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
const answer = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

function throttled(request: NextRequest, kind: keyof typeof PER_MINUTE): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const key = `${kind}|${ip}`;
  const now = Date.now();
  const recent = (seen.get(key) ?? []).filter((at) => now - at < 60_000);
  recent.push(now);
  seen.set(key, recent);
  if (seen.size > 5_000) for (const [k, times] of seen) if (times.every((at) => now - at >= 60_000)) seen.delete(k);
  return recent.length > PER_MINUTE[kind];
}

/** Lamports travel as decimal strings: a bigint has no JSON. */
const limitsJson = (l: Limits) => ({ balance: l.balance.toString(), fee: l.fee.toString(), reserve: l.reserve.toString(), min: l.min.toString(), max: l.max.toString() });

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT !== 'on' || !HL.trading) return closed();
  if (Number(request.headers.get('content-length') ?? '0') > 2_000) return answer({ error: 'Too long.' }, 413);
  /* Read as text first: a body with no length named is held to the same 2 KB; only a JSON object is an ask. */
  const text = await request.text().catch(() => '');
  if (text.length > 2_000) return answer({ error: 'Too long.' }, 413);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as { owner?: unknown; from?: unknown; lamports?: unknown; to?: unknown; signatures?: unknown; check?: unknown; until?: unknown }) : null;
  const node = nodeOf(NODES);

  if (body && 'check' in body) {
    if (throttled(request, 'check')) return answer({ error: 'Too many asks. Wait a minute.' }, 429);
    const until = typeof body.until === 'number' && Number.isSafeInteger(body.until) && body.until > 0 ? body.until : null;
    if (!isSignature(body.check) || until === null) return answer({ error: 'Not a transfer.' }, 400);
    try {
      return answer({ landing: await check(node, body.check, until) });
    } catch {
      return answer({ error: 'Solana did not answer. Try again.' }, 502);
    }
  }

  if (throttled(request, 'make')) return answer({ error: 'Too many asks. Wait a minute.' }, 429);
  if (!isEvmAddress(body?.owner) || !isSolanaAddress(body?.from)) return answer({ error: 'Not a transfer.' }, 400);
  const owner = body.owner;
  const from = body.from;

  if (!('lamports' in body)) {
    try {
      return answer({ limits: limitsJson(await look(node, from)) });
    } catch {
      return answer({ error: 'Solana did not answer. Try again.' }, 502);
    }
  }

  const lamports = typeof body.lamports === 'string' && /^\d{1,16}$/.test(body.lamports) ? BigInt(body.lamports) : 0n;
  if (lamports <= 0n || lamports > MAX_LAMPORTS) return answer({ error: 'Not a transfer.' }, 400);
  const sol = unitAssets(HL.network).find((a) => a.asset === 'sol');
  if (!sol) return closed();
  let to: string;
  try {
    to = (await givenAddress(HL.network, sol, owner, body.to, body.signatures)).address;
  } catch (error) {
    if (error instanceof UnitError) return answer({ error: 'Not an address Unit’s guardians signed for this account.' }, 400);
    throw error;
  }
  if (to === from) return answer({ error: 'Not a transfer.' }, 400);
  try {
    const built = await build(node, { from, to, lamports });
    if (!built.ok) return answer({ problem: built.problem, limits: limitsJson(built.limits) }, 422);
    return answer({ transaction: Buffer.from(built.transaction).toString('base64'), to, lamports: lamports.toString(), minContextSlot: built.minContextSlot, lastValidBlockHeight: built.lastValidBlockHeight, limits: limitsJson(built.limits) });
  } catch (error) {
    return answer({ error: error instanceof NodeError && error.kind === 'refused' ? 'Solana refused. Try again.' : 'Solana did not answer. Try again.' }, 502);
  }
}
