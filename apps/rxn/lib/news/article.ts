/**
 * An article of rxn.gg/news: what it says, who stands behind it, and the rules it must pass before any page
 * shows it. The same shape whatever holds it — files in the repository today, the operator's store later (`store.ts`) — so
 * the editor and the admin write this and nothing else.
 *
 * A file is JSON between two `---` lines, then the body in a small Markdown (`markdown.ts`):
 *
 *     ---
 *     { "slug": "…", "title": "…", "status": "draft", … }
 *     ---
 *     The first paragraph…
 *
 * The rules are the desk's: English, no hashtags, no forbidden words, no leverage in a
 * headline, a source for every number — and every number of the text is one of the article's `facts`, each read from
 * the data and checked here against how the text writes it. Nothing is published without a person's approval.
 * Relative imports only: `node --test` imports this module directly.
 */

import { lessonFaults, renderMarkdown } from './markdown.ts';
import { isArt } from './shots.ts';
import type { DocFlag } from '../docs/model.ts';

export const RUBRICS = {
  'markets-closed': 'Markets closed',
  earnings: 'Earnings',
  'hip3-week': 'HIP-3',
  listings: 'Listings',
  'rxn-data': 'RXN Data',
  guides: 'Guides',
} as const;
export type Rubric = keyof typeof RUBRICS;

/**
 * The blog's sections (fresh news apart, currencies apart, and so on): each has its
 * page, `/news/category/<slug>`, in every language. An article names its own (`category`); one that does not is placed by
 * its rubric (`categoryOfRubric`). The names here are English's; every language's are in `i18n/messages/<lang>/news.ts`.
 * «Predictions» is RXN's prediction markets (rxn.gg's Predictions, HIP-4) — never a forecast: the desk makes none.
 */
