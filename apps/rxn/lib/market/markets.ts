import { classOf, MARKET_CLASSES, preIpoOf, symbolClasses, symbolOf, type MarketClass, type Notes } from './classes.ts';
import { findPlain, findsBy, findWordsOf } from './find.ts';
import { changePct, dexOf, openInterestUsd, type Asset, type Ctx } from './hyperliquid.ts';
import { lineKeysOf, twinName, twinsOf, type LineItem } from './lines.ts';
import { nameWords, titleOf } from './names.ts';

/**
 * The list of markets as the screener and the search show it: every market of every dex with its class and its day,
 * picked by class or by the person's favourites, found by a search; the screener (`lib/screener/screen.ts`) orders it.
 * Pure: tested by `markets.test.mjs`.
 */

export type MarketRow = Readonly<{
  coin: string;
  /** The coin without its dex: `TSLA` of `xyz:TSLA`. */
  symbol: string;
  /** The HIP-3 dex's short name; `''` for Hyperliquid's own perps. */
  dex: string;
  cls: MarketClass | null;
  /**
   * The venue files it as a pre-IPO contract — its price the venue's own, in a unit of its own — whatever line it stands
   * in (`io:ANTH` among the stocks once Anthropic lists).
   */
  preipo?: boolean;
  /** What a person reads (`names.ts`): `NVIDIA`; the symbol again where RXN has no sure name. */
  name: string;
  /** Whether `name` is a name, not the symbol again. */
  named: boolean;
  /** The same thing on other venues stands under one key (`stocks:NVIDIA`); none for a market alone in its name. */
  group: string | null;
  szDecimals: number;
  maxLeverage: number;
  /** The live mid, or the day's mark until the first mid. */
  price: number | null;
  change: number | null;
  volume: number;
  openInterest: number;
  funding: number | null;
}>;

/** A dex's venue as a person reads it (`Markets by Kinetiq`); without one, the dex's own code — Hyperliquid for its own perps. */
export type VenueName = (dex: string) => string;

const dexCode: VenueName = (dex) => dex || 'Hyperliquid';

/**
 * Every market as a row of the list, in the order given; each row's line by the one rule (`lines.ts` `lineKeysOf`): one
 * company on several venues one line, never two units in one — and no two lines under one name (`twinsOf`: a twin says
 * its venue beside it, by `venue`).
 */
export function rowsOf(assets: readonly Asset[], ctx: Readonly<Record<string, Ctx>>, mids: Readonly<Record<string, number>>, notes: Notes, venue: VenueName = dexCode): MarketRow[] {
  const bySymbol = symbolClasses(notes);
  const rows = assets.map((a): MarketRow => {
    const day = ctx[a.coin];
    const price = mids[a.coin] ?? day?.midPx ?? day?.markPx ?? null;
    const cls = classOf(a.coin, notes, bySymbol);
    const title = titleOf(a.coin, cls);
    return {
      coin: a.coin,
      symbol: symbolOf(a.coin),
      dex: dexOf(a.coin),
      cls,
      preipo: preIpoOf(a.coin, notes, bySymbol),
      name: title.name,
      named: title.named,
      group: title.group,
      szDecimals: a.szDecimals,
      maxLeverage: a.maxLeverage,
      price,
      change: price !== null && day ? changePct(price, day.prevDayPx) : null,
      volume: day?.dayNtlVlm ?? 0,
      openInterest: day ? openInterestUsd(day) : 0,
      funding: day?.funding ?? null,
    };
  });
  return withLines(rows, notes, venue);
}

/**
 * Rows with their line keys by the one rule (`lineKeysOf`), from the venue's words for each (`notes`); a line that reads
 * the same name as another — one thing in two units — says what is its own beside its name (`twinsOf`): `S&P 500 ·
 * Markets by Kinetiq` beside XYZ's `S&P 500`, on every row of it.
 */
export function withLines<R extends MarketRow>(rows: readonly R[], notes: Notes, venue: VenueName = dexCode): R[] {
  const keys = lineKeysOf(rows.map((r) => ({ coin: r.coin, cls: r.cls, preipo: r.preipo, displayName: notes[r.coin]?.displayName ?? null, keywords: notes[r.coin]?.keywords ?? [], price: r.price, volume: r.volume })));
  const keyed = rows.map((r) => {
    const group = keys.get(r.coin) ?? null;
    return group === r.group ? r : { ...r, group };
  });
  const twins = twinsOf(groupRows(keyed).map((g) => ({ key: g.key, name: g.venues[0]!.name, venue: venue(g.venues[0]!.dex), ticker: g.venues[0]!.symbol, coin: g.venues[0]!.coin, volume: g.venues[0]!.volume })));
  if (!twins.size) return keyed;
  return keyed.map((r) => {
    const mark = twins.get(r.group ?? r.coin);
    return mark ? { ...r, name: twinName(r.name, mark) } : r;
  });
}

