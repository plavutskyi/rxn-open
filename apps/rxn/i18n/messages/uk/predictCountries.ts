import type { Messages } from '../index.ts';

/** Де прогноз не купити, як англійський `predictCountries.ts`. */
const predictCountries = {
  ticket: 'Недоступно в деяких країнах',
  head: {
    venue: 'Майданчик',
    where: 'Недоступно в',
    source: 'Джерело',
  },
  rows: {
    rxn: 'Усі прогнози на RXN',
    hyperliquid: 'Hyperliquid (перпи, спот, HIP-3, ринки подій HIP-4)',
    agg: 'AGG і кожен майданчик нижче',
  },
  places: {
    usTerritories: 'території США',
    ontario: 'Онтаріо (Канада)',
    crimea: 'Крим',
    donetsk: 'Донецька область',
    luhansk: 'Луганська область',
    occupied: 'окуповані Росією регіони України',
    russiaBelarus: 'Росія й Білорусь (наскільки діють санкції)',
    sanctioned: 'будь-хто під санкціями',
    exportControls: 'місця під санкціями чи експортним контролем',
  },
  placeNote: '{places}: {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'доступ обмежено за рішенням національного регулятора електронних комунікацій (НКЕК) від {date}',
    hlCitizens: 'Також громадяни місць під санкціями чи експортним контролем, де б вони не проживали',
    hip4More: 'Ринки подій (HIP-4) можуть бути закриті й в інших місцях, які визначить Hyperliquid',
    venueList: 'Місця з власного списку {venue}',
    venueTerms: 'Місця з власних умов {venue}',
    eachTerms: 'Місця з власних умов кожного майданчика',
  },
  source: {
    rxn: 'Юрисдикції з обмеженнями',
    sanctioned: 'Санкційні юрисдикції',
    terms: 'Умови {venue}',
    list: 'Список {venue}',
    site: 'Сайт {venue}',
    decision: {
      nkek: 'Постанова НКЕК № {number} від {date}',
    },
    others: 'Умови кожного майданчика',
    checked: 'Звірено {date}',
  },
  prevail: 'Чинні умови майданчика переважають цю таблицю.',
  yours: 'Лише ви відповідаєте за те, чи дозволені прогнози там, де ви є.',
} satisfies Messages['predictCountries'];

export default predictCountries;
