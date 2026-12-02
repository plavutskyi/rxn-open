import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'İşlem modu',
  live: 'Gerçek',
  demo: 'Demo',
  title: '{amount} demo parayla canlı fiyatlarda işlem yapın',
  elsewhere: 'Demo başka bir sekmede açık. Buraya almak için dokunun',
  details: 'Hesap ayrıntıları',
  guardNone: 'Guard <b>gerekmez</b>',
} satisfies Messages['demo'];

export default demo;
