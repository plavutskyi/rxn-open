import type { Messages } from '../index.ts';

/** Onde não dá para comprar uma previsão, como no `predictCountries.ts` inglês. */
const predictCountries = {
  ticket: 'Indisponível em alguns países',
  head: {
    venue: 'Plataforma',
    where: 'Indisponível em',
    source: 'Fonte',
  },
  rows: {
    rxn: 'Todas as previsões na RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, mercados de resultados HIP-4)',
    agg: 'AGG e cada plataforma abaixo',
  },
  places: {
    usTerritories: 'territórios dos EUA',
    ontario: 'Ontário (Canadá)',
    crimea: 'Crimeia',
    donetsk: 'região de Donetsk',
    luhansk: 'região de Luhansk',
    occupied: 'as regiões da Ucrânia ocupadas pela Rússia',
    russiaBelarus: 'Rússia e Belarus (na medida em que se apliquem sanções)',
    sanctioned: 'qualquer pessoa sob sanções',
    exportControls: 'lugares sob sanções ou controles de exportação',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'acesso restrito por decisão do regulador nacional de comunicações eletrônicas (NKEK) de {date}',
    hlCitizens: 'Também os cidadãos de lugares sob sanções ou controles de exportação, onde quer que vivam',
    hip4More: 'Os mercados de resultados (HIP-4) também podem ser fechados em outros lugares que a Hyperliquid designar',
    venueList: 'Os lugares da lista da própria {venue}',
    venueTerms: 'Os lugares dos termos da própria {venue}',
    eachTerms: 'Os lugares dos termos de cada plataforma',
  },
  source: {
    rxn: 'Jurisdições Restritas',
    sanctioned: 'Jurisdições sancionadas',
    terms: 'Termos da {venue}',
    list: 'Lista da {venue}',
    site: 'Site da {venue}',
    decision: {
      nkek: 'Resolução da NKEK nº {number} de {date}',
    },
    others: 'Termos de cada plataforma',
    checked: 'Verificado em {date}',
  },
  prevail: 'Os termos vigentes de cada plataforma prevalecem sobre esta tabela.',
  yours: 'Só você é responsável por confirmar que previsões são permitidas onde você está.',
} satisfies Messages['predictCountries'];

export default predictCountries;
