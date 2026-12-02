/**
 * Words of a results card, in Indonesian («Anda»): what an account — or one of RXN's algorithms in it, or an
 * agent — did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X and kept on its own
 * page rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written. Honest words only: every fee
 * as charged, no promise of money. Past results say nothing of the next.
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: written so. */
  card: {
    practice: 'Simulasi · tanpa uang sungguhan',
    tagline: 'Semua pasar. Satu terminal.',
    // Across a practice card. Capitals.
    stamp: 'SIMULASI',
    // Whose results. Capitals.
    scope: '{scope, select, grid {BOT GRID} twap {TWAP} chase {KEJAR} scale {SCALE} agent {AGEN} other {AKUN}}',
    // The span. Capitals.
    since: 'SEJAK {day}',
    period: '{period, select, 24h {24 JAM} 7d {7 HARI} 30d {30 HARI} weeks {{weeks, plural, other {# MINGGU TERAKHIR}}} other {SEPANJANG WAKTU}}',
    // Under the large figure: what it is. « · » between the parts.
    caption: '{practice, select, yes {Simulasi · } other {}}{kind, select, usd {PnL bersih} account {Return atas nilai akun} balance {Return atas saldo} budget {Return atas anggaran aktif} other {PnL bersih atas volume}} · {funding, select, yes {setelah biaya dan funding} part {setelah biaya, funding sebagian} other {setelah biaya, sebelum funding}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {atas nilai akun} balance {atas saldo} other {atas anggaran aktif}}',
    // The figures (drawn in capitals).
    volume: 'Volume',
    fees: 'Biaya',
    feeRate: 'Biaya / volume',
    funding: 'Funding',
    count: '{unit, select, trades {Trade} other {Penutupan}}',
    winRate: '{unit, select, trades {Trade untung} other {Penutupan untung}}',
    drawdown: 'Drawdown · ditutup',
    open: '{n, plural, other {# posisi terbuka}}',
    fills: 'Fill',
    closedOnly: 'Hanya posisi tertutup',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Akun simulasi · harga live} agent {Laporan fill Hyperliquid miliknya} algo {Fill Hyperliquid dari order-nya} other {Fill dan funding Hyperliquid}} · {days}',
  },
  /** The words of the post on X: what the period did and what each number is of. */
  post: {
    practice: 'Akun simulasi, tanpa uang sungguhan.',
    who: '{scope, select, account {Akun RXN saya} grid {Bot grid saya di RXN} twap {Order TWAP saya di RXN} chase {Order kejar saya di RXN} scale {Order scale saya di RXN} other {Agen {name} di RXN}}',
    period: '{period, select, 24h {24 jam terakhir} 7d {7 hari terakhir} 30d {30 hari terakhir} weeks {{weeks, plural, other {# minggu terakhir}}} other {sepanjang waktu}}',
    head: '{who}, {period}: {result} {kind, select, usd {bersih} account {atas nilai akun} balance {atas saldo} budget {atas anggaran aktif} other {bersih atas volume}}, {funding, select, yes {setelah biaya dan funding} part {setelah biaya, funding sebagian} other {setelah biaya, sebelum funding}}.',
    since: 'sejak {day}',
    open: '{n, plural, other {# posisi yang masih terbuka tidak termasuk di dalamnya.}}',
    past: 'Hasil masa lalu tidak mengatakan apa pun tentang yang akan datang.',
    volume: 'volume {usd}',
    feesUsd: 'biaya {usd}',
    feeRate: 'biaya {rate} dari volume',
    count: '{count} {unit, select, trades {trade} other {penutupan}}{has, select, yes {, {win} untung} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 hari».
    title: '{practice, select, yes {Simulasi · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Akun} grid {Bot grid} twap {TWAP} chase {Kejar} scale {Scale} other {Agen {name}}}',
    periodShort: '{period, select, 24h {24 jam} 7d {7 hari} 30d {30 hari} weeks {{weeks, plural, other {# minggu terakhir}}} other {sepanjang waktu}}',
    since: 'sejak {day}',
    // `{caption}` is the card's caption with its first « · » as a comma.
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Akun simulasi, harga live, tanpa uang sungguhan} agent {Laporan mingguan fill Hyperliquid miliknya} algo {Fill Hyperliquid dari order-nya sendiri} other {Fill dan funding Hyperliquid}}',
    // For a reader who cannot see the picture.
    alt: 'Kartu hasil RXN: {practice, select, yes {simulasi, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Buka terminal',
    agent: 'Lihat {name} di RXN',
    notePractice: 'Akun simulasi: harga live, tanpa uang sungguhan.',
    noteLive: 'Kartu yang dibuat seorang trader di RXN dari fill dan funding akunnya sendiri.',
    noteAgent: 'Dibuat dari laporan mingguan agen, dibaca dari Hyperliquid.',
    noteRest: 'RXN menampilkannya sebagaimana dibagikan. Setiap biaya tercantum sesuai yang dikenakan. Hasil masa lalu tidak mengatakan apa pun tentang yang akan datang.',
    noteRestPractice: 'RXN menampilkannya sebagaimana dibagikan. Biaya dihitung sebagaimana RXN akan mengenakannya. Hasil masa lalu tidak mengatakan apa pun tentang yang akan datang.',
    noteEarn: 'Orang yang membagikan tautan ini mungkin mendapat bagian dari biaya RXN yang dibayar trader yang datang lewat tautan ini.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Hasil',
    openLabel: 'Bagikan hasil Anda selama suatu periode',
    title: 'Bagikan hasil',
    period: 'Periode',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24J} 7d {7H} 30d {30H} weeks {{weeks}M} other {Semua}}',
    scope: 'Cakupan',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Kejar} scale {Scale} agent {Agen} other {Akun}}',
    reading: 'Membaca fill dan funding dari Hyperliquid…',
    failed: 'Hyperliquid tidak merespons. Coba lagi dalam satu menit.',
    retry: 'Coba lagi',
    empty: 'Tidak ada fill dalam periode ini.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Dibuat di browser Anda dari {kind, select, practice {jurnal simulasi Anda} agent {laporan mingguan agen} other {fill dan funding akun Anda di Hyperliquid}}. Posting di X menaruh kartu lebar di tautannya sendiri, rxn.gg/s/…: hanya gambar itu dan isinya yang dikirim ke RXN, tidak pernah alamat Anda.',
    aboutFees: 'Biaya adalah semua biaya dari fill, biaya Hyperliquid dan RXN bersama-sama, sesuai yang dikenakan.',
    aboutNet: 'PnL bersih adalah PnL tertutup dari fill dalam periode ini, dikurangi semua biaya{funding, select, yes {, ditambah funding yang diterima dan dikurangi funding yang dibayar} other {}}. Posisi terbuka tidak termasuk.',
    aboutAlgo: 'Kartu sebuah algoritma menghitung fill dari order-nya sendiri. Funding dibayar atas seluruh posisi, bukan atas order satu bot, jadi tidak dibagi.',
    aboutBase: '{kind, select, account {Tanpa dolar, return dihitung atas nilai rata-rata akun Anda selama periode ini, sesuai laporan Hyperliquid.} balance {Tanpa dolar, return dihitung atas saldo simulasi saat periode dimulai.} budget {Tanpa dolar, return dihitung atas rata-rata anggaran aktif agen.} other {Tanpa dolar, hasilnya dihitung atas volume trading.}}',
    aboutRound: 'Setiap angka dibulatkan ke arah yang lebih buruk: keuntungan dan volume ke bawah; kerugian, biaya, dan drawdown ke atas.',
    aboutTrades: 'Trade menghitung posisi yang dibuka dari nol hingga kembali ke nol dan ditutup dalam periode ini; posisi yang dibuka sebelum fill yang terbaca tidak dihitung. Drawdown maksimum adalah penurunan terdalam dari PnL bersih berjalan, fill demi fill.',
    aboutPartner: 'Tautan ini membawa kode mitra Anda, jadi trader yang datang lewat tautan ini menjadi milik Anda.',
    aboutPublic: 'Hyperliquid memublikasikan fill beserta akunnya: angka dolar yang persis bisa dicocokkan dengan alamat Anda. Posting hanya yang Anda rela dikaitkan dengan alamat itu.',
    readFrom: 'Hyperliquid menyediakan 10.000 fill terakhir: kartu ini dimulai pada {day}.',
    fundingPart: 'Funding untuk periode ini hanya terbaca sebagian.',
    tagsSince: 'Order grid dan TWAP dibedakan sejak awal; order kejar dan scale sejak 5 November 2026.',
  },
};

export default results;
