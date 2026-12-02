/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Giao dịch',
  lead: 'Giao dịch của chính bạn, mỗi giao dịch kèm thị trường lúc vào lệnh.',
  device: 'Ghi chú của bạn chỉ lưu trên thiết bị này.',
  empty: 'Không có giao dịch nào của bạn trong 30 ngày qua.',
  more: 'Xem thêm',
  open: 'Đang mở',
  capped: 'Hyperliquid chỉ trả 2.000 lần khớp gần nhất: giao dịch cũ hơn không có ở đây.',
  partial: 'Một phần dữ liệu thị trường chưa tải được: các mục đó ghi «Chưa đọc».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'chưa gồm funding',
  noFunding: 'Một phần funding không tải được: các giao dịch đó đã trừ phí, chưa gồm funding. Sẽ tải ở lần truy cập sau.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Đang tải funding: đến lúc đó, kết quả là sau phí.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Một số thị trường của các sàn khác: sau phí, chưa gồm funding — Hyperliquid không trả đầy đủ funding của chúng.',
  entry: 'Giá vào',
  funding: 'Funding',
  fundingRate: '{rate} mỗi giờ',
  trend: 'Xu hướng',
  frames: {
    h1: '1 giờ',
    h4: '4 giờ',
    d1: '1 ngày',
  },
  way: {
    up: 'Tăng',
    down: 'Giảm',
    flat: 'Đi ngang',
    unread: 'Chưa đọc',
  },
  align: {
    with: 'Thuận xu hướng',
    against: 'Ngược xu hướng',
    mixed: 'Lẫn lộn',
    unread: 'Chưa đọc',
  },
  checks: {
    AGAINST_TREND: 'Ngược xu hướng',
    REENTRY_AFTER_GUARD: 'Vào lại sau Guard',
    TOPUP_AFTER_LIMIT: 'Nạp tiền sau giới hạn ngày',
    OVERNIGHT: 'Giữ qua đêm',
  },
  plan: 'Kế hoạch',
  noPlan: 'Không có kế hoạch',
  why: {
    trend: 'Xu hướng',
    level: 'Mức giá',
    news: 'Tin tức',
    other: 'Khác',
  },
  planLine: '{why} · cắt lỗ {stop} · rủi ro {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Kết quả',
  resultLine: {
    funded: 'PnL {pnl} · phí {fees} · funding {funding}',
    reading: 'PnL {pnl} · phí {fees} · funding đang tải',
    unread: 'PnL {pnl} · phí {fees} · funding chưa tải được',
    hip3: 'PnL {pnl} · phí {fees} · Hyperliquid không trả đầy đủ funding của thị trường này',
  },
  news: 'Tin tức giờ đó',
  noNews: 'Không có tin giờ đó',
  note: 'Ghi chú của tôi',
  add: 'Thêm ghi chú',
  edit: 'Sửa',
  save: 'Lưu',
  cancel: 'Hủy',
  placeholder: 'Vì sao tôi vào lệnh, tôi đã thấy gì',
  notSaved: 'Trình duyệt này không lưu gì: ghi chú chỉ còn trong lượt truy cập này.',
  mirror: {
    title: 'Tuần này',
    with: 'Thuận xu hướng',
    against: 'Ngược xu hướng',
    afterGuard: 'Sau Guard',
    kept: 'Giữ kế hoạch',
    broken: 'Phá kế hoạch',
    mixed: 'Lẫn lộn',
    unread: 'Chưa đọc',
    closed: 'Đã đóng',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} chưa gồm funding',
    reading: 'đang tải funding',
    planPending: 'sau khi tải funding',
    open: 'Đang mở',
    none: 'Tuần này chưa có giao dịch nào đóng.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Không tính: {count} giao dịch đóng tuần này nhưng mở hơn 30 ngày trước hoặc trước lần khớp cũ nhất đã đọc.',
    before: 'Hyperliquid chỉ trả 2.000 lần khớp gần nhất: phần tuần này trước {date} không được tính.',
    about: 'Cách tính tuần',
    about1: 'Thuận xu hướng: lúc vào lệnh, 1 giờ, 4 giờ và 1 ngày đều đi theo hướng giao dịch. Ngược: cả ba ngược lại. Lẫn lộn: phần còn lại.',
    about2: 'Sau Guard: mở sau khi Guard đã đóng cùng thị trường và cùng chiều hai lần trong 6 giờ.',
    about3: 'Giao dịch đóng trong tuần này, từ thứ Hai đến Chủ nhật theo đồng hồ thiết bị này, và kết quả sau phí và funding.',
    about3Fees: 'Giao dịch đóng trong tuần này, từ thứ Hai đến Chủ nhật theo đồng hồ thiết bị này, và kết quả sau phí; funding chỉ ở chỗ đã tải.',
    about4: 'Xu hướng là những gì giá đã làm, không phải dự báo.',
    // {times}: «1.5».
    about5: 'Phá kế hoạch: giao dịch mở theo kế hoạch vượt quy mô kế hoạch, hoặc lỗ hơn {times}× rủi ro kế hoạch.',
  },
};

export default journal;
