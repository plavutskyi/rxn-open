import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Лише ізольована',
    reduceOnly: 'Лише зменшення',
    notPermitted: 'Немає допуску',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Зовнішньої ціни немає: оракул — середнє власної ціни маркування за 8 годин, тож фінансування може різко йти проти переповненого боку.',
    hyperpTerms: 'Лише ізольована маржа, плече до {lev}.',
    isolated: 'На цьому ринку Hyperliquid приймає лише ізольовану маржу.',
    strict: 'Лише ізольована маржа, і забрати її не можна, доки позицію не закрито.',
    reduceOnly: 'На {dex} цей рахунок може лише зменшувати позиції: інші ордери не пройдуть.',
    removed: '{dex} приймає ордери лише від рахунків, які допустив деплоєр, а допуск цього рахунку знято.',
    notApproved: '{dex} приймає ордери лише від рахунків, які допустив деплоєр, а цього рахунку в списку немає.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'Крос-маржа на цьому ринку недоступна: Hyperliquid приймає тут лише ізольовану.',
    marginStays: 'Забрати маржу з цієї позиції не можна: вона повертається, коли позиція закривається.',
  },
  send: {
    reduceOnly: 'Іде як «Лише зменшення»: на {dex} цей рахунок може лише зменшувати, тож ордер не відкриє позицію понад наявну.',
    rest: 'Іде як «Лише зменшення»: закриває наявну позицію, а частина понад неї не відкривається.',
    unread: 'Іде як «Лише зменшення»: позицію не прочитано, тож ордер лише закриває наявне.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'Ордер, що відкриває {coin}, не надіслано, бо на {dex} цей рахунок може лише зменшувати; решта дії пішла.',
    notApproved: 'Ордер, що відкриває {coin}, не надіслано, бо {dex} не допустив цей рахунок; решта дії пішла.',
    removed: 'Ордер, що відкриває {coin}, не надіслано, бо {dex} зняв допуск цього рахунку; решта дії пішла.',
    cross: 'Ордер, що відкриває {coin}, не надіслано, бо Hyperliquid приймає на цьому ринку лише ізольовану маржу; решта дії пішла.',
    other: 'Ордер, що відкриває {coin}, не надіслано, бо власні правила Hyperliquid його тут не приймають; решта дії пішла.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Маржа',
    cross: 'Крос на всіх ринках',
    isolated: 'Лише ізольована',
    mixed: 'Крос на {cross} з {n, plural, one {# ринку} few {# ринків} many {# ринків} other {# ринку}}',
    rest: 'на решті — лише ізольована',
    about: 'На майданчику HIP-3 деплоєр вмикає крос-маржу для кожного ринку окремо.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Стоїть на межі ціни',
    heldNote: 'За межею його ордери не виконуються; він продовжить, коли ціна повернеться.',
    waiting: 'Чекає на тригер',
  },
} satisfies Messages['venueRules'];

export default venueRules;
