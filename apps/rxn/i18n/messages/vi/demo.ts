import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Chế độ giao dịch',
  live: 'Thật',
  demo: 'Demo',
  title: 'Giao dịch với giá thật bằng {amount} tiền demo',
  elsewhere: 'Demo đang mở ở một tab khác. Nhấn để dùng tại đây',
  details: 'Chi tiết tài khoản',
  guardNone: 'Guard <b>không cần</b>',
} satisfies Messages['demo'];

export default demo;
