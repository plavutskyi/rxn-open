/**
 * What the company pages list — the order and the facts; the words for each are in the dictionaries
 * (`i18n/messages/*\/company.ts`, under the same ids). Pure. Relative imports only.
 *
 * - The changelog: what went live on rxn.gg, by day — people's words, never a task's number.
 * - The roadmap lives apart, in `roadmap.ts`: it reads the whole feature registry, and this module rides to the browser
 *   with the status board (`components/company/StatusBoard.tsx`), so it imports nothing.
 * - The status page's parts and how the browser checks each one.
 * - The brand's colours (the tokens of `app/globals.css`) and its two typefaces.
 * - «Restricted regions» at a glance: the places of `lib/legal/text` grouped by what is closed — the binding text stays
 *   the legal one, this only points into it.
 */

/** A change: new, or better than it was. */
export type ChangeKind = 'new' | 'better';

/**
 * The changelog's lines that say the points season runs (`points`, `leaderboard`): they stand only once the season is
 * open — until then rxn.gg says «soon» of it everywhere, and the changelog does not say it went live.
 */
export const SEASON_CHANGES: readonly string[] = ['points', 'leaderboard'];

/** The changelog on this build: every line, without the season's own while the season is not open. */
export const changelogOf = (seasonOpen: boolean): typeof CHANGELOG =>
  seasonOpen ? CHANGELOG : CHANGELOG.map(({ day, items }) => ({ day, items: items.filter(([id]) => !SEASON_CHANGES.includes(id)) })).filter(({ items }) => items.length > 0);

/** The changelog, newest day first; within a day, the larger change first. */
export const CHANGELOG: readonly Readonly<{ day: string; items: readonly (readonly [id: string, kind: ChangeKind])[] }>[] = [
  {
    day: '2026-11-08',
    items: [
      ['multiMarket', 'new'],
      ['bestVenue', 'new'],
      ['publicApi', 'new'],
      ['algoJournal', 'new'],
    ],
  },
  {
    day: '2026-11-07',
    items: [
      ['simpleTicket', 'new'],
      ['smartOrder', 'new'],
      ['ladder', 'new'],
      ['feeMeter', 'new'],
      ['receipt', 'new'],
      ['playbooks', 'new'],
      ['radar', 'new'],
      ['marketCap', 'better'],
    ],
  },
  {
    day: '2026-11-05',
    items: [
      ['withdraw', 'new'],
      ['docsAz', 'better'],
      ['legal', 'new'],
      ['french', 'new'],
      ['resultsCard', 'new'],
      ['partnerBoard', 'new'],
    ],
  },
  {
    day: '2026-11-04',
    items: [
      ['aggPredictions', 'new'],
      ['bridge', 'new'],
      ['depositRelay', 'better'],
      ['agentMarket', 'new'],
      ['languages', 'new'],
      ['home', 'better'],
      ['portfolio', 'new'],
      ['shareLinks', 'new'],
      ['gridPractice', 'new'],
      ['blog', 'new'],
    ],
  },
  {
    day: '2026-11-03',
    items: [
      ['referrals', 'new'],
      ['predictionsGrid', 'better'],
      ['install', 'new'],
    ],
  },
  {
    day: '2026-11-02',
    items: [
      ['agents', 'new'],
      ['hip4', 'new'],
      ['points', 'new'],
      ['leaderboard', 'new'],
      ['scalp', 'new'],
      ['fullPrice', 'new'],
      ['leverage', 'better'],
      ['marketPages', 'new'],
      ['docs', 'new'],
      ['spot', 'new'],
      ['defillama', 'new'],
    ],
  },
  {
    day: '2026-11-01',
    items: [
      ['trading', 'new'],
      ['guard', 'new'],
      ['calendar', 'new'],
      ['practice', 'new'],
      ['hip3', 'new'],
      ['deposits', 'new'],
    ],
  },
  {
    day: '2026-10-31',
    items: [['preview', 'new']],
  },
];

/**
 * The parts the status page shows, each with how the reader's browser checks it when the page opens:
 * `site` — rxn.gg answers a request; `trading`, `agents` — RXN's server says (`/api/trading?op=config`); `hyperliquid` —
 * Hyperliquid's API answers with a book; `predictions` — what this build offers; `agg` — AGG's own answer through RXN's
 * server (a read of its categories, once RXN's server says AGG is on); `points` — the last day the season's snapshot counts
 * (none yet: the season's first week is unscored).
 */
export const STATUS_PARTS = ['site', 'trading', 'agents', 'hyperliquid', 'predictions', 'agg', 'points'] as const;
export type StatusPart = (typeof STATUS_PARTS)[number];

/** What a part can say. `checking` until its answer comes; `soon` — nothing to show yet (the season's first week, unscored). */
export type StatusState = 'checking' | 'up' | 'open' | 'reduce' | 'read' | 'soon' | 'off' | 'down';

/** How each state is drawn: working, limited on purpose, off, broken. */
export const STATUS_TONE: Readonly<Record<StatusState, 'ok' | 'limited' | 'off' | 'down' | 'wait'>> = {
  checking: 'wait',
  up: 'ok',
  open: 'ok',
  reduce: 'limited',
  read: 'limited',
  soon: 'off',
  off: 'off',
  down: 'down',
};

