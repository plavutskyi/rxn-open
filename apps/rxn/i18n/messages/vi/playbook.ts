import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Vietnamese: the card of a HIP-3 position before an event that can jump past a stop,
 * its numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor the Guard
 * protects from a gap. No promise.
 */
const playbook = {
  name: 'Kịch bản',
  about: 'Về kịch bản này',
  head: '{event}',
  liquidates: 'Ở {leverage}×, giá đi ngược {move} sẽ thanh lý vị thế',
  noLiquidation: 'Không có giá thanh lý với ký quỹ này',
  guard: 'Guard {price} · cách {move}',
  guardOff: 'Guard đang tắt',
  stop: 'Stop {price} · cách {move}',
  gap: 'Stop và Guard không bảo vệ khỏi gap: nếu giá nhảy qua chúng, lệnh có thể khớp rất xa mức đã đặt hoặc không khớp.',
  internal: '{from} – {until}: giá của chính cổ phiếu bị đóng băng, nên trên XYZ {coin} chỉ chạy theo giao dịch trên Hyperliquid — và có thể nhảy khi giá đó quay lại.',
  within: 'Giá trị vị thế gấp {leverage}× ký quỹ: trong mức ≤{cap}× RXN khuyên cho sự kiện này.',
  reduced: 'Đã giảm cho sự kiện này. Vẫn ở {leverage}×: ký quỹ giảm cùng giá trị, nên đóng thêm cũng không hạ được.',
  reduce: 'Giảm về {cap}×',
  moveStop: 'Kéo stop lại gần',
  addStop: 'Đặt stop',
  keep: 'Giữ nguyên',
  kept: 'Đã giữ nguyên.',
  change: 'Đổi',
  advice: 'Khuyến nghị của RXN, không phải dự báo: tối đa {cap}× qua sự kiện này. Thẻ không tự làm gì: mỗi thao tác là một lệnh bạn xem lại trước, và không thao tác nào tăng vị thế.',
  sources: 'Nguồn: <sources></sources>. Giờ theo múi giờ của bạn.',
  reduceReview: {
    title: 'Giảm {coin} về {cap}×?',
    what: 'Đóng {size} {coin} theo giá thị trường. Chỉ giảm: lệnh chỉ có thể làm vị thế nhỏ đi.',
    left: 'Còn lại {size} {coin}, trị giá {value} — gấp {leverage}× ký quỹ hiện tại {margin}. Phí khoảng {fee}.',
    whole: 'Đó là toàn bộ vị thế: phần còn lại sẽ nhỏ hơn một lot. Phí khoảng {fee}.',
    act: 'Giảm',
  },
  stopReview: {
    title: 'Dời stop của {coin}',
    field: 'Giá stop',
    fires: 'Kích hoạt khi giá đi {move}. Nếu khớp ở đó: {result} sau phí.',
    problem: {
      NO_PRICE: 'Nhập một mức giá.',
      SIDE: 'Mức này nằm ở phía bên kia của giá: sẽ kích hoạt ngay.',
      LOOSER: 'Xa hơn stop hiện tại ({at}): ở đây stop chỉ được kéo lại gần.',
      PAST_LIQUIDATION: 'Vượt quá giá thanh lý ({at}).',
    },
    note: 'Khi có gap, lệnh có thể khớp rất xa giá stop hoặc không khớp.',
    act: 'Dời stop',
  },
  after: '{kind, select, earnings {Sau báo cáo} closed {Sau khi mở lại} other {Sau {title}}}',
  afterOf: '{coin} · {kind, select, earnings {sau báo cáo} closed {sau khi mở lại} other {sau {title}}}',
  jump: '{gap, select, yes {Có gap} other {Không có gap}}: {move} {span, select, report {qua kỳ báo cáo} other {trong 5 phút}} ({from} → {to}).',
  jumpUnknown: 'Hiện chưa đọc được giá quanh thời điểm đó.',
  fired: {
    guard: 'Guard đã đóng {size} {coin} ở {price}{trigger, select, yes { — trước đó đặt ở {at}} other {}}.',
    stop: 'Stop của bạn đã đóng {size} {coin} ở {price}{trigger, select, yes { — trước đó đặt ở {at}} other {}}.',
    liquidation: 'Bị thanh lý: {size} {coin} ở {price}.',
    close: 'Đã đóng {size} {coin} ở {price}.',
    none: 'Không có gì đóng vị thế.',
  },
  dismiss: 'Đóng',
  dismissOf: 'Đóng kịch bản của {coin}',
} satisfies Messages['playbook'];

export default playbook;
