import type { Messages } from '../index.ts';

/** Terminal grafiğinde seviyeler: fiyatın döndüğü yerler, günün aralığı, trend çizgileri ve defterdeki büyük emirler. */
const levels = {
  label: 'Seviyeler',
  show: 'Grafikte seviyeler',
  head: 'Fiyatın daha önce döndüğü yerler, günün aralığı, trend çizgileri ve defterdeki büyük emirler. Fiyatın yaptığı, tahmin değil.',
  kinds: {
    levels: 'Seviyeler',
    day: 'Gün içi en yüksek ve en düşük',
    lines: 'Trend çizgileri',
    big: 'Büyük emirler',
  },
  hints: {
    levels: '1s, 4s ve 1g mumlarında en az iki kez döndüğü fiyatlar: üstte ve altta en yakın ikisi.',
    day: 'Bugün 00:00 UTC’den beri; Hyperliquid günü böyle sayar.',
    lines: 'Üç dönüşten geçen eğik bir çizgi. Grafik şu an nerede olduğunu gösterir.',
    big: 'Defterde diğerlerinden kat kat büyük, fiyata {pct} mesafedeki bir seviye.',
  },
  line: {
    level: 'Seviye · {n, plural, one {# temas} other {# temas}}',
    dayHigh: 'Gün içi en yüksek',
    dayLow: 'Gün içi en düşük',
    support: 'Trend desteği {arrow}',
    resistance: 'Trend direnci {arrow}',
    bid: 'Büyük alış emri {usd} · {pct} · {age}',
    ask: 'Büyük satış emri {usd} · {pct} · {age}',
    bidCard: 'Büyük alış emri {usd}',
    askCard: 'Büyük satış emri {usd}',
  },
  age: {
    under: '<1 dk',
    m: '{m} dk',
    hm: '{h} sa {m} dk',
  },
  touches: '{n, plural, one {# temas} other {# temas}}',
  stands: '{age} duruyor',
  eats: 'olağan işlemin ≈{age} kadarı',
  now: 'Şu an grafikte',
  pick: 'Ne gösterilsin',
  states: {
    off: 'Bu piyasanın seviyelerini görmek için açın.',
    reading: 'Mumlar okunuyor…',
    waiting: 'Önce işlemler: seviyeler birazdan.',
    thin: 'Bu piyasada seviye için çok az işlem var.',
    few: 'Bu piyasada seviye için henüz yeterli geçmiş yok.',
    failed: 'Hyperliquid yanıt vermedi. Yeniden deneniyor.',
    none: 'Fiyatın yakınında seviye yok.',
    noBig: 'Şu an fiyatın yakınında büyük emir yok.',
    noBook: 'Büyük emirleri görmek için bu piyasanın emir defterini açın.',
  },
  frames: {
    h1: '1s',
    h4: '4s',
    d1: '1g',
  },
} satisfies Messages['levels'];

export default levels;
