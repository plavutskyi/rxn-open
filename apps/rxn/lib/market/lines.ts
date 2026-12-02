import type { MarketClass } from './classes.ts';
import { nameOf, titleOf } from './names.ts';

/**
 * One market on several venues as one line — the rule, in one place, for the terminal's screener and venue
 * switch, rxn.gg/markets and the reads for agents. Two markets of one class are one line when RXN names them the same
 * (`names.ts` `titleOf`), or when their venues' own words name one company: a venue's keyword that is the name RXN or a
 * venue gives a market (`anthropic` on trade.xyz's `ANT` and on EntropyIO's `ANTH`) — so the next IPO, listed under a
 * ticker RXN has no name for yet, stands in one line with the pre-IPO contract that came before it. A line never holds
 * two prices in two units: where the prices of a line's markets differ more than twice over, each unit is a line of its
 * own — save a pre-IPO contract among a listed company's venues (`preipo`), whose own unit is known and said beside it.
 * And no two lines read the same name (`twinsOf`): the line of a name's busiest unit keeps it, a twin says what is its
 * own beside it — its venue, its ticker, its coin. Pure: tested by `lines.test.mjs`. Relative imports only.
 */

/** What a market brings to the rule: its class, the venue's words for it, its price and the day's volume. */
export type LineItem = Readonly<{
  coin: string;
  cls: MarketClass | null;
  /** The venue files it as a pre-IPO contract, whatever line it stands in (`classes.ts` `preIpoOf`). */
  preipo?: boolean;
  /** The venue's own name for it (`displayName`), where its deployer gave one. */
  displayName?: string | null;
  /** The venue's words for it (`keywords`). */
  keywords?: readonly string[];
  /** The price now; none where it is not read. */
  price: number | null;
  /** The day's volume, in dollars: the busiest market of a unit holds the line's key. */
  volume: number;
}>;

/** How far apart two prices of one thing may stand and still count one unit: twice over. */
export const SAME_UNIT = 2;

/** A word as names are compared: small Latin letters and digits only — `Anthropic, PBC` is `anthropicpbc`, `OPENAI` is `openai`. */
export const plainWord = (word: string): string =>
  word
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '');

/** A word long enough to name a company: three signs at least (`ANT`, `IBM`). */
const named = (word: string): boolean => word.length >= 3;

/** The classes whose markets are companies: a word names one only there. */
const COMPANY_CLASSES: ReadonlySet<MarketClass> = new Set(['stocks', 'preipo']);

const dexOf = (coin: string): string => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');
const symbolOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** The names a market goes by: RXN's (`names.ts`) and its venue's own (`displayName`), plain. */
const namesOf = (m: Pick<LineItem, 'coin' | 'displayName'>): string[] => [nameOf(m.coin), m.displayName].filter((w): w is string => !!w).map(plainWord).filter(named);

/**
 * The words that name each market's company, by coin: its names, and — for a market RXN has no name for (the next IPO,
 * under a ticker RXN does not know yet) — each keyword its venue gives it that is a name of some market here (`openai`:
 * RXN's and EntropyIO's name for `OAI`), never a plain word of a trade or a sector (`ai`, `chips`, `claude`). A market RXN
 * names is known by its name alone: a venue's word for a company it deals with (Microsoft's `openai`) makes it no other.
 * Only HIP-3 markets of companies (stocks, pre-IPO). A word a venue gives two of its own markets of different symbols
 * names neither: it is no company's.
 */
export function companyWords(items: readonly Pick<LineItem, 'coin' | 'cls' | 'displayName' | 'keywords'>[]): ReadonlyMap<string, ReadonlySet<string>> {
  const firms = items.filter((m) => dexOf(m.coin) && m.cls !== null && COMPANY_CLASSES.has(m.cls));
  const names = new Set(firms.flatMap(namesOf));
  const words = new Map<string, Set<string>>();
  for (const m of firms) {
    const own = new Set(namesOf(m));
    for (const k of nameOf(m.coin) ? [] : (m.keywords ?? [])) {
      const w = plainWord(k);
      if (named(w) && names.has(w)) own.add(w);
    }
    if (own.size) words.set(m.coin, own);
  }
  // A word one venue gives two of its markets of different symbols is no one company's name.
  const holders = new Map<string, string>();
  const shared = new Set<string>();
  for (const [coin, own] of words) {
    for (const w of own) {
      const at = `${dexOf(coin)} ${w}`;
      const before = holders.get(at);
      if (before === undefined) holders.set(at, symbolOf(coin).toUpperCase());
      else if (before !== symbolOf(coin).toUpperCase()) shared.add(w);
    }
  }
  if (shared.size) for (const own of words.values()) for (const w of shared) own.delete(w);
  return words;
}

/** A pre-IPO contract in a line that is no pre-IPO one: its unit is the venue's own, known and said — so its price is never weighed. */
const ownUnit = (m: Pick<LineItem, 'cls' | 'preipo'>): boolean => m.preipo === true && m.cls !== 'preipo';

/** Whether two prices count one unit: within twice over of each other. */
const oneUnit = (a: number, b: number): boolean => Math.max(a, b) / Math.min(a, b) <= SAME_UNIT;

/**
 * Each market's line key, by coin: the same key — the same line (`groupRows`, `linesOf`). A market of Hyperliquid's own
 * perps has none (null): it stands alone. The rule:
 * 1. the key RXN's names give (`titleOf`: `stocks:Anthropic`; `stocks:#PURRDAT` for a HIP-3 symbol it has no name for);
 * 2. the keys of one class whose markets share a word that names their company (`companyWords`) are one — the named key
 *    stands for them all;
 * 3. within a key, the markets whose prices stand more than twice apart are lines apart, each unit its own (the busiest
 *    keeps the key, another unit's line is keyed by its busiest market); a pre-IPO contract among a listed company's
 *    venues stays in the line, and a market with no price read is no evidence of another unit.
 */
