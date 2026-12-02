import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Cách khớp',
  passive: 'Thụ động',
  balanced: 'Cân bằng',
  urgent: 'Khẩn',
  risk: { mayNot: 'Có thể không khớp', after: 'Thị trường sau {s} giây', now: 'Khớp ngay' },
  line: '{risk} · phí RXN {usd}',
  sum: { thin: 'Sổ lệnh mỏng', pastCap: 'Chênh lệch rộng' },
  thin: 'Sổ lệnh quá mỏng',
  pastCap: 'Chênh lệch giá rộng hơn {cap}',
  noExits: 'Cân bằng không kèm TP/SL hay khối lượng theo rủi ro',
  about: 'Về ba cách khớp',
  aboutText: 'Cùng một lệnh, ba cách khớp, mỗi cách được tính cho khối lượng của bạn trên sổ lệnh hiện tại: giá khớp, phí Hyperliquid và phí RXN, tổng từ giá giữa. Thụ động: một lệnh post only ở giá mua tốt nhất (giá bán tốt nhất khi bán) — phí maker của Hyperliquid; lệnh chờ và có thể không bao giờ khớp nếu giá đi xa. Cân bằng: Chase — post only ở giá tốt nhất, theo nó tới {cap}, khi trang này còn mở; sau {s} giây phần còn lại vào lệnh thị trường, không bao giờ vượt giá đó. Khẩn: lệnh thị trường ngay, trong {slip} quanh giá giữa. Đây là so sánh, không phải lời khuyên: sổ lệnh luôn biến động. Lựa chọn được lưu trên thiết bị này.',
  button: {
    way: '{way, select, reduce {Giảm} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Cân bằng: không TP/SL',
  },
  allIn: 'Tổng phí {price}',
  press: {
    STALE: 'Sổ lệnh không cập nhật: chưa có giá để đặt lệnh. Bấm lại khi sổ lệnh cập nhật.',
    MOVED: 'Giá tốt nhất đã đổi kể từ khi dòng được hiển thị. Kiểm tra rồi bấm lại.',
    NO_PRICE: 'Chưa có giá tốt nhất để đặt lệnh. Bấm lại sau giây lát.',
  },
} satisfies Messages['smart'];

export default smart;
