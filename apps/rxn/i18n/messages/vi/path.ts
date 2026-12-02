import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Lộ trình Demo',
  of: '{n}/{total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Bước {n}/{total}: {title}',
  close: 'Đóng lộ trình Demo vĩnh viễn',
  fold: 'Thu gọn lộ trình Demo',
  folded: 'Lộ trình Demo',
  skip: 'Bỏ qua',
  done: 'xong',
  skipped: 'đã bỏ qua',
  steps: {
    trade: 'Giao dịch',
    stop: 'Cắt lỗ',
    exit: 'Thoát',
    plan: 'Kế hoạch',
    bot: 'Bot',
  },
  trade: {
    title: 'Giao dịch đầu tiên',
    do: 'Chọn số tiền, rồi Long hoặc Short.',
    why: 'Trước khi chạm, phiếu lệnh cho biết bạn có thể lỗ tối đa bao nhiêu và trả bao nhiêu.',
    go: 'Mở phiếu lệnh',
    glow: 'Đọc trước khi chạm',
  },
  stop: {
    title: 'Đừng để khoản lỗ lớn dần',
    do: 'Đặt cắt lỗ cho vị thế.',
    why: 'Nó chặn lỗ gần giá bạn chọn; khi giá chạy nhanh có thể khớp kém hơn chút.',
    at: 'Vị thế của bạn đóng ở {price}.',
    none: 'Hãy mở một giao dịch trước: bước 1.',
    go: 'Đặt cắt lỗ',
    change: 'Đổi cắt lỗ',
    glow: 'Cắt lỗ của bạn',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Vị thế của bạn',
  },
  exit: {
    title: 'Thoát lệnh',
    do: 'Đóng một nửa, rồi phần còn lại — ngay trên vị thế.',
    why: 'Đóng một nửa là chốt một phần kết quả; phần còn lại vẫn mở.',
    go: 'Mở vị thế của tôi',
    glow: 'Đóng một nửa hoặc tất cả',
  },
  plan: {
    title: 'Kế hoạch của riêng bạn',
    do: 'Ba dòng trước giao dịch tiếp theo.',
    why: 'Quyết định chỗ mình sai trước khi thị trường thử thách bạn.',
    lights: 'Biến động giá',
    lightsAbout: 'Giá đã đi về đâu trong 1 giờ, 4 giờ và một ngày. Điều đã xảy ra, không phải dự báo.',
    frame: '{frame, select, 1h {1 giờ} 4h {4 giờ} other {1 ngày}}',
    way: '{way, select, up {tăng} down {giảm} flat {đi ngang} other {chưa đọc}}',
    side: 'Phía',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Vì sao tôi vào lệnh',
    whys: {
      trend: 'Xu hướng',
      level: 'Mức giá',
      news: 'Tin tức',
      other: 'Khác',
    },
    wrong: 'Chỗ tôi sai',
    take: 'Chỗ tôi chốt',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard đóng theo giá thị trường ở đây; có thể khớp xa hơn.',
    keep: 'Lưu kế hoạch',
    kept: 'Đã lưu kế hoạch. Cắt lỗ và chốt lời đã nằm trên vị thế.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Đã lưu kế hoạch. Cắt lỗ đã nằm trên vị thế.',
    keptNoPosition: 'Đã lưu kế hoạch. Giao dịch tiếp theo có thể dùng nó.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Trình duyệt này không lưu kế hoạch: chỉ dùng trong lần truy cập này.',
    notKeptOnPosition: 'Cắt lỗ và chốt lời đã đặt trên vị thế, nhưng trình duyệt này không lưu kế hoạch.',
    notKeptOnPositionStop: 'Cắt lỗ đã đặt trên vị thế, nhưng trình duyệt này không lưu kế hoạch.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Giá đã được làm tròn theo bước giá của thị trường. Hãy kiểm tra rồi bấm lại.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Tiếp',
    change: 'Đổi',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Nếu chạm cắt lỗ, vị thế mất khoảng {usd}, đã gồm phí.',
    lossShare: 'Nếu chạm cắt lỗ, một lệnh mất khoảng {pct} quy mô, đã gồm phí.',
    problems: {
      price: 'Đang chờ giá…',
      wrong: 'Với long, cắt lỗ đặt dưới giá; với short, đặt trên giá.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard đóng vị thế trước mức cắt lỗ này. Hãy đặt cắt lỗ gần giá hơn.',
      take: 'Với long, chốt lời đặt trên giá; với short, đặt dưới giá.',
    },
  },
  bot: {
    title: 'Giao cho bot',
    do: 'Chạy một bot trong Demo.',
    doPlanTake: 'Một câu giao kế hoạch kèm cắt lỗ và chốt lời cho bot trong Demo.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Một câu giao kế hoạch kèm cắt lỗ cho bot trong Demo.',
    why: 'Bot chạy khi RXN đang mở — trước hết trên giấy.',
    sentence: 'Bot từ một câu',
    grid: 'Grid trong phiếu lệnh',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Mở Bot',
    say: '{side} {coin}, cắt lỗ {wrong}',
    sayTake: '{side} {coin}, cắt lỗ {wrong}, chốt lời {take}',
    sayTrend: '{side} {coin} khi xu hướng đồng thuận, cắt lỗ {wrong}',
    sayTrendTake: '{side} {coin} khi xu hướng đồng thuận, cắt lỗ {wrong}, chốt lời {take}',
    glow: 'Bot trong Demo',
  },
  end: {
    title: 'Năm trên năm',
    line: 'Sẵn sàng với tiền thật? Kết nối ví. Tài khoản Demo vẫn còn.',
    wallet: 'Kết nối ví',
    learn: 'Ví hoạt động thế nào',
    finish: 'Hoàn tất',
  },
  offer: {
    title: 'Mới với hợp đồng tương lai?',
    line: 'Năm bước ngắn trong Demo với {amount} tiền tập.',
    go: 'Bắt đầu Demo',
    close: 'Để sau',
  },
} satisfies Messages['path'];

export default path;
