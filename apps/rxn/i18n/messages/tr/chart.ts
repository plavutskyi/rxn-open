import type { Messages } from '../index.ts';

/** Words of chart, in Turkish: the interval picker, the settings menu, the right-click menu, the tick line, big trades. */
const chart = {
  label: '{market} grafiği',
  tickLine: '{market} tick çizgisi',

  intervals: {
    seconds: 'Saniye',
    minutes: 'Dakika',
    hours: 'Saat',
    days: 'Gün ve üzeri',
    trades: 'İşlem sayısına göre',
    tick: 'Tick',
    tickLabel: 'Tick çizgisi',
    all: 'Tüm aralıklar',
    pin: '{interval} sabitle',
    unpin: '{interval} sabitlemesini kaldır',
  },

  settings: {
    label: 'Grafik ayarları',
    volume: 'Hacim',
    funding: 'Fonlama',
    interest: 'Açık pozisyon',
    grid: 'Izgara',
    spot: 'Spot seviyesi',
    candles: 'Mumlar',
    scale: 'Ölçek',
    colours: 'Renkler',
    zone: 'Saat dilimi',
    device: 'Bu cihaz',
    styles: {
      candles: 'Mum',
      hollow: 'İçi boş',
      bars: 'Bar',
      line: 'Çizgi',
    },
    scales: {
      linear: 'Lin.',
      log: 'Log.',
      percent: '%',
    },
    colors: {
      mint: 'Nane ve alev',
      classic: 'Turkuaz ve gül',
      contrast: 'Mavi ve kehribar',
      mono: 'Beyaz ve arduvaz',
    },
    zones: {
      utc: 'UTC',
      newYork: 'New York',
      chicago: 'Chicago',
      london: 'Londra',
      kyiv: 'Kyiv',
      dubai: 'Dubai',
      singapore: 'Singapur',
      hongKong: 'Hong Kong',
      tokyo: 'Tokyo',
      sydney: 'Sidney',
    },
  },

  layers: {
    label: 'Grafikteki çizgiler',
    labelHidden: 'Grafikteki çizgiler: {n} gizli',
    head: 'Hesabınızdan mumların üzerinde duranlar. Burada gizlenen, Pozisyonlar ve Emirler’de kalır.',
    kinds: {
      position: 'Pozisyon ve PnL',
      orders: 'Emirler, TP ve SL',
      liquidation: 'Likidasyon',
      guard: 'Guard',
    },
    fills: 'Alım ve satımlarım',
    tags: 'Etiketler',
    tagStyles: { compact: 'Kompakt', full: 'Tam' },
    showAll: 'Tümünü göster',
    hideAll: 'Tümünü gizle',
  },

  menu: {
    label: 'Grafik menüsü',
    order: '{price} fiyatından emir',
    notLive: 'Grafiğin verisi canlı değil.',
    alert: '{price} için alarm',
    removeAlert: '{price} alarmını kaldır',
    blocked: 'Bu tarayıcıda bildirimler engelli.',
    reading: 'Piyasa okunuyor…',
    copy: '{price} kopyala',
    copied: 'Kopyalandı',
    reset: 'Görünümü sıfırla',
  },

  alertAbove: 'Üstünde',
  alertBelow: 'Altında',

  tick: {
    lastPrice: '{market} son fiyat',
    lastPriceAt: '{market} son fiyat, {price}',
    entry: 'Giriş',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Lik.',
  },

  bigTrades: {
    label: 'Büyük işlemler, {threshold} ve üzeri',
    title: 'Büyük işlemler',
    from: '{threshold} ve üzeri',
    seconds: '{n}sn',
    minutes: '{n}dk',
    hours: '{n}sa',
  },
  draft: { buy: 'Alış', sell: 'Satış', shown: 'Emir taslağı', hide: 'Gizle', guard: 'Gönderilince Guard' },
} satisfies Messages['chart'];

export default chart;
