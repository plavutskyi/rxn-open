import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Mode trading',
  live: 'Riil',
  demo: 'Simulasi',
  title: 'Trading dengan harga live memakai {amount} dana simulasi',
  elsewhere: 'Simulasi sedang terbuka di tab lain. Ketuk untuk memakainya di sini',
  details: 'Detail akun',
  guardNone: 'Guard <b>tidak perlu</b>',
} satisfies Messages['demo'];

export default demo;
