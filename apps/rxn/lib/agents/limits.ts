/**
 * The limits of an agent's mandate in a link to rxn.gg/agents/connect: what «Create agent» on rxn.gg/agents
 * sets — the most it may lose, the highest leverage, its markets and its days — carried in the address, so the signing
 * page starts from exactly them and the person signs exactly them. The agent's own link adds them after its key's
 * address (`?agent=0x…&loss=50&leverage=3&markets=BTC,ETH&days=7`); the form's own link carries them without one, and
 * the person pastes the address there.
 *
 * A link is anyone's to send, so the page reads from it only choices the page itself offers (`engine/agent-mandate.ts`
 * `AGENT_CHOICES`, `AGENT_MANDATE`): anything else is dropped, said so, and the page's own start stands in its place.
 * Nothing is signed from a link — the person sees each limit on the page and signs it there.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { AGENT_CHOICES, AGENT_MANDATE, agentNotionalCap } from '../../engine/agent-mandate.ts';

export type MandateLimits = Readonly<{ lossUsd: number; leverage: number; markets: readonly string[]; days: number }>;

/** A limit by its own name. */
export type LimitKey = keyof MandateLimits;

/** The link's own names for each limit. */
export const LIMIT_KEYS = { lossUsd: 'loss', leverage: 'leverage', markets: 'markets', days: 'days' } as const;

const cents = (usd: number) => Number.isFinite(usd) && Math.abs(usd * 100 - Math.round(usd * 100)) < 1e-6;

/** A loss the mandate can hold: dollars with at most cents, from its least to its most. */
export const lossAllowed = (usd: number): boolean => cents(usd) && usd >= AGENT_MANDATE.minLossUsd && usd <= AGENT_MANDATE.maxLossUsd;

/** Markets as the page offers them: from 1 to the most a mandate names, each on its list, in the list's order. */
export function marketsAllowed(markets: readonly string[]): readonly string[] | null {
  const asked = new Set(markets);
  const kept = AGENT_CHOICES.markets.filter((m) => asked.has(m));
  return kept.length && kept.length === asked.size && kept.length <= AGENT_MANDATE.maxMarkets ? kept : null;
}

/** The query that carries the limits: `loss=50&leverage=3&markets=BTC,ETH&days=7`. */
export function limitsQueryOf(l: MandateLimits): string {
  const q = new URLSearchParams();
  q.set(LIMIT_KEYS.lossUsd, String(l.lossUsd));
  q.set(LIMIT_KEYS.leverage, String(l.leverage));
  q.set(LIMIT_KEYS.markets, [...new Set(l.markets)].join(','));
  q.set(LIMIT_KEYS.days, String(l.days));
  /* The comma stays a comma: the agent writes the same query by hand. */
  return q.toString().replace(/%2C/g, ',');
}

export type LinkLimits = Readonly<{
  /** Each limit the link carried and the page offers; a missing or refused one is absent. */
  limits: Partial<MandateLimits>;
  /** Each limit the link carried that the page does not offer, in the page's order: dropped, and the page says which. */
  refused: readonly LimitKey[];
}>;

/** The limits a link carries — only the page's own choices. */
export function limitsOfQuery(search: string | URLSearchParams): LinkLimits {
  const q = typeof search === 'string' ? new URLSearchParams(search) : search;
  const out: { -readonly [K in keyof MandateLimits]?: MandateLimits[K] } = {};
  const refused: LimitKey[] = [];
  const raw = (key: string) => {
    const value = q.get(key);
    return value === null ? null : value.trim();
  };
  const loss = raw(LIMIT_KEYS.lossUsd);
  if (loss !== null) {
    const usd = /^\d{1,9}(\.\d{1,2})?$/.test(loss) ? Number(loss) : Number.NaN;
    if (lossAllowed(usd)) out.lossUsd = usd;
    else refused.push('lossUsd');
  }
  const leverage = raw(LIMIT_KEYS.leverage);
  if (leverage !== null) {
    const n = /^\d{1,2}$/.test(leverage) ? Number(leverage) : Number.NaN;
    if ((AGENT_CHOICES.leverage as readonly number[]).includes(n)) out.leverage = n;
    else refused.push('leverage');
  }
  const markets = raw(LIMIT_KEYS.markets);
  if (markets !== null) {
    const kept = marketsAllowed(markets.split(',').map((m) => m.trim()).filter(Boolean));
    if (kept) out.markets = kept;
    else refused.push('markets');
  }
  const days = raw(LIMIT_KEYS.days);
  if (days !== null) {
    const n = /^\d{1,2}$/.test(days) ? Number(days) : Number.NaN;
    if ((AGENT_CHOICES.days as readonly number[]).includes(n)) out.days = n;
    else refused.push('days');
  }
  return { limits: out, refused };
}

/** Whether the link set any limit at all, taken or dropped: then the signing page says its limits came from the link. */
export const fromLinkOf = (link: LinkLimits): boolean => Object.keys(link.limits).length > 0 || link.refused.length > 0;

/**
 * A sum a person typed, in dollars with at most cents — or null. A phone's decimal key is a comma in many of the site's
 * languages, so one comma with one or two digits after it, and no dot, is the decimal point («50,5» is $50.50); commas
 * in groups of three are thousands («1,000», «1,000.50»); spaces and «$» are dropped. Anything else is no sum: a sum
 * misread is a limit ten or a hundred times off.
 */
export function typedUsdOf(text: string): number | null {
  const clean = text.replace(/[\s$]/g, '');
  const plain = /^\d+,\d{1,2}$/.test(clean) ? clean.replace(',', '.') : /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean) ? clean.replace(/,/g, '') : clean;
  return /^\d{1,9}(\.\d{1,2})?$/.test(plain) ? Number(plain) : null;
}

/** The most an agent may hold under these limits, in dollars of notional — what a signed mandate keeps it to. */
export const positionCapOf = (lossUsd: number): number => agentNotionalCap({ maxLossUsd: lossUsd });

/** How many times the loss the mandate lets it hold. */
export const POSITION_PER_LOSS: number = AGENT_MANDATE.notionalPerLoss;