// ---------- Picking ----------

/** What the list shows: everything, the person's favourites, one class, or the markets the venue files under none (`other`). */
export type Pick = 'all' | 'favourites' | 'other' | MarketClass;

export function pickRows<R extends MarketRow>(rows: readonly R[], pick: Pick, favourites: ReadonlySet<string>): R[] {
  if (pick === 'all') return [...rows];
  if (pick === 'favourites') return rows.filter((r) => favourites.has(r.coin));
  if (pick === 'other') return rows.filter((r) => r.cls === null);
  return rows.filter((r) => r.cls === pick);
}

/**
 * How many lines each class holds — a market listed on several venues is one line (`groupRows`); the classes with none
 * are left out, in the classes' own order.
 */
export function classCounts(rows: readonly MarketRow[]): readonly (readonly [MarketClass, number])[] {
  const counts = new Map<MarketClass, number>();
  for (const g of groupRows(rows)) if (g.lead.cls) counts.set(g.lead.cls, (counts.get(g.lead.cls) ?? 0) + 1);
  return MARKET_CLASSES.filter((c) => counts.has(c)).map((c) => [c, counts.get(c)!] as const);
}

/**
 * How many lines no class names — a market the venue files under none. Their chip, «Other», makes the chips add
 * up to All: every line under exactly one chip.
 */
export const otherCount = (rows: readonly MarketRow[]): number => groupRows(rows).filter((g) => g.lead.cls === null).length;

// ---------- One line per market ----------

/**
 * One line of a list: where it stands (`lead` — the row the list's order put first), and the market on every venue the
 * list holds, busiest first (`venues[0]` — the venue the line shows and opens, unless another is open already).
 */
export type Group<R extends MarketRow = MarketRow> = Readonly<{ key: string; lead: R; venues: readonly R[] }>;

/**
 * A pre-IPO contract in a line that is no pre-IPO one — EntropyIO's Anthropic among the stocks: its price counts the
 * venue's own unit, so it is one of the line's venues, never the price the line shows.
 */
export const ownUnit = (r: Readonly<{ cls: MarketClass | null; preipo?: boolean }>): boolean => r.preipo === true && r.cls !== 'preipo';

/**
 * The rows as lines, in the rows' order: a market listed on several venues (`xyz:NVDA`, `io:NVDA`) is one line where its
 * first row stands; its venues by the day's volume, a pre-IPO contract among stocks last (`ownUnit`).
 */
export function groupRows<R extends MarketRow>(rows: readonly R[]): Group<R>[] {
  const out: { key: string; lead: R; venues: R[] }[] = [];
  const at = new Map<string, number>();
  for (const r of rows) {
    const key = r.group ?? r.coin;
    const i = at.get(key);
    if (i === undefined) {
      at.set(key, out.length);
      out.push({ key, lead: r, venues: [r] });
    } else out[i]!.venues.push(r);
  }
  for (const g of out) if (g.venues.length > 1) g.venues.sort((a, b) => Number(ownUnit(a)) - Number(ownUnit(b)) || b.volume - a.volume);
  return out;
}

// ---------- One market on several venues: the venue switch ----------

/** A market as the venue switch weighs it before its price: its class and the venue's words for it (`LineItem`). */
export type VenueCandidate = Omit<LineItem, 'price' | 'volume'>;

/**
 * The markets that may stand in `coin`'s line, by RXN's names and the venues' words alone (`lineKeysOf` with no price
 * read): `coin` first where the list does not hold it, the rest in the list's order. Their prices, read as they move,
 * split them by unit (`venuesNow`); just `coin` for a market alone.
 */
export function venueCandidates(assets: readonly Readonly<{ coin: string }>[], notes: Notes, coin: string): VenueCandidate[] {
  const bySymbol = symbolClasses(notes);
  const listed = assets.some((a) => a.coin === coin) ? assets : [{ coin }, ...assets];
  const items: VenueCandidate[] = listed.map((a) => ({ coin: a.coin, cls: classOf(a.coin, notes, bySymbol), preipo: preIpoOf(a.coin, notes, bySymbol), displayName: notes[a.coin]?.displayName ?? null, keywords: notes[a.coin]?.keywords ?? [] }));
  const keys = lineKeysOf(items.map((i) => ({ ...i, price: null, volume: 0 })));
  const group = keys.get(coin) ?? null;
  return group === null ? items.filter((i) => i.coin === coin) : items.filter((i) => keys.get(i.coin) === group);
}

/**
 * The venues of `coin`'s line by the prices now — the one rule (`lineKeysOf`) over its candidates (`venueCandidates`),
 * which gives the same line as over every market: never two units in one switch. One string, the coins in the
 * candidates' order with a space between, so a store's selector redraws the switch only when the line changes, never on
 * each price — and the first prices after an empty read split it at once.
 */
