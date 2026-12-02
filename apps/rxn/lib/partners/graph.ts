/**
 * The graph of invitations — who brought whom — one source for the partner's share (`ledger.ts`) and for the
 * season's points (`apps/rxn-points`, which reads `referralsFile` as its input `inputs/referrals/<day>.json`).
 *
 * What the server keeps is a log: each partner's claim of a code, each signed join (`Join`). From it, and from what
 * Hyperliquid's builder files show of each wallet's trades, `resolve` decides the one partner of each trader:
 *
 * - **First link wins.** A trader's first join holds. A later join with another code takes its place only while the
 *   trader has not traded through RXN, and only once the first is `windowDays` old — the same thirty days a browser
 *   keeps the first link it came with. After the trader's first trade nothing changes.
 * - **Only the new.** A join made after the wallet's first trade through RXN brought nobody: `before`.
 * - **Never oneself.** The partner's own wallet (`self`); wallets that traded with each other through RXN, either way
 *   (the counterparty is in the builder file), or that moved money between each other on Hyperliquid (a send, a
 *   transfer — the trader's public ledger), both `linked`; and a ring of invitations, A by B and B by A or longer
 *   (`ring`): a circle of wallets that invite each other is one person paying himself back. A trader whose ledger could
 *   not be read is `unchecked` — not credited until it is.
 * - **A code before its join.** A join is kept only for a code claimed by then; a join to an unknown code is no join.
 *
 * Pure: the same log and fills give the same graph on any machine. Relative imports only: `node --test` imports this module directly.
 */

import { isCode, isSource, type Source } from './code.ts';
import { PARTNER, REVOKED_CODES } from './rules.ts';

const DAY_MS = 86_400_000;
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A partner's code, claimed by the wallet that signed for it. One code a wallet, one wallet a code. */
export type Partner = Readonly<{ code: string; address: string; at: number }>;

/**
 * A trader's signed word that they came by a partner's link. It also says where the link was (`source`, a place:
 * the browser's word, not signed) and `told` — the words the trader signed said that the partner sees their address
 * shortened and their volume; a join without it shows the partner no address at all.
 */
export type Join = Readonly<{ referee: string; code: string; at: number; source?: Source; told?: true }>;

/** A trader and their partner — what both the share and the points read. `source` and `told` — of the join that holds. */
export type Binding = Readonly<{ referee: string; referrer: string; code: string; at: number; source?: Source; told?: true }>;

export type VoidReason = 'self' | 'before' | 'linked' | 'ring' | 'unchecked';
export const VOID_REASONS: readonly VoidReason[] = ['self', 'before', 'linked', 'ring', 'unchecked'];

export type Voided = Binding & Readonly<{ why: VoidReason }>;

export type Graph = Readonly<{ bindings: readonly Binding[]; voided: readonly Voided[] }>;

export type GraphInputs = Readonly<{
  partners: readonly Partner[];
  joins: readonly Join[];
  /** A wallet's first fill through RXN, ms; null when none is seen. */
  firstTradeAt: (wallet: string) => number | null;
  /** Whether two wallets are one person's as far as the public record shows: they traded with each other, or moved money between them. */
  linked: (a: string, b: string) => boolean;
  /** A trader whose links could not be read: held back, not credited. */
  unchecked?: (referee: string) => boolean;
  /** Codes the operator took back (`REVOKED_CODES`). */
  revoked?: readonly string[];
  windowDays?: number;
}>;

const lower = (s: string) => s.toLowerCase();

/** The partners whose claims hold: the first claim of each code and of each wallet; a code the operator took back holds none. */
export function partnersOf(claims: readonly Partner[], revoked: readonly string[] = REVOKED_CODES): ReadonlyMap<string, Partner> {
  const byCode = new Map<string, Partner>();
  const wallets = new Set<string>();
  for (const c of [...claims].map((p) => ({ ...p, code: lower(p.code), address: lower(p.address) })).sort((a, b) => a.at - b.at || (a.code < b.code ? -1 : 1))) {
    if (!isCode(c.code) || !ADDRESS.test(c.address) || byCode.has(c.code) || wallets.has(c.address)) continue;
    // Taken back: the claim keeps its wallet (one code a wallet), but the code brings nobody.
    if (revoked.includes(c.code)) {
      wallets.add(c.address);
      continue;
    }
    byCode.set(c.code, c);
    wallets.add(c.address);
  }
  return byCode;
}

