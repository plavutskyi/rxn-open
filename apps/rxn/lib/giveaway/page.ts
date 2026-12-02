/**
 * rxn.gg/giveaway on the server: every word of the page in its language — how to enter, the rounds not drawn
 * yet (their days, phase, prize, the seed's hash, the beacon's drand round, and once frozen the list with its hash), how
 * the draw works with its formula, each drawn round with its winners, its seed, its beacon, its list, a check filled in
 * and its protocol, where the giveaway does not run, the rules. Nothing of it reaches the browser but the page itself:
 * no script, no store, no wallet. Nothing while the giveaway is off: the page is the site's 404.
 *
 * Reads are kept for 30 seconds, as long as the JSON's own cache: a page view is a handful of Redis reads per round, and
 * a busy minute makes them once.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { ALTERNATES, closesAt, drandTimeOf, freezesAt } from '../../engine/giveaway.ts';
import { localePath, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { getFormat, getT } from '../../i18n/server.ts';
import { CLOSED_COUNTRIES } from '../legal/closed.ts';
import { OFFICIAL } from '../official.ts';
import { beaconUrl } from './drand.ts';
import { currentOf, entriesFile, frozenHashOf, readRounds, type RoundRead } from './read.ts';
import type { Note } from './round.ts';
import { giveawayOf, type Giveaway } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const GIVEAWAY_PATH = '/giveaway';
/** RXN's X account as the giveaway's words name it. */
export const X_HANDLE = OFFICIAL.x.handle.toUpperCase();
export const X_URL = OFFICIAL.x.url;

/** The formula as the draw computes it (`engine/giveaway.ts`): the same in every language. */
export const FORMULA = [
  'commit   = SHA-256(seed)                published before the start',
  'beacon   = randomness of drand quicknet round R,',
  '           R named before the start, out after the list freezes',
  'list     = every entry as "YYYY-MM-DD handle", sorted, joined by "\\n"',
  'listHash = SHA-256(list)                published when the list freezes',
  'h_k      = SHA-256("seed:beacon:listHash:k"), k = 1, 2, …',
  'place k  = entry number (h_k mod n_k) of the list,',
  '           counting only accounts not drawn at an earlier place',
].join('\n');

/** What the check needs: the round's numbers once drawn, the file's name, how many places were drawn. */
export type CheckValues = Readonly<{ seed: string; commit: string; beacon: string; listHash: string; places: number; file: string }>;

/**
 * The same check in Python, for anyone with the list, the seed, the beacon and the hash of the list: blanks to fill in,
 * or a drawn round's own numbers. A newline left at the end of the downloaded file is stripped before the hash.
 */
export function checkOf(v: CheckValues | null = null): string {
  const said = (value: string | undefined, blank: string) => (value === undefined ? `""  # ${blank}` : `"${value}"`);
  return [
    'import hashlib',
    `seed = ${said(v?.seed, 'opened at the draw')}`,
    `commit = ${said(v?.commit, 'published before the start')}`,
    `beacon = ${said(v?.beacon, 'drand round randomness')}`,
    `list_hash = ${said(v?.listHash, 'published at the freeze')}`,
    `places = ${v ? v.places : `${1 + ALTERNATES}  # places drawn`}`,
    'h = lambda s: hashlib.sha256(s.encode()).hexdigest()',
    `lines = open("${v?.file ?? 'entries.txt'}", encoding="utf-8").read().rstrip("\\n").split("\\n")`,
    'assert h(seed) == commit and h("\\n".join(lines)) == list_hash',
    'left = [line.split(" ")[1] for line in lines]',
    'for k in range(1, places + 1):',
    '    won = left[int(h(f"{seed}:{beacon}:{list_hash}:{k}"), 16) % len(left)]',
    '    print(k, "@" + won)',
    '    left = [a for a in left if a != won]',
  ].join('\n');
}

/** The check with blanks, as the page's «how the winner is drawn» shows it. */
export const CHECK = checkOf();

export type WinnerView = Readonly<{ place: string; handle: string; href: string }>;

export type RoundView = Readonly<{
  month: string;
  /** «December 2026». */
  name: string;
  dates: string;
  closes: string | null;
  phase: RoundRead['phase'];
  phaseLabel: string;
  prize: string;
  entries: string | null;
  commit: string;
  /** «drand quicknet round 35348211 · Jan 2, 00:00 UTC», and where drand serves it. */
  beacon: string;
  beaconHref: string;
  /** The beacon's randomness, once drawn. */
  beaconValue: string | null;
  seed: string | null;
  /** From the freeze. */
  listHash: string | null;
  /** The list's address, from the freeze. */
  list: string | null;
  /** The check with this round's numbers, once drawn. */
  check: string | null;
  winners: readonly WinnerView[];
  /**
   * «@name is out (no answer in 7 days); the place passed to the next one drawn.» — with the winner's own post on X that
   * took them out, for the prize declined or a closed country.
   */
  passed: readonly Readonly<{ text: string; proof: string | null }>[];
  protocol: readonly Readonly<{ at: string; text: string }>[];
  holds: string | null;
}>;

