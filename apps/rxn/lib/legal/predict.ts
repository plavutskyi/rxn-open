/**
 * Where a prediction cannot be bought, venue by venue: the places RXN closes to every prediction, and the places
 * each venue's own terms close. A row is a list of facts, and every fact carries its own source: where it is written and
 * the day RXN last checked it there. One list: the venues table of the Restricted Jurisdictions and the «Prediction
 * markets» table of the Terms (`components/legal/PredictCountries.tsx`), the predictions chapter of the docs
 * (`predict-words.ts`) and the ticket's quiet line (`PREDICT_COUNTRIES_HREF`) all read it.
 *
 * Nothing here refuses anyone: RXN does not gate predictions by country. A fact names places only from a page RXN checked,
 * with the day; a source RXN has not checked names no places and no facts of its own, only that the venue's own list or
 * terms apply. The venue's own current terms always prevail over the table.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** A place: a country by its ISO 3166-1 code (named in the reader's language by `Intl.DisplayNames`), or a word. */
export type PredictPlace = Readonly<{ iso: string }> | Readonly<{ word: PredictPlaceWord }>;
/** The places with no country code of their own, in the dictionary's words (`predictCountries.places`). */
export const PREDICT_PLACE_WORDS = ['usTerritories', 'ontario', 'crimea', 'donetsk', 'luhansk', 'occupied', 'russiaBelarus', 'sanctioned', 'exportControls'] as const;
export type PredictPlaceWord = (typeof PREDICT_PLACE_WORDS)[number];

/**
 * What a fact says beside its places, in the dictionary's words (`predictCountries.notes`). The last three only send the
 * reader to the venue's own text — the only notes a source RXN has not checked may carry.
 */
export const PREDICT_NOTES = ['uaRegulator', 'hlCitizens', 'hip4More', 'venueList', 'venueTerms', 'eachTerms'] as const;
export type PredictNote = (typeof PREDICT_NOTES)[number];
export const PREDICT_POINTER_NOTES: readonly PredictNote[] = ['venueList', 'venueTerms', 'eachTerms'];

export const PREDICT_ROW_IDS = ['rxn', 'hyperliquid', 'agg', 'polymarket', 'kalshi', 'others'] as const;
export type PredictRowId = (typeof PREDICT_ROW_IDS)[number];

/** A regulator's decision as a source: who took it, its number and the day it was taken. */
export type PredictDecision = Readonly<{ body: 'nkek'; number: string; decided: string }>;

export type PredictSource = Readonly<{
  /**
   * How it reads (`predictCountries.source`): a section of RXN's own Restricted Jurisdictions (`rxn` — the excluded
   * jurisdictions, `sanctioned` — the sanctioned ones), the venue's terms, its list or its website, a regulator's decision,
   * or each venue's terms.
   */
  kind: 'rxn' | 'sanctioned' | 'terms' | 'list' | 'site' | 'decision' | 'others';
  /** Where it is written: an address of the English site (`/restricted#…`) or the page itself; null — no one page. */
  href: string | null;
  /** The day RXN last checked that page against the fact (`YYYY-MM-DD`); null — not checked (RXN's own pages need none). */
  checked: string | null;
  /** Only for `decision`. */
  decision?: PredictDecision;
}>;

export type PredictFact = Readonly<{
  places: readonly PredictPlace[];
  note: PredictNote | null;
  source: PredictSource;
}>;

export type PredictRow = Readonly<{ id: PredictRowId; facts: readonly PredictFact[] }>;

/** Where the ticket's quiet line «Not available in some countries» points: this table on the Restricted Jurisdictions. */
export const PREDICT_COUNTRIES_HREF = '/restricted#predictions';

/**
 * Ukraine's restriction of Polymarket: resolution No. 695 of December 10, 2025 of the national regulator of electronic
 * communications (NKEK) obliges internet providers to restrict access to the websites on the gambling regulator's list of
 * unlicensed gambling sites, polymarket.com among them; it became public on January 12, 2026. The resolution's page on
 * the regulator's site, and the day RXN checked it.
 */
export const UA_POLYMARKET_DECISION: PredictSource = {
  kind: 'decision',
  href: 'https://nkek.gov.ua/npas/695-10-12-2025',
  checked: '2026-11-20',
  decision: { body: 'nkek', number: '695', decided: '2025-12-10' },
};

const HYPERLIQUID_TERMS: PredictSource = { kind: 'terms', href: 'https://app.hyperliquid.xyz/terms', checked: '2026-11-05' };

