import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'Bảng xếp hạng',
  past: 'Kết quả trong quá khứ, không phải lời hứa.',
  card: {
    kicker: 'MÙA {season} · {metric, select, volume {KHỐI LƯỢNG} other {PNL}} · {period, select, week {TUẦN NÀY} month {4 TUẦN QUA} other {MÙA}}',
  },
  post: '{metric, select, volume {Khối lượng {figure}} other {PnL {figure}}} trên RXN {period, select, week {trong tuần {week}} month {trong 4 tuần qua} other {từ đầu mùa {season}}}: hạng #{rank}/{of}.',
  sub: 'Mùa {n} · Trader RXN',
  volume: 'Khối lượng',
  pnl: 'PnL',
  week: 'Tuần',
  month: 'Tháng',
  season: 'Mùa',
  table: 'Bảng',
  period: 'Thời gian',
  search: 'Tìm ví 0x…',
  searchLabel: 'Tìm ví',
  you: 'Bạn',
  notOn: 'Chưa có trên bảng này',
  share: 'Chia sẻ',
  rank: 'Hạng',
  trader: 'Nhà giao dịch',
  showMore: 'Xem thêm',
  noMatch: 'Không có ví nào trên bảng này khớp.',
  noOne: 'Chưa có ai trên bảng này.',
  ranked: '{n} ví được xếp hạng',
  top: 'Top {shown} trên {of}',
  how: 'Cách tính',
  rule1: 'Khối lượng là những gì bạn giao dịch qua RXN. Tuần nào quy tắc điểm gắn cờ từ một phần mười lệnh khớp của chính bạn trở lên thì không được tính gì.',
  rule2: 'PnL là số đô la của mỗi tuần đủ điều kiện lên bảng PnL tuần: $1.000 trong tài khoản, $25.000 khối lượng giao dịch trên RXN, 5 lệnh đóng vị thế đã khớp, trải trên 2 ngày, đòn bẩy không bao giờ vượt quá 20×.',
  rule3: 'Tháng là bốn tuần gần nhất của mùa; Mùa là mọi tuần tính đến nay. Cập nhật mỗi tuần một lần, sau khi tuần được chấm điểm.',
  rule4: 'Tính từ dữ liệu công khai của Hyperliquid về các lệnh khớp của RXN.',
  notYetLine: 'Giao dịch trên RXN tuần này để có tên trên các bảng đầu tiên: khối lượng và PnL.',
  openTerminal: 'Mở terminal',
} satisfies Messages['leaderboard'];

export default leaderboard;