export type PageView = Readonly<{
  locale: Locale;
  kicker: string;
  title: string;
  lead: string;
  openX: string;
  xHref: string;
  currentTitle: string;
  /** The rounds not drawn yet, the newest first. */
  current: readonly RoundView[];
  noRound: string;
  labels: Readonly<{ prize: string; commit: string; beacon: string; beaconValue: string; seed: string; listHash: string; list: string; check: string; winner: string; winners: string; protocol: string; proof: string }>;
  how: Readonly<{ title: string; steps: readonly Readonly<{ title: string; line: string }>[]; oneDay: string }>;
  fair: Readonly<{ title: string; lines: readonly string[]; formulaTitle: string; formula: string; checkTitle: string; checkLine: string; check: string }>;
  past: Readonly<{ title: string; none: string; rounds: readonly RoundView[] }>;
  closed: Readonly<{ title: string; line: string; places: readonly string[]; law: string; link: string; href: string; /** Between the words and the link, and after it: none and «。» in Chinese and Japanese. */ gap: string; end: string }>;
  rules: Readonly<{ title: string; lines: readonly string[] }>;
}>;

/** «листопад 2026 р.» → «Листопад 2026 р.»: only the first letter, never the year's abbreviation. */
const upperFirst = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** How a sentence runs on into a link and ends: Chinese and Japanese put no space before it and end with «。». */
export const punctuationOf = (locale: Locale): Readonly<{ gap: string; end: string }> => (locale === 'zh' || locale === 'ja' ? { gap: '', end: '。' } : { gap: ' ', end: '.' });

/** The countries of `lib/legal/closed.ts` by their names in the page's language, A to Z, then the occupied regions. */
export function closedPlaces(locale: Locale, ukraine: string): string[] {
  const intl = LOCALE_INFO[locale].intl;
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([intl], { type: 'region' });
  } catch {
    names = null;
  }
  const list = [...CLOSED_COUNTRIES].map((code) => names?.of(code) ?? code);
  return [...new Set(list)].sort((a, b) => a.localeCompare(b, intl)).concat(ukraine);
}

function roundView(r: RoundRead, locale: Locale): RoundView {
  const t = getT(locale, 'giveaway');
  const f = getFormat(locale);
  const day = (iso: string) => f.date(`${iso}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const time = (ms: number) => f.date(ms, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hourCycle: 'h23' });
  const { round } = r;
  const handle = (h: string) => `@${h}`;
  const reason = (key: string) => t(`reasons.${key}` as 'reasons.rules');
  const d = round.draw;
  // A drand round is written as drand and its addresses write it: digits, no grouping.
  const said = (n: Note): string => {
    switch (n.kind) {
      case 'open': {
        const opened = t('protocol.open', { from: day(n.from), to: day(n.to), winners: n.winners, commit: n.commit });
        return n.beacon === undefined ? opened : `${opened} ${t('protocol.beacon', { round: String(n.beacon) })}`;
      }
      case 'prize':
        return n.prize ? t('protocol.prize', { prize: n.prize }) : t('protocol.prizeNone');
      case 'entries':
        return t('protocol.entries', { day: day(n.day), added: n.added, repeats: n.repeats, batch: n.batch });
      case 'undo':
        return t('protocol.undo', { batch: n.batch, removed: n.removed });
      case 'out': {
        const out = n.place === null ? t('protocol.out', { handle: handle(n.handle), reason: reason(n.reason) }) : t('protocol.outPlace', { handle: handle(n.handle), place: n.place, reason: reason(n.reason) });
        return n.proof ? `${out} ${t('protocol.proof', { url: n.proof })}` : out;
      }
      case 'back':
        return t('protocol.back', { handle: handle(n.handle) });
      case 'freeze':
        return t('protocol.freeze', { entries: n.entries, accounts: n.accounts, listHash: n.listHash });
      case 'draw':
        return t('protocol.draw', { seed: n.seed, round: String(n.drand), beacon: n.beacon });
      case 'more':
        return t('protocol.more', { place: n.place, handle: handle(n.handle) });
    }
  };
  const frozen = round.frozen ?? d;
  const listHash = frozenHashOf(round);
  const closes =
    r.phase === 'soon' || r.phase === 'open' ? t('closes', { time: `${time(closesAt(round) - 60_000)} UTC` }) : r.phase === 'closed' ? t('freezes', { time: `${time(freezesAt(round))} UTC` }) : null;
  return {
    month: round.month,
    name: upperFirst(f.date(`${round.month}-15T00:00:00Z`, { month: 'long', year: 'numeric', timeZone: 'UTC' })),
    dates: t('dates', { from: day(round.from), to: day(round.to) }),
    closes,
    phase: r.phase,
    phaseLabel: t(`phase.${r.phase}`),
    prize: r.prize ?? t('prizeSoon', { x: X_HANDLE }),
    entries: frozen ? t('entries', { entries: frozen.entries, accounts: frozen.accounts }) : r.count > 0 ? t('entriesSoFar', { n: r.count }) : null,
    commit: round.commit,
    beacon: t('beaconRound', { round: String(round.beacon.round), time: `${time(drandTimeOf(round.beacon.round))} UTC` }),
    beaconHref: beaconUrl(round.beacon.round, undefined, round.beacon.chain),
    beaconValue: d?.beacon.randomness ?? null,
    seed: d?.seed ?? null,
    listHash,
    list: listHash ? `/api/giveaway/${round.month}/entries` : null,
    check: d ? checkOf({ seed: d.seed, commit: round.commit, beacon: d.beacon.randomness, listHash: d.listHash, places: d.places.length, file: entriesFile(round.month) }) : null,
    winners: r.won.map((p) => ({ place: t('place', { n: p.place }), handle: handle(p.handle), href: `https://x.com/${p.handle}` })),
    passed: round.out.filter((o) => o.place !== null).map((o) => ({ text: t('passed', { handle: handle(o.handle), reason: reason(o.reason) }), proof: o.proof })),
    protocol: (r.notes ?? []).map((n) => ({ at: `${time(n.at)} UTC`, text: said(n) })),
    holds: r.holds === null ? null : r.holds ? t('past.holds') : t('past.broken'),
  };
}

