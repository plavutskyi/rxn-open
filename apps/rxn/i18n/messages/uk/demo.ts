import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Режим торгівлі',
  live: 'Наживо',
  demo: 'Демо',
  title: 'Торгуйте на живих цінах із {amount} демо-коштів',
  elsewhere: 'Демо відкрите в іншій вкладці. Натисніть, щоб перейти сюди',
  details: 'Деталі рахунку',
  guardNone: 'Guard <b>не потрібен</b>',
} satisfies Messages['demo'];

export default demo;
