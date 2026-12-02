import type { Messages } from '../index.ts';

/** Где прогноз не купить, как в английском `predictCountries.ts`. */
const predictCountries = {
  ticket: 'Недоступно в некоторых странах',
  head: {
    venue: 'Площадка',
    where: 'Недоступно в',
    source: 'Источник',
  },
  rows: {
    rxn: 'Все прогнозы на RXN',
    hyperliquid: 'Hyperliquid (перпы, спот, HIP-3, рынки событий HIP-4)',
    agg: 'AGG и каждая площадка ниже',
  },
  places: {
    usTerritories: 'территории США',
    ontario: 'Онтарио (Канада)',
    crimea: 'Крым',
    donetsk: 'Донецкая область',
    luhansk: 'Луганская область',
    occupied: 'оккупированные Россией регионы Украины',
    russiaBelarus: 'Россия и Беларусь (в той мере, в какой действуют санкции)',
    sanctioned: 'любой, кто под санкциями',
    exportControls: 'места под санкциями или экспортным контролем',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'доступ ограничен по решению национального регулятора электронных коммуникаций (НКЭК) от {date}',
    hlCitizens: 'Также граждане мест под санкциями или экспортным контролем, где бы они ни жили',
    hip4More: 'Рынки событий (HIP-4) могут быть закрыты и в других местах, которые определит Hyperliquid',
    venueList: 'Места из собственного списка {venue}',
    venueTerms: 'Места из собственных условий {venue}',
    eachTerms: 'Места из собственных условий каждой площадки',
  },
  source: {
    rxn: 'Ограниченные юрисдикции',
    sanctioned: 'Санкционные юрисдикции',
    terms: 'Условия {venue}',
    list: 'Список {venue}',
    site: 'Сайт {venue}',
    decision: {
      nkek: 'Постановление НКЭК № {number} от {date}',
    },
    others: 'Условия каждой площадки',
    checked: 'Сверено {date}',
  },
  prevail: 'Действующие условия площадки важнее этой таблицы.',
  yours: 'Только вы отвечаете за то, разрешены ли прогнозы там, где вы находитесь.',
} satisfies Messages['predictCountries'];

export default predictCountries;