/** How long the page keeps what it read: as long as the JSON's cache says. */
export const READ_TTL_MS = 30_000;

let kept: { key: string; at: number; rounds: Promise<RoundRead[]> } | null = null;

/**
 * Every round with its protocol, read at most once in `READ_TTL_MS` per store and prize (phases are as of that read).
 * The fixtures live in memory and are read each time.
 */
export function roundsOf(g: Giveaway, now: number): Promise<RoundRead[]> {
  if (g.fixtures) return readRounds(g.store, g.prize, now, true);
  const key = `${g.key}|${g.prize ?? ''}`;
  if (kept && kept.key === key && now >= kept.at && now - kept.at < READ_TTL_MS) return kept.rounds;
  const rounds = readRounds(g.store, g.prize, now, true);
  const mine = { key, at: now, rounds };
  kept = mine;
  rounds.catch(() => {
    if (kept === mine) kept = null;
  });
  return rounds;
}

/** For the tests: forget what was read. */
export function forgetReads(): void {
  kept = null;
}

export async function giveawayPage(locale: Locale, env: Env = process.env, now: number = Date.now()): Promise<PageView | null> {
  const g = await giveawayOf(env, now);
  if (!g) return null;
  const t = getT(locale, 'giveaway');
  const x = X_HANDLE;
  const rounds = await roundsOf(g, now);
  const past = rounds.filter((r) => r.phase === 'drawn').slice(0, 12);
  return {
    locale,
    kicker: t('kicker'),
    title: t('title'),
    lead: t('lead', { x }),
    openX: t('openX', { x }),
    xHref: X_URL,
    currentTitle: t('current'),
    current: currentOf(rounds).map((r) => roundView(r, locale)),
    noRound: t('noRound', { x }),
    labels: {
      prize: t('prize'),
      commit: t('commit'),
      beacon: t('beacon'),
      beaconValue: t('beaconValue'),
      seed: t('seed'),
      listHash: t('listHash'),
      list: t('list'),
      check: t('check'),
      winner: t('winner'),
      winners: t('winners'),
      protocol: t('past.protocol'),
      proof: t('proof'),
    },
    how: {
      title: t('how.title'),
      steps: [
        { title: t('how.follow', { x }), line: t('how.followLine') },
        { title: t('how.repost'), line: t('how.repostLine', { x }) },
        { title: t('how.mention', { x }), line: t('how.mentionLine') },
      ],
      oneDay: t('how.oneDay'),
    },
    fair: {
      title: t('fair.title'),
      lines: [t('fair.line1'), t('fair.line2'), t('fair.line3'), t('fair.line4')],
      formulaTitle: t('fair.formula'),
      formula: FORMULA,
      checkTitle: t('fair.check'),
      checkLine: t('fair.checkLine'),
      check: CHECK,
    },
    past: { title: t('past.title'), none: t('past.none'), rounds: past.map((r) => roundView(r, locale)) },
    closed: { title: t('closed.title'), line: t('closed.line'), places: closedPlaces(locale, t('closed.ukraine')), law: t('closed.law'), link: t('closed.link'), href: localePath(locale, '/restricted'), ...punctuationOf(locale) },
    rules: { title: t('rules.title'), lines: [t('rules.free'), t('rules.age'), t('rules.staff'), t('rules.winner', { x }), t('rules.out'), t('rules.safe'), t('rules.checked'), t('rules.x')] },
  };
}

/** The page's title and preview; in search only once it is on. */
export async function giveawayMetadata(locale: Locale, env: Env = process.env): Promise<Metadata> {
  const t = getT(locale, 'giveaway');
  const title = `${t('title')} · RXN`;
  const on = (await giveawayOf(env)) !== null;
  return {
    title,
    description: t('description'),
    robots: on ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, GIVEAWAY_PATH) },
    openGraph: { title, description: t('description'), url: localePath(locale, GIVEAWAY_PATH), siteName: 'RXN' },
  };
}
