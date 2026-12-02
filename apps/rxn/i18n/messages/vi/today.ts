/**
 * Today, rxn.gg/today, in this language: every key of `en/today.ts`, the same values in braces. Plain words,
 * never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Hôm nay: nên theo dõi gì trên thị trường',
  metaDescription: 'Thị trường trong một dòng, sự kiện hôm nay và ngày mai, các thị trường đáng xem. Chọn từ một đến ba thị trường để theo dõi trong ngày.',
  title: 'Hôm nay',
  lead: 'Thị trường trong một dòng, sự kiện trong ngày và các thị trường đáng xem. Chọn từ một đến ba thị trường để theo dõi trong ngày.',
  // {time}: «09:14».
  readAt: 'Đọc lúc {time}',
  readAgain: 'Đọc lại',
  reading: 'Đang đọc thị trường…',
  offline: 'Mất kết nối với Hyperliquid: số liệu sẽ trở lại khi có kết nối.',
  fullScreener: 'Bộ lọc đầy đủ',
  mood: {
    label: 'Thị trường',
    up: 'Phần lớn thị trường đang tăng',
    down: 'Phần lớn thị trường đang giảm',
    mixed: 'Không có hướng chung',
    selective: 'hôm nay hãy chọn lọc',
    // {pct}: «62%».
    breadth: '{pct} thị trường đang tăng',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Nhiều người cược tăng nhất: {market}, phe Long trả {rate} mỗi giờ',
    fundingShorts: 'Nhiều người cược giảm nhất: {market}, phe Short trả {rate} mỗi giờ',
  },
  events: {
    label: 'Sự kiện',
    none: 'Hôm nay và ngày mai không có công bố hay báo cáo nào theo lịch',
    failed: 'Không đọc được sự kiện trong ngày.',
    retry: 'Thử lại',
    cpi: 'Lạm phát Mỹ (CPI)',
    jobs: 'Báo cáo việc làm Mỹ',
    fomc: 'Quyết định lãi suất của Fed',
    eia: 'Tồn kho dầu thô Mỹ',
    opec: 'Cuộc họp OPEC',
    // {market}: «NVDA».
    earnings: 'Báo cáo kết quả {market}',
    // {n}: «2».
    more: '+{n} sự kiện khác',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'hôm nay',
    tomorrow: 'ngày mai',
    // {time}: «16:30».
    todayAt: 'hôm nay lúc {time}',
    tomorrowAt: 'ngày mai lúc {time}',
    pre: 'trước giờ mở cửa thị trường Mỹ',
    post: 'sau giờ đóng cửa thị trường Mỹ',
    todayPre: 'hôm nay trước giờ mở cửa thị trường Mỹ',
    todayPost: 'hôm nay sau giờ đóng cửa thị trường Mỹ',
    tomorrowPre: 'ngày mai trước giờ mở cửa thị trường Mỹ',
    tomorrowPost: 'ngày mai sau giờ đóng cửa thị trường Mỹ',
  },
  picks: {
    title: 'Đáng xem hôm nay',
    note: 'Xếp theo độ sôi động: khối lượng, biến động giá, phí funding và mức giá. Không phải tín hiệu mua hay bán.',
    empty: 'Thị trường đang yên ắng: hiện chưa có gì nổi bật. Chọn lọc cũng là một kế hoạch.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Công bố kết quả kinh doanh {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Đang cao hơn {pct} so với một mức giá đã chạm {n, plural, other {# lần}}',
      levelAbove: 'Đang thấp hơn {pct} so với một mức giá đã chạm {n, plural, other {# lần}}',
      levelAt: 'Đang nằm ngay tại một mức giá đã chạm {n, plural, other {# lần}}',
      // {rate}: «0.031%».
      crowdedShort: 'Nhiều người kỳ vọng giá giảm: phe Short trả {rate} mỗi giờ',
      crowdedLong: 'Nhiều người kỳ vọng giá tăng: phe Long trả {rate} mỗi giờ',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'Tăng {pct} trong 24 giờ, khối lượng {volume}',
      moveDown: 'Giảm {pct} trong 24 giờ, khối lượng {volume}',
      // {pct}: «5.2%».
      ownUp: 'Đi đường riêng: hôm nay mạnh hơn BTC {pct}',
      ownDown: 'Đi đường riêng: hôm nay yếu hơn BTC {pct}',
      // {x}: «3.1».
      burst: 'Khối lượng lúc này gấp {x} lần nhịp thường lệ',
      // {volume}: «$310M».
      busy: 'Một trong những thị trường sôi động nhất hôm nay: khối lượng {volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'Đà tăng bị phá vỡ dưới {price}',
      fall: 'Đà giảm bị phá vỡ trên {price}',
      support: 'Mức giá bị phá vỡ dưới {price}',
      resistance: 'Mức giá bị phá vỡ trên {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: '4 giờ qua: {low} – {high}',
    },
    edgeWhy: {
      rise: 'giá thấp nhất trong 4 giờ qua',
      fall: 'giá cao nhất trong 4 giờ qua',
      support: 'mép dưới của mức giá',
      resistance: 'mép trên của mức giá',
    },
    edgeWait: 'Đang đọc nến…',
    edgeNone: 'Chưa có ranh giới rõ ràng',
    add: 'Thêm vào hôm nay',
    added: 'Đã có trong danh sách hôm nay',
    // {max}: «3».
    full: 'Danh sách đã đầy ({max})',
    details: 'Chi tiết',
    figures: {
      volume: 'Khối lượng 24 giờ',
      funding: 'Phí funding mỗi giờ',
      oi: 'Hợp đồng mở',
      activity: 'Điểm sôi động',
      range: 'Biên độ trong ngày',
    },
    open: 'Mở trong terminal',
    // {market}: «NVDA».
    chart: '{market}: giá trong 24 giờ qua',
  },
  list: {
    title: 'Danh sách hôm nay',
    // {n}: «2»; {max}: «3».
    count: '{n}/{max}',
    empty: 'Thêm từ một đến ba thị trường ở trên. Chúng được ghim bằng ★ trong terminal và trên Bàn Scalp của thiết bị này.',
    pinned: 'Đã ghim bằng ★ trong terminal và trên Bàn Scalp của thiết bị này.',
    // {n}: «5».
    many: 'Danh sách của bạn có {n} thị trường: một ngày sẽ tốt hơn với một đến ba.',
    // {market}: «NVDA».
    remove: 'Xóa {market}',
    start: 'Bắt đầu trong terminal',
    desk: 'Mở Bàn Scalp',
  },
  rules: {
    title: 'Quy tắc của tôi hôm nay',
    connect: 'Kết nối ví để xem quy tắc của bạn: chúng được lưu riêng cho từng ví trên thiết bị này.',
  },
  disclaimer: 'Số liệu là dữ liệu trực tiếp của Hyperliquid, do bộ máy của RXN tính toán. Không phải lời khuyên mua hay bán; không hứa hẹn bất kỳ kết quả nào.',
};

export default today;
