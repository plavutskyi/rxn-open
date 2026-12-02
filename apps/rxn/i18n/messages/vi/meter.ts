import type { Messages } from '../index.ts';

/** Bộ đếm phí trên rxn.gg/portfolio: 30 ngày qua và tổng quan tuần. Chỉ có dữ kiện, không đánh giá, không «giao dịch nhiều hơn». */
const meter = {
  month: '30 ngày qua',
  week: '7 ngày qua',
  since: 'Từ {day}',
  volume: 'Khối lượng',
  fees: 'Phí',
  funding: 'Funding',
  net: 'Kết quả ròng',
  netNote: '{funding, select, part {giao dịch đã đóng, sau phí; funding chỉ tính một phần} other {giao dịch đã đóng, sau phí và funding}}',
  share: 'Phí = {pct} giá trị tài khoản trung bình ({value})',
  perDay: 'Giao dịch mỗi ngày',
  closed: '{n, plural, other {# giao dịch đã đóng}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'tỷ trọng khối lượng',
  guard: 'Guard đã kích hoạt',
  times: '{n, plural, other {# lần}}',
  noneMonth: 'Không có giao dịch nào trong 30 ngày qua.',
  noneWeek: 'Không có giao dịch nào trong 7 ngày qua.',
  about: 'Cách tính các con số này',
  about1: 'Từ các lệnh khớp và funding của bạn trên Hyperliquid: cùng số liệu với thẻ Kết quả. Chỉ tính vị thế đã đóng.',
  about2: 'Phí: mọi khoản phí hợp đồng vĩnh cửu, của Hyperliquid và của RXN. Khối lượng: số liệu của chính Hyperliquid, gồm vĩnh cửu và spot.',
  about3: 'Maker: lệnh của bạn chờ trên sổ lệnh. Taker: lệnh khớp ngay với giá trên sổ lệnh.',
  about4: 'Guard: lệnh dừng của RXN đặt trước giá thanh lý. Đã kích hoạt: đã đóng một vị thế.',
  about5: 'Mọi con số đều được làm tròn về phía bất lợi hơn cho bạn.',
  about6: 'Kết quả ròng chỉ tính giao dịch đã đóng; PnL ở trên tính cả vị thế đang mở.',
} satisfies Messages['meter'];

export default meter;