export const CATEGORIES = {
  news: 'News',
  learn: 'Learn',
  'stocks-indices': 'Stocks & indices',
  crypto: 'Crypto',
  'commodities-fx': 'Gold, oil & FX',
  predictions: 'Predictions',
  'rxn-updates': 'RXN updates',
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_SLUGS = Object.keys(CATEGORIES) as Category[];
export const isCategory = (value: unknown): value is Category => typeof value === 'string' && Object.hasOwn(CATEGORIES, value);

/** Where an article without a section of its own goes: a guide teaches, a company's numbers are stocks', the rest is news. */
export function categoryOfRubric(rubric: Rubric): Category {
  if (rubric === 'guides') return 'learn';
  if (rubric === 'earnings' || rubric === 'markets-closed') return 'stocks-indices';
  return 'news';
}

/** Who writes. One desk today: a model drafts, code checks the numbers, a person approves (`/news/how-we-work`). */
export const AUTHORS = {
  'rxn-data-desk': { name: 'RXN Data Desk', line: 'Hyperliquid markets in numbers. Drafted by a model, every number checked by code, every article approved by a person.' },
} as const;
export type AuthorId = keyof typeof AUTHORS;

export type Status = 'draft' | 'published';
/** A number the text says, the value it was read as, and what it is. */
export type Fact = Readonly<{ text: string; value: number; what: string }>;
export type Source = Readonly<{ name: string; url: string }>;
/** A visible change after publication: when, and what was wrong. */
export type Correction = Readonly<{ at: string; text: string }>;
/** Who approved it for publication, and when. */
export type Approval = Readonly<{ by: string; at: string }>;
/** The picture: a card set of apps/rxn-cards, by its manifest's id. */
export type ArticleImage = Readonly<{ card: string; alt: string }>;
/** A cover of its own (`shots.ts`): a lesson's picture, for the page, its card in the lists and its link preview. */
export type ArticleArt = Readonly<{ id: string; alt: string }>;
/** The figure that stands for the article in the list. */
export type Lead = Readonly<{ value: string; label: string }>;

/**
 * A lesson's level on rxn.gg/learn, in the order a newcomer climbs them: looking around with no wallet, Demo,
 * a first trade with a stop, a plan, then bots and agents.
 */
export const LEVELS = ['look', 'demo', 'first-trade', 'plan', 'bots'] as const;
export type Level = (typeof LEVELS)[number];
export const isLevel = (value: unknown): value is Level => typeof value === 'string' && (LEVELS as readonly string[]).includes(value);
/** Where a lesson's steps are done: on a phone, on a computer, or on either. */
export const DEVICES = ['both', 'desktop', 'phone'] as const;
export type Device = (typeof DEVICES)[number];
export const isDevice = (value: unknown): value is Device => typeof value === 'string' && (DEVICES as readonly string[]).includes(value);
/**
 * The feature a lesson is about, by its switch on the deployment (`lib/docs/facts.ts` `flagsOf`: `path`, `plan`…), or
 * `none` — said outright — for a lesson about what every deployment has (Demo, the order book). A lesson stands in the
 * lists only while its feature does (`lessons.ts`).
 */
export const NO_FLAG = 'none';
/**
 * Every switch a lesson may name: the deployment's features by name, as `lib/docs/facts.ts` `flagsOf` keys them — a test
 * holds the two equal, both ways. A name outside it is refused with its field when the article is written: a typo would
 * otherwise hide the lesson for good, since no switch of that name is ever on. A switch that leaves `flagsOf` leaves
 * here with it, so its lessons name another one first.
 */
export const LESSON_FLAGS: readonly DocFlag[] = [
  'trading', 'bridge', 'bridgeElysium', 'grid', 'gridFollow', 'pilot', 'botsAway', 'botsServer', 'shadow', 'sentence',
  'predictions', 'predictionsBots', 'predictBotsHl', 'agg', 'aggSelf', 'aggHlKey', 'aggMoney', 'aggWithdraw', 'polyWithdraw', 'cashOut', 'agentMarket', 'agentPackage', 'agents', 'agentConnect', 'arena', 'arenaBots',
  'creators', 'partners', 'partnerDesk', 'partners2', 'hlReferral', 'cashback', 'competitions', 'cup', 'cupPool', 'daily', 'dailyBot', 'missions', 'giveaway', 'creatorProgram', 'forecastLeague', 'forecastPrize', 'leagues', 'rewards', 'withdraw', 'ladder', 'dom', 'proDesk', 'multi', 'feeMeter', 'accountMode',
  'risk', 'journal', 'journalInsight', 'journalPage', 'journalStore', 'ai', 'publicApi', 'mcpHosted', 'simple', 'playbook', 'smart', 'speed', 'radar', 'predictEvent', 'predictDay', 'predictBrief', 'predictScreener', 'receipts',
  'bestVenue', 'dayLimit', 'plan', 'safety', 'embed', 'dex', 'monitor', 'notify', 'push', 'season', 'verdicts', 'builderWatch',
  'seekerConnect', 'privy', 'spotTrade', 'spotPage', 'spotPro', 'screener', 'today', 'ticket2', 'simpleOpens', 'simpleDemo', 'spotLine', 'venueLine', 'botsPage', 'agentCreate', 'predictEmbed', 'skills', 'elysium', 'elysiumHub', 'follow', 'community', 'replay', 'versus', 'versusPrize', 'stream',
  'venueRules', 'oneFeed', 'ownAlgos', 'priority', 'wire', 'levels', 'path', 'earn', 'rewardsHub', 'traderScore', 'honestFeed', 'points12', 'cap12', 'cap12Wallet', 'cap12Cluster', 'cap12Soft',
];
const isLessonFlag = (value: string): boolean => (LESSON_FLAGS as readonly string[]).includes(value);

export type Article = Readonly<{
  slug: string;
  title: string;
  description: string;
  rubric: Rubric;
  /** Its section of the blog. */
  category: Category;
  status: Status;
  /** When it went (or goes) live, UTC; null for a draft. A time ahead is a scheduled article. */
  published: string | null;
  /** When the words last changed after publication; null if never. */
  updated: string | null;
  author: AuthorId;
  approved: Approval | null;
  image: ArticleImage | null;
  art: ArticleArt | null;
  lead: Lead | null;
  /** The terminal's market the article is about (`xyz:NVDA`), for the way into the terminal. */
  market: string | null;
  /** A lesson's feature switch, or `none`; null — unsaid (a story, or a copy kept from before the field). */
  flag: string | null;
  /** A lesson's level on rxn.gg/learn, and where its steps are done; null — unsaid. */
  level: Level | null;
  device: Device | null;
  facts: readonly Fact[];
  sources: readonly Source[];
  corrections: readonly Correction[];
  /** A test fixture: never on rxn.gg, says «Sample» on its face. */
  fixture: boolean;
  body: string;
}>;

/** Addresses under /news that are pages of their own, never an article. */
export const RESERVED_SLUGS = ['authors', 'methodology', 'how-we-work', 'cards', 'rss', 'sitemap', 'feed', 'page', 'drafts', 'category', 'art', 'shots'] as const;

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CARD_ID = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const MARKET = /^(?:[a-z]{1,8}:)?[A-Za-z0-9]{1,16}$/;

export class ArticleError extends Error {
  constructor(where: string, why: string) {
    super(`${where}: ${why}`);
    this.name = 'ArticleError';
  }
}

/**
 * Words the desk never writes (the cards' list in apps/rxn-cards `src/templates.mjs`):
 * promises of money, multipliers that read as leverage, rewards that don't exist.
 */
export const BANNED: readonly RegExp[] = [
  /guarantee/i,
  /\d{2,}\s?x(?![a-z0-9])/i,
  /\d\s?×/,
  /\d+\s?x\s*(?:leverage|long|short|gains?|returns?|profit)/i,
  /\bx\s?\d{2,}\b/i,
  /\bdegen/i,
  /passive income/i,
  /risk[- ]?free/i,
  /no[- ]?loss/i,
  /free money/i,
  /airdrop/i,
  /(?<!basis )\bpoints?\b/i,
  /\bto the moon\b|\bmoon(?:ing|shot)?\b/i,
  /opening soon/i,
  /seed phrase|private key/i,
  /(?:^|\s)#[A-Za-z]\w*/, // a hashtag
];
/** Not in a headline: «at 5x» reads as leverage. */
const NO_HEADLINE: readonly RegExp[] = [/leverage/i, /\d+\s?x(?![a-z0-9])/i];

const isoOk = (value: unknown): value is string => typeof value === 'string' && UTC.test(value) && new Date(value).toISOString().replace('.000Z', 'Z') === value;

/** Every number a text says, as written: `$8.9B`, `590M`, `12.5%`, `165`. Dates, times, HIP-3, 24/7, a filing's form (8-K, S-1/A) and item (Item 2.02) are not numbers. */
export function numbersIn(text: string): string[] {
  const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const DAY = '(?:[12]\\d|3[01]|0?[1-9])';
  const plain = text
    .replace(/\]\([^)]*\)/g, ']') // a link's address
    .replace(/^\s*\d+\.\s/gm, ' ') // a numbered list's marker
    .replace(/\([1-9]\)/g, ' ') // a numbered mark on a frame: «the ticket (4)»
    .replace(/`[^`]*`/g, ' ') // code: names, not figures
    .replace(/\b\d{4}-\d{2}-\d{2}(?:T[\d:]+Z)?\b/g, ' ')
    .replace(new RegExp(`\\b${MONTH}\\.? ${DAY}(?:, (?:19|20)\\d{2})?\\b(?![\\d%])`, 'g'), ' ')
    .replace(new RegExp(`\\b${DAY} ${MONTH}\\b(?: (?:19|20)\\d{2}\\b)?`, 'g'), ' ')
    .replace(new RegExp(`\\b${MONTH} (?:19|20)\\d{2}\\b`, 'g'), ' ')
    .replace(/\b(?:in|since|of|from|until|by) (?:19|20)\d{2}\b/gi, (m) => m.replace(/\d+/, ''))
    .replace(/\b(?:[01]?\d|2[0-4]):[0-5]\d(?: UTC)?\b/g, ' ')
    .replace(/\bItems? \d{1,2}\.\d{2}(?: and \d{1,2}\.\d{2})*(?![\d%]|[.,]\d)/g, ' ') // an 8-K's items: «Item 2.02», «Items 2.02 and 9.01»
    .replace(/\b(?:\d{1,2}-[A-Z]|[A-Z]-\d{1,2})(?:\/A)?\b/g, ' ') // a form: «8-K», «10-Q», «S-1/A»
    .replace(/\b24\/7\b/g, ' ');
  return [...plain.matchAll(/(?<![\w-])[-+−]?\$?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|bps|[KMBT]\b))?/g)].map((m) => m[0].replace('−', '-').trim().replace(/,+$/, ''));
}

const UNIT: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, '%': 0.01, bps: 0.0001 };

/** A number as the text writes it, and half the step of its last digit: `$8.9B` is 8.9e9 give or take 0.05e9. */
export function readNumber(text: string): { value: number; halfStep: number } | null {
  const m = /^([-+]?)\$?(\d[\d,]*)(?:\.(\d+))?\s?(%|bps|[KMBT])?$/.exec(text.trim().replace('\u2212', '-'));
  if (!m) return null;
  const unit = m[4] ? UNIT[m[4]] : 1;
  const whole = m[2].replace(/,/g, '');
  const value = Number(`${whole}.${m[3] ?? '0'}`) * unit * (m[1] === '-' ? -1 : 1);
  // The last digit written is the precision: `$8.9B` ± 0.05B. A sum's trailing zeros are rounding too (`$590M` ± 5M);
  // a bare count's are not (`40` markets is 40).
  const step = m[3] ? 10 ** -m[3].length : m[4] || text.includes('$') ? 10 ** (whole.length - whole.replace(/0+$/, '').length) : 1;
  return { value, halfStep: (unit * step) / 2 };
}

/** Whether `fact.text` is a true rounding of `fact.value`. */
export function factHolds({ text, value }: Fact): boolean {
  const read = readNumber(text);
  if (!read || !Number.isFinite(value)) return false;
  return Math.abs(read.value - value) <= read.halfStep * (1 + 1e-9);
}

/** The words a reader sees, for the rules. */
function wordsOf(a: Pick<Article, 'title' | 'description' | 'body' | 'lead' | 'image' | 'art'>): string[] {
  return [a.title, a.description, a.body, a.lead?.value ?? '', a.lead?.label ?? '', a.image?.alt ?? '', a.art?.alt ?? ''];
}

const str = (value: unknown, where: string, { min = 1, max = 10_000 } = {}): string => {
  if (typeof value !== 'string') throw new ArticleError(where, 'must be text');
  const text = value.trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new ArticleError(where, 'a control character');
  if (text.length < min || text.length > max) throw new ArticleError(where, `must be ${min}–${max} characters, is ${text.length}`);
  return text;
};
const dateOrNull = (value: unknown, where: string): string | null => {
  if (value === null || value === undefined) return null;
  if (!isoOk(value)) throw new ArticleError(where, 'must be a UTC time as 2026-11-02T10:00:00Z');
  return value;
};
const httpsUrl = (value: unknown, where: string): string => {
  const url = str(value, where);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ArticleError(where, 'must be an address');
  }
  if (parsed.protocol !== 'https:') throw new ArticleError(where, 'must be https');
  return url;
};

/** An article from its fields, checked; throws an ArticleError naming the field. */
export function checkArticle(raw: Record<string, unknown>, body: string): Article {
  const slug = str(raw.slug, 'slug', { max: 80 });
  const at = (field: string) => `${slug}: ${field}`;
  if (!SLUG.test(slug)) throw new ArticleError(at('slug'), 'lower-case words joined by «-»');
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) throw new ArticleError(at('slug'), 'is an address of a page of its own');
  const title = str(raw.title, at('title'), { min: 10, max: 110 });
  const description = str(raw.description, at('description'), { min: 70, max: 160 });
  if (!(typeof raw.rubric === 'string' && Object.hasOwn(RUBRICS, raw.rubric))) throw new ArticleError(at('rubric'), `one of ${Object.keys(RUBRICS).join(', ')}`);
  const rubric = raw.rubric as Rubric;
  if (raw.category !== undefined && raw.category !== null && !isCategory(raw.category)) throw new ArticleError(at('category'), `one of ${CATEGORY_SLUGS.join(', ')}`);
  const category: Category = isCategory(raw.category) ? raw.category : categoryOfRubric(rubric);
  if (raw.status !== 'draft' && raw.status !== 'published') throw new ArticleError(at('status'), 'draft or published');
  const status = raw.status as Status;
  const author = (raw.author ?? 'rxn-data-desk') as AuthorId;
  if (typeof author !== 'string' || !Object.hasOwn(AUTHORS, author)) throw new ArticleError(at('author'), `one of ${Object.keys(AUTHORS).join(', ')}`);
  const published = dateOrNull(raw.published, at('published'));
  const updated = dateOrNull(raw.updated, at('updated'));

  let approved: Approval | null = null;
  if (raw.approved !== null && raw.approved !== undefined) {
    const a = raw.approved as Record<string, unknown>;
    const approvedAt = dateOrNull(a.at, at('approved.at'));
    if (!approvedAt) throw new ArticleError(at('approved.at'), 'is needed');
    approved = { by: str(a.by, at('approved.by'), { max: 80 }), at: approvedAt };
  }
  if (status === 'published') {
    if (!published) throw new ArticleError(at('published'), 'a published article has its time');
    if (!approved) throw new ArticleError(at('approved'), 'nothing is published without a person’s approval');
    if (approved.at > published) throw new ArticleError(at('approved.at'), 'comes before publication');
  } else if (approved) {
    throw new ArticleError(at('approved'), 'an approved article is published (with its time), not a draft');
  }
  if (updated && (!published || updated < published)) throw new ArticleError(at('updated'), 'comes after publication');

  const corrections = ((raw.corrections ?? []) as unknown[]).map((c, i) => {
    const o = (c ?? {}) as Record<string, unknown>;
    const when = dateOrNull(o.at, at(`corrections[${i}].at`));
    if (!when) throw new ArticleError(at(`corrections[${i}].at`), 'is needed');
    if (!published || when < published) throw new ArticleError(at(`corrections[${i}].at`), 'a correction follows publication');
    return { at: when, text: str(o.text, at(`corrections[${i}].text`), { max: 400 }) };
  });

  const sources = ((raw.sources ?? []) as unknown[]).map((s, i) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { name: str(o.name, at(`sources[${i}].name`), { max: 140 }), url: httpsUrl(o.url, at(`sources[${i}].url`)) };
  });
  if (sources.length === 0) throw new ArticleError(at('sources'), 'every article names where its numbers come from');

  const facts = ((raw.facts ?? []) as unknown[]).map((f, i) => {
    const o = (f ?? {}) as Record<string, unknown>;
    const fact = { text: str(o.text, at(`facts[${i}].text`), { max: 24 }), value: Number(o.value), what: str(o.what, at(`facts[${i}].what`), { max: 200 }) };
    if (typeof o.value !== 'number' || !factHolds(fact)) throw new ArticleError(at(`facts[${i}]`), `«${fact.text}» is not a rounding of ${String(o.value)}`);
    return fact;
  });

  let image: ArticleImage | null = null;
  if (raw.image) {
    const o = raw.image as Record<string, unknown>;
    const card = str(o.card, at('image.card'), { max: 120 });
    if (!CARD_ID.test(card)) throw new ArticleError(at('image.card'), 'the id of a card set (apps/rxn-cards)');
    image = { card, alt: str(o.alt, at('image.alt'), { min: 10, max: 200 }) };
  }
  let art: ArticleArt | null = null;
  if (raw.art) {
    const o = raw.art as Record<string, unknown>;
    const id = str(o.id, at('art.id'), { max: 60 });
    if (!isArt(id)) throw new ArticleError(at('art.id'), `no cover «${id}» (lib/news/shots.ts)`);
    art = { id, alt: str(o.alt, at('art.alt'), { min: 10, max: 200 }) };
  }
  let lead: Lead | null = null;
  if (raw.lead) {
    const o = raw.lead as Record<string, unknown>;
    lead = { value: str(o.value, at('lead.value'), { max: 12 }), label: str(o.label, at('lead.label'), { max: 60 }) };
  }
  const market = raw.market === null || raw.market === undefined ? null : str(raw.market, at('market'), { max: 26 });
  if (market !== null && !MARKET.test(market)) throw new ArticleError(at('market'), 'a market as Hyperliquid writes it: BTC, xyz:NVDA');

  const flag = raw.flag === null || raw.flag === undefined ? null : str(raw.flag, at('flag'), { max: 32 });
  if (flag !== null && flag !== NO_FLAG && !isLessonFlag(flag)) throw new ArticleError(at('flag'), `a feature's switch as the deployment names it (path, plan, grid) or «${NO_FLAG}»`);
  if (raw.level !== null && raw.level !== undefined && !isLevel(raw.level)) throw new ArticleError(at('level'), `one of ${LEVELS.join(', ')}`);
  if (raw.device !== null && raw.device !== undefined && !isDevice(raw.device)) throw new ArticleError(at('device'), `one of ${DEVICES.join(', ')}`);
  const level = isLevel(raw.level) ? raw.level : null;
  const device = isDevice(raw.device) ? raw.device : null;

  const text = body.trim();
  if (text.length < 200) throw new ArticleError(at('body'), 'too short to be an article');
  renderMarkdown(text, at('body')); // throws on anything it can't draw safely
  /* A lesson of the standard: its steps, its «what can go wrong», its numbers behind a disclosure. */
  const fault = lessonFaults(text)[0];
  if (fault) throw new ArticleError(at('body'), fault);
  const article: Article = { slug, title, description, rubric, category, status, published, updated, author, approved, image, art, lead, market, flag, level, device, facts, sources, corrections, fixture: raw.fixture === true, body: text };

  for (const words of wordsOf(article)) {
    const bad = BANNED.find((re) => re.test(words));
    if (bad) throw new ArticleError(at('words'), `says what the desk never writes (${bad})`);
  }
  const headlineBad = NO_HEADLINE.find((re) => re.test(title));
  if (headlineBad) throw new ArticleError(at('title'), 'no leverage or multiplier in a headline');
  if (/[^\u0000-ɏ -⁯€←-⇿−]/.test(wordsOf(article).join(' '))) throw new ArticleError(at('words'), 'English only');

  const known = new Set(facts.map((f) => f.text.replace('\u2212', '-')));
  for (const words of wordsOf(article)) {
    for (const n of numbersIn(words)) {
      if (!known.has(n)) throw new ArticleError(at('facts'), `«${n}» is in the text but not among the facts: every number is read from the data`);
    }
  }
  return article;
}

