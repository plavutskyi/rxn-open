/**
 * The odds radar: where one event trades on several venues at different odds — by how much, with
 * what money behind each side and what is left after every fee — and, for a price event on Hyperliquid, how far the
 * event's chance stands from the chance its perp's price and volatility imply.
 *
 * - **Same, or not compared.** Two markets are one event only when every term that decides them is known and equal: the
 *   question, the outcome, the time, the source and the venue's rules (`verdict`). A term not known is not a match:
 *   such a pair is «similar», shown apart with its reasons and never with a gap.
 * - **Chance** — each venue's middle of Yes's best bid and ask, where the spread is at most 10 points, the tab's own rule
 *   (`lib/predictions/chance.ts`). A side wider than that, one-sided or not read is a thin market: no gap is counted.
 * - **Gap** — the higher chance less the lower, in points of chance (a fraction here; ×100 on the page).
 * - **Across the books** — what the books themselves leave: Yes bought where it is cheaper (its best ask) and No where Yes
 *   is dearer (one less its best bid). One pair of such shares pays $1 whichever way the event goes — when, and only
 *   when, both venues settle it alike.
 * - **After fees** — that, less each side's fee on the buy and the larger fee a win pays at settlement. Only when both
 *   sides' fees are known: a fee a venue does not state is never counted as zero, and then there is no figure.
 * - **Depth** — dollars resting within 2 points of each side's best price: what can be bought before the price moves.
 * - **Perp** — the chance the price ends above a level by a time, from the perp's price and its recent volatility: a
 *   lognormal walk with no drift (`perpChance`). A model of the perp's moves, not a market and not a forecast.
 *
 * None of it is free of risk: venues settle by their own rules and on their own days, a price moves before the second
 * order fills, the money sits on two venues until both settle, and a venue may void a market. The page says so.
 *
 * A watch (`watchSteps`) only tells: «a gap is over N points». It never signs, sends or changes an order.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { crossing } from "./alerts-monitor.ts";

/* -------------------------------------------------------------- lines -- */

/**
 * A venue's top older than this is not read: two and a half minutes. Measured from when the server read AGG — the page's
 * read can be up to 10 s old in RXN's own cache and 10 s more at the edge, and a page out of sight reads once a minute —
 * so a live read never ages past it between two reads, while a read that stopped coming does.
 */
export const STALE_MS = 150_000;
/** A watch leaves out what ends within this: the last minutes before a close are settlement's, not a market's. */
export const WATCH_MIN_LEFT_MS = 15 * 60_000;
/** A spread wider than this is a thin market: no chance is read from it (the tab's `THIN_SPREAD`). */
export const THIN_POINTS = 0.1;
/** Depth is the money resting within this of a side's best price. */
export const DEPTH_POINTS = 0.02;
/** A gap under one point is the venues agreeing: listed, never said as a divergence. */
export const IN_LINE = 0.01;
/** A watch's line, in points: from 1 to 50. */
export const WATCH_MIN = 0.01;
export const WATCH_MAX = 0.5;
/** A watch says a gap again only after it fell back under four fifths of its line. */
export const WATCH_REARM = 0.8;
/** A gap said, its row gone from the radar, is remembered this long — a read that missed it does not say it again. */
export const SAID_KEEP_MS = 6 * 3_600_000;
/** The perp's volatility is read from at least this many returns. */
export const MIN_RETURNS = 12;
/** A price event this close to its time is not modelled: the last minute is the settlement's own average. */
export const PERP_MIN_LEFT_MS = 60_000;
/**
 * The classes a watch may tell about: events on the price of an asset — crypto and markets.
 * Sports and politics are never in an alert.
 */
export const ALERT_CLASSES: ReadonlySet<string> = new Set(["crypto", "markets"]);

const YEAR_MS = 365 * 86_400_000;
const share = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/* -------------------------------------------------------------- terms -- */

/** What decides a market: if any of them differs — or is not known — two markets are not one event. */
export const TERMS = ["question", "outcome", "time", "source", "rules"] as const;
export type Term = (typeof TERMS)[number];

/** Each term of a pair: the same (true), different (false), or not known (null). */
export type TermCheck = Readonly<Record<Term, boolean | null>>;

