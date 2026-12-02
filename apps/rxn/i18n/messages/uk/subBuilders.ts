import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Ukrainian: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Не надіслано: частки комісії RXN для {who} разом {total} %, це понад стелю {limit} %, задану на цьому сайті. Без них ці частки зникли б непомітно. Закрити позицію й продати те, що маєте, можна й зараз.',
    whole: 'Не надіслано: частки комісії RXN для {who} разом {total} %, це більше за всю комісію. Без них ці частки зникли б непомітно. Закрити позицію й продати те, що маєте, можна й зараз.',
    split: 'Ордери, що закривають, надіслано без часток; ордери, що відкривають, утримано. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'автора',
    agent: 'творця агента',
    partner: 'партнера',
    order: 'цього ордера',
    two: '{a} і {b}',
    three: '{a}, {b} і {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
