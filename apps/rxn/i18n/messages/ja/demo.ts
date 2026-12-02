import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: '取引モード',
  live: '本番',
  demo: 'デモ',
  title: '{amount}のデモ資金でリアルタイム価格の取引',
  elsewhere: 'デモ取引は別のタブで開いています。押すとここで続けられます',
  details: '口座の詳細',
  guardNone: 'Guard <b>不要</b>',
} satisfies Messages['demo'];

export default demo;