export function lineKeysOf(items: readonly LineItem[]): Map<string, string | null> {
  const base = new Map(items.map((m) => [m.coin, titleOf(m.coin, m.cls).group] as const));
  // 2. One key for the keys of one class whose markets share a company's word.
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let at = k;
    while (parent.has(at) && parent.get(at) !== at) at = parent.get(at)!;
    return at;
  };
  // The named key wins: `stocks:OpenAI` over `stocks:#OPAI`; between two alike, the first in order.
  const better = (a: string, b: string): boolean => a.includes(':#') !== b.includes(':#') ? !a.includes(':#') : a < b;
  const join = (a: string, b: string) => {
    const [x, y] = [find(a), find(b)];
    if (x === y) return;
    if (better(x, y)) parent.set(y, x);
    else parent.set(x, y);
  };
  const byCoin = new Map(items.map((m) => [m.coin, m] as const));
  const byWord = new Map<string, string>();
  for (const [coin, words] of companyWords(items)) {
    const key = base.get(coin);
    const m = byCoin.get(coin);
    if (!key || !m) continue;
    for (const w of words) {
      const at = `${m.cls} ${w}`;
      const was = byWord.get(at);
      if (was === undefined) byWord.set(at, key);
      else join(was, key);
    }
  }
  const keyed = new Map<string, LineItem[]>();
  const out = new Map<string, string | null>();
  for (const m of items) {
    const key = base.get(m.coin) ?? null;
    if (key === null) {
      out.set(m.coin, null);
      continue;
    }
    const line = find(key);
    out.set(m.coin, line);
    keyed.set(line, [...(keyed.get(line) ?? []), m]);
  }
  // 3. One unit a line: the busiest market of each unit holds its line.
  for (const [key, members] of keyed) {
    const weighed = members.filter((m) => !ownUnit(m) && m.price !== null && m.price > 0).sort((a, b) => b.volume - a.volume || (a.coin < b.coin ? -1 : 1));
    const units: LineItem[] = [];
    for (const m of weighed) {
      const unit = units.find((u) => oneUnit(u.price!, m.price!));
      if (!unit) units.push(m);
      if (unit && unit !== units[0]) out.set(m.coin, `${key}~${unit.coin}`);
      if (!unit && units.length > 1) out.set(m.coin, `${key}~${m.coin}`);
    }
  }
  return out;
}

/** A line as a list draws it, for its name to be told apart: its key, the name it reads by, and the market it shows. */
export type TwinLine = Readonly<{
  key: string;
  /** The name the line reads by: RXN's (`S&P 500`), or the ticker where RXN has none. */
  name: string;
  /** The venue of the market it shows, as a person reads it (`XYZ`, `Markets by Kinetiq`). */
  venue: string;
  /** The ticker of the market it shows (`US500`). */
  ticker: string;
  /** The market it shows. */
  coin: string;
  /** That market's day's volume, in dollars. */
  volume: number;
}>;

/**
 * What a line says beside its name, by line key, where another line reads the same name — one thing in two units
 * (`lineKeysOf` step 3: the S&P 500 at 7,000 on XYZ and Felix, at 760 on Markets by Kinetiq), or one name in two classes:
 * the line that holds the name's own key (its busiest unit) keeps the name alone, each other says what is its own — the
 * venue it shows (`S&P 500 · Markets by Kinetiq`); its ticker where another line of the name shows that venue too; both
 * where neither is its own; its coin as the last word. No two lines a person reads the same; nothing said that is not
 * the line's own. A line alone in its name says nothing more (absent).
 */
export function twinsOf(lines: readonly TwinLine[]): ReadonlyMap<string, string> {
  const byName = new Map<string, TwinLine[]>();
  for (const l of lines) byName.set(l.name, [...(byName.get(l.name) ?? []), l]);
  const out = new Map<string, string>();
  for (const [name, twins] of byName) {
    if (twins.length < 2) continue;
    // The name's own line first: the key no unit split off, then the busiest.
    const order = [...twins].sort((a, b) => Number(a.key.includes('~')) - Number(b.key.includes('~')) || b.volume - a.volume || (a.key < b.key ? -1 : 1));
    // Compared as a person reads them: `Markets by Kinetiq` and `Markets By Kinetiq` (two dexes of one venue) are one name.
    const one = (pick: (l: TwinLine) => string, l: TwinLine) => order.filter((o) => pick(o).toLowerCase() === pick(l).toLowerCase()).length === 1;
    const said = new Set<string>([name.toLowerCase()]);
    for (const l of order.slice(1)) {
      const venueTicker = (o: TwinLine) => `${o.venue} · ${o.ticker}`;
      let mark = one((o) => o.venue, l) ? l.venue : one((o) => o.ticker, l) ? l.ticker : one(venueTicker, l) ? venueTicker(l) : l.coin;
      // Two marks that happen to read alike (a venue named as another line's ticker): the coin tells them apart.
      if (said.has(`${name} · ${mark}`.toLowerCase())) mark = l.coin;
      said.add(`${name} · ${mark}`.toLowerCase());
      out.set(l.key, mark);
    }
  }
  return out;
}

/** A line's name with what it says beside it where it has a twin (`twinsOf`). */
export const twinName = (name: string, mark: string | null | undefined): string => (mark ? `${name} · ${mark}` : name);