export type Verdict = Readonly<{ same: true }> | Readonly<{ same: false; differ: readonly Term[]; unknown: readonly Term[] }>;

/** One event, or not: the same only when every term is known and equal. */
export function verdict(check: TermCheck): Verdict {
  const differ = TERMS.filter((t) => check[t] === false);
  const unknown = TERMS.filter((t) => check[t] !== true && check[t] !== false);
  return differ.length === 0 && unknown.length === 0 ? { same: true } : { same: false, differ, unknown };
}

/**
 * A market's terms as its venue states them, each in a canonical form the caller writes (`above:BTC:110000`, a source
 * by its name, the rules as their words); null — the venue does not say.
 */
export type Terms = Readonly<{ question: string | null; outcome: string | null; at: number | null; source: string | null; rules: string | null }>;

const words = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Two markets' terms compared: text by its words (case and spacing aside), the time to the minute it is written in. */
export function compareTerms(a: Terms, b: Terms): TermCheck {
  const text = (x: string | null, y: string | null) => (x === null || y === null || words(x) === "" || words(y) === "" ? null : words(x) === words(y));
  const time = a.at === null || b.at === null || !Number.isFinite(a.at) || !Number.isFinite(b.at) ? null : Math.floor(a.at / 60_000) === Math.floor(b.at / 60_000);
  return { question: text(a.question, b.question), outcome: text(a.outcome, b.outcome), time, source: text(a.source, b.source), rules: text(a.rules, b.rules) };
}

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/**
 * The figures a question names, as tokens: levels and counts by value («$110,000», «110k» → `110000`), months — in words
 * too — by number (`m12`), times of day on a 24-hour clock (`t17:00`), time zones (`zET`, `zUTC`: GMT is UTC, EST and
 * EDT are ET), years apart (`y2026`). Ordinals are their number («31st» → `31`). A year is a whole number from 2000 to
 * 2100 written without a comma or a dollar.
 */