/** The one partner of each trader, and the joins that brought nobody with why. */
export function resolve(input: GraphInputs): Graph {
  const windowMs = (input.windowDays ?? PARTNER.windowDays) * DAY_MS;
  const partners = partnersOf(input.partners, input.revoked);
  const byReferee = new Map<string, Join[]>();
  for (const j of input.joins) {
    const referee = lower(j.referee);
    const code = lower(j.code);
    const partner = partners.get(code);
    if (!ADDRESS.test(referee) || !partner || !Number.isFinite(j.at) || j.at < partner.at) continue;
    byReferee.set(referee, [...(byReferee.get(referee) ?? []), { referee, code, at: j.at, ...(isSource(j.source) ? { source: j.source } : {}), ...(j.told === true ? { told: true as const } : {}) }]);
  }

  const chosen: Binding[] = [];
  for (const referee of [...byReferee.keys()].sort()) {
    const joins = byReferee.get(referee)!.sort((a, b) => a.at - b.at || (a.code < b.code ? -1 : 1));
    const first = input.firstTradeAt(referee);
    let held = joins[0];
    for (const j of joins.slice(1)) {
      if (j.code === held.code) continue;
      const frozen = first !== null && first <= j.at;
      if (!frozen && j.at - held.at >= windowMs) held = j;
    }
    chosen.push({ referee, referrer: partners.get(held.code)!.address, code: held.code, at: held.at, ...(held.source ? { source: held.source } : {}), ...(held.told ? { told: true as const } : {}) });
  }

  const voided: Voided[] = [];
  const live: Binding[] = [];
  for (const b of chosen) {
    const first = input.firstTradeAt(b.referee);
    const why: VoidReason | null =
      b.referee === b.referrer ? 'self' : first !== null && first < b.at ? 'before' : input.linked(b.referee, b.referrer) ? 'linked' : input.unchecked?.(b.referee) ? 'unchecked' : null;
    if (why) voided.push({ ...b, why });
    else live.push(b);
  }

  // Rings: each trader has one partner, so the graph is a set of paths — any that comes back on itself is a ring.
  const next = new Map(live.map((b) => [b.referee, b.referrer]));
  const inRing = new Set<string>();
  for (const start of next.keys()) {
    const path: string[] = [];
    const onPath = new Set<string>();
    let at: string | undefined = start;
    while (at !== undefined && !onPath.has(at) && !inRing.has(at)) {
      path.push(at);
      onPath.add(at);
      at = next.get(at);
    }
    if (at !== undefined && onPath.has(at)) for (const w of path.slice(path.indexOf(at))) inRing.add(w);
  }
  const bindings: Binding[] = [];
  for (const b of live) {
    if (inRing.has(b.referee)) voided.push({ ...b, why: 'ring' });
    else bindings.push(b);
  }
  return { bindings, voided: voided.sort((a, b) => (a.referee < b.referee ? -1 : 1)) };
}

/** The pairs of wallets that traded with each other, from fills with a counterparty: `linked` for `resolve`. */
export function linksOf(fills: Iterable<Readonly<{ user: string; counterparty: string | null }>>): (a: string, b: string) => boolean {
  const pairs = new Set<string>();
  for (const f of fills) {
    if (!f.counterparty) continue;
    const a = lower(f.user);
    const b = lower(f.counterparty);
    if (a !== b) pairs.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }
  return (a, b) => {
    const x = lower(a);
    const y = lower(b);
    return pairs.has(x < y ? `${x}|${y}` : `${y}|${x}`);
  };
}

/** The graph as the points read it: `{"referrals":[{referee, referrer, at, code}]}`, the live bindings only. */
export function referralsFile(graph: Graph): string {
  return `${JSON.stringify({ referrals: graph.bindings.map((b) => ({ referee: b.referee, referrer: b.referrer, at: b.at, code: b.code })) })}\n`;
}
