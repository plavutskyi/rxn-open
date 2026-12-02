/**
 * An event's picture (the operator's Predictions 2 spec) — never an empty circle, never someone's trademark:
 *
 * - **a coin** — a crypto outcome's coin: its icon from the open CC0 set (`logos.ts`, public/predictions/coins/);
 * - **a ticker** — a stock's outcome, or a coin the set has no icon for: its ticker drawn by RXN («NVDA», «HYPE»). A
 *   company's logo is its trademark, so none is shown;
 * - **a picture** — anything else: gold's bars, oil's barrel, an index's steps, the rate's dial, the sport's ball (made
 *   for RXN, public/predictions/art/; none of them a brand, a seal, a crest or a person) — a contest's with its two
 *   sides' monograms over it, each in its team's own colours (`teams.ts`).
 *
 * An outcome of a question has its own: a team's monogram where the event is a contest of teams, else none — the row's
 * colour says which line of the chart is its.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PredictionEvent, PredictionMarket } from './hip4.ts';
import { COINS } from './logos.ts';
import { underlyingName } from './names.ts';
import { monogramOf, type Monogram } from './teams.ts';

export type Scene =
  | 'macro'
  | 'ipo'
  | 'soccer'
  | 'american-football'
  | 'basketball'
  | 'baseball'
  | 'esports'
  | 'sports'
  | 'politics'
  | 'culture'
  | 'technology'
  | 'markets'
  | 'crypto'
  | 'gold'
  | 'silver'
  | 'oil'
  | 'index'
  | 'other';

export type Art =
  | Readonly<{ kind: 'coin'; src: string; name: string }>
  | Readonly<{ kind: 'ticker'; text: string; name: string }>
  | Readonly<{ kind: 'scene'; src: string; scene: Scene; pair: readonly [Monogram, Monogram] | null }>;

/** The file of a coin's icon: `BTC` → `/predictions/coins/btc.webp`. */
export const coinSrc = (coin: string): string => `/predictions/coins/${coin.toLowerCase()}.webp`;
export const sceneSrc = (scene: Scene): string => `/predictions/art/${scene}.webp`;

/** The HIP-3 markets that are a commodity or an index, not a company: their picture, not a ticker. */
const THINGS: Readonly<Record<string, Scene>> = {
  GOLD: 'gold',
  SILVER: 'silver',
  CL: 'oil',
  BRENTOIL: 'oil',
  OIL: 'oil',
  USOIL: 'oil',
  SP500: 'index',
  XYZ100: 'index',
  US500: 'index',
  USA500: 'index',
  USTECH: 'index',
  SMALL2000: 'index',
};

/** A market's symbol without its dex: `xyz:NVDA` → `NVDA`. */
const symbolOf = (coin: string): string => coin.slice(coin.indexOf(':') + 1).toUpperCase();

/** The sport a contest is, as RXN pictures it: the venue writes «Soccer», «football/soccer», «football» for the NFL's. */
export function sportScene(sport: string | null, competition: string | null): Scene {
  const s = (sport ?? '').toLowerCase();
  const c = (competition ?? '').toLowerCase();
  if (s.includes('soccer') || /uefa|premier league|liga|copa|serie a|bundesliga/.test(c)) return 'soccer';
  if (s.includes('football') || /nfl/.test(c)) return 'american-football';
  if (s.includes('basketball') || /nba/.test(c)) return 'basketball';
  if (s.includes('baseball') || /mlb/.test(c)) return 'baseball';
  if (s.includes('esport') || /lol|league of legends|dota|cs2|valorant/.test(c)) return 'esports';
  return 'sports';
}

/** The picture an event without a coin or a ticker shows. */
export function sceneOf(event: Pick<PredictionEvent, 'cls' | 'subject'>): Scene {
  const t = event.subject.template ?? '';
  const thing = event.subject.underlying ? THINGS[symbolOf(event.subject.underlying)] : undefined;
  if (thing) return thing;
  if (event.cls === 'sports' || event.subject.sport) return sportScene(event.subject.sport, event.subject.competition);
  if (t.startsWith('policyRate')) return 'macro';
  if (t.startsWith('companyIpo') || event.subject.company) return 'ipo';
  if (event.cls === 'economics' || event.cls === 'macro') return 'macro';
  if (event.cls === 'politics' || event.cls === 'culture' || event.cls === 'technology' || event.cls === 'markets' || event.cls === 'crypto') return event.cls;
  return 'other';
}

/** An event's picture: its coin's icon, its stock's ticker, else its picture — a contest's with its two sides on it. */
export function artOf(event: Pick<PredictionEvent, 'cls' | 'subject'>): Art {
  const { underlying, teams, short } = event.subject;
  if (underlying) {
    const symbol = symbolOf(underlying);
    const dex = underlying.includes(':');
    if (!dex && COINS.has(underlying)) return { kind: 'coin', src: coinSrc(underlying), name: underlying };
    if (!THINGS[symbol]) return { kind: 'ticker', text: symbol.slice(0, 5), name: underlyingName(underlying) };
  }
  const scene = sceneOf(event);
  return { kind: 'scene', src: sceneSrc(scene), scene, pair: teams ? [monogramOf(teams[0], short[0]), monogramOf(teams[1], short[1])] : null };
}

/**
 * An outcome's own picture within a question: a team's monogram where the event is a contest of teams (a tournament's
 * winner, a match's sides — never «Draw» or «Other»), else null.
 */
export function outcomeArt(event: Pick<PredictionEvent, 'cls' | 'subject'>, market: Pick<PredictionMarket, 'label' | 'fallback'>): Monogram | null {
  if (market.fallback || !(event.cls === 'sports' || event.subject.sport)) return null;
  if (/^(draw|tie|other|none|no winner)$/i.test(market.label.trim())) return null;
  const { teams, short } = event.subject;
  const at = teams ? teams.indexOf(market.label) : -1;
  return monogramOf(market.label, at >= 0 ? short[at]! : null);
}