export function figuresOf(text: string): readonly string[] {
  const out: string[] = [];
  /* Times first, then taken out: «17:00», «5:30 pm», «5pm». */
  let rest = text.replace(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])|\b(\d{1,2}):(\d{2})\b/gi, (_, h1, m1, half, h2, m2) => {
    let h = Number(h1 ?? h2);
    const m = Number(m1 ?? m2 ?? 0);
    const p = String(half ?? "").toLowerCase().replace(/\./g, "");
    if (p === "pm" && h < 12) h += 12;
    if (p === "am" && h === 12) h = 0;
    out.push(`t${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    return " ";
  });
  /* Time zones, as figures too: «12:00 PM ET» and «12pm UTC» are different hours. */
  rest = rest.replace(/\b(Eastern|Central|Mountain|Pacific)(?:\s+(?:Standard|Daylight))?(?:\s+Time)?\b|\b(ET|EST|EDT|CT|CST|CDT|MT|MST|MDT|PT|PST|PDT|UTC|GMT)\b/g, (_, long: string | undefined, short: string | undefined) => {
    const zone = long ? { Eastern: "ET", Central: "CT", Mountain: "MT", Pacific: "PT" }[long as "Eastern"]! : short === "GMT" ? "UTC" : short!.replace(/^([ECMP])[SD]?T$/, "$1T");
    out.push(`z${zone}`);
    return " ";
  });
  rest = rest.replace(/\b([A-Za-z]{3,9})\b\.?/g, (word, w: string) => {
    /* «May» the month only as a name; «may» the verb is a word. */
    const month = w === "May" ? 5 : MONTHS[w.toLowerCase()];
    if (month === undefined) return word;
    out.push(`m${month}`);
    return " ";
  });
  for (const m of rest.matchAll(/(\$)?(\d[\d,]*(?:\.\d+)?)([a-zA-Z]*)/g)) {
    const raw = m[2]!;
    const n = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    const suffix = m[3]!.toLowerCase();
    const scale = suffix === "k" ? 1e3 : suffix === "m" || suffix === "mm" ? 1e6 : suffix === "b" || suffix === "bn" ? 1e9 : 1;
    const year = scale === 1 && !m[1] && !raw.includes(",") && Number.isInteger(n) && n >= 2000 && n <= 2100;
    out.push(year ? `y${n}` : String(n * scale));
  }
  return out;
}

/**
 * Whether two questions' figures agree, both ways: the same levels, counts, months, days and times — only a year one of
 * them leaves out is no contradiction («in December» and «in December 2026»). A check against a match made by words.
 */
export function figuresAgree(a: string, b: string): boolean {
  const split = (t: string) => {
    const f = figuresOf(t);
    return { years: new Set(f.filter((x) => x.startsWith("y"))), rest: new Set(f.filter((x) => !x.startsWith("y"))) };
  };
  const same = (x: ReadonlySet<string>, y: ReadonlySet<string>) => x.size === y.size && [...x].every((v) => y.has(v));
  const fa = split(a);
  const fb = split(b);
  return same(fa.rest, fb.rest) && (fa.years.size === 0 || fb.years.size === 0 || same(fa.years, fb.years));
}

/**
 * How a question is decided: touching a level, being above or below it, or inside a range — and over what time: by a
 * deadline («by March», «before Friday», «until year-end»: `DEADLINE`) or within a period («in March», «during Q1»).
 */
export type QuestionKind = "touch" | "above" | "below" | "range" | "by" | "during";

const PERIOD = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|q[1-4]|h[12]|20\\d\\d|this|next|the (?:first|second|third|fourth|last)|early|mid|late)";
/**
 * What a deadline is: a period (`PERIOD`), a day of the week, today or tomorrow, a date written in figures, the end or the
 * close of something — «by March», «before Friday», «by 12/31», «by the end of the year». «By» before anything else is no
 * deadline: «cut by 25 bps», «as reported by Binance».
 */
const DEADLINE = `(?:the\\s+)?(?:end\\s+of\\s+(?:the\\s+)?|close\\b|expiry\\b|${PERIOD}\\b|(?:mon|tues|wednes|thurs|fri|satur|sun)day\\b|today\\b|tonight\\b|tomorrow\\b|year[- ]end\\b|\\d{1,2}\\/\\d{1,2}\\b)`;

/**
 * The kinds a question's words name: «reach $110k by…» is touch and by; «above $110k on…» above; «under» below; «between»
 * a range; «cut in March» during, «cut by March» by.
 */
export function questionKinds(text: string): readonly QuestionKind[] {
  const kinds = new Set<QuestionKind>();
  if (/\b(reach(es|ed)?|hit(s|ting)?|touch(es|ed)?|(dips?|falls?|drops?|rises?|climbs?) to|all[- ]time high)\b/i.test(text)) kinds.add("touch");
  if (/\b(above|over|higher than|greater than|more than|at least|or more|or higher|exceeds?|close above)\b|>/i.test(text)) kinds.add("above");
  if (/\b(below|under|lower than|less than|at most|or less|or lower|close below)\b|</i.test(text)) kinds.add("below");
  if (/\bbetween\b/i.test(text)) kinds.add("range");
  if (new RegExp(`\\b(by|before|until|no later than|prior to)\\s+${DEADLINE}`, "i").test(text)) kinds.add("by");
  if (new RegExp(`\\b(in|during|within)\\s+(?:the\\s+)?(?:month of\\s+)?${PERIOD}\\b`, "i").test(text)) kinds.add("during");
  return [...kinds].sort();
}

/**
 * Whether two questions are decided the same way: reaching a level is not closing above it, above is not below, «by March»
 * is not «in March».
 */
export function sameKind(a: string, b: string): boolean {
  return questionKinds(a).join() === questionKinds(b).join();
}

/** The last parts of a host RXN takes for a site without «http(s)://» or «www.» before it: «gol.gg», «espn.com». */
const SITE_ENDS: ReadonlySet<string> = new Set(["com", "net", "org", "gg", "io", "co", "tv", "gov", "edu", "int", "info", "news", "sport", "uk", "us", "eu", "de", "fr", "es", "it", "jp", "kr", "cn", "ru", "ua", "br", "au", "ca", "in", "nl", "se", "ch"]);

/** A host as RXN reads one: lower case, «www.» aside. */
const host = (raw: string) => raw.toLowerCase().replace(/^www\./, "");

/** Every host the words write, with what proves it a site: «https://», «www.», or a known last part (`SITE_ENDS`). */
function hostsIn(text: string): readonly Readonly<{ at: number; length: number; host: string }>[] {
  const out: { at: number; length: number; host: string }[] = [];
  for (const m of text.matchAll(/(https?:\/\/)?(www\.)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}))(?:\/[^\s,;)]*)?(?![a-z0-9-])/gi)) {
    if (!m[1] && !m[2] && !SITE_ENDS.has(m[4]!.toLowerCase())) continue;
    out.push({ at: m.index!, length: m[0].length, host: host(`${m[2] ?? ""}${m[3]!}`) });
  }
  return out;
}

/**
 * The sites a venue's words name as where a result is read, by host: «https://www.ESPN.com/nba/…» and «espn.com» are
 * `espn.com`; a sub-host is its own («stats.nba.com» is not `nba.com`). A word with a dot is a site only with «http(s)://»
 * or «www.» before it, or a known last part — «Dr.Smith», «node.js», «e.g.», «U.S.» are not.
 */
export function sitesOf(text: string): readonly string[] {
  return [...new Set(hostsIn(text).map((h) => h.host))].sort();
}

/** The words a source says around its sites that say nothing of the result itself. */
const FILLER = new Set(["official", "officially", "info", "information", "record", "records", "result", "results", "from", "per", "or", "credible", "reporting", "reports", "consensus", "the", "of"]);

/**
 * What a source says besides its sites and the words around them that say nothing (`FILLER`): «Official info from
 * https://gol.gg or credible reporting» says nothing more; «Per gol.gg; if the series is postponed past 7 days, resolves
 * 50-50» says how a postponed series resolves; «gol.gg result of map 1» says which result.
 */
export function sourceRest(text: string): string {
  let rest = text;
  for (const h of [...hostsIn(text)].reverse()) rest = `${rest.slice(0, h.at)} ${rest.slice(h.at + h.length)}`;
  return rest
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w && !FILLER.has(w))
    .join(" ");
}

/**
 * Whether two venues' sources are one: the same sites named, at least one, and nothing else said — or the same else said.
 * A condition one venue adds (a postponement, a map, a fallback of its own) keeps them two.
 */
export function sameSites(a: string, b: string): boolean {
  const x = sitesOf(a);
  const y = sitesOf(b);
  return x.length > 0 && x.join() === y.join() && sourceRest(a) === sourceRest(b);
}

/** The kinds of question decided by a level of a price: for them a site named alike is no proof of the same reading. */
export const LEVEL_KINDS: ReadonlySet<QuestionKind> = new Set<QuestionKind>(["touch", "above", "below", "range"]);

/* ------------------------------------------------------------- chance -- */

export type Top = Readonly<{ bid: number | null; ask: number | null }>;
export type Level = Readonly<{ price: number; size: number }>;
export type Book = Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>;

/** Yes's chance on a venue: the middle of its best bid and ask when the spread is at most 10 points; else null (thin). */
export function chanceOf(top: Top, thin: number = THIN_POINTS): number | null {
  const { bid, ask } = top;
  if (!share(bid) || !share(ask) || ask < bid) return null;
  return ask - bid > thin + 1e-9 ? null : (bid + ask) / 2;
}

/**
 * Dollars resting within `points` of a side's best price, to buy there: Yes from the asks (each at its price), No from the
 * bids (a No share costs one less the bid). Null when the book is not read; 0 when that side is empty.
 */
export function depthOf(book: Book | null, buy: "yes" | "no", points: number = DEPTH_POINTS): number | null {
  if (!book) return null;
  const levels = (buy === "yes" ? book.asks : book.bids).filter((l) => share(l.price) && positive(l.size));
  if (levels.length === 0) return 0;
  const best = buy === "yes" ? Math.min(...levels.map((l) => l.price)) : Math.max(...levels.map((l) => l.price));
  let usd = 0;
  for (const l of levels) {
    const within = buy === "yes" ? l.price <= best + points + 1e-9 : l.price >= best - points - 1e-9;
    if (within) usd += l.size * (buy === "yes" ? l.price : 1 - l.price);
  }
  return usd;
}

/* -------------------------------------------------------------- gaps -- */

/** A side's fees on a share bought and held to the end: a fraction of the price paid, and of the dollar a win pays. */
export type HoldFees = Readonly<{ buy: number; settle: number }>;

/** One venue's side of a matched outcome. */
export type Side = Readonly<{
  venue: string;
  /** Yes's best bid and ask, 0–1. */
  top: Top;
  /** Yes's book, when read. */
  book: Book | null;
  /** Fees of buying either side here and holding it; null — the venue does not state them. */
  fees: HoldFees | null;
  /** When the venue stated this top (ms); a top older than `STALE_MS` is not read. Absent — read live (a socket). */
  at?: number | null;
}>;

export type Divergence =
  | Readonly<{
      kind: "thin";
      /** The sides with no chance to read: a spread past 10 points, one side only, nothing read — or a top gone stale. */
      thin: readonly (0 | 1)[];
      /** Of those, the sides whose top is older than `STALE_MS`. */
      stale: readonly (0 | 1)[];
    }>
  | Readonly<{
      kind: "gap";
      /** The side where Yes is cheaper, and the other. */
      low: 0 | 1;
      high: 0 | 1;
      chances: readonly [number, number];
      /** The higher chance less the lower: 0 or more. */
      gap: number;
      /** The dearer side's best bid less the cheaper side's best ask: what the books leave before fees (may be below 0). */
      across: number;
      /** `across` less both sides' fees; null unless both sides state them. */
      net: number | null;
      /** Dollars within 2 points: Yes on the cheaper side, No on the dearer. Null where the book is not read. */
      depth: Readonly<{ yes: number | null; no: number | null }>;
      /** Under a point: the venues agree. */
      inLine: boolean;
    }>;

/** A side whose venue stated its top longer than `STALE_MS` before `now`: not read, as a thin market is not. */
export function staleSide(side: Pick<Side, "at">, now: number | undefined, maxAgeMs: number = STALE_MS): boolean {
  return now !== undefined && typeof side.at === "number" && Number.isFinite(side.at) && now - side.at > maxAgeMs;
}

/**
 * The gap between two venues' chances of one outcome. A thin side, or one gone stale by `now`, gives no figure. After fees: a share of Yes on the
 * cheaper side and one of No on the dearer pay $1 between them less the larger settlement fee; they cost Yes's ask and
 * one less Yes's bid there, each with its buy fee.
 */
export function divergence(a: Side, b: Side, now?: number): Divergence {
  const old = ([0, 1] as const).filter((i) => staleSide([a, b][i]!, now));
  const ca = old.includes(0) ? null : chanceOf(a.top);
  const cb = old.includes(1) ? null : chanceOf(b.top);
  if (ca === null || cb === null) return { kind: "thin", thin: ([0, 1] as const).filter((i) => (i === 0 ? ca : cb) === null), stale: old };
  const low: 0 | 1 = ca <= cb ? 0 : 1;
  const high: 0 | 1 = low === 0 ? 1 : 0;
  const sides = [a, b] as const;
  const cheap = sides[low];
  const dear = sides[high];
  const ask = cheap.top.ask as number;
  const bid = dear.top.bid as number;
  const across = bid - ask;
  const net = cheap.fees && dear.fees ? 1 - Math.max(cheap.fees.settle, dear.fees.settle) - ask * (1 + cheap.fees.buy) - (1 - bid) * (1 + dear.fees.buy) : null;
  const gap = Math.abs(ca - cb);
  return { kind: "gap", low, high, chances: [ca, cb], gap, across, net, depth: { yes: depthOf(cheap.book, "yes"), no: depthOf(dear.book, "no") }, inLine: gap < IN_LINE - 1e-12 };
}

/* --------------------------------------------------------------- perp -- */

/**
 * The perp's volatility over a year from closes taken every `stepMs`: the deviation of their log returns, scaled by the
 * steps in a year. Null with fewer than `MIN_RETURNS` returns or a price that is not one.
 */
export function realizedVol(closes: readonly number[], stepMs: number): number | null {
  if (!positive(stepMs) || closes.length < MIN_RETURNS + 1 || !closes.every(positive)) return null;
  const r: number[] = [];
  for (let i = 1; i < closes.length; i += 1) r.push(Math.log(closes[i]! / closes[i - 1]!));
  const mean = r.reduce((s, x) => s + x, 0) / r.length;
  const variance = r.reduce((s, x) => s + (x - mean) ** 2, 0) / (r.length - 1);
  return Math.sqrt(variance * (YEAR_MS / stepMs));
}

/** The standard normal's distribution (Abramowitz and Stegun 7.1.26: within 1.5e-7). */
export function normalCdf(x: number): number {
  if (!Number.isFinite(x)) return x > 0 ? 1 : 0;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/**
 * The chance the perp's price is above `level` when `msLeft` has passed, under a lognormal walk with no drift and the
 * volatility given: N(d₂), d₂ = (ln(S / K) − σ²τ / 2) / (σ√τ). Null in the last minute, or for a figure that is not one.
 */
export function perpChance(input: Readonly<{ price: number; level: number; msLeft: number; vol: number }>): number | null {
  const { price, level, msLeft, vol } = input;
  if (!positive(price) || !positive(level) || !positive(vol) || !(msLeft >= PERP_MIN_LEFT_MS)) return null;
  const tau = msLeft / YEAR_MS;
  const d2 = (Math.log(price / level) - (vol * vol * tau) / 2) / (vol * Math.sqrt(tau));
  return normalCdf(d2);
}

/** An event's chance against its perp's: the gap in points, or null where the event's book is thin or the model has none. */
export function perpGap(event: Top, model: number | null): Readonly<{ chance: number; model: number; gap: number; inLine: boolean }> | null {
  const chance = chanceOf(event);
  if (chance === null || model === null || !share(model)) return null;
  const gap = Math.abs(chance - model);
  return { chance, model, gap, inLine: gap < IN_LINE - 1e-12 };
}

/* -------------------------------------------------------------- order -- */

/** The radar's order: the widest gap first; a thin market, or one not read, after every figure. */
export function byGap<T extends Readonly<{ gap: number | null }>>(rows: readonly T[]): readonly T[] {
  return [...rows].sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1));
}

/* -------------------------------------------------------------- watch -- */

/** A watch's line as a person types it, in points («5», «2.5»): a fraction, or null outside 1–50 points. */
export function watchLine(points: number): number | null {
  if (!Number.isFinite(points)) return null;
  const line = Math.round(points * 10) / 1000;
  return line >= WATCH_MIN - 1e-12 && line <= WATCH_MAX + 1e-12 ? line : null;
}

/** Whether a watch may tell about an event of this class: an asset's price only. */
export const alertable = (cls: string): boolean => ALERT_CLASSES.has(cls);

/** Whether a row may be watched now: an asset's price, and a close known and at least `WATCH_MIN_LEFT_MS` away. */
export function watchable(row: Readonly<{ cls: string; closesAt: number | null }>, now: number): boolean {
  return alertable(row.cls) && row.closesAt !== null && Number.isFinite(row.closesAt) && row.closesAt - now >= WATCH_MIN_LEFT_MS;
}

/**
 * One step of a watch: which rows' gap reached the line now — each said once a crossing — and what stays said (by row,
 * when). A gap is said again only after it fell under `rearm` of the line. A row not read now (a thin book, a read that
 * failed) keeps what was said; a row gone from the radar is forgotten after `keepMs`.
 */
export function watchSteps(
  rows: readonly Readonly<{ key: string; gap: number | null }>[],
  said: Readonly<Record<string, number>>,
  line: number,
  now: number,
  rearm: number = WATCH_REARM,
  keepMs: number = SAID_KEEP_MS,
): Readonly<{ tell: readonly string[]; said: Readonly<Record<string, number>> }> {
  const tell: string[] = [];
  const kept: Record<string, number> = {};
  const seen = new Set<string>();
  for (const row of rows) {
    seen.add(row.key);
    const at = said[row.key];
    const was = at !== undefined;
    if (row.gap === null || !Number.isFinite(row.gap)) {
      if (was) kept[row.key] = at;
      continue;
    }
    const step = crossing(!was, row.gap, line, line * rearm);
    if (step.fire) {
      tell.push(row.key);
      kept[row.key] = now;
    } else if (!step.armed) kept[row.key] = at ?? now;
  }
  for (const [key, at] of Object.entries(said)) if (!seen.has(key) && now - at < keepMs) kept[key] = at;
  return { tell, said: kept };
}