export function venuesNow(candidates: readonly VenueCandidate[], coin: string, mids: Readonly<Record<string, number>>, ctx: Readonly<Record<string, Ctx | undefined>>): string {
  const keys = lineKeysOf(candidates.map((c) => ({ ...c, price: mids[c.coin] ?? ctx[c.coin]?.markPx ?? null, volume: ctx[c.coin]?.dayNtlVlm ?? 0 })));
  const group = keys.get(coin) ?? null;
  if (group === null) return coin;
  return candidates
    .filter((c) => keys.get(c.coin) === group)
    .map((c) => c.coin)
    .join(' ');
}

/** The row a line shows and opens: the venue open now where it is one of the line's, else the busiest in the line's own unit. */
export function shownRow<R extends MarketRow>(g: Group<R>, open: string): R {
  return g.venues.find((v) => v.coin === open) ?? g.venues[0]!;
}

/**
 * The lines a list draws, each with the row it shows (`shownRow`), standing where that row stands in the list's order —
 * so a sorted column reads in order: Anthropic sorted by volume stands at EntropyIO's $26M, the figure it shows, not
 * at Paragon's $21K.
 */
export function listLines<R extends MarketRow>(rows: readonly R[], open: string): (Group<R> & Readonly<{ shown: R }>)[] {
  const at = new Map(rows.map((r, i) => [r.coin, i]));
  return groupRows(rows)
    .map((g) => ({ ...g, shown: shownRow(g, open) }))
    .sort((a, b) => at.get(a.shown.coin)! - at.get(b.shown.coin)!);
}

/** Every venue of each line, the rows' filters aside: a star clears them all, the ones a floor hides too. */
export function venuesByLine(rows: readonly MarketRow[]): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const key = r.group ?? r.coin;
    out.set(key, [...(out.get(key) ?? []), r.coin]);
  }
  return out;
}

/** How many lines rows make. */
export const lineCount = (rows: readonly MarketRow[]): number => new Set(rows.map((r) => r.group ?? r.coin)).size;

/**
 * Whether the counts are whole: Hyperliquid's own list read, and every HIP-3 dex the venue lists read or given
 * up on. Before that a class like Stocks reads 0 only because its dex has not answered — a count is never shown half read.
 */
export function countsWhole(main: boolean, listed: readonly Readonly<{ name: string }>[], read: readonly string[]): boolean {
  return main && listed.length > 0 && listed.every((d) => d.name === '' || read.includes(d.name));
}

// ---------- Search ----------

const plain = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * The markets a search names: the start of the symbol or of RXN's name for it first (`ts` — TSLA, `nvidia` — NVDA on
 * every venue, `oil` — WTI and Brent), then anywhere in the symbol, then the venue's own words for the market — its
 * display name and keywords (`openai` — OAI) — and anywhere in the name; last the words people search by in any of the
 * site's languages (`find.ts`): a class — `stocks`, `акції`, `forex` — or a metal, a fuel, a currency by its own name —
 * `золото`, `oro`, `нафта`. The day's volume orders each group. `-USD` and a dex written before the symbol (`xyz:tsla`)
 * are read as the market's own name.
 */
export function searchRows<R extends MarketRow>(rows: readonly R[], query: string, notes: Notes): R[] {
  const raw = query.trim().replace(/-USD$/i, '');
  const at = raw.indexOf(':');
  const dex = at > 0 ? raw.slice(0, at).toLowerCase() : null;
  const typed = at > 0 ? raw.slice(at + 1) : raw;
  const q = plain(typed);
  // The words of any script: a search in Cyrillic, Chinese or with accents reads its own letters, never an empty search.
  const wide = findPlain(typed);
  const pool = dex === null ? rows : rows.filter((r) => r.dex === dex);
  const byVolume = [...pool].sort((a, b) => b.volume - a.volume);
  if (!q && !wide) return byVolume;
  const groups: R[][] = [[], [], [], []];
  for (const r of byVolume) {
    if (q) {
      const symbol = plain(r.symbol);
      const named = nameWords(r.coin).map(plain);
      if (symbol.startsWith(q) || named.some((w) => w.startsWith(q))) {
        groups[0]!.push(r);
        continue;
      }
      if (symbol.includes(q)) {
        groups[1]!.push(r);
        continue;
      }
      const note = notes[r.coin];
      const words = note ? [note.displayName ?? '', ...note.keywords].map(plain) : [];
      if ([...words, ...named].some((w) => w.startsWith(q) || (q.length >= 3 && w.includes(q)))) {
        groups[2]!.push(r);
        continue;
      }
    }
    if (findsBy(findWordsOf(r), wide)) groups[3]!.push(r);
  }
  return groups.flat();
}
