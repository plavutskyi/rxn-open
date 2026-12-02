import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Тикет',
    simple: 'Простой',
    pro: 'Профи',
  },
  terms: '1× · изолированная',
  guard: '{on, select, yes {Guard включён} other {Guard выключен}}',
  noLiquidation: 'без ликвидации',
  guardTurnOn: 'Включить',
  amount: 'Сумма',
  free: 'Свободно {usd}',
  act: '{way, select, buy {Купить {coin}} sell {Продать {coin}} long {Лонг {coin}} close {Закрыть {coin}} other {Шорт {coin}}}',
  actFor: '{way, select, buy {Купить {coin} на {usd}} sell {Продать {coin} на {usd}} long {Лонг {coin} · {usd}} other {Шорт {coin} · {usd}}}',
  close: 'Закрыть {coin} · {usd}',
  lines: {
    lose: 'Больше всего можете потерять ≈ {usd}',
    loseAbout: 'С плечом 1× и изолированной маржой вы теряете не больше, чем вложили: {usd} вместе с комиссией за открытие.',
    noLiquidation: '{way, select, buy {У покупки} sell {У продажи} long {У лонга} other {У шорта}} с плечом 1× нет цены ликвидации, поэтому автоматический стоп не ставится.',
    guardAbout: '{way, select, buy {На покупке} sell {На продаже} long {На лонге} other {На шорте}} Guard закрывает позицию до ликвидации, но цена, которая скачет — на открытии, на новостях, — может пройти мимо него.',
    pay: 'Заплатите ≈ {usd}',
    payAbout: 'За открытие сейчас, по живой книге: комиссия Hyperliquid, комиссия RXN и то, что добавляет глубина книги для этого размера. Закрытие стоит примерно столько же; удержание — финансирование.',
    counting: 'Считаем по живой книге…',
    open: 'Биржа открыта до {time}',
    closed: 'Биржа закрыта до {time}: цена идёт за книгой, спред шире',
    hoursAbout: 'Hyperliquid торгует {coin} круглосуточно. Пока его биржа в США закрыта, цена идёт только за книгой Hyperliquid: спред шире, а открытие может перескочить стоп.',
  },
  held: 'У вас {coin} с плечом {leverage}×, {mode, select, cross {кросс} other {изолированная}}: эту позицию ведите в Профи.',
  passport: {
    about: 'О {coin}',
    what: 'Что это',
    future: '{stock, select, yes {Бессрочный фьючерс, а не акция: без владения и дивидендов} other {Бессрочный фьючерс: самой монеты у вас нет}}',
    listed: 'Кто вывел',
    price: 'Откуда цена',
    oracleDeployer: 'Оракул деплоера',
    oracleHyperliquid: 'Оракул Hyperliquid: медиана крупных бирж',
    growth: 'Режим роста',
    growthYes: 'Включён: ниже комиссии на этом рынке',
    holding: 'Сутки удержания {usd}',
    holdingPays: '{stock, select, yes {покупка платит ≈ {fee}, продажа получает} other {лонг платит ≈ {fee}, шорт получает}}',
    holdingGets: '{stock, select, yes {покупка получает ≈ {fee}, продажа платит} other {лонг получает ≈ {fee}, шорт платит}}',
  },
} satisfies Messages['simple'];

export default simple;
