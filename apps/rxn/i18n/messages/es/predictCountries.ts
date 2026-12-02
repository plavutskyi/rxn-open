import type { Messages } from '../index.ts';

/** Dónde no se puede comprar una predicción, como dice el `predictCountries.ts` inglés. */
const predictCountries = {
  ticket: 'No disponible en algunos países',
  head: {
    venue: 'Plataforma',
    where: 'No disponible en',
    source: 'Fuente',
  },
  rows: {
    rxn: 'Todas las predicciones en RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, mercados de resultados HIP-4)',
    agg: 'AGG y cada plataforma de abajo',
  },
  places: {
    usTerritories: 'territorios de EE. UU.',
    ontario: 'Ontario (Canadá)',
    crimea: 'península de Crimea',
    donetsk: 'región de Donetsk',
    luhansk: 'región de Lugansk',
    occupied: 'las regiones de Ucrania ocupadas por Rusia',
    russiaBelarus: 'Rusia y Bielorrusia (en la medida en que se apliquen sanciones)',
    sanctioned: 'cualquier persona sancionada',
    exportControls: 'lugares bajo sanciones o controles de exportación',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'acceso restringido por decisión del regulador nacional de comunicaciones electrónicas (NKEK) del {date}',
    hlCitizens: 'También los ciudadanos de lugares bajo sanciones o controles de exportación, vivan donde vivan',
    hip4More: 'Los mercados de resultados (HIP-4) pueden cerrarse además en otros lugares que Hyperliquid designe',
    venueList: 'Los lugares de la lista propia de {venue}',
    venueTerms: 'Los lugares de los términos propios de {venue}',
    eachTerms: 'Los lugares de los términos propios de cada plataforma',
  },
  source: {
    rxn: 'Jurisdicciones restringidas',
    sanctioned: 'Jurisdicciones sancionadas',
    terms: 'Términos de {venue}',
    list: 'Lista de {venue}',
    site: 'Sitio de {venue}',
    decision: {
      nkek: 'Resolución de la NKEK n.º {number} del {date}',
    },
    others: 'Términos de cada plataforma',
    checked: 'Verificado el {date}',
  },
  prevail: 'Los términos vigentes de cada plataforma prevalecen sobre esta tabla.',
  yours: 'Solo tú eres responsable de comprobar que las predicciones están permitidas donde estás.',
} satisfies Messages['predictCountries'];

export default predictCountries;
