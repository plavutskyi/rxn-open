import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Russian: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Не отправлено: доли комиссии RXN для {who} в сумме {total} % — выше потолка {limit} %, заданного на этом сайте. Без них эти доли пропали бы незаметно. Закрыть позицию и продать то, что у вас есть, можно и сейчас.',
    whole: 'Не отправлено: доли комиссии RXN для {who} в сумме {total} % — больше всей комиссии. Без них эти доли пропали бы незаметно. Закрыть позицию и продать то, что у вас есть, можно и сейчас.',
    split: 'Ордера, которые закрывают, отправлены без долей; ордера, которые открывают, удержаны. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'автора',
    agent: 'создателя агента',
    partner: 'партнёра',
    order: 'этого ордера',
    two: '{a} и {b}',
    three: '{a}, {b} и {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
