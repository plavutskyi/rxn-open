/**
 * The forecasters' league in the browser: the asks of `http.ts` with this device's Daily Call key
 * (`lib/daily/client.ts`, `rxn.daily.v1`) — a wallet's, once it signed there; a guest's key opens nothing here.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Kept } from '../client.ts';
import type { LeagueMe, LeagueRefusal } from './http.ts';

export type LeagueError = LeagueRefusal | 'noAnswer';

/** The refusals `http.ts` answers (`LEAGUE_REFUSALS`), known here without its server code in the browser. */
export const KNOWN: readonly string[] = ['off', 'bad', 'busy', 'wallet', 'closed', 'shut', 'named', 'venue', 'chance', 'full'];

async function post(body: unknown): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: LeagueError }> {
  try {
    const res = await fetch('/api/daily/league', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    const value = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, value };
    return { ok: false, error: KNOWN.includes(value.code as string) ? (value.code as LeagueRefusal) : 'noAnswer' };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}

/** The reader's league: null without a wallet's key. */
export async function loadLeagueMe(kept: Kept | null): Promise<{ ok: true; me: LeagueMe | null } | { ok: false; error: LeagueError }> {
  if (!kept?.wallet) return { ok: true, me: null };
  const r = await post({ step: 'me', key: kept.key });
  return r.ok ? { ok: true, me: (r.value.me as LeagueMe | null) ?? null } : r;
}

/** A chance named for a market's first side: a whole percent, 1–99. */
export async function sendForecast(kept: Kept, market: number, percent: number): Promise<{ ok: true; me: LeagueMe } | { ok: false; error: LeagueError }> {
  const r = await post({ step: 'forecast', key: kept.key, market, p: Math.round(percent) / 100 });
  return r.ok ? { ok: true, me: r.value.me as LeagueMe } : r;
}

export async function joinMoney(kept: Kept): Promise<{ ok: true; me: LeagueMe } | { ok: false; error: LeagueError }> {
  const r = await post({ step: 'join', key: kept.key });
  return r.ok ? { ok: true, me: r.value.me as LeagueMe } : r;
}

export async function leaveMoney(kept: Kept): Promise<{ ok: true; me: LeagueMe } | { ok: false; error: LeagueError }> {
  const r = await post({ step: 'leave', key: kept.key });
  return r.ok ? { ok: true, me: r.value.me as LeagueMe } : r;
}
