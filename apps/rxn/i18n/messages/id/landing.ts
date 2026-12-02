import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: 'Utama',
    brand: 'RXN, ke atas halaman',
    x: 'RXN di X',
    menu: 'Buka menu',
    leaderboard: 'Papan Peringkat',
  },
  cta: {
    open: 'Buka terminal',
    start: 'Mulai trading',
    demo: 'Coba Simulasi',
    openFull: 'Buka terminal',
    practice: 'Simulasi dengan harga live',
    more: 'Lihat selengkapnya',
  },
  invite: {
    line: 'Undangan dari {code}. Coba Simulasi dulu: Bitcoin dengan harga langsung, tanpa wallet.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {di hari Sabtu} sun {di hari Minggu} other {kapan saja}}.</line> <line>Tanpa libur.</line>',
    titlePlain: 'NVDA kapan saja. Tanpa libur.',
    rotate: 'NVDA · Emas · Tesla · Minyak · S&P 500',
    sub: 'Semua pasar Hyperliquid di satu terminal. Guard sebelum likuidasi, seluruh biaya sebelum klik.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {buka} other {tutup}}',
    newYork: 'New York {time}',
    timeFallback: 'Sen 09.30',
    rxn: 'RXN buka',
  },
  ticker: {
    label: 'Pasar, live dari Hyperliquid',
  },
  safety: {
    title: 'Terminal.\nBukan kustodian.',
    link: 'Cara kerja kunci trading',
    wallet: {
      tag: 'Wallet Anda',
      title: 'Anda yang menandatangani semuanya',
      line: 'Deposit dan penarikan hanya terjadi di Hyperliquid, ditandatangani oleh Anda. Satu tanda tangan mengaktifkan kunci trading.',
    },
    terminal: {
      tag: 'Terminal RXN',
      title: 'Bisa trading, tidak bisa tarik dana',
      line: 'Grafik, buku order, tiket order, dan Guard. Terminal memegang kunci khusus trading yang berlaku {min} hingga {max} hari, lalu Anda tanda tangan lagi.',
    },
    account: {
      tag: 'Akun Hyperliquid',
      title: 'Dana Anda tetap di sini',
      line: 'Margin dan posisi Anda ada di akun Hyperliquid Anda sendiri, atas nama Anda. Order dicocokkan dan diselesaikan di sana.',
    },
    signs: 'Menandatangani kunci',
    sends: 'Mengirim order',
    fine: 'Trading berisiko: di pasar yang cepat, Guard bisa terisi di harga yang lebih buruk.',
    can: {
      title: 'Kunci RXN bisa',
      orders: 'Memasang dan membatalkan order Anda',
      guard: 'Memasang stop Guard',
      close: 'Menutup posisi',
    },
    never: {
      title: 'Tidak pernah bisa',
      withdraw: 'Menarik dana',
      transfer: 'Mentransfer dana',
      outlive: 'Berlaku lebih dari {max, plural, other {# hari}}',
    },
  },
  markets: {
    title: 'Semua pasar.\nSatu layar.',
    shares: 'Saham dan indeks di sini adalah perpetual yang mengikuti harga, bukan saham sungguhan.',
    seeAll: 'Lihat semua pasar',
    live: 'Live dari Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, other {pasar}}',
      stocks: '{n, plural, other {saham AS, 24/7}}',
      crypto: '{n, plural, other {perpetual kripto}}',
      other: '{n, plural, other {indeks, komoditas, forex, dan lainnya}}',
    },
    label: 'Pasar, live dari Hyperliquid',
    kinds: 'Jenis pasar',
    tabs: { all: 'Semua', crypto: 'Kripto', stocks: 'Saham', indices: 'Indeks', commodities: 'Komoditas', fx: 'Forex' },
    kind: { crypto: 'Kripto', stocks: 'Saham', indices: 'Indeks', commodities: 'Komoditas', fx: 'Forex', preipo: 'Pra-IPO', rates: 'Suku bunga' },
    market: 'Pasar',
    price: 'Harga',
    change: '24j',
    volume: 'Volume',
    funding: 'Funding / j',
    loading: 'Membaca pasar…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Emas', sp500: 'S&P 500', eth: 'Ether', oil: 'Minyak WTI', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Akhir pekan\ntetap buka.',
    hours: 'jam dari penutupan Jumat hingga bel Senin. Saham, emas, dan minyak tetap diperdagangkan.',
  },
  clock: {
    dayShort: '{day, select, fri {Jum} sat {Sab} sun {Min} other {Sen}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24/7',
      title: 'Wall Street tutup. RXN tidak.',
      line: 'Saham, emas, dan minyak tetap diperdagangkan sepanjang malam dan akhir pekan. Tiket order memberi tahu kapan sesi AS buka lagi.',
    },
    scalp: {
      tag: 'Scalping',
      title: 'Candle satu detik jam 3 pagi.',
      line: 'Grafik tick dan satu detik, buku order, dan tape — live saat kota terlelap.',
    },
    guard: {
      tag: 'Guard',
      title: 'Stop Anda tetap berjaga.',
      line: 'Di setiap posisi yang bisa dilikuidasi, Guard berada di antara harga masuk dan likuidasi. Aktif secara default.',
    },
    practice: {
      tag: 'Simulasi',
      title: 'Latihan dulu dengan dana simulasi.',
      line: 'Perpetual milik Hyperliquid dengan harga live, dengan tiket order dan biaya terminal yang sama, sebelum Anda memakai dana sungguhan.',
    },
    bell: {
      tag: 'Akun Anda',
      title: 'Bel berbunyi. Anda sudah di pasar.',
      line: 'Grafik yang sama, buku order yang sama, akun yang sama, dari penutupan Jumat hingga pembukaan Senin.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'hingga {n}×',
    days: '{n, plural, other {# hari}}',
    daysShort: '{n} hari',
  },
  tools: {
    title: 'Dibuat untuk\nsetiap tick.',
    scalp: {
      tag: 'Tampilan Scalping',
      title: 'Candle satu detik. Trade di setiap harga.',
      alt: 'Tampilan Scalp RXN: order book dengan langkah harga bursa sendiri, beserta transaksi di tiap harga',
    },
    risk: {
      tag: 'Ukuran dari risiko',
      title: 'Pilih risiko Anda. Tiket order menghitung ukurannya.',
      result: '= {size}',
      stop: 'stop {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Stop di {share} jarak menuju likuidasi.',
      line: 'Dipasang langsung di Hyperliquid, di setiap posisi yang bisa dilikuidasi. Aktif secara default.',
      entry: 'Masuk',
      liq: 'Lik.',
    },
    chase: {
      tag: 'Kejar dan scale',
      title: 'Order Post-Only yang mengikuti harga.',
      alt: 'Kejar di Opsi lainnya tiket RXN: order post-only yang mengikuti harga hingga batas',
    },
    desk: {
      tag: 'Meja kerja Anda',
      title: 'Atur sekali. Pakai terus.',
      alt: 'Terminal RXN di komputer: grafik, buku order, transaksi, dan tiket dalam satu layar',
    },
  },
  predictions: {
    eyebrow: 'Prediksi',
    title: 'Trading event juga.',
    open: 'Buka Prediksi',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'Langsung',
    loading: 'Membaca pasar…',
    none: 'Saat ini belum ada harga langsung untuk ditampilkan. Daftar lengkapnya tinggal satu ketukan.',
  },
  cost: {
    title: 'Biaya jelas\nsebelum klik.',
    cap: 'Biaya RXN dikenakan di atas biaya Hyperliquid sendiri. Order TWAP tidak dikenai biaya RXN.',
    more: 'Cara kerja biaya',
  },
  fees: {
    what: {
      standard: 'kripto dan pasar standar',
      growth: 'pasar dalam mode growth, termasuk sebagian besar saham',
      postOnly: 'order limit Post-Only yang Anda pasang',
      algo: 'order Post-Only dari kejar atau scale',
    },
  },
  calc: {
    title: 'Berapa biaya RXN?',
    size: 'Ukuran posisi',
    kind: 'Jenis order',
    kinds: { standard: 'Pasar standar', growth: 'Mode growth', algo: 'Kejar / scale', postOnly: 'Limit Post-Only Anda' },
    fee: 'Biaya RXN',
    of: '{rate} dari {size}',
  },
  agents: {
    eyebrow: 'Agen',
    early: 'Akses awal',
    readOnly: 'Untuk sementara hanya baca',
    title: 'Beri agen anggaran.\nBukan kunci.',
    figures: {
      tools: 'tool untuk membaca pasar',
      days: 'mandat terlama',
      withdraw: 'cara menarik dana',
    },
    mandate: {
      label: 'Contoh batas yang Anda tanda tangani untuk agen',
      head: 'Batas agen',
      tag: 'Contoh',
      loss: 'Batas rugi',
      size: 'Posisi hingga',
      guard: 'Guard',
      guardValue: 'Sebelum setiap likuidasi',
      note: 'Ditandatangani sekali oleh wallet Anda. Menutup posisi selalu diproses.',
    },
    board: {
      title: 'Atau pilih dari papan peringkat',
      ranked: 'Diperingkat setelah {n} fill nyata',
      fresh: 'Baru',
      'funding-harvest': 'Pasar apa saja',
      'trend-rider': 'BTC dan ETH',
      'earnings-guard': 'Perpetual saham AS',
      'weekend-index': 'Perpetual S&P 500',
    },
    link: 'Jelajahi agen',
  },
  practice: {
    eyebrow: 'Simulasi',
    title: 'Latihan dulu sebelum live.',
    line: '{balance} dana simulasi di perpetual milik Hyperliquid. Tanpa wallet.',
    figures: {
      balance: 'saldo simulasi',
      replay: 'kecepatan replay tertinggi untuk pasar kemarin',
    },
  },
  partners: {
    title: 'Ajak trader.\nDapatkan {share} dari biaya.',
    line: 'dari biaya RXN yang dibayar trader ajakan Anda, selama {months, plural, other {# bulan}} sejak trade pertama mereka.',
    fine: 'Hanya trader baru yang dihitung. Wallet Anda sendiri tidak.',
    steps: {
      share: { title: 'Bagikan tautan Anda' },
      trade: { title: 'Mereka trading di RXN' },
      paid: { title: 'Anda menerima USDC' },
    },
    go: 'Buka Referral',
    creators: {
      tag: 'Kreator agen',
      line: 'dari biaya RXN yang dibayar trade agen Anda, untung atau rugi. Diperingkat berdasarkan fill nyata.',
      go: 'Buat agen',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Pasar dalam angka.',
    all: 'Semua artikel',
    english: 'Bahasa Inggris',
    day: '{day} {month} {year}',
  },
  start: {
    title: 'Empat langkah ke trade pertama Anda.',
    connect: { title: 'Hubungkan', line: 'Wallet EVM yang sudah Anda pakai — Rabby, MetaMask, atau lainnya.' },
    fund: { title: 'Tambah dana', line: 'Dari jaringan mana pun, sekitar satu menit. Dana tetap berada di akun Hyperliquid milik Anda sendiri.' },
    enable: { title: 'Aktifkan trading', line: 'Satu tanda tangan. Kunci yang bisa trading dan tidak bisa menarik dana.' },
    trade: { title: 'Mulai trading', line: 'Ukuran dari risiko yang Anda pilih. Guard sebelum likuidasi, secara default.' },
    paused: 'Trading segera dibuka',
    pausedLine: 'Semua pasar sudah live di terminal. Lihat-lihat tanpa wallet.',
  },
  faq: {
    title: 'Pertanyaan',
    docs: 'Baca dokumentasi',
    money: {
      q: 'Di mana dana saya?',
      a: 'Di akun Hyperliquid Anda sendiri, atas nama Anda. RXN tidak pernah memegangnya. Deposit dan penarikan hanya terjadi di Hyperliquid, ditandatangani oleh wallet Anda.',
    },
    key: {
      q: 'Bisakah kunci RXN menarik dana?',
      a: 'Tidak. Kunci ini bisa trading, tetapi tidak bisa menarik atau mentransfer dana, dan berlaku {min} hingga {max} hari. Trade yang dipasangnya tetap bisa menggerus margin.',
    },
    wallet: {
      q: 'Apakah saya butuh wallet untuk melihat-lihat?',
      a: 'Tidak. Semua pasar, grafik, dan buku order terbuka tanpa wallet, dan Simulasi memberi Anda {balance} dengan harga live. Hubungkan wallet hanya saat Anda ingin trading sungguhan.',
    },
    cost: {
      q: 'Berapa biayanya?',
      a: 'Biaya Hyperliquid ditambah biaya RXN: {standard} untuk kripto dan pasar standar, {growth} untuk pasar dalam mode growth, termasuk sebagian besar saham, {algo} untuk order Post-Only dari kejar atau scale, {postOnly} untuk order limit Post-Only yang Anda pasang. Tiket order menunjukkan totalnya sebelum Anda tanda tangan.',
    },
    stocks: {
      q: 'Apakah sahamnya saham sungguhan?',
      a: 'Bukan. Itu kontrak perpetual yang mengikuti harga: tanpa kepemilikan, dividen, atau hak suara.',
    },
    sunday: {
      q: 'Bagaimana saham bisa diperdagangkan di hari Minggu?',
      a: 'Perpetual saham di bursa yang dibangun di atas Hyperliquid diperdagangkan nonstop. Di luar sesi AS, harga berasal dari buku order masing-masing bursa tersebut, jadi pergerakan dan spread bisa lebih lebar. Tiket order memberi tahu kapan sesi AS buka lagi.',
    },
    guard: {
      q: 'Apakah Guard exit yang pasti?',
      a: 'Tidak. Guard adalah stop di Hyperliquid, di {share} jarak dari harga masuk ke likuidasi. Di pasar yang bergerak cepat, stop bisa terisi di harga yang lebih buruk.',
    },
    independent: {
      q: 'Apakah RXN bagian dari Hyperliquid?',
      a: 'Bukan. RXN adalah terminal independen yang dibangun di atas API publik Hyperliquid. Order dikirim ke Hyperliquid dan diselesaikan di sana.',
    },
  },
  final: {
    closed: 'Pasar tutup.\nRXN buka.',
    open: 'Pasar buka.\nRXN tetap buka.',
  },
} satisfies Messages['landing'];

export default landing;