/** An article file: JSON between `---` lines, then the body. */
export function parseArticle(file: string, where = 'article'): Article {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(file);
  if (!m) throw new ArticleError(where, 'a file starts with its fields as JSON between two «---» lines');
  let raw: unknown;
  try {
    raw = JSON.parse(m[1]);
  } catch (error) {
    throw new ArticleError(where, `fields are not JSON (${(error as Error).message})`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ArticleError(where, 'fields are one JSON object');
  return checkArticle(raw as Record<string, unknown>, m[2]);
}

/** Live for a reader at `now`: approved and published, its time come. */
export function isLive(a: Article, now: Date): boolean {
  return a.status === 'published' && a.published !== null && Date.parse(a.published) <= now.getTime();
}

/**
 * A copy of a repository's article kept in the store (published by copying its draft, `redis-store.ts`) with the lesson's
 * fields the file says and the copy does not: a copy made before the fields were said takes them from its file.
 */
export function withLessonFields(copy: Article, file: Article | undefined): Article {
  if (!file || (copy.flag !== null && copy.level !== null && copy.device !== null)) return copy;
  return { ...copy, flag: copy.flag ?? file.flag, level: copy.level ?? file.level, device: copy.device ?? file.device };
}

/** When the article last changed for a reader: its update or its last correction, else its publication. */
export function modifiedOf(a: Article): string | null {
  return [a.published, a.updated, ...a.corrections.map((c) => c.at)].filter((d): d is string => d !== null).sort().at(-1) ?? null;
}

/** Newest first by publication; drafts (no time) first of all, by slug. */
export function newestFirst(a: Article, b: Article): number {
  if (a.published === b.published) return a.slug < b.slug ? -1 : 1;
  if (a.published === null) return -1;
  if (b.published === null) return 1;
  return a.published < b.published ? 1 : -1;
}
