/**
 * The Risk card on rxn.gg/portfolio and the mark beside the account's value in the terminal, in the page's
 * words. Every figure is the engine's (`engine/risk.ts` `accountRisk`), counted from the account the page already reads
 * (`read.ts` `readAccountNow`, `margin`) and the markets it holds positions on (`readRiskMarkets`); every word the page's
 * language (`i18n/messages/<lang>/risk.ts`). Nothing on screen is a code: venues by their name, tokens by theirs.
 *
 * Weight (1 200 a minute for one address of the internet): `metaAndAssetCtxs` (20) of each dex the account holds a
 * position on, and Hyperliquid's notes on its HIP-3 markets (`perpConciseAnnotations`, 20) where one is HIP-3 — once
 * the page opens, again every five minutes while it is in view; the account itself rides the page's own read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { AccountKind } from '../../engine/account-mode.ts';
import { parseCollateralToken } from '../../engine/dexes.ts';
import { parseMarkets, type PerpAccount } from '../../engine/info.ts';
import { ALL, accountRisk, crossHeadroom, parseAvailable, riskInputOf, RISK_ALARM, STRESS_STEPS, type AccountRisk, type RiskMarket, type Stress } from '../../engine/risk.ts';
import type { Locale } from '../../i18n/config.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import riskEn from '../../i18n/messages/en/risk.ts';
import { translator, type T } from '../../i18n/t.ts';
import { classOf, isMarketClass, parseNotes, symbolClasses, type Notes } from '../market/classes.ts';
import { hlFetch } from '../market/info.ts';
import { info, type Fetch } from './read.ts';
import { coinWord, usdWord } from './view.ts';

/** How long the markets' terms stand: funding changes each hour, the tiers hardly ever. */
export const RISK_MARKETS_MS = 5 * 60_000;
/** The stress test's moves as the buttons offer them, down first: −20 … +20 %. */
export const MOVES: readonly number[] = [...STRESS_STEPS.map((s) => -s).reverse(), ...STRESS_STEPS];
/** The move the card opens on: a tenth down. */
export const FIRST_MOVE = -0.1;
/**
 * The class of a HIP-3 market while Hyperliquid's notes on HIP-3 markets are not read: its stocks and commodities are
 * not known as such, and are never filed under «Other» for it.
 */
export const UNREAD_CLASS = 'unread';

/* ----------------------------------------------------------------------------------------------- the reads -- */

export type RiskMarkets = Readonly<{
  markets: ReadonlyMap<string, RiskMarket>;
  /** Each dex's margin token (`collateralToken`): a unified account's pool. */
  collateral: ReadonlyMap<string, number>;
  notes: Notes;
  /** Whether Hyperliquid's notes on HIP-3 markets were read (or none was needed): without them their class is not known. */
  notesRead: boolean;
  /** The dexes whose markets did not answer. */
  unread: readonly string[];
}>;

/** The dexes a risk needs the markets of: Hyperliquid's own and each that holds a position. */
export function riskDexes(accounts: Readonly<Record<string, PerpAccount>>): readonly string[] {
  return Object.entries(accounts)
    .filter(([dex, a]) => dex !== '' && a.positions.length > 0)
    .map(([dex]) => dex)
    .reduce<string[]>((out, dex) => (out.includes(dex) ? out : [...out, dex]), ['']);
}

/** The markets of `dexes` and Hyperliquid's notes on the HIP-3 ones: each dex on its own, a dex that fails named. */
export async function readRiskMarkets(dexes: readonly string[], fetchImpl: Fetch = hlFetch): Promise<RiskMarkets> {
  const hip3 = dexes.some((dex) => dex !== '');
  const [metas, notesBody] = await Promise.all([
    Promise.all(dexes.map(async (dex) => [dex, await info(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }, fetchImpl).catch(() => null)] as const)),
    hip3 ? info({ type: 'perpConciseAnnotations' }, fetchImpl).catch(() => null) : Promise.resolve(null),
  ]);
  const markets = new Map<string, RiskMarket>();
  const collateral = new Map<string, number>([['', 0]]);
  const unread: string[] = [];
  for (const [dex, body] of metas) {
    const parsed = parseMarkets(body);
    if (!parsed) {
      unread.push(dex);
      continue;
    }
    for (const m of parsed) markets.set(m.coin, { mark: m.mark, oracle: m.oracle, maxLeverage: m.maxLeverage, tiers: m.tiers, fundingHourly: m.fundingHourly });
    const token = parseCollateralToken(body);
    if (token !== null) collateral.set(dex, token);
  }
  const notes = hip3 ? parseNotes(notesBody) : {};
  return { markets, collateral, notes: notes ?? {}, notesRead: notes !== null, unread };
}

