import type { Messages } from '../index.ts';

/** rxn.gg/leaderboard, in Turkish. A week’s PnL is a record of the past — never a promise. */
const leaderboard = {
  title: 'Liderlik tablosu',
  past: 'Geçmiş sonuçlardır, vaat değil.',
  card: {
    kicker: '{season}. SEZON · {metric, select, volume {HACİM} other {PNL}} · {period, select, week {BU HAFTA} month {SON 4 HAFTA} other {SEZON}}',
  },
  post: 'RXN’de {period, select, week {{week}. haftada} month {son 4 haftada} other {{season}. Sezon boyunca}} {metric, select, volume {{figure} işlem hacmi} other {{figure} PnL}}: {of} cüzdan arasında #{rank}.',
  sub: '{n}. Sezon · RXN trader’ları',
  volume: 'Hacim',
  pnl: 'PnL',
  week: 'Hafta',
  month: 'Ay',
  season: 'Sezon',
  table: 'Tablo',
  period: 'Dönem',
  search: 'Cüzdan ara 0x…',
  searchLabel: 'Cüzdan ara',
  you: 'Siz',
  notOn: 'Henüz bu tabloda değil',
  share: 'Paylaş',
  rank: 'Sıra',
  trader: 'Cüzdan',
  showMore: 'Daha fazla göster',
  noMatch: 'Bu tabloda eşleşen cüzdan yok.',
  noOne: 'Bu tabloda henüz kimse yok.',
  ranked: '{n} cüzdan sıralandı',
  top: '{of} cüzdandan ilk {shown}',
  how: 'Nasıl hesaplanır',
  rule1: 'Hacim, RXN üzerinden yaptığınız işlemlerdir. Puan kurallarının kendi gerçekleşmelerinizin onda birini veya daha fazlasını işaretlediği bir hafta hiç sayılmaz.',
  rule2: 'PnL, haftalık PnL tablosuna giren her haftanın dolar tutarıdır. Tabloya girmek için: hesapta $1.000, RXN’de $25.000 işlem hacmi, 2 günde 5 kapanış gerçekleşmesi ve hiçbir zaman 20×’i aşmayan kaldıraç.',
  rule3: 'Ay, sezonun son dört haftasıdır; Sezon ise şimdiye kadarki tüm haftalardır. Hafta hesaplandıktan sonra haftada bir güncellenir.',
  rule4: 'Hyperliquid’in RXN gerçekleşmelerine dair açık verisinden hesaplanır.',
  notYetLine: 'İlk tablolarda yer almak için bu hafta RXN’de işlem yapın: hacim ve PnL.',
  openTerminal: 'Terminali aç',
} satisfies Messages['leaderboard'];

export default leaderboard;