/** The answer of `/api/trading?op=config` read into the trading part's and the agents' states. 404: a build without trading. */
export function tradingStates(httpStatus: number, body: unknown): Readonly<{ trading: StatusState; agents: StatusState }> {
  if (httpStatus === 404) return { trading: 'off', agents: 'off' };
  if (httpStatus !== 200 || !body || typeof body !== 'object') return { trading: 'down', agents: 'down' };
  const b = body as Record<string, unknown>;
  // `open: false` keeps what reduces — a close, «Panic», the Guard (lib/network.ts `switchOf`); an agent likewise.
  return { trading: b.open === true ? 'open' : 'reduce', agents: b.agents === true ? 'open' : 'reduce' };
}

/** The registry's states (`lib/docs/features.ts` `FEATURE_STATES`), named here so the board's browser code carries no registry. */
export type RegistryState = 'live' | 'early' | 'practice' | 'building' | 'planned';

/**
 * The «AI agents» line of the board: what RXN's server answered, said in the registry's own word — the state
 * /docs/agents and /roadmap say (`lib/docs/features.ts` `agentsStateOf`). Only a fault or a pause the board saw itself
 * stands instead: «Not answering», «Closing only». Its tone is the registry's: working while live, early or in Demo.
 */
export function agentsReading(api: StatusState, registry: RegistryState): Readonly<{ state: StatusState; registry: RegistryState | null }> {
  if (api === 'down' || api === 'reduce' || api === 'checking') return { state: api, registry: null };
  return { state: registry === 'live' || registry === 'early' || registry === 'practice' ? 'open' : 'off', registry };
}

/** The answer of AGG's status (`/api/predictions/agg/status`): trading, reading only, or off on this deployment. */
export function aggState(httpStatus: number, body: unknown): StatusState {
  if (httpStatus !== 200 || !body || typeof body !== 'object') return 'down';
  const b = body as Record<string, unknown>;
  return b.trading === true ? 'open' : b.reads === true ? 'read' : 'off';
}

/** Predictions as this build offers them (`lib/network.ts` `PREDICTIONS`). */
export function predictionsState(mode: 'off' | 'read' | 'trade'): StatusState {
  return mode === 'trade' ? 'open' : mode === 'read' ? 'read' : 'off';
}

/** The brand's colours: the tokens of `app/globals.css`, each with its role (`company.brand.colors.<id>`). */
export const BRAND_COLORS: readonly (readonly [id: string, hex: string])[] = [
  ['ink', '#0B0A14'],
  ['deep', '#06050C'],
  ['violet', '#9945FF'],
  ['lilac', '#C9A2FF'],
  ['action', '#FF681C'],
  ['text', '#EEF1FF'],
  ['long', '#14F195'],
  ['short', '#FF4B3A'],
];

/** The two faces, both GitHub's, both under the SIL Open Font License. */
export const BRAND_FONTS = { display: 'Hubot Sans', text: 'Mona Sans' } as const;

/** The files a writer may take: the mark as drawn for the browser's tab, and the app's icon. */
export const BRAND_FILES = { mark: '/icon.svg', icon: '/icons/icon-512.png' } as const;

/**
 * A place in «Restricted regions» at a glance: a country by its ISO code (its name in the reader's language comes from
 * `Intl.DisplayNames`), or a place with no code by its id in the dictionary (`company.restricted.places.<id>`).
 */
export type GlancePlace = Readonly<{ iso: string }> | Readonly<{ word: string }>;

export type GlanceLevel = 'all' | 'sanctioned' | 'derivatives' | 'predictions' | 'sanctions';

/**
 * The places of `lib/legal/text/en.ts` `restricted`, by what is closed to them — each row pointing to the section that
 * binds: the excluded and the sanctioned jurisdictions close the whole Interface; the rest of Canada and the United Kingdom
 * perps, other derivatives and prediction markets; AGG's own list closes the venues it routes to; Russia, Belarus,
 * Myanmar and Venezuela are closed as far as sanctions reach the person or the service. `lib/company/company.test.mjs`
 * holds every place here to the legal text.
 */
export const RESTRICTED_GLANCE: readonly Readonly<{ level: GlanceLevel; anchor: string; places: readonly GlancePlace[] }>[] = [
  {
    level: 'all',
    anchor: '#everywhere',
    places: [{ iso: 'US' }, { word: 'usTerritories' }, { word: 'ontario' }],
  },
  {
    level: 'sanctioned',
    anchor: '#sanctioned',
    places: [{ iso: 'CU' }, { iso: 'IR' }, { iso: 'KP' }, { iso: 'SY' }, { word: 'occupied' }],
  },
  {
    level: 'derivatives',
    anchor: '#everywhere',
    places: [{ word: 'restOfCanada' }, { iso: 'GB' }],
  },
  {
    level: 'predictions',
    anchor: '#venues',
    places: [{ iso: 'FR' }, { iso: 'BE' }, { iso: 'PL' }, { iso: 'SG' }, { iso: 'TH' }, { iso: 'TW' }],
  },
  {
    level: 'sanctions',
    anchor: '#sanctioned',
    places: [{ iso: 'RU' }, { iso: 'BY' }, { iso: 'MM' }, { iso: 'VE' }],
  },
];
