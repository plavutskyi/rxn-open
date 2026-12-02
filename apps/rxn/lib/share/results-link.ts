/**
 * A results card's own link, rxn.gg/s/<id>, the same way a trade's card has one (`link.ts`): «Post on
 * X» puts the wide card on RXN's store with its facts (`results.ts` `ResultFacts`), X's post window gets the words and
 * this link, and X reads the page's `og:image` and shows the card large. What goes is what the card shows — the figures
 * as it cuts them, the days, dollars only with «Show $» — never an address, a size or a time finer than the day.
 *
 * - **A partner's link** carries their code into the page's way on (`via`), so the trader who comes by it is theirs.
 * - **Its `ref` mark** is `results` (`results-practice`): which card, never whose (`lib/ref.ts`).
 *
 * Pure; tested by `results.test.mjs`. Relative imports only: `node --test` imports this module directly.
 */

import { codeOf } from '../partners/code.ts';
import { bannedIn } from './card.ts';
import { captionOf, ENGLISH, figureWord, PERIODS, RESULTS_REF, SCOPES, sinceWord, sourceKind, spanWord, type HeroKind, type ResultFacts, type ResultsLang } from './results.ts';

const DAY = /^20\d\d-\d\d-\d\d$/;
const NAME = /^[^<>\u0000-\u001f]{1,48}$/;
/** An agent's id, as `lib/agents/view.ts` takes one. */
const AGENT_ID = /^[a-z0-9-]{3,20}$/;
const HEROES: readonly HeroKind[] = ['usd', 'account', 'balance', 'budget', 'volume'];
const BASES = ['account', 'balance', 'budget'] as const;
/** A figure no card says: past it, the facts are not a card's. */
const MOST_PCT = 1_000_000;
const MOST_USD = 1e13;

const finite = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;
const orNull = (v: unknown, most: number) => v === null || finite(v, most);
const whole = (v: unknown, most = 1e9) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;

/** The facts a browser sent, checked field by field; anything else, or anything more, is null. */
export function parseResultFacts(raw: unknown, now = Date.now()): ResultFacts | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const f = raw as Record<string, unknown>;
  const keys = ['v', 'kind', 'scope', 'practice', 'period', 'weeks', 'name', 'agent', 'from', 'through', 'since', 'hero', 'figure', 'funding', 'unit', 'count', 'win', 'feeRate', 'fills', 'baseKind', 'ret', 'fundingPct', 'drawdownPct', 'open', 'openPct', 'usd', 'via'];
  if (Object.keys(f).some((k) => !keys.includes(k)) || keys.some((k) => !(k in f))) return null;
  if (f.v !== 1 || f.kind !== 'results') return null;
  if (!SCOPES.includes(f.scope as never) || typeof f.practice !== 'boolean') return null;
  if (!(PERIODS.includes(f.period as never) || f.period === 'weeks')) return null;
  if (f.period === 'weeks' ? !whole(f.weeks, 520) || (f.weeks as number) < 1 : f.weeks !== null) return null;
  // An agent's card names its agent; no other card names anyone.
  const agent = f.scope === 'agent';
  if (agent ? typeof f.name !== 'string' || !NAME.test(f.name) || typeof f.agent !== 'string' || !AGENT_ID.test(f.agent) : f.name !== null || f.agent !== null) return null;
  if (agent && f.practice) return null;
  for (const d of [f.from, f.through]) {
    if (typeof d !== 'string' || !DAY.test(d)) return null;
    const ms = Date.parse(`${d}T00:00:00Z`);
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== d || ms > now + 86_400_000 || ms < Date.parse('2023-01-01T00:00:00Z')) return null;
  }
  if ((f.from as string) > (f.through as string)) return null;
  // A cut span says from when: that day is the span's own first.
  if (f.since !== null && f.since !== f.from) return null;
  if (!(f.open === null || (whole(f.open, 10_000) && (f.open as number) > 0)) || !orNull(f.openPct, MOST_PCT) || (f.open === null && f.openPct !== null)) return null;
  if (!HEROES.includes(f.hero as never) || !finite(f.figure, f.hero === 'usd' ? MOST_USD : MOST_PCT)) return null;
  if (f.funding !== 'yes' && f.funding !== 'part' && f.funding !== 'no') return null;
  if (f.unit !== 'trades' && f.unit !== 'closes') return null;
  if (!(f.count === null || whole(f.count)) || !(f.win === null || whole(f.win, 100)) || !whole(f.fills) || (f.fills as number) < 1) return null;
  if (!orNull(f.feeRate, 100) || !orNull(f.ret, MOST_PCT) || !orNull(f.fundingPct, MOST_PCT) || !orNull(f.drawdownPct, MOST_PCT)) return null;
  if (!(f.baseKind === null || BASES.includes(f.baseKind as never))) return null;
  // A percent of a base only with its base named; a base's percent is the large figure when no dollars are shown.
  if (f.baseKind === null && (f.ret !== null || f.fundingPct !== null || f.drawdownPct !== null || f.openPct !== null)) return null;
  // An agent's name RXN may not say is no card's (`card.ts` `BANNED`).
  if (agent && bannedIn(f.name as string, true)) return null;
  let usd: ResultFacts['usd'] = null;
  if (f.usd !== null) {
    const u = f.usd as Record<string, unknown> | undefined;
    if (!u || typeof u !== 'object' || Array.isArray(u) || Object.keys(u).some((k) => !['volume', 'fees', 'funding', 'drawdown', 'open'].includes(k))) return null;
    if (!orNull(u.volume, MOST_USD) || !finite(u.fees, MOST_USD) || !orNull(u.funding, MOST_USD) || !finite(u.drawdown, MOST_USD) || !orNull(u.open, MOST_USD) || (u.volume !== null && (u.volume as number) < 0) || (u.drawdown as number) > 0) return null;
    // Open positions' dollars only with open positions; their PnL may be unknown (a mark not read) — then none.
    if (u.open !== null && f.open === null) return null;
    usd = { volume: u.volume as number | null, fees: u.fees as number, funding: u.funding as number | null, drawdown: u.drawdown as number, open: u.open as number | null };
  }
  // Dollars on the face only with «Show $»; a dollar figure never without them.
  if ((f.hero === 'usd') !== (usd !== null)) return null;
  if (f.via !== null && (typeof f.via !== 'string' || codeOf(f.via) !== f.via)) return null;
  return {
    v: 1,
    kind: 'results',
    scope: f.scope as ResultFacts['scope'],
    practice: f.practice,
    period: f.period as ResultFacts['period'],
    weeks: f.weeks as number | null,
    name: f.name as string | null,
    agent: f.agent as string | null,
    from: f.from as string,
    through: f.through as string,
    since: f.since as string | null,
    hero: f.hero as HeroKind,
    figure: f.figure as number,
    funding: f.funding,
    unit: f.unit,
    count: f.count as number | null,
    win: f.win as number | null,
    feeRate: f.feeRate as number | null,
    fills: f.fills as number,
    baseKind: f.baseKind as ResultFacts['baseKind'],
    ret: f.ret as number | null,
    fundingPct: f.fundingPct as number | null,
    drawdownPct: f.drawdownPct as number | null,
    open: f.open as number | null,
    openPct: f.openPct as number | null,
    usd,
    via: f.via as string | null,
  };
}

