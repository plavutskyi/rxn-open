/**
 * A run from the person's own wallet through AGG: a buy from the event's ticket, a sale of a position from
 * «Mine». The run and its signatures leave from this browser, not from the server — AGG checks the person's
 * country by who sends them; the server checks the quote and hands a pass for each call (`lib/predictions/agg-pass.ts`).
 * Every request AGG parks is held to the trade before the wallet is asked (`lib/predictions/agg-fill.ts`); a step held
 * back is written down in public words, and a fee's share signed to an address no one pinned is noted, both by the
 * server.
 *
 * Trading code: reached only through the trading door — the event's ticket, and «Mine»'s sale door.
 */

import { readSignatures } from '@/lib/predictions/agg-custody';
import type { GuardLimits } from '@/lib/predictions/agg-guard';
import { runFill, type FillEnd, type FillIo, type FillState } from '@/lib/predictions/agg-fill';
import type { Held } from '@/lib/predictions/agg-held';
import { FILL_PATH, isExpired, isRegionRefusal, passCall, readPass, signaturesPath, type FillPass, type PassAnswer, type PassStep } from '@/lib/predictions/agg-pass';
import { answer, declined, toChain, type Agent, type Eip1193 } from './agg-signer';

/** Whether the wallet's error is the person saying no. */
export { declined };

const API = '/api/predictions/agg';
/** Polymarket's chain. */
export const POLYGON = 137;

export const hexOf = (text: string): string => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

export async function post(path: string, body: unknown): Promise<Readonly<{ ok: boolean; status: number; body: Record<string, unknown> }>> {
  const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: res.ok, status: res.status, body: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}

export const errorOf = (body: Record<string, unknown>, fallback: string): Readonly<{ code: string; message: string; siteKey?: string }> => {
  const e = body.error as { code?: unknown; message?: unknown; siteKey?: unknown } | undefined;
  return { code: typeof e?.code === 'string' ? e.code : 'UNAVAILABLE', message: typeof e?.message === 'string' ? e.message : fallback, ...(typeof e?.siteKey === 'string' ? { siteKey: e.siteKey } : {}) };
};

/**
 * One call to AGG from this browser, with a pass the server hands after its own checks. A pass the server refuses is
 * said in the server's words and nothing leaves; no answer from the server leaves nothing either. A token AGG no longer
 * takes is renewed once. What AGG answers — or that it did not — is the caller's to read.
 */
export async function viaPass(step: PassStep, quoteId: string, wallet: string, call: (pass: FillPass) => Readonly<{ path: string; body: unknown }> | null): Promise<PassAnswer> {
  for (const renew of [false, true]) {
    const r = await post('self/pass', { quoteId, wallet, step, ...(renew ? { renew: true } : {}) }).catch(() => null);
    if (!r) return { kind: 'lost' };
    if (!r.ok) return { kind: 'refused', status: r.status, code: errorOf(r.body, '').code, message: errorOf(r.body, '').message || null };
    const pass = readPass(r.body);
    const what = pass ? call(pass) : null;
    if (!pass || !what) return { kind: 'refused', status: 0, code: null, message: null };
    const answered = await passCall(pass, what.path, what.body, (url, init) => fetch(url, init));
    if (!isExpired(answered)) return answered;
  }
  return { kind: 'refused', status: 401, code: null, message: null };
}

/** The wallet on Polymarket's chain before a run starts: AGG gives the order pair 90 seconds, and a switch in them would spend them. */
export const toPolygon = (provider: Eip1193): Promise<void> => toChain(provider, POLYGON);

/** What a run ended as, the step held back on the way (if any), and AGG's last word on the run — its orders and what they filled. */
export type OwnRun = Readonly<{ end: FillEnd; held: Held | null; last: FillState | null }>;

/**
 * One run of a quote priced against the person's own wallet, from Confirm to its end. `words` — the page's own words for
 * a country AGG closes and an order AGG did not take; `step` — the step in sight, for the page to say.
 */
export async function fillOwn(input: Readonly<{
  provider: Eip1193;
  address: string;
  quoteId: string;
  agent: Agent | null;
  limits: GuardLimits;
  words: Readonly<{ region: string; notTaken: string }>;
  alive: () => boolean;
  step: FillIo['step'];
}>): Promise<OwnRun> {
  const { provider, address, quoteId, words } = input;
  const me = address.toLowerCase();
  let held: Held | null = null;
  let last: FillState | null = null;
  const io: FillIo = {
    start: async () => {
      input.step('venue');
      const sent = await viaPass('fill', quoteId, address, (pass) => (pass.fill ? { path: FILL_PATH, body: pass.fill } : null));
      if (sent.kind === 'ok') return { ok: true, pending: (sent.body as { pendingSignatures?: unknown } | null)?.pendingSignatures };
      if (sent.kind === 'lost') return { ok: false, message: null };
      return { ok: false, message: isRegionRefusal(sent) ? words.region : (sent.message ?? words.notTaken) };
    },
    hand: async (signatures) => {
      const entries = readSignatures(signatures);
      if (!entries) return { kind: 'refused', message: null };
      const sent = await viaPass('signatures', quoteId, address, () => ({ path: signaturesPath(quoteId), body: { signatures: entries } }));
      return sent.kind === 'ok' ? { kind: 'ok' } : sent.kind === 'lost' ? { kind: 'lost' } : { kind: 'refused', message: isRegionRefusal(sent) ? words.region : (sent.message ?? '') };
    },
    status: async () => {
      const r = await fetch(`${API}/self/status/${encodeURIComponent(quoteId)}?wallet=${address}`, { cache: 'no-store' }).catch(() => null);
      const state = r?.ok ? (((await r.json()) as { execution?: FillState }).execution ?? null) : null;
      if (state) last = state;
      return state;
    },
    sign: (_req, plan) => answer(provider, me, input.agent, plan, hexOf),
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now(),
    alive: input.alive,
    held: (record) => {
      held = record;
    },
    /* A fee's other share, signed to an address not pinned: written down by the server, to be checked and pinned. */
    shared: (share) => void post('self/note', { quoteId, wallet: address, share }).catch(() => null),
    step: input.step,
  };
  const end = await runFill(io, { wallet: me, agent: input.agent?.address.toLowerCase() ?? null, limits: input.limits });
  /* A step held back is written down, in public words only, so the guard can be taught it or keep refusing it. */
  if (held) void post('self/held', { quoteId, wallet: address, held }).catch(() => null);
  return { end, held, last };
}
