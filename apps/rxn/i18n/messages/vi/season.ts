import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Mùa {n} — sắp mở',
  word: 'Sắp mở',
  points: 'Khi mùa mở, điểm sẽ tính theo phí bạn trả trên RXN.',
  leaderboard: 'Khi mùa mở, bảng xếp hạng trader RXN theo khối lượng và PnL sẽ ở đây.',
  meta: {
    points: {
      title: 'Điểm RXN | Mùa 1 — sắp mở',
      description: 'Điểm RXN, Mùa 1: sắp mở. Điểm sẽ tính từ phí builder đã trả trên RXN. Điểm không có giá trị quy đổi thành tiền.',
      alt: 'Điểm RXN — Mùa 1, sắp mở: điểm sẽ tính từ phí builder đã trả trên RXN. Điểm không có giá trị quy đổi thành tiền.',
    },
    leaderboard: {
      title: 'Bảng xếp hạng RXN | Mùa 1 — sắp mở',
      description: 'Bảng xếp hạng RXN, Mùa 1: sắp mở. Trader RXN theo khối lượng và PnL, từ dữ liệu công khai của Hyperliquid.',
      alt: 'Bảng xếp hạng RXN — Mùa 1, sắp mở: trader RXN theo khối lượng và PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