/** Whether a store's facts are a results card's (the store holds trades' cards and posts too). */
export const isResultFacts = (raw: unknown): boolean => !!raw && typeof raw === 'object' && (raw as { kind?: unknown }).kind === 'results';

/* -------------------------------------------------------------- words -- */

const msOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
const who = (f: ResultFacts, { t }: Pick<ResultsLang, 't'>) => t('link.who', { scope: f.scope, name: f.name ?? '' });
const periodShort = (f: ResultFacts, lang: Pick<ResultsLang, 't'> & Partial<Pick<ResultsLang, 'locale'>>) =>
  f.since ? lang.t('link.since', { day: sinceWord(f.since, { locale: lang.locale ?? 'en' }) }) : lang.t('link.periodShort', { period: f.period, weeks: f.weeks ?? 0 });

/** The page's title — X writes it over the card's lower left: «Account · 7 days +4.21% · RXN». At most 70 characters. */
export function resultsTitleOf(f: ResultFacts, lang: Pick<ResultsLang, 't'> = ENGLISH): string {
  return lang.t('link.title', { practice: f.practice ? 'yes' : 'no', who: who(f, lang), period: periodShort(f, lang), figure: figureWord(f, '-') }).slice(0, 70);
}

/** The page's description: what the figure is of, where it came from, the days. */
export function resultsDescriptionOf(f: ResultFacts, lang: ResultsLang = ENGLISH): string {
  const { t } = lang;
  const caption = captionOf(f, lang);
  const at = caption.lastIndexOf(' · ');
  return t('link.description', { caption: at < 0 ? caption : `${caption.slice(0, at)}, ${caption.slice(at + 3)}`, where: t('link.where', { kind: sourceKind(f) }), days: spanWord(msOf(f.from), msOf(f.through), lang), tagline: t('card.tagline') }) + (f.scope === 'agent' ? ` ${t('post.past')}` : '');
}

/** The card's words for a reader who cannot see it. */
export function resultsAltOf(f: ResultFacts, lang: Pick<ResultsLang, 't'> = ENGLISH): string {
  return lang.t('link.alt', { practice: f.practice ? 'yes' : 'no', who: who(f, lang), period: periodShort(f, lang), figure: figureWord(f, '-'), caption: captionOf(f, lang) });
}

/**
 * The page's way on: the terminal with the card's `ref` mark — or the agent's own page, on an agent's card — and, from a
 * partner's card, their code (`via`, kept by the page as a partner's link leaves it).
 */
export function resultsHrefOf(f: ResultFacts): string {
  const q = new URLSearchParams({ ref: f.practice ? RESULTS_REF.practice : RESULTS_REF.live });
  if (f.via) q.set('via', f.via);
  return f.scope === 'agent' && f.agent ? `/agents/${f.agent}?${q}` : `/trade?${q}`;
}