/** Nothing read of the markets: what the card counts on when the read itself failed — every venue's terms not known. */
export const unreadMarkets = (dexes: readonly string[]): RiskMarkets => ({ markets: new Map(), collateral: new Map([['', 0]]), notes: {}, notesRead: !dexes.some((dex) => dex !== ''), unread: [...dexes] });

/** A class rule that never files a HIP-3 market under «Other» for notes not read (`UNREAD_CLASS`). */
export function classRule(notes: Notes, notesRead: boolean): (coin: string) => string | null {
  const bySymbol = symbolClasses(notes);
  return (coin) => classOf(coin, notes, bySymbol) ?? (notesRead || !coin.includes(':') ? null : UNREAD_CLASS);
}

/** Each spot token's name by its index (`spotClearinghouseState` balances): a unified account's pool, by its name. */
export function tokenNames(spot: unknown): ReadonlyMap<number, string> {
  const out = new Map<number, string>([[0, 'USDC']]);
  const balances = spot && typeof spot === 'object' ? (spot as { balances?: unknown }).balances : null;
  if (!Array.isArray(balances)) return out;
  for (const b of balances as unknown[]) {
    const { coin, token } = (b ?? {}) as { coin?: unknown; token?: unknown };
    if (typeof coin === 'string' && /^[A-Za-z0-9]{1,12}$/.test(coin) && Number.isSafeInteger(token)) out.set(token as number, coin);
  }
  return out;
}

/** The account the risk counts: what the page read of it (`read.ts` `Account`), only the parts it needs. */
export type RiskAccount = Readonly<{
  mode: Readonly<{ kind: AccountKind | 'other' }>;
  spot: readonly Readonly<{ coin: string; usd: number | null }>[];
  /**
   * `spot` — `spotClearinghouseState` as Hyperliquid answered it: a unified account's headroom is in it; `unread` — the
   * dexes that did not answer, `listed` — whether the list of dexes did: positions not read are never taken for none.
   */
  margin: Readonly<{ accounts: Readonly<Record<string, PerpAccount>>; spot: unknown; unread: readonly string[]; listed: boolean }>;
}>;

/** Whether every venue the account may hold positions on was read. */
export const accountComplete = (account: RiskAccount): boolean => account.margin.listed && account.margin.unread.length === 0;

/** A dex's account as the terminal keeps it (`lib/trading/store.ts`): the engine's reading, and a unified account's token. */
export type MarkAccount = PerpAccount & Readonly<{ unified?: Readonly<{ token: number }> | null }>;
/** A market's terms as the terminal keeps them. */
export type MarkMarket = Readonly<{ coin: string } & RiskMarket>;

/**
 * The terminal's mark beside the account's value (`components/trading/RiskMark.tsx`): the same engine over what
 * the terminal already reads — every dex it follows (`dexes`: Hyperliquid's own and each HIP-3 one it knows of) and its
 * markets. A dex it follows and holds no answer of (one that did not answer since the wallet connected) is not read, so
 * the mark never says «Clear» of it (`complete`). A unified account's dexes here weigh their token's balance
 * already: what stands behind a cross position less its dex's maintenance is what Hyperliquid leaves of the token.
 * Only the state and the first liquidation are counted (`grid: false`).
 */
