import type { Messages } from '../index.ts';

/** rxn.gg/portfolio’daki ücret sayacı: son 30 gün ve haftanın özeti. Yalnızca olgular: yorum yok, «daha çok işlem yapın» yok. */
const meter = {
  month: 'Son 30 gün',
  week: 'Son 7 gün',
  since: '{day} itibarıyla',
  volume: 'Hacim',
  fees: 'Ücretler',
  funding: 'Fonlama',
  net: 'Net sonuç',
  netNote: '{funding, select, part {kapanan işlemler, ücretler sonrası; fonlama kısmen} other {kapanan işlemler, ücretler ve fonlama sonrası}}',
  share: 'Ücretler = ortalama hesap değerinin {pct} kadarı ({value})',
  perDay: 'Günlük işlem',
  closed: '{n, plural, one {# işlem kapandı} other {# işlem kapandı}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'hacimdeki payı',
  guard: 'Guard devreye girdi',
  times: '{n, plural, one {# kez} other {# kez}}',
  noneMonth: 'Son 30 günde işlem yok.',
  noneWeek: 'Son 7 günde işlem yok.',
  about: 'Bu rakamlar nasıl hesaplanır',
  about1: 'Hyperliquid’deki gerçekleşmelerinizden ve fonlamanızdan: Sonuçlar kartınızdaki rakamların aynısı. Yalnızca kapanan pozisyonlar.',
  about2: 'Ücretler: vadeli işlemlerin tüm ücretleri, Hyperliquid’in ve RXN’in. Hacim: Hyperliquid’in kendi rakamı, vadeli ve spot.',
  about3: 'Maker: emriniz emir defterinde bekledi. Taker: defterdeki fiyattan anında gerçekleşti.',
  about4: 'Guard: RXN’in likidasyondan önceki stop emri. Devreye girdi: pozisyonu kapattı.',
  about5: 'Her rakam sizin için daha az avantajlı yöne yuvarlanır.',
  about6: 'Net sonuç yalnızca kapanan işlemleri sayar; yukarıdaki PnL açık pozisyonları da sayar.',
} satisfies Messages['meter'];

export default meter;