/**
 * Every row, the venues' own in the order a reader meets them. RXN's own row is the [Restricted
 * Jurisdictions](/restricted)' exclusions for prediction markets: the United States and its territories, all of Canada and
 * the United Kingdom (its excluded jurisdictions), then the sanctioned places, Russia and Belarus among them as far as
 * sanctions reach (`closed.ts` holds the same countries; a test keeps the two together). Hyperliquid's and AGG's are their
 * terms as checked on the day beside them; AGG's applies to every venue reached through AGG. Polymarket's own list, Kalshi's
 * and the other venues' terms are named, not read in full: their rows name no places from them.
 */
export const PREDICT_ROWS: readonly PredictRow[] = [
  {
    id: 'rxn',
    facts: [
      { places: [{ iso: 'US' }, { word: 'usTerritories' }, { iso: 'CA' }, { iso: 'GB' }], note: null, source: { kind: 'rxn', href: '/restricted#everywhere', checked: null } },
      {
        places: [{ iso: 'CU' }, { iso: 'IR' }, { iso: 'KP' }, { iso: 'SY' }, { word: 'occupied' }, { word: 'russiaBelarus' }, { word: 'sanctioned' }],
        note: null,
        source: { kind: 'sanctioned', href: '/restricted#sanctioned', checked: null },
      },
    ],
  },
  {
    id: 'hyperliquid',
    facts: [
      { places: [{ iso: 'US' }, { word: 'ontario' }, { word: 'exportControls' }], note: null, source: HYPERLIQUID_TERMS },
      { places: [], note: 'hlCitizens', source: HYPERLIQUID_TERMS },
      { places: [], note: 'hip4More', source: HYPERLIQUID_TERMS },
    ],
  },
  {
    id: 'agg',
    facts: [
      {
        places: [
          { iso: 'US' },
          { iso: 'GB' },
          { iso: 'FR' },
          { iso: 'BE' },
          { word: 'ontario' },
          { iso: 'SG' },
          { iso: 'PL' },
          { iso: 'TH' },
          { iso: 'TW' },
          { iso: 'CU' },
          { iso: 'IR' },
          { iso: 'KP' },
          { iso: 'SY' },
          { word: 'crimea' },
          { word: 'donetsk' },
          { word: 'luhansk' },
        ],
        note: null,
        source: { kind: 'terms', href: 'https://build.agg.market/terms-and-conditions', checked: '2026-11-05' },
      },
    ],
  },
  {
    id: 'polymarket',
    facts: [
      { places: [{ iso: 'UA' }], note: 'uaRegulator', source: UA_POLYMARKET_DECISION },
      { places: [], note: 'venueList', source: { kind: 'list', href: 'https://help.polymarket.com/en/articles/13364163-geographic-restrictions', checked: null } },
    ],
  },
  { id: 'kalshi', facts: [{ places: [], note: 'venueTerms', source: { kind: 'site', href: 'https://kalshi.com', checked: null } }] },
  { id: 'others', facts: [{ places: [], note: 'eachTerms', source: { kind: 'others', href: null, checked: null } }] },
];

/** The sources of a row, each once, in the order its facts name them. */
export function sourcesOf(row: PredictRow): readonly PredictSource[] {
  const out: PredictSource[] = [];
  for (const { source } of row.facts) if (!out.some((s) => s.kind === source.kind && s.href === source.href && s.checked === source.checked)) out.push(source);
  return out;
}

/** The AGG venues with a row of their own: every other venue a deployment routes to stands in «others». */
const OWN_ROW: readonly string[] = ['polymarket', 'kalshi'];

/**
 * The rows a deployment shows, given the AGG venues it routes to (`values.ts` `aggVenuesOf`): RXN's, Hyperliquid's and
 * AGG's always; a venue's own row only when the deployment routes to it; «others» with the rest of its venues, or not at
 * all. With no AGG venue at all, AGG's row stays: its terms still hold the balance a person may have there.
 */
export function predictRowsFor(venues: readonly string[]): readonly Readonly<PredictRow & { venues: readonly string[] }>[] {
  const others = venues.filter((v) => !OWN_ROW.includes(v));
  return PREDICT_ROWS.flatMap((row) => {
    if (row.id === 'others') return others.length ? [{ ...row, venues: others }] : [];
    if (OWN_ROW.includes(row.id)) return venues.includes(row.id) ? [{ ...row, venues: [row.id] }] : [];
    return [{ ...row, venues: [] }];
  });
}

/** How a venue's id reads as a name (`values.ts` names them the same way). */
const VENUE_NAMES: Readonly<Record<string, string>> = { kalshi: 'Kalshi', polymarket: 'Polymarket', limitless: 'Limitless', opinion: 'Opinion', predict: 'Predict', pred: 'Pred', tiprun: 'Tiprun', probable: 'Probable', myriad: 'Myriad', novig: 'Novig', prophetx: 'ProphetX', betdex: 'BetDEX' };
export const venueName = (id: string): string => VENUE_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