export function markRisk(input: Readonly<{ mode: AccountKind | 'other'; accounts: Readonly<Record<string, MarkAccount>>; dexes: readonly string[]; markets: readonly MarkMarket[]; notes: Notes }>): AccountRisk {
  const byCoin = new Map(input.markets.map((m) => [m.coin, m]));
  const collateral = new Map<string, number>();
  const available = new Map<number, number>();
  for (const [dex, a] of Object.entries(input.accounts)) {
    if (!a.unified) continue;
    collateral.set(dex, a.unified.token);
    const room = crossHeadroom(a);
    if (room !== null && !available.has(a.unified.token)) available.set(a.unified.token, room);
  }
  return accountRisk(
    riskInputOf({
      mode: input.mode,
      accounts: input.accounts,
      collateral,
      available,
      marketOf: (coin) => {
        const m = byCoin.get(coin);
        return m ? { mark: m.mark, oracle: m.oracle, maxLeverage: m.maxLeverage, tiers: m.tiers, fundingHourly: m.fundingHourly } : null;
      },
      /* The venue's notes not in yet: a HIP-3 market is «not classified», never «Other». */
      classOf: classRule(input.notes, Object.keys(input.notes).length > 0),
      complete: ['', ...input.dexes].every((dex) => dex in input.accounts),
    }),
    RISK_ALARM,
    { grid: false },
  );
}

/**
 * The account's risk, by the engine: its dexes' positions with their markets' terms and class (RXN's one rule,
 * `lib/market/classes.ts`), its pools, its spot tokens — every token of Hyperliquid's spot counted as Crypto.
 */
export function riskOfAccount(account: RiskAccount, markets: RiskMarkets | null): AccountRisk {
  return accountRisk(
    riskInputOf({
      mode: account.mode.kind,
      accounts: account.margin.accounts,
      collateral: markets?.collateral,
      available: parseAvailable(account.margin.spot),
      marketOf: (coin) => markets?.markets.get(coin) ?? null,
      classOf: classRule(markets?.notes ?? {}, markets?.notesRead ?? false),
      spot: account.spot.map((t) => ({ coin: t.coin, usd: t.usd, cls: 'crypto' })),
      complete: accountComplete(account),
    }),
  );
}

/* ----------------------------------------------------------------------------------------------- the words -- */

export type RiskLang = Readonly<{ t: T<'risk'>; locale: Locale }>;
export const ENGLISH: RiskLang = { t: translator('en', { risk: riskEn } as unknown as Messages, 'risk'), locale: 'en' };

const MINUS = '−';
/** A move as a person reads it: «−7.4%», «+12.0%»; a button's: «−10%». */
export function moveWord(move: number, digits = 1): string {
  const pct = Math.abs(move) * 100;
  return `${move < 0 ? MINUS : '+'}${pct.toFixed(digits)}%`;
}
/** A distance or a share, unsigned: «7.4%». */
export const shareWord = (fraction: number | null, digits = 1): string => (fraction === null || !Number.isFinite(fraction) ? '—' : `${(Math.abs(fraction) * 100).toFixed(digits)}%`);
/** A class as the page names it: RXN's classes, «Not classified» while the venue's notes are not read, «Other» for a market nobody filed. */
export const classWord = (cls: string, t: T<'risk'>): string => (isMarketClass(cls) ? t(`cls.${cls}`) : cls === UNREAD_CLASS ? t('cls.unread') : t('cls.other'));
/** A scope of the stress test: «All prices» or its class. */
export const scopeWord = (scope: string, t: T<'risk'>): string => (scope === ALL ? t('all') : classWord(scope, t));

export type RiskHead = Readonly<{ state: AccountRisk['state']; chip: string; label: string; figure: string; line: string }>;

/**
 * The card's top: its chip, one number and the one line that says where it comes from. Portfolio margin has no price to
 * count a distance from: the number is «—», and the ratio past which Hyperliquid liquidates is in the line, never a
 * figure that reads like an alarm.
 */
