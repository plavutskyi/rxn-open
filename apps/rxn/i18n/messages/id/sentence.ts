/** Words of «one sentence → a bot» in Indonesian, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Katakan dalam satu kalimat. RXN membuat bot, mengujinya pada 30 hari terakhir, dan memulainya di Simulasi, tanpa uang.',
  title: 'Katakan apa yang harus dilakukan bot Anda',
  placeholder: 'Beli BTC $50 setiap hari sampai harganya turun 10%',
  build: 'Buat bot',
  reading: 'Membaca…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Coba',
  example: {
    dca: 'Beli BTC $50 setiap hari sampai harganya turun 10%',
    trend: 'Ikuti tren di SOL, risiko $5 per trade',
    grid: 'Jalankan grid di ETH antara {lower} dan {upper}',
  },
  note: 'Kalimat Anda dibaca oleh model AI dari Anthropic. Model hanya menerima kalimat itu, bukan dompet Anda. RXN tidak menyimpannya. Mesin RXN memeriksa setiap angka, dan tidak ada yang berjalan sampai Anda menekan tombol.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'Bagaimana kalimat Anda diproses',
  /** The card. */
  understood: 'Ini yang saya pahami',
  bot: '{template, select, dca {DCA di {coin}} trend {Tren di {coin}} other {Grid di {coin}}}',
  about: '{template, select, dca {Membeli jumlah tetap sesuai jadwal dan menjual semuanya di harga stop-nya.} trend {Membuka trade saat harga menembus rentang dan menutupnya di stop-nya.} other {Membeli di bawah dan menjual di atas pada garis-garis di antara dua harga.}}',
  rows: {
    buys: 'Beli',
    buysValue: '{amount} {coin} {every, select, 1 {setiap jam} 4 {setiap 4 jam} 8 {setiap 8 jam} 24 {setiap hari} other {setiap minggu}}, {buys, plural, other {# kali}}: total {budget}',
    stop: 'Berhenti di',
    stopValue: '{price}. Semuanya dijual di sana.',
    cap: 'Tidak beli di atas',
    trades: 'Trade',
    tradesValue: '{sides, select, long {Hanya long} short {Hanya short} other {Long dan short}}, candle {frame}, {signal, select, cross {saat dua rata-rata bersilangan} other {saat harga menembus rentang 20 candle terakhir}}',
    perTrade: 'Risiko per trade',
    leverage: 'Leverage',
    leverageValue: '{leverage}×, Isolated',
    range: 'Rentang',
    rangeValue: '{lower} sampai {upper}, {lines} garis',
    order: 'Tiap order',
    orderValue: '{amount}. {side, select, short {Menjual lebih dulu.} other {Membeli lebih dulu.}}',
    gridStop: 'Berhenti di',
    gridStopValue: '{price}. Semuanya ditutup di sana.',
    loss: 'Rugi maksimal',
    lossValue: '{loss}. Bisa lebih saat harga melompat atau ada gangguan.',
  },
  assumed: 'Anda tidak menyebutkan {fields}. {count, plural, other {Template yang menetapkannya.}}',
  field: {
    amount: 'jumlah',
    every: 'seberapa sering',
    buys: 'berapa kali beli',
    cap: 'batas harga',
    stop: 'harga stop',
    maxLoss: 'batas rugi',
    range: 'rentang',
    lines: 'jumlah garis',
    leverage: 'leverage',
    side: 'arah',
    perTrade: 'risiko per trade',
    frame: 'ukuran candle',
    signal: 'sinyal',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Tulis angka dengan digit: “$30”, bukan “tiga puluh dolar”.',
  test: {
    reading: 'Menguji pada 30 hari terakhir…',
    line: '{days} hari terakhir: {net} setelah biaya {fees}. Penurunan terdalam: {drawdown}.',
    badge: 'Simulasi, bukan hasil nyata',
    limit: 'Bot akan menyentuh batas ruginya pada {date} dan berhenti di sana.',
    anchored: 'Uji ini menempatkan harganya sejauh dari harga 30 hari lalu seperti jaraknya dari harga sekarang.',
    idle: 'Tidak ada trade dalam 30 hari ini.',
    failed: 'Uji historis tidak bisa dibaca.',
    again: 'Uji lagi',
  },
  startDemo: 'Mulai di Simulasi',
  demoNote: 'Simulasi berdagang di atas kertas dengan harga live. Tanpa uang.',
  change: 'Ubah',
  goLive: 'Beralih ke sungguhan: lima langkah dan tanda tangan Anda',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Pasar yang mana? Sebutkan satu, misalnya BTC atau ETH.} TEMPLATE {Apa yang harus dilakukannya: membeli sesuai jadwal, mengikuti tren, atau menjalankan grid di antara dua harga?} other {Saya tidak menangkapnya. Katakan apa yang di-trade, di pasar mana, dan berapa jumlahnya.}}',
  error: '{code, select, limit {Terlalu banyak percobaan. Coba lagi dalam {minutes, plural, other {# menit}}.} unavailable {Membaca kalimat sedang tidak tersedia. Coba lagi nanti.} markets {Pasar Hyperliquid tidak bisa dibaca. Coba lagi sebentar lagi.} other {Itu tidak berhasil. Coba lagi.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN tidak bisa membuat bot ini',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} bukan pasar di Hyperliquid yang bisa di-trade bot.} MARKET_DEX {{market} bukan salah satu futures perpetual milik Hyperliquid sendiri. Bot ini hanya men-trade itu.} MARKET_THIN {{market} terlalu sepi untuk bot: trading dan Open Interest terlalu kecil.} NO_PRICE {Harga {market} tidak bisa dibaca. Coba lagi sebentar lagi.} LEVERAGE {{asked}× melewati batas. {bot, select, dca {Bot DCA berjalan di {max}×.} trend {Bot Tren berjalan maksimal {max}× di pasar ini.} other {Grid berjalan maksimal {max}× di pasar ini.}}} BELOW_MINIMUM {{asked} di bawah minimum Hyperliquid {min} per order.} BUYS {Bot DCA melakukan 1 sampai {max} kali beli.} TOTAL {{total} tidak cukup untuk satu kali beli {amount}.} HORIZON {Itu {asked} hari pembelian. Bot berjalan paling lama {days} hari.} CAP {Batas harga harus berupa harga di atas nol.} STOP_LINE {Harga stop ({stop}) harus di bawah harga sekarang ({price}) dan di bawah batas harga.} STOP_DROP {Turun {asked}% bukan stop. Harus di bawah 100%.} PER_TRADE {Risiko per trade ({risk}) melebihi batas rugi ({limit}).} LOSS_SMALL {Batas rugi {limit} terlalu kecil untuk memasang satu order. Gunakan minimal {min}.} RANGE {Grid butuh dua harga: batas bawah dan batas atas rentangnya.} OUTSIDE {Harga sekarang ({price}) di luar {lower} sampai {upper}. Grid dimulai dengan harga di dalam rentangnya.} LINES {Grid memiliki {min} sampai {max} garis. Anda meminta {asked}.} TOO_DENSE {Garis-garis ini lebih rapat dari langkah harga pasar. Gunakan lebih sedikit garis atau rentang yang lebih lebar.} FEES {Setiap langkah akan menghasilkan lebih kecil dari biayanya. Gunakan lebih sedikit garis atau rentang yang lebih lebar.} WORST_CASE {Skenario terburuknya {worst}, di atas batas rugi Anda {limit}. Naikkan batasnya atau perkecil botnya.} HOLDS {Bot akan memegang {holds}. Bot memegang maksimal 20 kali batas ruginya, jadi {limit} terlalu rendah. Gunakan minimal {need}.} ACCOUNT {Bot bisa rugi {limit}, lebih dari isi akun ({account}).} MARKET_TAKEN {Bot lain sudah berjalan di {market}. Satu pasar, satu bot.} other {Mesin menolaknya ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {Simulasi memegang posisi atau order di {coin}. Tutup dulu, lalu mulai bot di Algo.} RUNNING {Bot sudah berjalan di {coin} dalam Simulasi. Hentikan dulu.} ELSEWHERE {Simulasi terbuka di tab lain. Mulai bot di sana.} LOST {Sebagian bot tidak sampai: {fields}. Tidak ada yang dimulai. Atur di Algo.} LATE {Bot menunggu terlalu lama dan tidak dimulai. Buat lagi atau atur di Algo.} TIMEOUT {Simulasi tidak membuka {coin} tepat waktu. Mulai bot di Algo.} other {Bot tidak dimulai di Simulasi. Atur di Algo.}}',
};

export default sentence;
