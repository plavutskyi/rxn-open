import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Режим торговли',
  live: 'Реал',
  demo: 'Демо',
  title: 'Торгуйте на живых ценах с демо-балансом {amount}',
  elsewhere: 'Демо открыто в другой вкладке. Нажмите, чтобы перенести сюда',
  details: 'Детали счёта',
  guardNone: 'Guard <b>не нужен</b>',
} satisfies Messages['demo'];

export default demo;