export function riskHead(risk: AccountRisk, lang: RiskLang = ENGLISH): RiskHead {
  const { t } = lang;
  const chip = t(`state.${risk.state}`);
  if (risk.state === 'none') return { state: risk.state, chip, label: t('room'), figure: '—', line: t('noPositions') };
  if (risk.state === 'ratio') return { state: risk.state, chip, label: t('room'), figure: '—', line: t('ratioLine', { ratio: shareWord(risk.ratio, 0) }) };
  if (risk.state === 'partial' && risk.positions.length === 0) return { state: risk.state, chip, label: t('room'), figure: '—', line: t('unread') };
  const room = risk.room;
  /* No first liquidation found: «none within 100%» only when every position was counted — else not read, never clear. */
  if (!room) return { state: risk.state, chip, label: t('room'), figure: '—', line: risk.state === 'partial' ? t(risk.unknown.length > 0 ? 'roomUnknown' : 'unread') : t('roomNone') };
  const move = moveWord(room.move);
  const line = room.by === 'position' ? t('roomPosition', { what: coinWord(room.scope), move }) : room.scope === ALL ? t('roomAll', { move }) : t('roomClass', { what: classWord(room.scope, t), move });
  return { state: risk.state, chip, label: t('room'), figure: shareWord(room.move), line };
}

/** Funding a day as the account sees it: above zero — received, below — paid (the portfolio's own sign). */
export const fundingWord = (paidDaily: number | null): string => (paidDaily === null ? '—' : usdWord(-paidDaily, { sign: true }));

/**
 * A sum of funding a day as the card says it: the engine sums the rates it read and counts the rest; a sum with
 * a rate not read would read as the whole — «$0.00» for nothing known — so it is no figure until every rate is in.
 */
export const fundingSum = (sum: Readonly<{ fundingDailyUsd: number; fundingUnknown: number }>): number | null => (sum.fundingUnknown > 0 ? null : sum.fundingDailyUsd);

export type StressView = Readonly<{ scope: string; move: number; title: string; change: string; tone: 'up' | 'down' | null; share: string | null; after: string; liquidated: string; line: string }>;

/** One stress result as the card says it: the change, the account after, what is liquidated. */
export function stressView(stress: Stress, lang: RiskLang = ENGLISH): StressView {
  const { t } = lang;
  const move = moveWord(stress.move, 0);
  const coins = stress.liquidated.map(coinWord);
  const liquidated = coins.length > 0 ? coins.join(', ') : stress.unsaid.length > 0 ? t('unsaid') : t('nothing');
  const tone = Math.abs(stress.changeUsd) < 0.005 ? null : stress.changeUsd > 0 ? 'up' : 'down';
  const share = stress.share === null ? null : `${stress.share < 0 ? MINUS : stress.share > 0 ? '+' : ''}${(Math.abs(stress.share) * 100).toFixed(1)}%`;
  return { scope: stress.scope, move: stress.move, title: `${scopeWord(stress.scope, t)} ${move}`, change: usdWord(stress.changeUsd, { sign: true }), tone, share, after: usdWord(stress.valueAfter), liquidated, line: t('stressLine', { what: scopeWord(stress.scope, t), move }) };
}

export type Fate = 'holds' | 'liquidated' | 'unsaid' | 'apart';

/** What one position comes to under a stress: liquidated (alone or with its pool), not said, holding — or apart from it. */
export function fateOf(stress: Stress, coin: string, cls: string): Fate {
  if (stress.liquidated.includes(coin)) return 'liquidated';
  if (stress.unsaid.includes(coin)) return 'unsaid';
  return stress.scope === ALL || cls === stress.scope ? 'holds' : 'apart';
}

/** A venue as the portfolio names it: Hyperliquid for its own, a HIP-3 dex by its name in capitals (`Tables.tsx`). */
export const venueWord = (dex: string): string => (dex === '' ? 'Hyperliquid' : dex.toUpperCase());

/** A pool as the page names it: a venue's cross balance, or a unified account's token on every venue — by its name, never its index. */
export function poolWord(pool: string, t: T<'risk'>, tokens: ReadonlyMap<number, string> = new Map([[0, 'USDC']])): string {
  if (pool.startsWith('token:')) {
    const name = tokens.get(Number(pool.slice(6)));
    return name ? t('poolToken', { token: name }) : t('poolUnified');
  }
  return t('poolVenue', { venue: venueWord(pool.slice(4)) });
}
