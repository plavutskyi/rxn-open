import type { Messages } from '../index.ts';

/** Mức giá trên biểu đồ terminal: nơi giá đã quay đầu, biên độ ngày, đường xu hướng và lệnh lớn trong sổ lệnh. */
const levels = {
  label: 'Mức giá',
  show: 'Mức giá trên biểu đồ',
  head: 'Nơi giá đã từng quay đầu, biên độ trong ngày, đường xu hướng và lệnh lớn trong sổ lệnh. Là những gì giá đã làm, không phải dự báo.',
  kinds: {
    levels: 'Mức giá',
    day: 'Cao nhất và thấp nhất ngày',
    lines: 'Đường xu hướng',
    big: 'Lệnh lớn',
  },
  hints: {
    levels: 'Những mức giá đã quay đầu ít nhất hai lần, trên nến 1 giờ, 4 giờ và 1 ngày: hai mức gần nhất phía trên và phía dưới.',
    day: 'Hôm nay từ 00:00 UTC, theo cách Hyperliquid tính ngày.',
    lines: 'Đường nghiêng đi qua ba điểm quay đầu. Biểu đồ cho thấy vị trí hiện tại của nó.',
    big: 'Một mức trong sổ lệnh lớn gấp nhiều lần các mức khác, cách giá trong vòng {pct}.',
  },
  line: {
    level: 'Mức giá · {n, plural, other {# lần chạm}}',
    dayHigh: 'Cao nhất ngày',
    dayLow: 'Thấp nhất ngày',
    support: 'Hỗ trợ xu hướng {arrow}',
    resistance: 'Kháng cự xu hướng {arrow}',
    bid: 'Lệnh mua lớn {usd} · {pct} · {age}',
    ask: 'Lệnh bán lớn {usd} · {pct} · {age}',
    bidCard: 'Lệnh mua lớn {usd}',
    askCard: 'Lệnh bán lớn {usd}',
  },
  age: {
    under: '<1 phút',
    m: '{m} phút',
    hm: '{h} giờ {m} phút',
  },
  touches: '{n, plural, other {# lần chạm}}',
  stands: 'đứng {age}',
  eats: '≈{age} giao dịch thông thường',
  now: 'Đang trên biểu đồ',
  pick: 'Hiển thị gì',
  states: {
    off: 'Bật để xem các mức giá của thị trường này.',
    reading: 'Đang đọc nến…',
    waiting: 'Ưu tiên giao dịch: mức giá sẽ có ngay.',
    thin: 'Thị trường này có quá ít giao dịch để tính mức giá.',
    few: 'Thị trường này chưa đủ lịch sử để tính mức giá.',
    failed: 'Hyperliquid không phản hồi. Đang thử lại.',
    none: 'Không có mức giá nào gần giá hiện tại.',
    noBig: 'Hiện không có lệnh lớn nào gần giá.',
    noBook: 'Mở sổ lệnh của thị trường này để xem lệnh lớn.',
  },
  frames: {
    h1: '1 giờ',
    h4: '4 giờ',
    d1: '1 ngày',
  },
} satisfies Messages['levels'];

export default levels;
