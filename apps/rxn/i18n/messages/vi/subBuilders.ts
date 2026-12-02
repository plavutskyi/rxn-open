import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Vietnamese: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Chưa gửi: phần phí RXN dành cho {who} cộng lại là {total}%, vượt mức trần {limit}% đặt cho trang này. Nếu gửi mà không có chúng, các phần này sẽ mất đi mà không ai thấy. Đóng vị thế và bán phần bạn đang giữ vẫn được.',
    whole: 'Chưa gửi: phần phí RXN dành cho {who} cộng lại là {total}%, nhiều hơn toàn bộ phí. Nếu gửi mà không có chúng, các phần này sẽ mất đi mà không ai thấy. Đóng vị thế và bán phần bạn đang giữ vẫn được.',
    split: 'Các lệnh đóng đã được gửi, không kèm các phần này; các lệnh mở bị giữ lại. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'tác giả',
    agent: 'người tạo agent',
    partner: 'đối tác',
    order: 'lệnh này',
    two: '{a} và {b}',
    three: '{a}, {b} và {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
