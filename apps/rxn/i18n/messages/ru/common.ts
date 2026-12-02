import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'Страница не найдена | RXN',
    heading: 'Страница не найдена',
    line: 'Такого адреса на rxn.gg нет. Попробуйте один из разделов ниже.',
    terminal: 'Открыть терминал',
    markets: 'Рынки',
    docs: 'Документация',
    home: 'Главная',
  },
  wallet: {
    declined: 'Вы отклонили запрос в кошельке.',
    silent: 'Кошелёк не ответил.',
  },
} satisfies Messages['common'];

export default common;
