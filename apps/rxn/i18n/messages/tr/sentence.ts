/** Words of «one sentence → a bot» in Turkish, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Tek cümleyle söyleyin. RXN botu kurar, son 30 günde test eder ve parasız olarak Demo’da başlatır.',
  title: 'Botunuzun ne yapacağını yazın',
  placeholder: '%10 düşene kadar her gün $50’lık BTC al',
  build: 'Botu kur',
  reading: 'Okunuyor…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Deneyin',
  example: {
    dca: '%10 düşene kadar her gün $50’lık BTC al',
    trend: 'SOL üzerinde trendi takip et, işlem başına $5 riske at',
    grid: 'ETH üzerinde {lower} ile {upper} arasında grid kur',
  },
  note: 'Cümlenizi Anthropic’in bir yapay zekâ modeli okur. Modele yalnızca cümle gider, cüzdanınız gitmez. RXN cümleyi saklamaz. Her rakamı RXN’in motoru denetler ve siz bir düğmeye basmadan hiçbir şey başlamaz.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'Cümlenize ne olur',
  /** The card. */
  understood: 'Şöyle anladım',
  bot: '{template, select, dca {{coin} üzerinde DCA} trend {{coin} üzerinde Trend} other {{coin} üzerinde Grid}}',
  about: '{template, select, dca {Plana göre sabit bir tutar alır ve stop fiyatında hepsini satar.} trend {Fiyat aralığını kırınca işlem açar ve stopunda kapatır.} other {İki fiyat arasındaki çizgilerde düşükten alır, yüksekten satar.}}',
  rows: {
    buys: 'Alımlar',
    buysValue: '{every, select, 1 {Saatte bir} 4 {4 saatte bir} 8 {8 saatte bir} 24 {Her gün} other {Her hafta}} {amount} değerinde {coin}, {buys, plural, one {# kez} other {# kez}}: toplam {budget}',
    stop: 'Durma fiyatı',
    stopValue: '{price}. Orada hepsini satar.',
    cap: 'Fiyat tavanı',
    trades: 'İşlemler',
    tradesValue: '{sides, select, long {Yalnızca long} short {Yalnızca short} other {Long ve short}}, {frame} mumlar, {signal, select, cross {iki ortalamanın kesişiminde} other {son 20 mumun kırılımında}}',
    perTrade: 'İşlem başına risk',
    leverage: 'Kaldıraç',
    leverageValue: '{leverage}×, izole',
    range: 'Aralık',
    rangeValue: '{lower} ile {upper} arası, {lines} çizgi',
    order: 'Her emir',
    orderValue: '{amount}. {side, select, short {Önce satar.} other {Önce alır.}}',
    gridStop: 'Durma fiyatı',
    gridStopValue: '{price}. Orada her şeyi kapatır.',
    loss: 'En fazla zarar',
    lossValue: '{loss}. Fiyat boşluğunda ya da kesintide daha fazla.',
  },
  assumed: 'Belirtmediğiniz: {fields}. {count, plural, one {Onu şablon ayarladı.} other {Onları şablon ayarladı.}}',
  field: {
    amount: 'tutar',
    every: 'sıklık',
    buys: 'alım sayısı',
    cap: 'fiyat tavanı',
    stop: 'stop fiyatı',
    maxLoss: 'zarar sınırı',
    range: 'aralık',
    lines: 'çizgi sayısı',
    leverage: 'kaldıraç',
    side: 'yön',
    perTrade: 'işlem başına risk',
    frame: 'mum boyu',
    signal: 'sinyal',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Sayıları rakamla yazın: “otuz dolar” değil, “$30”.',
  test: {
    reading: 'Son 30 günde test ediliyor…',
    line: 'Son {days} gün: {fees} ücret düşülünce {net}. En derin düşüş: {drawdown}.',
    badge: 'Simülasyon, sonuç değil',
    limit: '{date} tarihinde zarar sınırına ulaşır ve orada dururdu.',
    anchored: 'Test, fiyatlarını 30 gün önceki fiyata, şu anki fiyata olan uzaklıklarıyla aynı uzaklıkta koyar.',
    idle: 'Bu 30 günde hiç işlem yok.',
    failed: 'Geçmiş verilerdeki test okunamadı.',
    again: 'Yeniden test et',
  },
  startDemo: 'Demo’da başlat',
  demoNote: 'Demo, canlı fiyatlarda kâğıt üzerinde işlem yapar. Para kullanılmaz.',
  change: 'Değiştir',
  goLive: 'Gerçeğe geç: beş adım ve imzanız',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Hangi piyasa? BTC ya da ETH gibi birini yazın.} TEMPLATE {Ne yapsın: plana göre mi alsın, trendi mi takip etsin, yoksa iki fiyat arasında grid mi kursun?} other {Bunu anlayamadım. Neyle, hangi piyasada ve ne kadarla işlem yapılacağını yazın.}}',
  error: '{code, select, limit {Çok fazla deneme. {minutes, plural, one {# dakika} other {# dakika}} sonra yeniden deneyin.} unavailable {Cümle okuma şu anda kullanılamıyor. Daha sonra yeniden deneyin.} markets {Hyperliquid piyasaları okunamadı. Birazdan yeniden deneyin.} other {Olmadı. Yeniden deneyin.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN bu botu kuramaz',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market}, Hyperliquid’de botların işlem yapabildiği bir piyasa değil.} MARKET_DEX {{market}, Hyperliquid’in kendi sürekli vadeli piyasalarından biri değil. Bu botlar yalnızca onlarda işlem yapar.} MARKET_THIN {{market} bir bot için fazla sığ: işlem hacmi ve açık pozisyon çok az.} NO_PRICE {{market} fiyatı okunamadı. Birazdan yeniden deneyin.} LEVERAGE {{asked}× sınırın üstünde. {bot, select, dca {Bir DCA botu {max}× ile çalışır.} trend {Bir Trend botu bu piyasada en fazla {max}× ile çalışır.} other {Bir grid bu piyasada en fazla {max}× ile çalışır.}}} BELOW_MINIMUM {{asked}, Hyperliquid’in emir başına en az {min} sınırının altında.} BUYS {Bir DCA botu 1 ile {max} arasında alım yapar.} TOTAL {{total}, {amount} tutarında tek bir alımı bile karşılamıyor.} HORIZON {Bu, {asked} günlük alım demek. Bir bot en fazla {days} gün çalışır.} CAP {Fiyat tavanı sıfırın üstünde bir fiyat olmalı.} STOP_LINE {Stop fiyatı ({stop}) şu anki fiyatın ({price}) ve fiyat tavanının altında olmalı.} STOP_DROP {%{asked} düşüş bir stop değil. %100’ün altında olmalı.} PER_TRADE {İşlem başına risk ({risk}) zarar sınırının ({limit}) üstünde.} LOSS_SMALL {{limit} zarar sınırı tek bir emre yetmez. En az {min} kullanın.} RANGE {Bir grid iki fiyat ister: aralığının altı ve üstü.} OUTSIDE {Şu anki fiyat ({price}) {lower} ile {upper} aralığının dışında. Bir grid, fiyat aralığının içindeyken başlar.} LINES {Bir gridde {min} ile {max} arası çizgi olur. Siz {asked} istediniz.} TOO_DENSE {Bu çizgiler piyasanın fiyat adımından daha sık. Daha az çizgi ya da daha geniş bir aralık seçin.} FEES {Her adım ücretinden daha az kazandırır. Daha az çizgi ya da daha geniş bir aralık seçin.} WORST_CASE {En kötü durumu {worst}; bu, {limit} zarar sınırınızın üstünde. Sınırı yükseltin ya da botu küçültün.} HOLDS {{holds} tutardı. Bir bot en fazla zarar sınırının 20 katını tutar, bu yüzden {limit} çok düşük. En az {need} kullanın.} ACCOUNT {{limit} kaybedebilir; bu, hesaptakinden ({account}) fazla.} MARKET_TAKEN {{market} üzerinde zaten başka bir bot çalışıyor. Bir piyasa, bir bot.} other {Motor reddetti ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {Demo’da {coin} üzerinde bir pozisyon ya da emir var. Onu kapatın, sonra botu Bot sekmesinde başlatın.} RUNNING {Demo’da {coin} üzerinde zaten bir bot çalışıyor. Önce onu durdurun.} ELSEWHERE {Demo başka bir sekmede açık. Botu orada başlatın.} LOST {Botun bir kısmı ulaşmadı: {fields}. Hiçbir şey başlamadı. Onu Bot sekmesinde kurun.} LATE {Bot çok uzun bekledi ve başlamadı. Yeniden oluşturun veya Bot sekmesinde kurun.} TIMEOUT {Demo, {coin} için zamanında açılmadı. Botu Bot sekmesinde başlatın.} other {Bot Demo’da başlamadı. Onu Bot sekmesinde kurun.}}',
};

export default sentence;
