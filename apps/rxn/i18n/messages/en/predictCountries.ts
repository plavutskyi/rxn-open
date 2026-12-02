/**
 * Where a prediction cannot be bought: English, the source. The table of the venues on the Restricted
 * Jurisdictions and of «Prediction markets» in the Terms, the same rows in the docs, and the ticket's quiet line.
 * Countries are named by `Intl.DisplayNames`; the places with no country code are here. Facts as their sources publish
 * them, never advice. `{date}` — a day already written in the page's language; `{venue}` — a venue's name.
 */
const predictCountries = {
  // The ticket's one quiet line, a link to the table on the Restricted Jurisdictions.
  ticket: 'Not available in some countries',
  head: {
    venue: 'Venue',
    where: 'Not available in',
    source: 'Source',
  },
  rows: {
    rxn: 'Every prediction on RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, outcome markets HIP-4)',
    agg: 'AGG, and every venue below',
  },
  places: {
    usTerritories: 'U.S. territories',
    ontario: 'Ontario (Canada)',
    crimea: 'Crimea',
    donetsk: 'Donetsk region',
    luhansk: 'Luhansk region',
    occupied: 'the Russian-occupied regions of Ukraine',
    russiaBelarus: 'Russia and Belarus (as far as sanctions apply)',
    sanctioned: 'anyone under sanctions',
    exportControls: 'places under sanctions or export controls',
  },
  // A fact's places, then what it says of them; and the facts of one row run together as sentences (in the docs).
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'access restricted under the decision of the national electronic communications regulator (NKEK) of {date}',
    hlCitizens: 'Also the citizens of places under sanctions or export controls, wherever they live',
    hip4More: 'Outcome markets (HIP-4) may also be closed in further places Hyperliquid designates',
    venueList: 'The places on {venue}’s own list',
    venueTerms: 'The places in {venue}’s own terms',
    eachTerms: 'The places in each venue’s own terms',
  },
  source: {
    rxn: 'Restricted Jurisdictions',
    sanctioned: 'Sanctioned jurisdictions',
    terms: '{venue} terms',
    list: '{venue} list',
    site: '{venue} website',
    decision: {
      nkek: 'NKEK resolution No. {number} of {date}',
    },
    others: 'Each venue’s terms',
    checked: 'Checked on {date}',
  },
  // Under the table: the venue's terms prevail, and the person answers for their own country.
  prevail: 'Each venue’s current terms prevail over this table.',
  yours: 'You alone are responsible for making sure predictions are allowed where you are.',
};

export default predictCountries;
