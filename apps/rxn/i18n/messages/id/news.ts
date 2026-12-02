/**
 * Words of rxn.gg/news: the list, the sections, an article's frame, the author, how the desk works and its
 * method, written whole by the server (lib/news/pages.ts). An article's own words are its file's (content/news), and
 * its translations' (content/news/<lang>/). The titles and descriptions for search are `meta`; English's are the same
 * as `lib/site.ts` PAGES (a test keeps them so).
 */
const news = {
  skip: 'Langsung ke konten',
  blog: 'Blog',
  sub: 'Pelajaran, pasar, dan apa yang kami bangun. Setiap angka dibaca dari data.',
  howWeWork: 'Cara kami bekerja',
  methodology: 'Metodologi',
  rss: 'Umpan RSS',
  sections: 'Rubrik',
  all: 'Semua',
  empty: {
    title: 'Artikel pertama segera hadir.',
    text: 'Data pasar, diperiksa dan disetujui sebelum tayang.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'Berita', line: 'Apa yang baru saja terjadi di pasar Hyperliquid, dalam angka.' },
    learn: { name: 'Belajar', line: 'Cara kerja RXN dan futures perpetual: biaya, order, risiko, dan terminal, dijelaskan dengan sederhana.' },
    'stocks-indices': { name: 'Saham & indeks', line: 'Perpetual saham dan indeks di Hyperliquid: laporan earnings, keterbukaan informasi, dan trading saat bursa tutup.' },
    crypto: { name: 'Kripto', line: 'Bitcoin, Ether, dan kripto lainnya di Hyperliquid, dalam angka.' },
    'commodities-fx': { name: 'Emas, minyak & forex', line: 'Emas, perak, minyak, dan mata uang sebagai perpetual di Hyperliquid, dalam angka.' },
    predictions: { name: 'Prediksi', line: 'Pasar prediksi di RXN dan Hyperliquid: apa itu, bagaimana penyelesaiannya, dan apa yang diperdagangkan.' },
    'rxn-updates': { name: 'Pembaruan RXN', line: 'Yang baru di terminal RXN, dan cara kerjanya.' },
  },
  categoryEmpty: {
    title: 'Belum ada artikel di rubrik ini.',
    text: 'Setiap artikel disetujui oleh manusia sebelum tayang.',
  },
  chip: {
    draft: 'Draf · belum disetujui',
    sample: 'Contoh · tidak ada di rxn.gg',
    corrected: 'Dikoreksi',
    english: 'Dalam bahasa Inggris',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: 'Terbit {when}',
  notPublished: 'Belum terbit',
  updated: 'Diperbarui {when}',
  seeCorrections: 'Lihat koreksi',
  corrections: 'Koreksi',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Trading {ticker} di RXN',
  tradeAny: 'Trading di RXN',
  made: {
    guide: 'Setiap angka adalah angka yang tertulis di rxn.gg/docs, diperiksa oleh kode.',
    data: 'Disusun dari data. Setiap angka diperiksa oleh kode.',
    approved: 'Disetujui oleh manusia sebelum terbit.',
    notApproved: 'Belum disetujui oleh manusia.',
  },
  sources: 'Sumber',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} menit baca',
  onThisPage: 'Di halaman ini',
  keepLearning: 'Lanjut belajar',
  startHere: 'Mulai di sini',
  startHereLine: 'Langkah demi langkah, dengan layar asli terminal.',
  latest: 'Terbaru',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: 'Diterjemahkan dari bahasa Inggris. Setiap angka sama dengan aslinya, diperiksa oleh kode.',
  readEnglish: 'Baca dalam bahasa Inggris',
  untranslated: 'Artikel ini belum diterjemahkan ke {language}. Berikut versi bahasa Inggrisnya.',
  breadcrumb: 'Jejak navigasi',
  author: {
    line: 'Pasar Hyperliquid dalam angka. Drafnya ditulis oleh model, setiap angka diperiksa oleh kode, setiap artikel disetujui oleh manusia.',
    articles: 'Artikel',
    none: 'Belum ada artikel.',
    noneText: 'Setiap artikel disetujui oleh manusia sebelum tayang.',
  },
  steps: {
    title: 'Cara kerjanya',
    read: 'Baca',
    readText: 'Kode membaca data publik Hyperliquid. Tidak ada model yang menebak angka.',
    draft: 'Tulis',
    draftText: 'Model menulis teks dari angka-angka itu dalam bahasa Inggris, lalu menerjemahkannya ke bahasa-bahasa situs.',
    check: 'Periksa',
    checkText: 'Kode mencocokkan setiap angka di teks dan di setiap terjemahan dengan data, dan kata-katanya dengan aturan kami.',
    approve: 'Setujui',
    approveText: 'Manusia membaca artikel bahasa Inggrisnya dan menyetujuinya. Tanpa itu, tidak ada yang tayang.',
  },
  how: {
    sub: 'Model menulis draf. Kode memeriksa setiap angka. Manusia menyetujui setiap artikel.',
    rules: 'Aturan kami',
    rule1: 'Fakta dan angka, beserta sumber dan waktunya dalam UTC.',
    rule2: 'Tanpa prediksi, tanpa saran, tanpa janji imbal hasil.',
    rule3: 'Berita media lain tidak kami muat ulang: cukup faktanya, angkanya, dan tautan ke sumber pertamanya.',
    rule4: 'Koreksi dicantumkan di artikel, bertanggal, di bagian atas dan bawah.',
    model: 'Apa yang dilakukan model, dan apa yang tidak',
    model1: 'Model menulis kalimat di sekitar angka yang sudah dibaca oleh kode. Model tidak menentukan nilai sebuah angka: jika teks memuat angka yang tidak ada di data artikel, artikel dihentikan sebelum dilihat manusia.',
    model2: 'Manusia membaca setiap artikel sebelum tayang dan bisa mengubah atau membatalkannya. Tidak ada yang terbit secara otomatis.',
    languages: 'Bahasa lain',
    languages1: 'Setiap artikel ditulis dalam bahasa Inggris dan diterjemahkan ke bahasa-bahasa lain di situs ini setelah disetujui manusia. Kode memeriksa bahwa setiap angka, ticker, dan tautan dalam terjemahan sama dengan aslinya; terjemahan yang tidak lolos tidak ditampilkan, dan halaman menampilkan teks bahasa Inggris sebagai gantinya.',
    mistakes: 'Kesalahan',
    mistakes1: 'Jika kami keliru, kami memperbaikinya dan menyebutkannya di artikel: apa yang berubah dan kapan. Tanggal perubahan tampil di samping tanggal terbit.',
  },
  method: {
    sub: 'Dari mana angka kami berasal, dan cara kami membulatkannya.',
    data: 'Data',
    source: 'Sumber.',
    sourceText: 'API publik Hyperliquid: pasar, harga, candle, funding, dan Open Interest.',
    time: 'Waktu.',
    timeText: 'UTC. Satu hari berlangsung dari 00:00 hingga 24:00 UTC; akhir pekan adalah Sabtu dan Minggu, UTC.',
    volume: 'Volume.',
    volumeText: 'Nosional, dalam dolar AS. Jika kami memperkirakannya dari candle, artikel menyebutkannya.',
    rounding: 'Pembulatan.',
    roundingText: 'Dua atau tiga angka penting. Setiap angka dalam artikel disimpan di datanya beserta sumbernya, dan kode memeriksa teks terhadapnya.',
    weekend: 'Harga akhir pekan dan hari libur',
    weekendText: 'Pasar HIP-3 diperdagangkan sepanjang waktu, juga saat bursa yang mencatatkan aset acuannya tutup. Harga akhir pekan berasal dari buku order sampai bursa buka, sehingga bisa menjauh dari harga pembukaan aset acuannya.',
    dont: 'Yang tidak kami lakukan',
    dontText: 'Kami tidak memprediksi harga dan tidak memberi tahu siapa pun apa yang harus diperdagangkan. Angka di rxn.gg/news menggambarkan apa yang terjadi di Hyperliquid, pada waktu yang disebutkannya.',
  },
  lost: {
    title: 'Tidak ada di sini',
    text: 'Artikel ini tidak ada di rxn.gg.',
    all: 'Semua artikel',
  },
  unavailable: {
    title: 'Segera kembali',
    text: 'Blog sedang tidak tersedia.',
    open: 'Buka terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'Blog RXN | Pasar Hyperliquid dalam angka', description: 'Liputan berbasis data tentang pasar Hyperliquid: saham, indeks, dan komoditas HIP-3, funding, listing, dan akhir pekan. Setiap angka dibaca dari data.' },
    howWeWork: { title: 'Cara kami bekerja | Blog RXN', description: 'Cara Blog RXN dibuat: model menulis draf dari data Hyperliquid, kode memeriksa setiap angka, dan manusia menyetujui setiap artikel.' },
    methodology: { title: 'Metodologi | Blog RXN', description: 'Dari mana angka Blog RXN berasal: API publik Hyperliquid, hari UTC, volume nosional, pembulatan, dan harga akhir pekan.' },
    author: { title: 'RXN Data Desk | Blog RXN', description: 'RXN Data Desk menyajikan pasar Hyperliquid dalam angka: drafnya ditulis oleh model, setiap angka diperiksa kode, disetujui oleh manusia.' },
    category: '{name} | Blog RXN',
    article: '{title} | Blog RXN',
    lost: 'Tidak ditemukan | Blog RXN',
    lostText: 'Halaman ini tidak ada di rxn.gg.',
    unavailable: 'Tidak tersedia | Blog RXN',
    previewAlt: 'RXN — Semua pasar. Satu terminal. Kripto, saham, indeks, Pra-IPO, emas, minyak, dan forex. Futures perpetual 24/7, dibangun di Hyperliquid.',
  },
};

export default news;
