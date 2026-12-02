import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: '交易模式',
  live: '实盘',
  demo: '模拟',
  title: '用 {amount} 模拟资金，以实时价格交易',
  elsewhere: '模拟交易已在另一个标签页中打开。点按即可在此继续',
  details: '账户详情',
  guardNone: 'Guard <b>无需</b>',
} satisfies Messages['demo'];

export default demo;
