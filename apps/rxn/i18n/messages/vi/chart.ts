import type { Messages } from '../index.ts';

const chart = {
  label: 'Biểu đồ {market}',
  tickLine: 'Đường tick {market}',

  intervals: {
    seconds: 'Giây',
    minutes: 'Phút',
    hours: 'Giờ',
    days: 'Ngày trở lên',
    trades: 'Theo số giao dịch',
    tick: 'Tick',
    tickLabel: 'Đường tick',
    all: 'Tất cả khung thời gian',
    pin: 'Ghim {interval}',
    unpin: 'Bỏ ghim {interval}',
  },

  settings: {
    label: 'Cài đặt biểu đồ',
    volume: 'Khối lượng',
    funding: 'Funding',
    interest: 'Hợp đồng mở (OI)',
    grid: 'Lưới',
    spot: 'Mức giá spot',
    candles: 'Nến',
    scale: 'Thang giá',
    colours: 'Màu sắc',
    zone: 'Múi giờ',
    device: 'Thiết bị này',
    styles: {
      candles: 'Nến',
      hollow: 'Nến rỗng',
      bars: 'Thanh',
      line: 'Đường',
    },
    scales: {
      linear: 'Lin.',
      log: 'Log.',
      percent: '%',
    },
    colors: {
      mint: 'Xanh bạc hà và cam',
      classic: 'Xanh ngọc và hồng',
      contrast: 'Xanh dương và hổ phách',
      mono: 'Trắng và xám',
    },
    zones: {
      utc: 'UTC',
      newYork: 'New York',
      chicago: 'Chicago',
      london: 'London',
      kyiv: 'Kyiv',
      dubai: 'Dubai',
      singapore: 'Singapore',
      hongKong: 'Hong Kong',
      tokyo: 'Tokyo',
      sydney: 'Sydney',
    },
  },

  layers: {
    label: 'Đường trên biểu đồ',
    labelHidden: 'Đường trên biểu đồ: ẩn {n}',
    head: 'Những gì của tài khoản bạn hiển thị trên nến. Ẩn ở đây thì vẫn còn trong Vị thế và Lệnh.',
    kinds: {
      position: 'Vị thế và PnL',
      orders: 'Lệnh, TP và SL',
      liquidation: 'Thanh lý',
      guard: 'Guard',
    },
    fills: 'Lệnh mua bán của tôi',
    tags: 'Nhãn',
    tagStyles: { compact: 'Gọn', full: 'Đầy đủ' },
    showAll: 'Hiện tất cả',
    hideAll: 'Ẩn tất cả',
  },

  menu: {
    label: 'Menu biểu đồ',
    order: 'Đặt lệnh tại {price}',
    notLive: 'Dữ liệu biểu đồ không phải trực tiếp.',
    alert: 'Cảnh báo tại {price}',
    removeAlert: 'Xóa cảnh báo tại {price}',
    blocked: 'Thông báo bị chặn trên trình duyệt này.',
    reading: 'Đang đọc thị trường…',
    copy: 'Sao chép {price}',
    copied: 'Đã chép',
    reset: 'Đặt lại khung nhìn',
  },

  alertAbove: 'Trên',
  alertBelow: 'Dưới',

  tick: {
    lastPrice: 'Giá gần nhất {market}',
    lastPriceAt: 'Giá gần nhất {market}, {price}',
    entry: 'Vào',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Thanh lý',
  },

  bigTrades: {
    label: 'Giao dịch lớn, từ {threshold} trở lên',
    title: 'Giao dịch lớn',
    from: '{threshold}+',
    seconds: '{n}s',
    minutes: '{n}p',
    hours: '{n}h',
  },
  draft: { buy: 'Mua', sell: 'Bán', shown: 'Bản nháp lệnh', hide: 'Ẩn', guard: 'Guard sau khi gửi' },
} satisfies Messages['chart'];

export default chart;
