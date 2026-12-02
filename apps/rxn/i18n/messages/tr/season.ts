import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: '{n}. Sezon — yakında',
  word: 'Yakında',
  points: 'Sezon açıldığında puanlar RXN’de ödediğiniz ücretleri izleyecek.',
  leaderboard: 'Sezon açıldığında RXN trader’larının hacim ve PnL sıralaması burada olacak.',
  meta: {
    points: {
      title: 'RXN Puanlar | 1. Sezon — yakında',
      description: '1. Sezon RXN puanları: yakında. Puanlar RXN’de ödenen builder ücretini izleyecek. Puanların nakit değeri yoktur.',
      alt: 'RXN Puan — 1. Sezon, yakında: puanlar RXN’de ödenen builder ücretini izleyecek. Puanların nakit değeri yoktur.',
    },
    leaderboard: {
      title: 'RXN Liderlik Tablosu | 1. Sezon — yakında',
      description: 'RXN Liderlik Tablosu, 1. Sezon: yakında. Hacim ve PnL’e göre RXN trader’ları, Hyperliquid’in açık verisinden.',
      alt: 'RXN Liderlik Tablosu — 1. Sezon, yakında: hacim ve PnL’e göre RXN trader’ları.',
    },
  },
} satisfies Messages['season'];

export default season;
