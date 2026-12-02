import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Demo yolu',
  of: '{n} / {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Adım {n}/{total}: {title}',
  close: 'Demo yolunu kalıcı olarak kapat',
  fold: 'Demo yolunu küçült',
  folded: 'Demo yolu',
  skip: 'Geç',
  done: 'tamam',
  skipped: 'geçildi',
  steps: {
    trade: 'İşlem',
    stop: 'Stop',
    exit: 'Çıkış',
    plan: 'Planım',
    bot: 'Bot',
  },
  trade: {
    title: 'İlk işlemin',
    do: 'Bir tutar seç, sonra Long ya da Short.',
    why: 'Dokunmadan önce bilet en fazla ne kaybedebileceğini ve ne ödeyeceğini gösterir.',
    go: 'Bileti aç',
    glow: 'Dokunmadan önce oku',
  },
  stop: {
    title: 'Zarar büyümesin',
    do: 'Pozisyonuna bir stop koy.',
    why: 'Zararı fiyatına yakın sınırlar; hızlı piyasada biraz daha kötü dolabilir.',
    at: 'Pozisyonun {price} seviyesinde kapanır.',
    none: 'Önce bir işlem aç: 1. adım.',
    go: 'Stop koy',
    change: 'Stopu değiştir',
    glow: 'Stopun',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Pozisyonun',
  },
  exit: {
    title: 'Çıkış',
    do: 'Önce yarısını, sonra kalanını kapat — pozisyonunda.',
    why: 'Yarısını kapatmak sonucun bir kısmını sabitler; kalanı açık kalır.',
    go: 'Pozisyonumu aç',
    glow: 'Yarısını ya da tamamını kapat',
  },
  plan: {
    title: 'Kendi planın',
    do: 'Sonraki işlemden önce üç satır.',
    why: 'Piyasa sınamadan önce nerede yanıldığına karar ver.',
    lights: 'Fiyat hareketi',
    lightsAbout: 'Fiyatın 1 saatte, 4 saatte ve bir günde gittiği yön. Yaptığı şey, tahmin değil.',
    frame: '{frame, select, 1h {1 sa} 4h {4 sa} other {1 g}}',
    way: '{way, select, up {yukarı} down {aşağı} flat {yatay} other {okunmadı}}',
    side: 'Yön',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Neden giriyorum',
    whys: {
      trend: 'Trend yönü',
      level: 'Seviye',
      news: 'Haber',
      other: 'Diğer',
    },
    wrong: 'Nerede yanılıyorum',
    take: 'Nerede alıyorum',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard burada piyasa emriyle kapatır; fiyat geçebilir.',
    keep: 'Planı kaydet',
    kept: 'Plan kaydedildi. Stop ve take pozisyonunda.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Plan kaydedildi. Stop pozisyonunda.',
    keptNoPosition: 'Plan kaydedildi. Sonraki işlemin onu kullanabilir.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Bu tarayıcı planı kaydetmedi: yalnızca bu ziyaret için geçerli.',
    notKeptOnPosition: 'Stop ve take pozisyonunda, ama bu tarayıcı planı kaydetmedi.',
    notKeptOnPositionStop: 'Stop pozisyonunda, ama bu tarayıcı planı kaydetmedi.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Fiyatlar piyasanın adımına göre ayarlandı. Kontrol et ve yeniden bas.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'İleri',
    change: 'Değiştir',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Stop tetiklenirse pozisyon, ücretler dahil yaklaşık {usd} kaybeder.',
    lossShare: 'Stop tetiklenirse bir işlem, ücretler dahil boyutunun yaklaşık {pct} kadarını kaybeder.',
    problems: {
      price: 'Fiyat bekleniyor…',
      wrong: 'Long için stop fiyatın altında, short için üstünde olmalı.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard pozisyonu bu stoptan önce kapatır. Stopu fiyata daha yakın koy.',
      take: 'Long için take fiyatın üstünde, short için altında olmalı.',
    },
  },
  bot: {
    title: 'Bir bota ver',
    do: 'Demo’da bir bot başlat.',
    doPlanTake: 'Tek cümle, planını stop ve take ile Demo’daki bir bota verir.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Tek cümle, planını stop ile Demo’daki bir bota verir.',
    why: 'Botlar RXN açıkken çalışır — önce kâğıt üzerinde.',
    sentence: 'Tek cümleden bot',
    grid: 'Bilette grid',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Botları aç',
    say: '{side} {coin}, stop {wrong}',
    sayTake: '{side} {coin}, stop {wrong}, take {take}',
    sayTrend: 'Trend onaylayınca {side} {coin}, stop {wrong}',
    sayTrendTake: 'Trend onaylayınca {side} {coin}, stop {wrong}, take {take}',
    glow: 'Demo’da botlar',
  },
  end: {
    title: 'Beşte beş',
    line: 'Gerçek paraya hazır mısın? Bir cüzdan bağla. Demo hesabın kalır.',
    wallet: 'Cüzdan bağla',
    learn: 'Cüzdan nasıl çalışır',
    finish: 'Bitir',
  },
  offer: {
    title: 'Vadeli işlemlerde yeni misin?',
    line: 'Demo’da {amount} deneme parasıyla beş kısa adım.',
    go: 'Demo’da başla',
    close: 'Şimdi değil',
  },
} satisfies Messages['path'];

export default path;
