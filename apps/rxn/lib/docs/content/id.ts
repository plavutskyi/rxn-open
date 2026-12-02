import type { DocsTranslation } from '../model.ts';

/** rxn.gg/docs in Indonesian (Anda): each chapter is the English one block for block. */
const docs: DocsTranslation = {
  intro: {
    title: 'Pengantar',
    description: 'Apa itu RXN: terminal pro untuk setiap pasar Hyperliquid — kripto, saham, indeks, emas, minyak, dan forex — dengan dana tetap di akun Anda sendiri.',
    lead: 'RXN adalah terminal untuk tiap pasar Hyperliquid — kripto, saham, emas, forex — dan dana tetap di akun Anda.',
    blocks: [
      {
        steps: [
          { title: 'Lihat tanpa wallet', text: 'Semua pasar, grafik, dan buku order tampil live di [rxn.gg/trade](/trade).' },
          { title: 'Simulasi gratis', text: '{practiceBalance} dana simulasi di harga live, dengan tiket order yang sama.' },
          { title: 'Trading dari akun Anda', text: 'Hubungkan wallet, deposit USDC, dan RXN mengirim order Anda.' },
        ],
      },
      {
        flow: [
          { title: 'Wallet Anda', text: 'Menandatangani deposit dan penarikan. Hanya wallet yang memindahkan dana.' },
          { title: 'RXN', text: 'Mengirim order dengan kunci yang bisa trading, tak pernah bisa menarik dana.' },
          { title: 'Akun Hyperliquid Anda', text: 'Menyimpan dana dan posisi Anda, di blockchain.' },
        ],
        caption: 'RXN tidak pernah menerima dana Anda: dana ada di akun Hyperliquid Anda sendiri.',
      },
      { h2: 'Apa itu RXN', id: 'what' },
      { p: 'Satu layar berisi grafik, buku order, tiket order, dan posisi Anda, plus tambahan RXN di atas Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'Terminal dalam satu layar: grafik, buku order, tiket order, dan posisimu; di sini setiap angka dibuat abu-abu.',
        alt: 'Terminal RXN selebar layar: bilah bagian, grafik dengan alatnya, buku order, tiket order dengan Long, Short, dan jumlah, serta tabel posisi di bawah grafik; setiap angka berupa bilah abu-abu.',
      },
      {
        more: 'Semua yang ada di RXN',
        body: [
          { p: 'RXN adalah situs web dan aplikasi — sebuah terminal — yang mengirim order Anda ke Hyperliquid, bursa terdesentralisasi dengan buku order sendiri.' },
          { p: 'Anda melihat grafik, buku order, tiket order, dan posisi Anda dalam satu layar, dengan apa yang ditambahkan RXN di atas Hyperliquid: **Guard** (stop otomatis sebelum likuidasi), biaya penuh sebuah trade sebelum Anda mengeklik, Kejar (Chase) dan meja scalping, simulasi di harga live, prediksi dari venue lain lewat AGG, agen AI, bot dalam anggaran yang Anda tanda tangani, dan bridge lintas chain. Setiap bagian dokumentasi ini menyebutkan statusnya. [Peta produk](/docs/map).' },
          {
            ul: [
              '**Terminal** — grafik, buku order, tiket order, posisi, dan screener semua pasar di [rxn.gg/trade](/trade).',
              '**Pasar** — kripto, saham, indeks, pre-IPO, komoditas seperti emas dan minyak, serta forex: setiap pasar yang terdaftar di Hyperliquid, dari futures perpetual miliknya sendiri hingga pasar yang di-deploy tim lain di atasnya (HIP-3).',
              '**Perlindungan** — Guard aktif secara default di setiap posisi yang bisa dilikuidasi, pengecekan biaya sebelum setiap order, dan langkah persetujuan untuk leverage di atas {consentAbove}.',
              '**Tools** — TWAP, Kejar, Scale, trailing stop, tangga TP/SL, hotkey, dan meja scalping. [Tools](/docs/tools).',
              '**Otomatisasi** — bot dan autopilot yang trading dalam anggaran rugi yang Anda tanda tangani. [Otomatisasi & bot](/docs/automation).',
              '**Prediksi** — pasar hasil milik Hyperliquid (HIP-4) dan, lewat AGG, Polymarket dan lainnya, dengan {aggViewOnly} hanya untuk dilihat. [Prediksi](/docs/predictions).',
              '**Agen** — agen AI yang trading di akun Anda dalam anggaran yang Anda tanda tangani, serta server MCP untuk agen Anda sendiri (akses awal). [Agen](/docs/agents), [Untuk developer](/docs/developers).',
              '**Dana masuk dan keluar** — deposit dari chain mana pun, tarik ke chain mana pun, swap dan bridge di [rxn.gg/bridge](/bridge). [Akun & dana](/docs/account).',
              '**Musim** — poin, papan peringkat, dan referral. [Musim & referral](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Untuk siapa RXN', id: 'who' },
      { p: 'Untuk pemula futures perpetual, trader aktif dan scalper, serta pembuat bot dan agen AI.' },
      {
        more: 'Apa yang didapat masing-masing',
        body: [
          {
            ul: [
              '**Baru mengenal futures perpetual** — coba semuanya dengan {practiceBalance} dana simulasi di harga live, tempat, di 1× dengan margin terisolasi, Anda paling banyak kehilangan yang Anda setor; tiket order menampilkan biaya sebelum Anda mengeklik; secara default, Guard aktif sejak trade pertama di setiap posisi yang bisa dilikuidasi.',
              '**Trader aktif dan scalper** — meja scalping dengan buku order pada tick Hyperliquid sendiri, hotkey, Kejar, dan trading sekali klik.',
              '**Trader saham dan komoditas** — saham AS, indeks, emas, dan minyak tetap bisa diperdagangkan pada malam hari dan akhir pekan, saat bursa asalnya tutup.',
              '**Builder** — server MCP (akses awal) dan tautan yang membuka tiket order yang sudah terisi, untuk bot atau agen AI Anda sendiri. [Untuk developer](/docs/developers).',
              '**Partner** — tautan referral yang membayar {partnerShare} dari biaya RXN yang dibayar trader Anda, dan {creatorShare} untuk kreator agen, untung atau rugi.',
              '**Biaya** — cara RXN menghasilkan pendapatan dan apa saja yang sudah live ada di [Untuk partner](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Dibangun di Hyperliquid', id: 'hyperliquid' },
      { p: 'Bursa dengan blockchain-nya sendiri, tempat setiap order dan biaya bersifat publik. RXN adalah layar di depannya.' },
      {
        more: 'Venue lain, pasar hasil, dan cara RXN menghasilkan pendapatan',
        body: [
          { p: 'Hyperliquid adalah bursa terdesentralisasi yang menjalankan blockchain sendiri dengan buku order penuh: setiap order, fill, biaya, dan likuidasi tercatat secara publik di sana. RXN adalah antarmuka (front end) untuk bursa itu — RXN tidak menjalankan buku order sendiri, tidak mengambil sisi lawan dari trade Anda, dan tidak menetapkan harga.' },
          { p: 'Hyperliquid mengizinkan tim lain men-deploy pasar di atasnya (**HIP-3**) — misalnya trade[XYZ] mencantumkan saham AS, indeks, dan komoditas. RXN membaca setiap venue seperti itu secara live, jadi pasar baru muncul di terminal begitu Hyperliquid mencantumkannya. Pasar hasil milik Hyperliquid (**HIP-4**) ada di tab Prediksi.' },
          { p: 'RXN menghasilkan pendapatan lewat **biaya builder** milik Hyperliquid sendiri: biaya kecil untuk order yang dikirim lewat RXN, dibayarkan ke alamat publik RXN. Anda menyetujui batas atasnya sekali di wallet Anda. Untuk bridge, swap, dan pembelian AGG, biaya RXN adalah biaya aplikasi yang ditampilkan dalam penawaran harga. [Biaya](/docs/fees).' },
        ],
      },
      { h2: 'Di mana dana Anda', id: 'money' },
      { p: 'Di **akun Hyperliquid Anda sendiri**, terikat ke wallet Anda. RXN tidak pernah menerimanya dan tak bisa memindahkannya.' },
      { note: 'Jika rxn.gg tidak bisa diakses, posisi Anda tetap di Hyperliquid: lihat dan tutup di app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'Kunci, dan satu pengecualian',
        body: [
          { p: 'Dana Anda ada di akun Hyperliquid Anda sendiri, yang dimiliki alamat wallet Anda. Satu-satunya pengecualian adalah prediksi lewat AGG: dana tersebut ada di akun AGG Anda, yang dibuka dengan wallet yang sama. [Prediksi](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Uangmu ada di akun Hyperliquid milikmu sendiri, yang terikat pada alamat dompetmu. Prediksi lewat AGG juga dibayar dari akun itu atau dompetmu. Uang yang sudah ada di saldo AGG lama dipakai lebih dulu, selama cukup untuk transaksi. [Prediksi](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'Untuk trading, Anda memberi RXN sebuah **kunci** yang oleh Hyperliquid diizinkan memasang, mengubah, dan membatalkan order — dan ditolak untuk penarikan atau transfer apa pun. Kunci ini tersimpan tersegel di browser Anda selama {keyDays} hari, dan bisa Anda nonaktifkan kapan saja. [Keamanan & risiko](/docs/security#key).' },
        ],
      },
      { h2: 'Peta dokumentasi', id: 'map' },
      { p: 'Setiap fitur RXN, yang sudah berjalan dan yang sedang dibangun, ada di [peta produk](/docs/map).' },
      {
        cards: [
          { title: 'Memulai', text: 'Dari pertama melihat hingga trade pertama.', href: '/docs/start' },
          { title: 'Akun & dana', text: 'Deposit, penarikan, bridge, dan swap.', href: '/docs/account' },
          { title: 'Trading', text: 'Order, leverage, likuidasi, dan Guard.', href: '/docs/trading' },
          { title: 'Biaya', text: 'Setiap biaya, dengan contoh dalam dolar.', href: '/docs/fees' },
          { title: 'Keamanan & risiko', text: 'Apa yang bisa dan tak pernah bisa dilakukan RXN.', href: '/docs/security' },
          { title: 'FAQ & glosarium', text: 'Jawaban singkat dan setiap istilah.', href: '/docs/faq' },
        ],
      },
      { note: 'Leverage bisa cepat menghabiskan margin — di Cross, juga sisa akun. RXN perangkat lunak, bukan nasihat.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Peta produk',
    description: 'Setiap fitur RXN beserta statusnya — aktif, akses awal, di Simulasi, sedang dibangun, atau direncanakan — dan tautan ke penjelasan lengkapnya.',
    lead: 'Semua yang ada dan akan ada di RXN, setiap fitur dengan statusnya dan tautan ke penjelasan lengkapnya.',
    blocks: [
      { note: 'Rencana bisa berubah. Tidak ada tanggal di sini; setiap status dibaca dari situs tempat halaman ini dibangun.', tone: 'info' },
      { scheme: 'states', labels: ['Sudah aktif', 'Akses awal', 'Di Simulasi', 'Sedang dibangun', 'Direncanakan'], caption: 'Berapa fitur di tiap status di situs ini, dihitung dari daftar yang sama dengan peta di bawah.' },
      { h2: 'Sudah aktif', id: 'live' },
      { p: 'Di rxn.gg hari ini, untuk semua orang.' },
      { map: 'live' },
      { h2: 'Akses awal', id: 'early' },
      { p: 'Terbuka untuk pengguna pertama; cara kerjanya masih bisa berubah.' },
      { map: 'early' },
      { h2: 'Di Simulasi', id: 'practice' },
      { p: 'Berjalan di Simulasi, dengan dana simulasi di harga live; trading sungguhan menyusul.' },
      { map: 'practice' },
      { h2: 'Sedang dibangun', id: 'building' },
      { p: 'Kodenya sudah ditulis atau sedang dikerjakan, belum ada di rxn.gg. Setiap bagian menjelaskan cara kerjanya nanti.' },
      { map: 'building' },
      { h2: 'Direncanakan', id: 'planned' },
      { p: 'Dijelaskan lengkap agar Anda bisa melihat arah RXN; pengerjaannya belum dimulai.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Memulai',
    description: 'Dari pertama melihat hingga trade pertama di RXN: simulasi dengan {practiceBalance}, hubungkan wallet, deposit, lalu aktifkan trading dengan kunci RXN.',
    lead: 'Semua pasar bisa dilihat tanpa wallet dan dicoba tanpa uang; empat langkah menuju trade sungguhan pertama.',
    blocks: [
      {
        steps: [
          { title: 'Simulasi', text: '{practiceBalance} dana simulasi di harga live, dengan aturan yang sama.' },
          { title: 'Hubungkan dan deposit', text: 'Wallet browser apa pun; USDC dari chain mana pun ke akun Hyperliquid Anda.' },
          { title: 'Aktifkan trading', text: 'Tanda tangani kunci RXN sekali. Secara default, Guard terpasang di setiap posisi yang bisa dilikuidasi.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'Terminal di ponsel, dalam Simulasi: harga live, tanpa wallet dan tanpa uang sungguhan.',
        alt: 'Terminal RXN di ponsel dalam mode Simulasi: pasar, harganya, dan grafiknya.',
      },
      { h2: 'Melihat tanpa wallet', id: 'look' },
      { p: 'Buka [rxn.gg/trade](/trade): harga, grafik, buku order, dan screener semua pasar tampil live tanpa wallet.' },
      {
        more: 'Pasar dan tata letak',
        body: [{ p: 'Terminal terbuka di BTC. Pilih pasar mana pun dari pencarian atau tab **Pasar**: tab ini mencantumkan setiap pasar dari setiap venue Hyperliquid beserta pergerakan dalam satu jam dan satu hari, volume, Open Interest (ukuran total semua posisi terbuka), funding, dan leverage tertinggi. Tiga tata letak — **Trading** (Trade), **Scalping** (Scalp), dan **Riset** (Research) — mengatur blok sesuai kebutuhan Anda; blok bisa dipindah, ditambah, dan dilepas ke jendela sendiri.' }],
      },
      { h2: 'Simulasi', id: 'practice' },
      { p: 'Dana simulasi di harga live, dengan aturan yang sama seperti trading sungguhan. [Mulai simulasi](/trade?practice=1).' },
      { note: 'Simulasi tersedia untuk perpetual milik Hyperliquid; saham, emas, dan minyak belum ada.', tone: 'off' },
      {
        more: 'Fill di simulasi, replay, dan trading sungguhan',
        body: [
          { p: 'Fill mengikuti aturan Hyperliquid — buku order, slippage, biaya ({hlTaker} taker dan {hlMaker} maker ditambah {feeStd} dari RXN), funding setiap jam, dan likuidasi. Posisi dan order tetap tersimpan di browser ini saat Anda kembali; apa yang dilakukan pasar selama Anda pergi tetap berlaku untuknya.' },
          {
            ul: [
              '**Tiket order** — milik Simulasi sendiri: jumlah sebagai margin, ukuran, atau risiko, cara eksekusi, dan Hanya kurangi (di Demo, harga pasar).',
              '**Replay** — putar ulang hari kemarin dengan kecepatan ×1 hingga ×60 di akun terpisah, di samping akun live.',
              '**Grid** — bot grid berjalan dalam simulasi. [Grid](/docs/tools#grid).',
              '**Riil / Simulasi** — sakelar di bagian atas. Simulasi hanya aktif jika Anda memilihnya: lewat sakelar, tautan simulasi, atau **Mulai di Simulasi** di pengaturan; memuat ulang halaman mempertahankan mode Anda saat itu; kunjungan baru dibuka di Riil, atau di Simulasi dengan **Mulai di Simulasi**. Akun simulasi Anda tetap tersimpan.',
            ],
          },
        ],
      },
      { h2: 'Lima langkah di Simulasi', id: 'path' },
      { p: 'Baru di futures? Lima langkah singkat di Simulasi membawa Anda dari dua tombol ke rencana yang bisa dijaga bot.' },
      { note: 'Panduan Simulasi belum diaktifkan di situs ini.', tone: 'off', when: '!path' },
      {
        more: 'Lima langkah',
        body: [
          {
            ol: [
              '**Trade pertama** — pilih jumlah, lalu **Long** atau **Short**. Sebelum Anda mengetuk, tiket menunjukkan kerugian terbesar dan biaya yang Anda bayar.',
              '**Stop** — pasang stop pada posisi dan lihat harga penutupannya. Guard sudah berjaga di mana pun posisi bisa dilikuidasi, sebelum likuidasi.',
              '**Keluar** — tutup setengah, lalu sisanya. Menutup setengah mengunci sebagian hasil; sisanya tetap terbuka.',
              '**Rencana** — tiga baris: alasan masuk, di mana Anda salah, dan bila mau, di mana ambil untung.',
              '**Bot** — jalankan bot di Simulasi: bot dari satu kalimat membawa rencana Anda dengan stop-nya, dan take-nya jika ada; grid dimulai di tiket; di ponsel, lewat Bot. Bot di Simulasi berjalan selama RXN terbuka. Lalu, saat siap, hubungkan wallet.',
            ],
          },
          { p: 'Setiap langkah menyorot bagian terminal yang dibahasnya, dan ditandai selesai saat Anda melakukannya di sana. **Lewati** menunda satu langkah, baris lima langkah membawa kembali langkah mana pun, dan tanda silang menutup panduan selamanya. Di komputer berupa kartu di atas tiket, di ponsel berupa panel di bawah grafik. Tidak muncul di perangkat yang pernah menghubungkan wallet. Semuanya uang latihan: tanpa wallet dan tanpa order apa pun di Hyperliquid.' },
          { h3: 'Rencana' },
          { p: 'Di samping tiga baris rencana, tren 1 jam, 4 jam, dan sehari: yang sudah dilakukan harga, bukan ramalan. Di bawahnya, biaya stop jika tersentuh, termasuk biaya trading.' },
          {
            ul: [
              'Selama posisi belum punya stop, «di mana saya salah» dimulai dari harga Guard, sedikit sebelum likuidasi, dan mengikutinya sampai Anda mengetik harga sendiri: harga baru saat Guard bergeser, kolom kosong saat Anda mematikan Guard.',
              'Baris di bawah kolom menyebutkan harga siapa itu. Di sana Guard menutup dengan harga pasar, sebelum likuidasi, dan harga yang melompat bisa tereksekusi lebih jauh.',
              'Pasang stop Anda sendiri lebih dekat: stop yang melewati harga Guard, lebih dekat ke likuidasi, tidak disimpan, karena harga mencapai Guard lebih dulu.',
              '**Simpan rencana** memasang stop di posisi terbuka Anda, dan take hanya jika Anda mengisinya.',
            ],
          },
        ],
      },
      { h2: 'Hubungkan wallet', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet, atau wallet browser apa pun. Akun Hyperliquid Anda adalah akun wallet itu.' },
      {
        more: 'Di ponsel',
        body: [
          { p: 'RXN bekerja dengan wallet EVM di browser Anda yang memperkenalkan dirinya ke halaman. Akun Hyperliquid Anda adalah akun dari alamat wallet itu — sama dengan yang Anda lihat di app.hyperliquid.xyz.' },
          {
            ul: [
              'Di ponsel, **Hubungkan wallet** menawarkan untuk membuka halaman yang sedang Anda lihat di browser bawaan aplikasi wallet Anda — MetaMask, Coinbase, Trust, atau Bitget dengan sekali ketuk: wallet Anda ada di sana dan terhubung seperti di komputer.',
              'Untuk wallet lain, salin tautannya di sana lalu tempel di browser wallet tersebut. Wallet Anda hanya menandatangani; wallet tidak pernah memberikan kuncinya kepada RXN.',
            ],
          },
        ],
      },
      { h2: 'Deposit', id: 'deposit' },
      { p: 'Buka **Deposit** di menu akun: token apa pun dari chain mana pun tiba sebagai USDC. RXN tidak mengambil biaya.' },
      {
        more: 'Jalan masuk, dan keluar lagi',
        body: [{ p: 'Buka **Deposit** di menu akun atau di tiket order: akun tanpa dana melihat empat langkah di sana — **Hubungkan**, **Tambah dana**, **Aktifkan trading**, **Mulai trading** — dengan **Deposit** di langkah yang sedang dijalani. Kirim token apa pun dari chain mana pun dan dana tiba sebagai USDC di akun Hyperliquid Anda, atau bridge USDC dari Arbitrum lewat jalur resmi. [Deposit](/docs/account#deposit). Tarik kapan saja dari menu yang sama — wallet Anda yang menandatanganinya. [Tarik](/docs/account#withdraw).' }],
      },
      { h2: 'Aktifkan trading', id: 'enable' },
      { p: 'Tekan **Aktifkan trading**, lalu tanda tangani kunci RXN (bisa trading, tak pernah bisa menarik dana) dan batas biaya.' },
      {
        more: 'Apa yang Anda tanda tangani',
        body: [{ p: 'Anda menandatangani **kunci RXN**, berlaku selama {keyDays} hari ({keyDefault} kecuali Anda memilih yang lain), dan sekali saja, batas atas biaya RXN ({builderCeiling}). RXN mengenakan biaya di bawah batas itu: {feeStd} untuk sebagian besar order. [Kunci RXN](/docs/security#key).' }, { p: 'Di akun standar, satu baris kecil di bawah tombol juga menawarkan **satu saldo**: USDC Anda lalu berlaku di semua pasar USDC, jadi tidak ada pasar yang menunjukkan $0 selama uang Anda ada di tempat lain. Ini opsional dan ditandatangani terpisah: trading tetap aktif tanpanya. [Akun unified](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Trade pertama Anda', id: 'first' },
      { p: 'Isi jumlah, lalu tekan **Long** atau **Short**. Posisi Long pada 1× tidak punya harga likuidasi, jadi tidak ada stop otomatis yang dipasang.', when: 'simpleOpens' },
      { p: 'Isi jumlah, lalu tekan **Long** atau **Short**.', when: '!simpleOpens' },
      {
        more: 'Langkah demi langkah, dan cara menutup',
        body: [
          { p: 'Di perangkat baru, [tiket order sederhana](/docs/trading#simple) terbuka lebih dulu: satu jumlah dan dua tombol, di 1× dengan margin terisolasi. Pada posisi Short, Guard menutup posisi sebelum likuidasi, tetapi harga yang melompat — saat pembukaan, karena berita — bisa melewatinya. **Lanjutan** membuka tiket order lengkap, langkah demi langkah:', when: 'simpleOpens' },
          {
            ol: [
              'Pilih pasar lalu **Long** (Anda untung jika harga naik) atau **Short** (Anda untung jika harga turun).',
              'Masukkan **uang Anda** dalam USDC — yaitu margin; di bawahnya, dalam bingkai yang sama, posisi yang dibukanya dengan leverage Anda dan jumlah koinnya. Menu di ujung kolom menggantinya dengan **ukuran posisi** atau **koin**.',
              'Atur **leverage** di bagian atas tiket order ({defaultLeverage} kecuali Anda memilih lain; hingga maksimum pasar itu di Hyperliquid, dengan satu persetujuan di atas {consentAbove}), dan **Isolated** atau **Cross** di sampingnya.',
              'Baca baris di atas tombol: harga likuidasi dan seluruh biaya; sisanya di **Detail**.',
              'Tekan tombolnya: tombol menyebut uang Anda dan posisi yang dibukanya. Untuk order dari grafik, Anda melihat **pratinjau** lebih dulu. Posisi Anda muncul di bawah; jika bisa dilikuidasi, Guard terpasang padanya secara default.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Pilih pasar lalu **Long** (Anda untung jika harga naik) atau **Short** (Anda untung jika harga turun).',
              'Masukkan **margin** dalam USDC — dana yang Anda pasang — atau beralih ke ukuran dalam koin, atau ke **Risiko**: kerugian maksimal yang siap Anda tanggung di stop Anda.',
              'Atur **leverage** ({defaultLeverage} kecuali Anda memilih lain; hingga maksimum pasar itu di Hyperliquid, dengan satu persetujuan di atas {consentAbove}).',
              'Baca baris di atas tombol: harga likuidasi, biaya, dan kerugian di stop.',
              'Tekan tombolnya. Untuk order dari grafik, Anda melihat **pratinjau** lebih dulu. Posisi Anda muncul di bawah; jika bisa dilikuidasi, Guard terpasang padanya secara default.',
            ],
            when: '!ticket2',
          },
          { p: 'Untuk menutup, tekan **Tutup** pada posisi (atau separuh, atau sebagian). **Panic** menutup semua posisi dan membatalkan semua order setelah satu konfirmasi. [Trading](/docs/trading).' },
        ],
      },
      { h2: 'Sakelar di tiket order', id: 'switches' },
      { p: 'Long atau Short dan jumlahnya; di **Opsi lainnya**, jenis order dan sakelar yang awalnya mati: TP, SL, BEP, trailing, DCA.' },
      {
        more: 'Fungsi setiap sakelar',
        body: [
          {
            ul: [
              '**Jumlah** — uang Anda sendiri, yaitu margin; di bawahnya, dalam bingkai yang sama, posisi yang dibukanya dengan leverage Anda dan jumlah koinnya. Menu satuan juga menerima ukuran posisi atau koin — trade-nya tetap sama — dan mengingat pilihan Anda di perangkat ini. 25 · 50 · 75 · 100% adalah bagian dari uang Anda yang tersedia.',
              '**«i» di samping jumlah** — menjelaskan bahwa jumlah adalah uang Anda sendiri dan posisi adalah jumlah × leverage Anda.',
              '**Take Profit** — harga atau persentase dari harga masuk Anda; hingga 5 target, masing-masing menutup bagian yang sama dari yang terisi oleh order ini, dipasang di samping exit Anda yang lain setelah order terisi: tidak ada milik Anda yang dicabut. Beberapa target berlaku untuk Market atau Limit; entri Stop membawa satu take profit.',
              '**Stop Loss** — harga atau persentase dari harga masuk Anda; ikut bersama order. Aktif tanpa harga, order menunggu sampai Anda mengisinya.',
              '**Pindahkan stop ke BEP** — saat profit trade ini mencapai persentase Anda, stop-nya sendiri bergeser ke harga masuknya ditambah kedua biaya; perlu Stop Loss. Halaman yang menggesernya: ini berjalan selama halaman terbuka.',
              '**Trailing stop** — milik Hyperliquid sendiri, dipasang pada yang terisi oleh order ini setelah order terisi; tanpa biaya RXN. Di Lainnya, **Trailing stop** memasangnya pada posisi yang sudah Anda pegang.',
              '**Order DCA** — 2 hingga 10 order Post-Only berjarak satu langkah ke arah rugi dari harga masuk Anda, masing-masing sebesar order sebelumnya dikali pengali Anda, dipasang sebagai Scale. Masing-masing membawa Take Profit dan stop seukuran dirinya, stop melewati order terakhir; entry dan semua order DCA dicek terhadap aturan dan margin bebas Anda sebelum apa pun dikirim. Dengan DCA: satu Take Profit dan satu stop. Fill-nya membayar {feeAlgo} ke RXN. Kerugian di stop, kerugian terbesar yang mungkin, harga likuidasi, dan Guard dihitung untuk seluruh trade, dengan semua order DCA tereksekusi.',
              '**Reduce-Only** — order hanya bisa memperkecil posisi Anda; jumlahnya adalah ukuran posisi, dalam dolar atau koin.',
            ],
          },
          { p: 'Sebelum tombol: satu baris harga likuidasi dan seluruh biaya, milik Hyperliquid dan RXN; sisanya di Detail; tombol menyebut kedua angka: uang Anda dan posisinya. Di samping Market dan Limit, Lainnya berisi Scale, TWAP, Kejar, dan Stop. Yang menunggu eksekusi dipasang pada eksekusi order itu sendiri: jika trade tertutup lebih dulu — oleh stop, take profit, atau tangan Anda — tidak ada yang dipasang pada posisi yang Anda buka sesudahnya.' },
        ],
      },
      { h2: 'TWAP dan trailing stop dari RXN', id: 'own-algos' },
      { p: 'TWAP dan trailing bisa berjalan di RXN alih-alih di bursa: tiap bagian adalah order biasa dengan biaya RXN. Berjalan selama tab ini terbuka.' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'Cara RXN menjalankannya',
        body: [{ p: 'Pilih RXN di TWAP atau trailing pada tiket. TWAP dipecah menjadi beberapa bagian sepanjang waktunya: tiap bagian langsung tereksekusi dan tidak lebih jauh dari harga tengah buku order daripada batas harga Anda; yang belum terisi oleh satu bagian dibawa ke bagian berikutnya, dan eksekusi berhenti di batas kerugian Anda.' }, { p: 'Trailing stop adalah stop biasa yang dinaikkan RXN mengikuti harga terbaik (diturunkan untuk posisi short): stop baru dipasang sebelum yang lama dicabut.' }, { p: 'Tiap order membayar RXN {feeStd} ({feeGrowth} di pasar HIP-3 dalam mode pertumbuhan), sama seperti order manual, dan diperiksa oleh batas Anda seperti order lainnya. Tutup tab dan TWAP berhenti; stop terakhir tetap di tempatnya. «Bursa» menjalankannya langsung di Hyperliquid, tanpa biaya RXN.' }, { p: 'TWAP juga berhenti ketika tab ini tidak bisa menjalankannya selama dua menit (komputer tertidur), ketika RXN menjeda trading, atau saat Panic di tab mana pun di browser ini. Order yang jawabannya hilang dicari berdasarkan id-nya sebelum apa pun dikirim lagi. Jika apa yang dilakukannya tidak dapat diketahui dalam sekitar satu setengah menit, run berhenti dan memberitahukannya: tidak pernah mengirim bagian di samping bagian yang mungkin sudah terisi.' }, { p: 'Setiap order membawa batas waktu menurut jam Hyperliquid: order yang tersangkut di jalan ditolak, tidak pernah terisi terlambat. Bagian-bagiannya tetap tepat waktu di tab latar belakang juga. Trailing stop yang berakhir mencabut stop lebihnya dulu; jika tidak bisa, ia bilang stop itu masih ada.' }],
      },
      { h2: 'Di mana RXN berjalan', id: 'apps' },
      { p: 'Hari ini di browser apa pun, sebagai aplikasi web, dan dalam versi ponsel; Windows dan bot Telegram dalam akses awal, Android sedang dibangun.', when: 'monitor' },
      { p: 'Hari ini di browser apa pun, sebagai aplikasi web, dan dalam versi ponsel; Windows dalam akses awal, Android dan bot Telegram sedang dibangun.', when: '!monitor' },
      {
        more: 'Setiap aplikasi dan statusnya',
        body: [{ p: 'rxn.gg berjalan di browser apa pun, di komputer atau ponsel, dan bisa dipasang sebagai aplikasi web dari [rxn.gg/apps](/apps). Versi ponsel, aplikasi Android untuk Seeker, aplikasi Windows, dan bot Telegram dijelaskan beserta statusnya di [Ponsel & aplikasi](/docs/apps).' }],
      },
      { h2: 'Hari ini', id: 'today' },
      { p: 'rxn.gg/today: apa yang perlu dilihat hari ini, dan daftar Anda untuk hari ini.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!today' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Pasar dalam satu baris** — BTC dan pergerakannya, porsi pasar yang naik, serta funding paling ekstrem beserta pihak yang membayarnya. Saat sebagian besar pasar naik dan BTC tidak turun (atau sebaliknya), pasar punya satu arah; jika tidak, halaman menyebut tidak ada arah — lebih selektif hari ini.',
              '**Agenda** — rilis inflasi, ketenagakerjaan, dan Fed AS, laporan minyak mentah, serta laporan keuangan perusahaan untuk hari ini dan besok, menurut kalender Anda sendiri: dengan jam jika kalender mencantumkannya; jika tidak, sebelum pasar AS dibuka, setelah pasar tutup, atau harinya saja.',
              '**Layak dilihat hari ini** — tiga sampai lima pasar dari kripto, saham, indeks, dan komoditas, diurutkan menurut skor aktivitas pemindai (volume, pergerakan, funding, open interest, level), dengan sedikit poin tambahan untuk pasar yang punya agendanya sendiri hari ini dan hingga dua tempat yang disisihkan untuk saham, indeks, atau komoditas yang sedang aktif.',
              '**Alasan, dan titik patahnya** — satu alasan sederhana, 24 jam terakhir sebagai garis, dan titik tempat situasi itu berakhir: melewati tepi terjauh sebuah level, atau melewati harga terendah (tertinggi) empat jam terakhir setelah pergerakan besar — tidak pernah lebih dekat dari fluktuasi wajar pasar. Alasan tanpa arah menampilkan rentang empat jam terakhir.',
              'Bukan sinyal untuk membeli atau menjual: **Detail** menampilkan angka di baliknya.',
              '**Bacaan tidak berubah** — diambil sekali setelah data pasar masuk; harga, alasan, dan grafik tetap live, dan pasar yang dipilih tetap sama sampai Anda menekan **Baca ulang**.',
              '**Daftar hari ini** — satu sampai tiga pasar, disimpan di perangkat ini: disematkan dengan ★ di terminal dan di Meja Scalping, satu ketukan dari grafik.',
              '**Aturan saya hari ini** — risiko per trade, batas rugi harian, dan Hanya dengan rencana, seperti yang Anda atur di Aturan saya; **Ubah** membuka layar yang sama. Tidak ada aturan baru yang diberlakukan di sini.',
              '**Gratis** — tanpa langganan; datanya milik Hyperliquid sendiri.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Akun & dana',
    description: 'Deposit dari chain mana pun atau dari Arbitrum, tarik ke chain mana pun, akun unified Hyperliquid, serta swap dan bridge di rxn.gg/bridge beserta biayanya.',
    lead: 'Akun Anda adalah akun Hyperliquid Anda: RXN membantu mengisi dan menariknya, tanpa memegang dana.',
    blocks: [
      {
        steps: [
          { title: 'Deposit', text: 'Token apa pun dari chain mana pun tiba sebagai USDC. Tanpa biaya RXN.' },
          { title: 'Trading', text: 'USDC itu adalah margin Anda. Tiket order menampilkan berapa yang tersedia.' },
          { title: 'Tarik', text: 'Ke chain mana pun, kapan saja. Ditandatangani wallet Anda, bukan kunci RXN.' },
        ],
      },
      {
        flow: [
          { title: 'Chain dan token apa pun', text: 'Solana, Ethereum, Base, Arbitrum, dan banyak lagi.' },
          { title: 'Relay atau Arbitrum', text: 'Rute yang terlihat utuh sebelum Anda menandatangani.' },
          { title: 'Akun Hyperliquid Anda', text: 'USDC, siap dipakai sebagai margin.' },
        ],
        caption: 'Deposit dari awal sampai akhir. Penarikan menempuh jalan yang sama kembali, ditandatangani wallet Anda.',
      },
      { h2: 'Akun Hyperliquid Anda', id: 'hl-account' },
      { p: 'Setiap wallet punya satu akun di Hyperliquid, dan USDC-nya adalah margin Anda. [rxn.gg/portfolio](/portfolio) menampilkan semuanya.' },
      {
        more: 'Saldo di venue lain',
        body: [{ p: 'Di akun unified (sebagian besar akun baru), USDC yang sama juga menjadi margin venue HIP-3 yang melakukan settlement dalam USDC, seperti trade[XYZ]. Di akun standar, setiap venue punya saldo USDC sendiri: tiket order menunjukkan berapa yang ada di mana dan memindahkannya dengan satu tanda tangan. Venue yang melakukan settlement dalam token lain membutuhkan token itu. Terminal menampilkan saldo Anda, jumlah yang tersedia, dan yang tertahan sebagai margin, di menu akun dan di [rxn.gg/portfolio](/portfolio) — setiap saldo, posisi, order, trade, pembayaran funding, deposit, dan penarikan, dibaca langsung dari Hyperliquid.' }],
      },
      { h2: 'Akun unified', id: 'unified' },
      { p: 'Kebanyakan akun baru bersifat unified: satu saldo per token, tanpa memindahkan apa pun antara “spot” dan “perpetual”.' },
      {
        more: 'Cara margin dihitung',
        body: [{ p: 'Di akun **unified** ada satu saldo spot per token, dan USDC di dalamnya menjadi margin untuk futures perpetual Hyperliquid dan untuk venue HIP-3 yang diselesaikan dalam USDC. Jumlah tersedia adalah saldo dikurangi yang ditahan posisi dan order terbuka. RXN membaca mode akun Anda dan menghitung margin dengan cara yang sama seperti Hyperliquid.' }],
      },
      {
        more: 'Di akun standar',
        when: 'trading',
        body: [
          { p: 'Saat saldo milik sebuah pasar kosong dan USDC Anda ada di tempat lain, tiket order menunjukkan berapa yang ada di mana dan membawanya dengan satu tanda tangan. Ini berlaku di semua pasar: saham, indeks, emas, dan perp milik Hyperliquid.' },
          { ul: ['**Satu saldo** mengubah seluruh akun menjadi unified, sehingga tidak ada lagi yang perlu dipindahkan. Hyperliquid menyarankannya untuk kebanyakan orang dan membatasinya sampai {unifiedActions} aksi per hari, jadi tetap di standar untuk bot bervolume tinggi. RXN tidak pernah menawarkannya ke alamat builder-nya: Hyperliquid hanya membayar biaya builder di mode standar.', '**Pindahkan** mengirim jumlah berapa pun, atau semuanya, dari akun utama, spot, atau venue lain ke pasar itu. Tidak ada yang berubah selain itu, dan RXN tidak mengambil biaya.'] },
          { p: 'Keduanya ditandatangani wallet Anda, dan hanya saat Anda memintanya. Kunci RXN tidak menandatangani keduanya.' },
        ],
      },
      { h2: 'Deposit', id: 'deposit' },
      { p: 'Buka **Deposit** di menu akun: token apa pun dari jaringan mana pun, atau USDC dari Arbitrum lewat jalur resmi.' },
      { note: 'Kurang dari {arbitrumMin} yang dikirim ke bridge Hyperliquid di Arbitrum hilang: Hyperliquid tidak mengkreditkannya.', tone: 'warn' },
      { note: 'Deposit dari chain mana pun lewat Relay belum diaktifkan di situs ini.', tone: 'off', when: '!bridge' },
      {
        more: 'Dua cara, waktu, dan biayanya',
        body: [
          { scheme: 'money', labels: ['Dompetmu di Arbitrum', 'Akun Hyperliquid-mu', 'Deposit · mulai {arbitrumMin} · ~1 mnt', 'Tarik · biaya {hlWithdrawFee} · ~5 mnt'], caption: 'Jalur resmi di kedua arah: dompetmu menandatangani masing-masing, biaya penarikan milik Hyperliquid, dan RXN tidak mengambil apa pun.' },
          { p: 'Dengan wallet terhubung, **Deposit** terbuka pada satu kartu. Dana sudah ada di akun Hyperliquid Anda: **Trading di sini** mengaktifkan trading tanpa deposit. Dana ada di wallet: RXN membaca Arbitrum, Base, Ethereum, Solana, dan jaringan lain yang dilayaninya, mengutip saldo termurah (USDC lebih dulu), lalu menawarkan **Pindahkan $100 dan trading**; biaya, jumlah minimum yang tiba, waktu, dan jumlah tanda tangan terlihat sebelum Anda menekan. Trading diaktifkan dalam alur yang sama, dan tiket terbuka dengan dana yang tiba. Semua cara lain ada di **Cara lain**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Cara', 'Dari', 'Yang diterima', 'Waktu', 'Biaya'],
              rows: [
                ['**Jaringan apa pun** (Relay)', 'Token apa pun di chain mana pun yang dilayani Relay — Solana, Ethereum, Base, Arbitrum, Robinhood Chain, dan banyak lagi', 'USDC di akun Hyperliquid Anda', 'Biasanya beberapa detik hingga menit', 'RXN 0. Biaya Relay dan biaya jaringan ditampilkan sebelum Anda menandatangani'],
                ['**Arbitrum · resmi**', 'USDC di Arbitrum', 'USDC di akun Hyperliquid Anda', 'Sekitar satu menit', 'RXN 0. Gas Arbitrum dalam ETH. Minimal {arbitrumMin}'],
              ],
            },
          },
          { p: 'Lewat **Jaringan apa pun**, Anda memilih chain dan token, memasukkan jumlah, lalu menandatangani sekali (dua kali jika token perlu persetujuan lebih dulu). Seorang solver membayar USDC ke akun Anda; jika order tidak terisi, dana dikembalikan di chain asalnya. Deposit pertama ke akun Hyperliquid baru sudah termasuk aktivasi satu kali sebesar $1 dari Hyperliquid.', when: 'bridge' },
          { p: 'Jendela deposit tidak mengizinkan Anda mengirim kurang dari {arbitrumMin} ke bridge Hyperliquid di Arbitrum.' },
        ],
      },
      {
        more: 'Dari bursa, dan koin seperti BTC',
        body: [
          { p: 'Dari bursa, tarik USDC ke alamat wallet Anda di Arbitrum (atau chain lain), lalu deposit seperti di atas. Jangan pernah mengirim dari bursa langsung ke kontrak bridge Hyperliquid: Hyperliquid mengkreditkan pengirimnya, dan pengirimnya adalah bursa itu.' },
          { p: 'BTC, ETH, SOL native, dan koin lain juga bisa masuk lewat **Unit**, lapisan aset Hyperliquid, sebagai UBTC, UETH, USOL di spot. RXN menyimpan jalur itu di kodenya, tetapi menampilkan dua cara di atas, yang langsung memberi Anda USDC — yaitu margin.' },
        ],
      },
      { h2: 'Email dan kartu', id: 'email-card' },
      { p: 'Belum punya wallet? **Lanjutkan dengan email** membuka wallet yang menjadi milik Anda, dan **Bayar dengan kartu** membeli USDC ke dalamnya.' },
      { note: 'Masuk dengan email dan bayar dengan kartu belum diaktifkan di situs ini.', tone: 'off', when: '!privy' },
      {
        more: 'Cara kerjanya dan biayanya',
        body: [
          {
            ul: [
              '**Masuk** — ketik email Anda dan enam digit yang dikirim ke sana, atau gunakan Google. Pertama kali, sebuah wallet dibuat untuk Anda dan tetap sama seterusnya. Di RXN untuk Android hanya email yang ditawarkan.',
              '**Wallet itu milik Anda** — kuncinya disimpan tersegel oleh Privy, bukan oleh RXN. Wallet ini tidak punya jendela sendiri, jadi hanya yang baru saja Anda tekan yang ditandatangani diam-diam: kunci trading RXN, biaya RXN, dan pemindahan dari kartu. Selebihnya ditampilkan dulu di jendela RXN sendiri, dengan jumlah dan penerimanya. **Ekspor kunci** di akun menampilkan kuncinya, dan dengan kunci itu wallet terbuka di MetaMask atau Rabby.',
              '**Langkah kedua** — email Anda membuka wallet, jadi siapa pun yang bisa membaca kotak masuk Anda juga bisa membukanya. Sebelum uang keluar dari akun, sebelum trading dinyalakan di sebuah browser, dan sebelum kunci ditampilkan, RXN meminta kode dari aplikasi autentikator.',
              'RXN meminta Anda menambahkannya tepat setelah masuk pertama kali; sebelum itu tidak ada uang yang masuk ke wallet atau keluar dari akun, dan kunci tidak ditampilkan. Penarikan dikirim ke alamat yang Anda ketik.',
              '**Bayar dengan kartu** — pilih jumlah lalu jendela MoonPay terbuka: ia menampilkan biayanya sendiri dan menerima kartu. Pada pembayaran pertama MoonPay memeriksa identitas Anda. USDC tiba di wallet Anda di Arbitrum dalam hitungan menit. Jika Meld juga tersedia, pilih di atas jumlah untuk membayar dalam dolar atau euro: jendelanya bekerja dengan cara yang sama.',
              '**Ke akun Anda, tanpa gas** — saat USDC tiba, satu tombol bertuliskan jumlahnya memindahkannya: satu tanda tangan, dan dalam hitungan detik sudah ada di akun Hyperliquid Anda. Tidak ada yang berpindah sendiri. Biayanya terlihat sebelum Anda membayar: sekitar satu sen, atau sekitar $1,20 untuk pertama kali, termasuk $1 yang dikenakan Hyperliquid untuk akun baru. RXN tidak mengambil biaya. Bayar dengan kartu disembunyikan di tempat RXN tidak ditawarkan; MoonPay menentukan kartu dan negara yang dilayaninya.',
            ],
          },
        ],
      },
      { h2: 'Tarik dana', id: 'withdraw' },
      { p: 'Buka **Tarik** di samping Deposit. Wallet Anda yang menandatangani; RXN tidak bisa menghentikan atau menahan penarikan.' },
      {
        more: 'Dua cara, waktu, dan biayanya',
        body: [
          { p: 'Jendela ini menampilkan berapa yang bisa Anda tarik sekarang: margin yang ditahan posisi dan order terbuka tetap di akun. Ada dua tab:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Cara', 'Ke', 'Waktu', 'Biaya'],
              rows: [
                ['**Jaringan apa pun** (Relay)', 'Chain dan token apa pun yang dilayani Relay, ke wallet Anda sendiri atau alamat lain', 'Biasanya beberapa detik hingga menit', 'RXN {bridgeBridge} jika USDC menjadi USDC di chain lain, {bridgeSwap} jika tokennya berubah. Biaya Relay dan jaringan ditampilkan sebelum Anda menandatangani'],
                ['**Arbitrum · resmi**', 'USDC di Arbitrum, ke wallet yang sama', 'Sekitar 5 menit', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Wallet Anda sendiri yang menandatangani penarikan — kunci RXN tidak bisa. Jika jumlahnya melebihi yang tersedia, jendela menyebutkan jumlah yang tersedia dan bahwa menutup atau mengurangi posisi akan membebaskan lebih banyak.', when: 'withdraw' },
          { note: 'Di akun unified, Relay melihat USDC spot sebagai aset tersendiri, sehingga penarikan USDC ke USDC bisa dikuotasi dengan tarif swap. Kuotasi menyebutkan biaya RXN sebelum Anda menandatangani.', tone: 'info', when: 'withdraw' },
          { p: 'Anda juga selalu bisa menarik dana di app.hyperliquid.xyz dengan wallet yang sama.' },
        ],
      },
      { h2: 'Bridge & swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) memindahkan token antar-chain dan ke Hyperliquid, dengan setiap biaya tampil sebelum tanda tangan.', when: 'bridge' },
      { note: 'rxn.gg/bridge belum diaktifkan di situs ini.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Rute dan biaya RXN untuk masing-masing',
        body: [
          { p: 'Swap di satu chain, bridge antar chain, deposit ke akun Hyperliquid Anda atau tarik darinya, lewat rute Relay, di jendela RXN sendiri.' },
          {
            table: {
              head: ['Rute', 'Contoh', 'Biaya RXN', 'Untuk {exBridgeSize}'],
              rows: [
                ['Deposit ke Hyperliquid', 'Token apa pun → USDC di akun Anda', '0', '$0'],
                ['Bridge — token yang sama ke chain lain', 'USDC di Base → USDC di Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap — tokennya berubah', 'ETH → USDC di Base; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'Biaya Relay, biaya jaringan, gas di chain tujuan, dampak harga, total biaya, dan jumlah minimum yang akan Anda terima ditampilkan baris demi baris sebelum Anda menandatangani. Chain utama lebih dulu — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — dan setiap chain lain yang dilayani Relay lewat pencarian. **Transfer Anda** mencantumkan setiap order yang dibuat wallet Anda di Relay, di sini maupun di tempat lain: selesai, sedang berjalan, gagal, atau dikembalikan.' },
        ],
      },
      {
        more: 'Apa yang dicek RXN sebelum Anda menandatangani',
        body: [
          { p: 'RXN tidak menerima jawaban Relay begitu saja. Sebelum wallet Anda melihat suatu langkah, RXN mendekodenya dan menolak seluruh rute jika ada langkah yang melakukan sesuatu yang tidak bisa dibacanya:' },
          {
            ul: [
              'persetujuan hanya untuk jumlah itu, hanya ke kontrak berikutnya;',
              'deposit ke depositori Relay tepat sebesar jumlahnya, dengan Anda sebagai penyetor;',
              'swap yang dibangun ulang byte demi byte: biaya Relay dalam batasnya, kontrak swap dari registri 0x sendiri, jumlah minimum yang Anda terima setidaknya sama dengan yang ditampilkan, hasilnya ke Anda;',
              'di Solana, hanya program Relay atau Jupiter, Anda satu-satunya otoritas, tanpa biaya platform tersembunyi, hasil ke akun Anda sendiri, priority fee maksimal 0,005 SOL;',
              'dari Hyperliquid, tepat sebesar jumlahnya ke depositori Relay;',
              'alamat Bitcoin dicek lewat checksum-nya; kontrak Relay dikunci di kode RXN, tidak pernah diambil dari jawaban Relay;',
              'dampak harga di atas 30% atau batas bawah di bawah 90% dari jumlah yang menurut Relay akan tiba — ditolak.',
            ],
          },
          { p: 'Batasan: tidak ada swap di chain tempat 0x tidak punya rute (HyperEVM memiliki bridge dan deposit, tanpa swap); Bitcoin hanya sebagai tujuan; Tron, TON, dan XRP tidak dilayani.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE dan USDC antara Elysium, akun Hyperliquid Anda, dan chain lain di [rxn.gg/bridge](/bridge), lewat Relay.', when: 'bridgeElysium' },
      { note: 'Elysium di rxn.gg/bridge sedang dibangun dan belum diaktifkan di situs ini.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Keluar dari Elysium, Anda melihat dua harga sebelum tanda tangan: rute cepat lewat Relay dan jembatan Elysium.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'Apa itu Elysium, cara keluar, dan biaya RXN',
        body: [
          { p: 'Elysium adalah L2 milik Kinetiq di atas Hyperliquid, chain 99901, dengan HYPE sebagai gas. Chain 1339 milik Vulcan Forged juga bernama Elysium, tetapi itu chain lain.' },
          { p: 'Ada dua jalan keluar dari Elysium, dan kuotasi menunjukkan keduanya sebelum Anda tanda tangan. Yang cepat adalah rute Relay: seorang solver langsung membayar Anda di chain lain dan mengambil harganya untuk itu — angka dari kuotasi itu sendiri, dengan baris kuning saat di atas {elysiumExitWarn}. Rute dari atau ke Elysium yang akan memakan lebih dari {elysiumMaxLoss} tidak ditawarkan. Jembatan milik Elysium sendiri butuh sekitar {elysiumExitDays} hari dan tidak memungut biaya kecepatan; RXN tidak mengirim lewat jembatan itu untuk Anda.' },
          { p: 'Biaya RXN sama dengan biaya bridge: 0 ke akun Hyperliquid Anda, {bridgeBridge} saat HYPE atau USDC pindah ke token yang sama di chain lain, {bridgeSwap} saat tokennya berganti. Swap di Elysium hanya lewat 0x, dengan kontraknya dibaca dari registri 0x sendiri di sana; setiap langkah diperiksa sebelum Anda menandatangani, seperti di chain mana pun.' },
        ],
      },
      { h2: 'Hasilkan', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): pool Hyperliquid — HLP, staking HYPE, vault trader — masing-masing dengan imbal hasil, masa kunci, dan risikonya.', when: 'earn' },
      { note: 'rxn.gg/earn belum diaktifkan di situs ini.', tone: 'off', when: '!earn' },
      { note: 'Deposit dan staking dibuka di RXN setelah uji di testnet. Sampai saat itu tombol setiap pool membukanya di Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'Pool, masa kuncinya, dan cara angka dihitung',
        body: [
          {
            ul: [
              '**HLP** — vault milik Hyperliquid sendiri: menjadi market maker dan mengambil alih likuidasi. Angkanya adalah 30 hari terakhir apa adanya, dengan laju yang sama selama setahun di sebelahnya. Anda bisa menarik 4 hari setelah deposit terakhir. Risiko: sedang.',
              '**Staking HYPE** — dukung validator untuk imbalan dalam HYPE, pada tingkat yang ditetapkan Hyperliquid dari total yang di-stake, dikurangi komisi validator. Stake Anda tetap dalam HYPE, jadi nilainya dalam dolar bergerak dengan harga HYPE; keluar butuh 1 hari dari validator dan 7 hari dalam antrean, dengan paling banyak 5 penarikan menunggu sekaligus. Risiko: sedang.',
              '**Vault trader** — semua vault terbuka di antara yang terbesar yang sudah berjalan minimal sebulan, dari yang terbesar; kerugian ditampilkan sejelas keuntungan: 30 hari terakhir masing-masing bagi penyetor, 10% keuntungan pemimpin sudah dipotong, tidak pernah dijadikan setahun. Anda bisa menarik 1 hari setelah deposit terakhir. Risiko: tinggi.',
              '**Satu masa kunci per vault** — setiap deposit baru mengunci lagi seluruh jumlah di vault itu.',
            ],
          },
          { p: 'Deposit Anda, hasilnya, dan yang bisa ditarik sekarang dibaca dari data publik Hyperliquid untuk alamat yang terhubung; tidak ada yang ditandatangani. Hasil masa lalu, bukan janji: pool bisa merugi.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Trading',
    description: 'Order, tiket order sederhana, leverage hingga maksimum pasar, margin, likuidasi, Guard, funding, jam trading, dan akhir pekan di RXN.',
    lead: 'Satu tiket order untuk tiap pasar Hyperliquid: biaya, harga likuidasi, dan risiko tampil sebelum dikirim.',
    blocks: [
      {
        steps: [
          { title: 'Pilih pasar dan sisi', text: '**Long** untung jika harga naik, **Short** jika harga turun.' },
          { title: 'Ketik jumlahnya', text: 'Uang Anda sendiri; posisi yang dibukanya tampil di bawahnya. Leverage dimulai dari {defaultLeverage}.' },
          { title: 'Baca barisnya, lalu kirim', text: 'Di atas tombol: harga likuidasi dan biaya; sisanya di **Detail**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'Tiket order BTC: Long atau Short, uang Anda, dan baris di atas tombol.',
        alt: 'Tiket order RXN untuk BTC: margin terisolasi 5× dan sakelar Guard, Long dan Short, tren 1 jam, 4 jam, dan 1 hari, $250 uang Anda sendiri yang diketik dan di bawahnya, dalam bingkai yang sama, posisi yang dibukanya pada 5× beserta koinnya, bagian cepat 25 sampai 100%, Opsi lainnya, baris harga likuidasi dan biaya termasuk bagian RXN, serta tombol Long dengan uang Anda dan posisinya.',
      },
      { h2: 'Jam trading dan akhir pekan', id: 'hours' },
      { p: 'Semua pasar diperdagangkan 24 jam, saham AS juga: harganya tetap bergerak saat bursa New York tutup.' },
      { note: 'Saat bursa dibuka, harga saham bisa melompati stop Anda. Stop lalu terisi di harga berikutnya.', tone: 'warn' },
      {
        more: 'Jam bursa dan kalender event',
        body: [
          { p: 'Futures perpetual di Hyperliquid diperdagangkan 24 jam, setiap hari — termasuk saham dan indeks AS, saat New York Stock Exchange tutup (bursa itu buka pukul 09.30–16.00 waktu New York pada hari kerja). Terminal menampilkan apakah NYSE sedang buka, hari liburnya, dan jadwal tutup lebih awal.' },
          { p: '**Kalender** di samping tiket order mencantumkan apa yang menggerakkan pasar di luar kripto: laporan earnings perusahaan, inflasi AS (CPI) dan laporan ketenagakerjaan pukul 08.30 waktu New York, serta keputusan Federal Reserve pukul 14.00. Sebelum sebuah event, tiket order memperingatkan Anda dan menyarankan leverage yang lebih rendah: {eventEarnings} saat earnings, {eventMacro} saat laporan makro, {eventClosed} melewati sesi yang tutup. Ini saran, bukan prediksi.' },
        ],
      },
      { h2: 'Order', id: 'orders' },
      { p: '**Market** terisi sekarang, **Limit** menunggu di harga Anda, **Stop** aktif saat harga mencapai pemicu Anda.' },
      {
        more: 'Semua jenis order dan tiga cara menentukan ukuran',
        body: [
          {
            table: {
              head: ['Order', 'Fungsinya'],
              rows: [
                ['Market', 'Terisi sekarang di harga terbaik buku order, dalam {marketSlippage} dari harga tengah; bagian yang tidak bisa terisi di sana dibatalkan.'],
                ['Limit', 'Menunggu di harga Anda. **GTC** — sampai terisi atau dibatalkan; **IOC** — mengisi yang bisa sekarang dan membatalkan sisanya; **Post-Only** — hanya menunggu di buku order, tidak pernah mengambil likuiditas (jika Anda pasang sendiri, tidak membayar apa pun ke RXN).'],
                ['Stop', 'Menjadi order market (atau limit) saat harga mencapai pemicu Anda.'],
                ['TP / SL', 'Take Profit dan Stop Loss yang dilampirkan pada order, untuk bagian yang dibuka. Saat sudah ada posisi di pasar, tiket juga memasang TP/SL posisi itu sendiri — untuk seluruhnya atau per bagian, tanpa order baru.'],
                ['Reduce-Only', 'Hanya bisa memperkecil posisi Anda, tidak pernah membuka atau membaliknya.'],
              ],
            },
          },
          { p: 'Di samping Market dan Limit, **Lainnya** berisi Scale, TWAP, Kejar, Stop, dan trailing stop pada posisi Anda. [Tools](/docs/tools).', when: 'ticket2' },
          { p: '**Algo** berisi Kejar, Scale, trailing stop, dan TWAP. [Tools](/docs/tools).', when: '!ticket2' },
          { p: 'Anda bisa menentukan ukuran order dengan tiga cara: **Margin** (USDC yang Anda pasang, sudah termasuk biaya), **Ukuran** (dalam koin), atau **Risiko** (kerugian Anda jika Stop Loss terisi di harganya — tiket order menghitung ukurannya; harga yang melompati stop bisa menimbulkan kerugian lebih besar). Order minimum Hyperliquid adalah {minOrder}.', when: '!ticket2' },
          { p: 'Anda mengisi jumlah dengan tiga cara, dari menu di ujung kolom: **Uang saya** (margin, USDC yang Anda pasang), **Ukuran posisi** (uang Anda dikali leverage), atau **Koin**. 25 · 50 · 75 · 100% adalah bagian dari uang Anda yang tersedia. Ukuran berdasarkan **Risiko** tetap ada di tiket order Simulasi. Order minimum Hyperliquid adalah {minOrder}.', when: 'ticket2' },
          { p: 'Di pasar yang diperdagangkan di beberapa venue, satu baris di bawah jumlah menyebut di mana masuk dengan ukuran Anda paling murah, dengan perbandingan di sampingnya. [Venue terbaik](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'Tiket order sederhana', id: 'simple' },
      { p: 'Satu kolom untuk jumlah dan dua tombol: “Beli NVDA senilai $50”, di 1× dengan margin terisolasi.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Di situs ini, uang sungguhan diperdagangkan di [tiket order baru](/docs/start#switches), dan tiket order sederhana terbuka di Simulasi.', when: 'simpleDemo' },
          { note: 'Tiket order sederhana tidak diaktifkan di situs ini.', tone: 'off', when: '!simple' },
          { p: 'Untuk trade pertama, tiket order lengkap terlalu banyak bertanya. Tiket order sederhana hanya berisi satu kolom — berapa yang Anda pasang — dan dua tombol, **Beli** dan **Jual** (**Long** dan **Short** untuk kripto), di desktop maupun ponsel.' },
          {
            ul: [
              '**Tiga baris di bawah tombol** — berapa yang bisa hilang, berapa biaya yang akan Anda bayar, dan apakah bursa asal pasar itu sedang tutup.',
              '**Aman secara default** — leverage 1×, margin Isolated, order market dalam slippage biasa: Anda paling banyak kehilangan yang Anda setor, bersama biaya pembukaan.',
              '**Guard hanya di posisi yang bisa dilikuidasi** — Posisi beli pada 1× tidak punya harga likuidasi, jadi tidak ada stop otomatis yang dipasang. Posisi jual punya, sekitar dua kali harga masuk. Pada posisi jual, Guard menutup posisi sebelum likuidasi, tetapi harga yang melompat — saat pembukaan, karena berita — bisa melewatinya. Jika Anda menonaktifkan Guard di pasar itu, **Aktifkan** cukup sekali ketuk.',
              '**Kolom pro sekali ketuk** — jenis order, leverage, TP/SL, dan ukuran dalam koin membuka tiket order lengkap; angkanya sama di keduanya.',
              '**Untuk siapa** — pemula futures perpetual, dan siapa pun yang ingin membeli saham di 1× seperti di aplikasi broker.',
              '**Ponsel tanpa wallet** — di tempat dua tombol, pertama **Coba di Demo** lalu **Hubungkan wallet** di bawahnya; jumlah dan barisnya tetap di atas.',
            ],
          },
        ],
      },
      { h2: 'Order pintar', id: 'smart' },
      { p: 'Di tab Market, tiga cara mengeksekusi order yang sama — Pasif, Seimbang, Segera — masing-masing dengan biaya totalnya untuk ukuran Anda sebelum Anda menekan tombol.' },
      {
        more: 'Tiga cara dan biaya masing-masing',
        body: [
          {
            table: {
              head: ['Cara', 'Yang dikirim', 'Untung-rugi'],
              rows: [
                ['Pasif', 'Satu order post-only di bid terbaik (ask terbaik untuk jual)', 'Biaya maker Hyperliquid; order menunggu dan bisa tidak pernah terisi jika harga menjauh'],
                ['Seimbang', 'Kejar: post-only di harga terbaik, mengikutinya hingga {chaseCap}; setelah {smartTake} detik sisanya masuk ke market, tidak pernah melewati harga itu', 'Biaya maker selama menunggu, taker untuk yang diambil; berjalan selama halaman terbuka'],
                ['Segera', 'Order market sekarang, dalam {marketSlippage} dari harga tengah', 'Terisi sekarang; biaya taker dan slippage'],
              ],
            },
          },
          { p: 'Setiap cara adalah satu tombol dengan harga totalnya dalam dolar untuk ukuran yang Anda ketik dan buku order saat itu; di bawah yang dipilih, satu baris menyebutkan seberapa pasti order terisi dan biaya RXN.' },
          {
            ul: [
              'Di balik “i” di samping “Cara eksekusi”: harga total dalam basis poin, harga eksekusi, serta biaya Hyperliquid dan RXN untuk setiap cara.',
              'Seimbang menampilkan rentang: dari semuanya menunggu di harga terbaik hingga semuanya diambil di akhir pada buku yang sama.',
              'Jika buku order terlalu tipis untuk ukurannya, tombol menyebutkannya alih-alih angka. Tarif RXN untuk setiap cara ada di [Biaya](/docs/fees).',
            ],
          },
          { p: 'Sampai Anda memilih, tiket mengirim order market seperti biasa; pilihan Anda disimpan di perangkat ini. Seimbang adalah Kejar, jadi tidak membawa TP/SL atau ukuran berdasarkan risiko; untuk Kejar dengan harga terburuk dan waktu Anda sendiri, gunakan Kejar di **Opsi lainnya**. Ini perbandingan, bukan saran: buku order bisa bergerak sebelum order terisi.' },
        ],
      },
      { h2: 'Leverage dan margin', id: 'leverage' },
      { p: 'Leverage melipatgandakan margin Anda: {exMargin} pada {exLeverage} membuka posisi {exSize}, dan untung maupun rugi ikut membesar.' },
      { scheme: 'leverage', labels: ['Margin Anda · {exMargin}', 'Posisi Anda · {exSize}', 'Leverage {exLeverage}'], caption: 'Setiap pasar punya maksimumnya sendiri. Di atas {consentAbove}, tiket order meminta persetujuan Anda sekali.' },
      {
        more: 'Margin Isolated dan Cross',
        body: [
          { p: 'RXN menawarkan maksimum masing-masing pasar di Hyperliquid; nilai awalnya {defaultLeverage}, dan di atas {consentAbove} tiket order meminta Anda mencentang “Saya paham” sekali.' },
          { p: 'Di tiket order Anda mengetik uang Anda sendiri, yaitu margin; di bawahnya tampil posisi yang dibukanya dan jumlah koinnya. Di bawah posisi terkecil Hyperliquid, {minOrder}, tiket menyebut berapa uang Anda yang membuka satu posisi dengan leverage Anda.' },
          {
            ul: [
              '**Isolated** — posisi hanya mempertaruhkan marginnya sendiri. Anda bisa menambah atau mengambil margin dengan ±. Ini mode default.',
              '**Cross** — posisi memakai seluruh akun Anda; satu posisi yang rugi bisa ikut menghabiskan sisa akun.',
              'Beberapa pasar HIP-3 hanya mendukung Isolated. Posisi tetap memakai mode yang dipilih saat dibuka.',
            ],
          },
        ],
      },
      { h2: 'Likuidasi', id: 'liquidation' },
      { p: 'Jika kerugian menggerus margin hingga ke level maintenance, Hyperliquid menutup posisi dan margin hilang.' },
      {
        more: 'Bagaimana harga likuidasi ditentukan',
        body: [{ p: 'Maintenance margin adalah separuh dari margin awal pada leverage maksimum pasar. Saat kerugian menurunkan margin hingga ke titik itu, Hyperliquid menutup posisi: itulah **likuidasi**. Tiket order dan posisi menampilkan harga likuidasi; pada margin Cross, angka itu perkiraan (≈) karena bergantung pada sisa akun. RXN memperingatkan Anda saat posisi sudah menempuh {riskWay} dari jarak menuju likuidasi.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard** adalah stop RXN di {guardWay} jarak menuju likuidasi: trade yang rugi ditutup dengan sebagian margin tersisa.' },
      { scheme: 'guard', labels: ['Harga masuk', 'Guard · {guardWay} dari jarak', 'Likuidasi'], caption: 'Harga turun, Guard menutup posisi di garisnya, dan sisa margin tetap milik Anda.' },
      { note: 'Guard adalah order stop, bukan jaminan: pasar yang bergerak cepat atau pembukaan setelah akhir pekan bisa melompatinya.', tone: 'warn' },
      {
        more: 'Letak Guard dan cara ia mengikuti posisi Anda',
        body: [
          { p: 'Saat Anda membuka posisi yang bisa dilikuidasi, RXN memasang order stop market Reduce-Only di Hyperliquid untuk seluruh posisi, di {guardWay} dari jarak antara harga masuk dan harga likuidasi Anda, tidak pernah lebih dekat dari {guardRoom} harga ke likuidasi. Jika harga melompatinya, posisi ditutup di harga berikutnya — atau terlikuidasi.' },
          {
            ul: [
              'Aktif secara default, di setiap pasar. Nonaktifkan untuk satu pasar dengan satu ketukan; perangkat Anda mengingatnya.',
              'Guard mengikuti posisi Anda: saat Anda menambah margin, mengubah leverage atau ukuran, RXN menggesernya — selama RXN terbuka dengan trading aktif.',
              'Guard adalah order di Hyperliquid: tetap ada di sana meski Anda menutup RXN.',
              'Fill-nya membayar biaya RXN untuk penutupan ({feeStd}; {feeGrowth} di pasar mode growth). Riwayat menandainya “Ditutup oleh Guard”.',
            ],
          },
        ],
      },
      { h2: 'Batas harian akun', id: 'day-limit' },
      { p: 'Satu batas per hari untuk seluruh akun: rugi, volume, leverage — untuk order manual, algoritma, bot, dan agen.' },
      {
        more: 'Apa yang dihentikannya dan apa yang tidak pernah',
        body: [
          {
            ul: [
              '**Anda menetapkannya sekali** — di tiket order, untuk akun ini di perangkat ini: rugi maksimal dalam sehari, volume maksimal, dan leverage tertinggi. Setiap bagian opsional.',
              '**Satu hitungan** — trade yang ditutup, biaya, dan funding dari setiap fill sejak tengah malam di perangkat Anda, siapa pun yang trading: Anda, algoritma, grid, atau agen Anda. Posisi terbuka dihitung setelah ditutup.',
              '**Saat batas tercapai** — tidak ada posisi baru sampai tengah malam, dari tiket order, algoritma, grid, maupun agen. Tiket order menyebutkan alasannya, dan sebelum itu menunjukkan sisanya.',
              '**Kejar (Chase) atau grid yang sudah berjalan** — melihat batas yang tercapai hingga {dayAlgoLag} detik lebih lambat daripada order yang Anda kirim sendiri.',
              '**Jalan keluar tidak pernah diblokir** — penutupan, pembatalan, order Reduce-Only, stop, Guard, dan Panic selalu bisa lewat. Order yang sudah terpasang tidak dibatalkan untuk Anda.',
              '**Lebih ketat langsung, lebih longgar besok** — batas yang lebih rendah langsung berlaku; yang lebih tinggi, atau dinonaktifkan, mulai tengah malam berikutnya.',
              '**Agen Anda** — tiket order memberi satu baris untuk konfigurasinya (`RXN_MCP_DAY_LIMIT`), dan `get_mandate` menunjukkan sisanya.',
              '**Batasannya** — ini aturan RXN, bukan aturan Hyperliquid: order yang dipasang dengan wallet Anda di aplikasi Hyperliquid sendiri tidak melihatnya, dan gap tetap bisa merugikan lebih dari batas itu.',
            ],
          },
        ],
      },
      { h2: 'Funding', id: 'funding' },
      { p: 'Tiap jam, long membayar short atau sebaliknya. Tiket order menampilkan berapa yang dibayar atau diterima posisi Anda.' },
      {
        more: 'Mengapa ada funding dan kapan RXN memperingatkan',
        body: [{ p: 'Futures perpetual tidak memiliki tanggal jatuh tempo; sebagai gantinya, setiap jam posisi long membayar short atau short membayar long sebesar **funding rate** yang menjaga harga perpetual tetap dekat dengan harga asetnya. Blok Funding membandingkan pasar. RXN memberi alert saat funding yang melawan posisi Anda mencapai {fundingAlert} per jam (sekitar 88% per tahun).' }],
      },
      { h2: 'Konfirmasi dan pengaman', id: 'confirm' },
      { p: 'Tiket order menolak order yang biayanya akan memakan lebih dari {costShare} margin. **Panic** menutup semuanya setelah satu konfirmasi.' },
      {
        more: 'Semua pengecekan dan sakelar',
        body: [
          {
            ul: [
              '**Baris jujur** — di atas tombol: harga likuidasi, biaya, kerugian di stop, dan biaya total trade.',
              '**Cek biaya** — jika biaya di kedua arah, dampak harga, dan funding sehari akan memakan lebih dari {costShare} margin, tiket order menolak dan meminta leverage lebih rendah.',
              '**Pratinjau** — order yang disusun di grafik membuka pratinjau dengan “Biaya · Lik. · Berisiko” sebelum dikirim.',
              '**Trading sekali klik** — mengirim order dari grafik, buku order, atau tombol keyboard tanpa pratinjau, kecuali order pertama dari tiket yang diisi lewat tautan. Nonaktif lagi saat halaman dimuat ulang.',
              '**Pengaturan** (ikon roda gigi) — minta konfirmasi untuk setiap pembukaan atau penutupan, dan “Tahan untuk tutup semua” untuk Panic.',
              '**Panic** — menutup semua posisi, membatalkan semua order, dan menghentikan semua TWAP, setelah satu konfirmasi.',
              '**Order book jauh dari oracle** — bila Hyperliquid menolak penutupan di harga pasar karena harganya terlalu jauh dari oracle, penutupan yang sama dikirim lagi sebagai limit reduce-only di order book, untuk Tutup di baris posisi, Panic, dan Hentikan semua dan tutup posisi bot.',
            ],
          },
          { h3: 'Order book jauh dari oracle' },
          { p: 'Barisnya menyebut apa yang tetap terbuka sampai terisi.' },
          {
            ul: [
              'Hanya dalam 1 % dari mark: order book yang lebih jauh tidak diberi limit, dan barisnya menyebut alasannya. Penutupan berikutnya mengganti limit yang dipasang sebelumnya — satu per posisi, tidak pernah lebih besar darinya.',
              'Salinan menutup dengan cara yang sama, hanya koinnya sendiri. Limit baru adalah yang lebih besar dari keduanya: «Tutup» 25 % setelah menutup seluruh posisi tetap menjaga seluruhnya, dan barisnya menyebut kedua ukuran.',
              'Dalam satu tab, dua penutupan di pasar yang sama berjalan bergantian. Antar-tab dan jendela, masing-masing membaca ulang order tepat sebelum limitnya dikirim dan tidak memasang yang baru di samping yang sudah ada: celahnya menyempit tetapi tidak tertutup sepenuhnya, dan tanda reduce-only Hyperliquid tetap tidak mengeksekusi lebih dari posisi.',
              'Selama limit milik salinan menunggu di order book, salinan tidak mengirim penutupan di harga pasar di sana: limit itu dicabut lebih dulu, dan penutupan dikirim setelah Hyperliquid menyebut berapa yang terisi.',
              'Bila tidak ada limit yang dipasang, «Hentikan semua dan tutup posisi bot» menyebut alasannya: order book terlalu jauh dari harga mark, order book tidak terbaca, atau limit lama tidak bisa dicabut. Penjaga malam agen (MCP) mengganti limitnya sendiri dengan cara yang sama.',
              '**Hentikan semua dan tutup posisi bot** membiarkan limit milik salinan tetap di order book: itulah penutupan salinan tersebut, dan barisnya mengatakan limit itu menunggu di sana. Jika limit itu hanya mencakup sebagian koin salinan, sisanya dikirim ke harga pasar; jika di sana juga ditolak, satu limit baru menggantikannya untuk semua koin salinan, tidak lebih.',
              'Jika order tidak bisa dibaca, tidak ada apa pun dari salinan yang dikirim ke harga pasar, dan barisnya mengatakannya. **Hentikan semua** tanpa menutup juga membiarkan limit salinan di order book, dan mengatakannya.',
              'Jika limit salinan sudah keluar dari order book dan eksekusinya belum terbaca, koin itu tidak dikirim ke harga pasar, dan barisnya mengatakannya. Limit yang menurut Hyperliquid tidak pernah dipasang tidak tereksekusi sama sekali.',
              'Limit yang menurut Hyperliquid sudah tereksekusi, tetapi eksekusinya tidak terbaca dalam 10 menit, dihitung tereksekusi pada harganya sendiri, dan biayanya datang saat eksekusinya terbaca: tanpa kata Hyperliquid, tidak ada transaksi yang dikarang.',
              'Jika order tidak bisa dibaca ulang tepat sebelum limit baru dikirim, limit tetap dikirim dan barisnya mengatakannya. Penutupan yang macet menahan pasarnya paling lama 30 detik.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Pasar',
    description: 'Semua pasar di RXN — kripto, saham AS, indeks, pre-IPO, emas, minyak, forex — spot di samping perpetual, panduan earnings, venue terbaik, keranjang, dan pair.',
    lead: 'Semua pasar Hyperliquid di satu tempat, dengan tools untuk trading saham, emas, dan forex sepanjang waktu.',
    blocks: [
      {
        steps: [
          { title: 'Cari pasarnya', text: 'Cari berdasarkan nama, atau telusuri kelas: saham, emas, forex, kripto.' },
          { title: 'Bandingkan venue-nya', text: 'Saham yang sama bisa diperdagangkan di beberapa venue.' },
          { title: 'Cek kalender', text: 'Earnings dan sesi tutup ditandai sebelum Anda trading.' },
        ],
      },
      {
        flow: [
          { title: 'Perpetual Hyperliquid', text: 'BTC, ETH, SOL, HYPE, dan ratusan lainnya.' },
          { title: 'Venue tim lain', text: 'Saham, indeks, emas, minyak, dan forex, di-deploy tim lain.' },
          { title: 'Satu daftar di RXN', text: 'Setiap pasar dengan venue, sumber harga, dan jam tradingnya.' },
        ],
        caption: 'Pasar baru muncul di RXN begitu Hyperliquid mencantumkannya.',
      },
      { h2: 'Semua pasar', id: 'classes' },
      { p: 'Kripto, saham AS, indeks, pre-IPO, emas, minyak, forex, dan suku bunga, dari setiap venue Hyperliquid, dalam satu daftar.' },
      { note: 'Pasar pre-IPO tidak punya harga bursa: harganya ditetapkan oleh sumber harga milik venue itu.', tone: 'warn' },
      {
        more: 'Kelas, venue, dan HIP-3',
        body: [
          {
            table: {
              head: ['Kelas', 'Apa', 'Di mana'],
              rows: [
                ['Kripto', 'BTC, ETH, SOL, HYPE, dan ratusan lainnya', 'Futures perpetual milik Hyperliquid dan venue HIP-3'],
                ['Saham', 'Perusahaan AS seperti NVDA, TSLA, AAPL', 'Venue HIP-3, mis. trade[XYZ]'],
                ['Indeks', 'S&P 500, Nasdaq 100, dan lainnya', 'Venue HIP-3'],
                ['Pre-IPO', 'Perusahaan yang belum tercatat di bursa', 'Venue HIP-3'],
                ['Komoditas', 'Emas, perak, minyak, dan lainnya', 'Venue HIP-3'],
                ['Forex', 'Pasangan mata uang seperti EUR/USD', 'Venue HIP-3'],
                ['Suku bunga', 'Pasar suku bunga', 'Venue HIP-3'],
              ],
            },
          },
          { p: 'Pasar HIP-3 di-deploy oleh tim selain Hyperliquid (sebuah **venue**), dengan kolateral sendiri, biaya sendiri di atas biaya Hyperliquid, dan sumber harga sendiri. Jika aset yang sama diperdagangkan di beberapa venue, RXN menampilkannya sekali dengan harga dari setiap venue. Setiap pasar aktif memiliki halaman di [rxn.gg/markets](/markets) sejak menit venue-nya mencatatkannya. Jam trading dan akhir pekan: [Trading](/docs/trading#hours).' },
        ],
      },
      { h2: 'Memilih pasar', id: 'picker' },
      { p: 'Nama pasar di atas grafik membuka semua pasar sebagai tabel: urutkan kolom mana pun, lihat kapitalisasi pasar, tandai favorit.' },
      {
        more: 'Kolom, urutan, ukuran, dan sumber',
        body: [
          {
            shot: 'picker',
            caption: 'Semua market dalam satu daftar di atas grafik: cari, pilih kelas, urutkan kolom mana pun, beri bintang yang kamu pantau.',
            alt: 'Daftar market RXN terbuka di atas grafik: kolom pencarian, tab kripto, meme, saham, indeks, pra-IPO, komoditas, dan valas, serta kolom harga, perubahan 24 jam, kapitalisasi, volume, open interest, dan funding.',
          },
          {
            ul: [
              '**Kolom** — harga, perubahan harian, kapitalisasi pasar, volume, open interest, dan pendanaan. Sembunyikan yang tidak perlu; di jendela sempit, kolom paling kanan menyingkir lebih dulu.',
              '**Urutan** — tekan judul kolom: terbesar dulu, sekali lagi terkecil dulu, ketiga kalinya urutan biasa menurut volume. Pasar tanpa angka itu tetap di bawah ke arah mana pun.',
              '**Kapitalisasi pasar** — harga terkini dikali suplai yang beredar. Kripto: CoinGecko, atau CoinPaprika jika CoinGecko tidak punya. Saham AS: saham beredar, semua kelas digabung, dari laporan 10-Q atau 10-K terbaru perusahaan di SEC EDGAR. HYPE dan PURR, jika keduanya tidak punya: catatan Hyperliquid sendiri. Indeks, komoditas, FX, suku bunga, dan reksa dana menampilkan tanda strip: tanpa sumber, tanpa angka.',
              '**Ukuran** — seret tepi kanan jendela, bagian bawah, atau sudutnya; klik dua kali mengembalikan ukuran biasa. RXN menyimpan ukuran di perangkat ini. Di ponsel, daftar memenuhi layar.',
              '**Tombol** — ketik untuk mencari, ↑ ↓ untuk berpindah, Enter untuk membuka, ← → untuk grup, Esc untuk menutup.',
            ],
          },
        ],
      },
      { h2: 'Harga langsung', id: 'feed' },
      { p: 'Harga semua pasar di semua venue Hyperliquid, kira-kira sekali per detik, dari satu aliran.' },
      {
        more: 'Cara RXN membacanya',
        body: [
          { p: 'Di situs ini, satu aliran Hyperliquid membawa harga mark dan harga tengah setiap pasar di setiap venue dan hanya mengirim yang berubah, kira-kira sekali per detik. Data harian tiap pasar — volume, funding, open interest — datang untuk semua venue dalam satu pesan per menit.', when: 'oneFeed' },
          { p: 'Belum diaktifkan di situs ini: RXN menanyai tiap venue satu per satu, sehingga harga pasar di luar grafik Anda datang kira-kira tiap 12 detik, dan daftar tiap venue dibaca sekali per menit.', when: '!oneFeed' },
          { p: 'Pasar di grafik Anda diperbarui tiap detik dalam kedua cara. Dengan wallet terhubung, koneksi yang sama membawa saldo dan posisi Anda di semua venue. Jika sebuah aliran gagal, RXN kembali sendiri menanyai tiap venue.' },
        ],
      },
      { h2: 'Panduan earnings dan akhir pekan', id: 'playbooks' },
      { p: 'Sebelum earnings atau akhir pekan, sebuah kartu pada posisi saham Anda menjelaskan apa yang bisa terjadi dan berapa biayanya.' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Kapan** — pada posisi HIP-3, sebelum earnings perusahaan, sebelum bursa AS tutup untuk akhir pekan atau hari libur; hanya dengan tanggal terbaru dari sumber yang disebutkan namanya.',
              '**Isinya** — apa yang terjadi dan kapan; pergerakan sebesar apa yang akan melikuidasi posisi ini pada leverage-nya; di mana Guard berada.',
              '**Yang bisa Anda lakukan** — masing-masing berupa tiket order biasa dengan pratinjau: turunkan leverage, geser stop, lindungi dengan event jika ada, atau biarkan. Tidak satu pun menambah posisi.',
              '**Setelah event** — kartu menampilkan apa yang terjadi: ada gap atau tidak, apakah stop terisi dan di harga berapa.',
            ],
          },
          { note: 'Stop dan Guard tidak melindungi dari gap saat pembukaan: harga bisa melompati keduanya.', tone: 'warn' },
        ],
      },
      { h2: 'Berita dan peristiwa di samping grafik', id: 'wire' },
      { p: 'Satu baris di atas grafik: apa yang baru di pasar; sentuh untuk membuka umpan.' },
      {
        more: 'Apa yang ditampilkan',
        body: [
          {
            ul: [
              '**Dari kalender** — laporan keuangan perusahaan (Nasdaq), CPI, ketenagakerjaan, dan keputusan Fed di AS (BLS, Fed), jadwal EIA dan OPEC+ untuk minyak, serta hari libur bursa AS (NYSE). Kripto tidak punya, sama seperti di kalender.',
              '**Dari Hyperliquid** — pasar dalam {wireListing} hari pertamanya, funding di atas tertinggi atau di bawah terendah pekan yang sudah diselesaikan, dan pergerakan saham atau indeks lebih dari {wireMove} dalam sehari dengan transaksi {wireVolume}.',
              '**Dari RXN** — artikel [rxn.gg/news](/news) tentang pasar itu, dan dokumen SEC yang dibaca editor RXN.',
              '**Kapan** — umpan menjangkau {wireBack} hari ke belakang dan {wireAhead} hari ke depan; baris lebih dulu menampilkan yang akan atau baru terjadi dalam sehari.',
              '**Baris, saat tidak ada yang segar** — baris dengan tenang menampilkan agenda terdekat; tidak ada yang akan datang: baris menjadi pintu ke umpan, **Berita dan peristiwa** beserta jumlah faktanya. Baris tidak pernah hilang, jadi grafik tidak bergeser; sumber yang tidak menjawab ditandai di sampingnya.',
              '**Dua cara membaca** — kalimat sederhana, atau daftar padat dengan waktu tepat dan jenisnya. **Semua posisi saya** menggabungkan setiap pasar yang Anda pegang dalam satu umpan. Setiap fakta membuka sumbernya.',
              '**Untuk agen** — fakta yang sama lewat server MCP RXN (`get_market_wire`) dan rute REST `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Fakta dengan waktu dan sumbernya: bukan saran dan bukan ramalan.', tone: 'info' },
        ],
      },
      { h2: 'Level grafik', id: 'chart-levels' },
      { p: 'Tempat harga berbalik, garis tren, order besar.' },
      {
        more: 'Cara kerjanya',
        body: [
          { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Level** — harga tempat pasar berbalik minimal dua kali pada candle 1 jam, 4 jam, atau harian; garisnya menyebut berapa kali. Titik balik di harga yang hampir sama dihitung satu level. Grafik menampilkan dua yang terdekat di atas dan di bawah harga.',
              '**Tertinggi dan terendah hari ini** — sejak 00:00 UTC, sesuai hitungan hari Hyperliquid.',
              '**Garis tren** — garis miring melalui tiga titik balik yang sejak itu tidak dilewati harga penutupan mana pun. Grafik belum menggambar kemiringan: ia menampilkan harga garis saat ini, dengan ↗ atau ↘.',
              '**Order besar** — level buku order yang minimal lima kali lebih besar dari biasanya dan bernilai sebagian volume harian, dalam 5% dari harga: nilainya, jaraknya, dan sudah berapa lama bertahan.',
              '**Pasar sepi** — bila transaksi terlalu sedikit atau riwayat masih pendek, kartu menyebutkannya dan tidak menggambar apa pun.',
              '**Data** — candle dan buku order milik Hyperliquid sendiri, dibaca oleh browser Anda; trading selalu didahulukan. Order besar diambil dari buku order pasar di layar Anda selama buku order atau tiket ordernya terbuka, dua puluh level di tiap sisi.',
              '**Di screener** — pilihan Dekat level di rxn.gg/screener: pasar dalam {nearLevel} dari sebuah level, yang terdekat dulu, setiap grafik dengan level, jarak, dan sentuhannya.',
              '**Data screener** — dihitung dari candle 1 jam tiap pasar, sama dengan grafik; candle 4 jam dan harian disusun darinya, jadi level harian menjangkau sebulan ke belakang. Server RXN membacanya sejam sekali untuk semua pengunjung; browser Anda hanya membaca yang belum dibaca server untuknya.',
            ],
          },
          { note: 'Tempat harga pernah berhenti: bukan saran dan bukan prediksi.', tone: 'info' },
        ],
      },
      { h2: 'Venue terbaik untuk suatu pasar', id: 'venue' },
      { p: 'Saham yang sama di beberapa venue: tiket order menyebut di mana masuk paling murah.', when: 'venueLine' },
      { p: 'Baris tiket order yang menyebut venue termurah: tidak ada di tiket order situs ini.', when: '!venueLine' },
      {
        more: 'Apa yang dibandingkan',
        body: [
          {
            ul: [
              '**Biaya masuk total** — jumlah dolar yang sama, masuk di harga pasar di tiap venue saat ini, dari satu harga, yaitu oracle venue tempat tiket Anda berada: spread dan kedalaman, biaya Hyperliquid di sana (termasuk bagian venue HIP-3 dan mode pertumbuhan), biaya RXN, dan jarak harganya dari oracle itu. Order book yang tak menampung ukuran itu ditulis “terlalu tipis”, bukan angka.',
              '**Funding dan kedalaman** — funding jam ini untuk sisi Anda, di samping hasil perbandingan, dan dolar yang menunggu di sisi yang diambil order Anda dalam {marketSlippage} dari harga tengah.',
              '**Satu baris** — “Masuk di … lebih murah” dengan selisih dan alasannya: harga lebih baik, order book lebih dalam, biaya lebih rendah, atau mode pertumbuhan; atau “Masuk paling murah di sini”. Hanya masuk yang dibandingkan; jika Pasif atau Seimbang dipilih, hasilnya tetap untuk order pasar, dan cara Anda ditampilkan di sampingnya.',
              '**Yang tidak dibandingkan** — harga yang berjarak lebih dari {venueApart} adalah kontrak lain, dan venue yang menyimpan margin dalam token lain, seperti USDH, akan membuat token Anda menganggur: keduanya disebut begitu, tanpa Pindah.',
              '**Anda yang memilih** — RXN tidak pernah memindahkan order Anda: Pindah mengganti pasar, dan Anda meninjau order seperti biasa. Ini perbandingan, bukan saran: order book, biaya, dan funding bergerak.',
            ],
          },
        ],
      },
      { h2: 'Aturan Hyperliquid di sebuah pasar', id: 'venue-rules' },
      { p: 'Sebagian pasar hanya menerima margin Isolated, dan sebagian venue membatasi siapa yang boleh trading. RXN membacanya dari Hyperliquid dan memberi tahu Anda sebelum tanda tangan.' },
      {
        more: 'Hyperp, pasar khusus Isolated, dan venue dengan daftar',
        body: [
          {
            ul: [
              '**Hyperp** — perp tanpa harga luar: oracle-nya adalah rata-rata 8 jam dari harga mark-nya sendiri, jadi funding bisa bergerak keras melawan sisi yang padat. XTEN salah satunya: hanya margin Isolated, leverage hingga 3×. Halaman pasarnya memuat tandanya.',
              '**Hanya Isolated** — di pasar seperti ini margin Cross tidak ditawarkan. Di pasar yang Isolated ketat, margin juga tidak bisa ditarik sampai posisi ditutup.',
              '**Venue HIP-3** — deployer membuka margin Cross per pasar, jadi halaman sebuah venue menyebut di berapa pasarnya Cross tersedia.',
              '**Venue dengan daftar** — deployer bisa hanya menerima akun yang disetujui, atau membatasi akun agar hanya mengurangi. Hyperliquid baru memilikinya di testnet.',
              '**TWAP dengan batas harga** — TWAP yang dipasang di Hyperliquid dengan harga maksimum atau minimum tidak lagi dibatalkan saat harga melewatinya: TWAP menunggu dan lanjut saat harga kembali. [Penjaga malam](/docs/agents#watch) menghitung sisanya.',
            ],
          },
          { h3: 'Venue dengan daftar' },
          { p: 'Di build yang mengikuti aturan ini, order yang bisa membuka — dari tiket, TWAP, bot, grid, atau agen — diperiksa sebelum ditandatangani, dan tiket serta pratinjau agen menyebut hasilnya sebelum dikirim: order yang hanya membuka di sana tidak dikirim, dengan alasan dalam satu kalimat; order yang melawan posisi Anda pergi sebagai reduce-only, dan bagian yang melebihinya tidak membuka.' },
          {
            ul: [
              'Penutupan, Panic, Guard, dan TP/SL hanya mengurangi: tidak pernah diperiksa atau ditahan.',
              'Bila aturan tidak terbaca dalam sekejap, order pergi seperti tertulis dan Hyperliquid yang memutuskan.',
              'Dalam satu aksi berisi beberapa order, seperti satu langkah grid, hanya order yang akan membuka posisi di sana yang ditinggalkan: penutupan di sampingnya tetap dikirim, dan Anda diberi tahu order mana yang tidak dikirim dan alasannya.',
            ],
          },
        ],
      },
      { h2: 'Keranjang dan pair', id: 'baskets' },
      { p: 'Beberapa pasar dalam satu tiket order: keranjang saham atau pair long-short.' },
      {
        more: 'Cara kerjanya nanti',
        body: [
          {
            ul: [
              '**Satu pratinjau** — setiap leg dengan ukuran, margin, biaya, dan harga likuidasinya, serta keseluruhannya: berapa biayanya dan berapa risikonya.',
              '**Ditandatangani bersama** — setiap leg dikirim sebagai order terpisah, karena setiap order di Hyperliquid membawa satu tarif biaya; jika satu leg gagal, tiket order menyebutkan yang mana dan menawarkan untuk menutup sisanya.',
              '**Margin di setiap venue** — di akun yang tidak unified, setiap venue HIP-3 memegang USDC sendiri; tiket order mengecek masing-masing sebelum Anda menandatangani.',
              '**Batasannya** — stop pada rasio sebuah pair bukan order di bursa: itu aturan Monitor atau bot dua leg.',
            ],
          },
        ],
      },
      { h2: 'Spot di samping perpetual', id: 'spot' },
      { p: 'Untuk BTC, ETH, SOL, dan HYPE, terminal menampilkan harga spot, buku ordernya, dan basis di samping perpetual.' },
      {
        more: 'Apa arti basis',
        body: [{ p: 'Di samping perpetual, Anda melihat harga pasar spot, buku ordernya, dan **basis** — selisih di antara keduanya. Terminal menandai saat basis keluar dari rentang biasanya.' }],
      },
      { h2: 'Tiket order spot', id: 'spot-ticket' },
      { p: 'Token spot suatu pasar itu sendiri, dibeli dan dijual dengan kunci yang sama.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: '**Futures · Spot** di atas tiket membukanya.', when: '!spotLine' },
          { p: 'Di situs ini, token itu diperdagangkan di rxn.gg/spot: baris **Spot …** di bagian bawah tiket membuka pasangannya.', when: 'spotLine' },
          { p: 'Pasar atau limit, jumlah dalam koin atau dolar. Sebelum tombol, tiket menampilkan yang Anda bayar dan terima, biaya spot Hyperliquid, biaya RXN, selip harga, dan harga penuh.' }, { p: 'Order spot dibayar penuh dari saldo spot Anda: tanpa leverage, tanpa likuidasi, tanpa funding. Penjualan butuh token yang Anda pegang; penjualan melebihi yang Anda pegang ditolak sebelum apa pun ditandatangani.' }, { p: 'Biaya RXN hanya berlaku pada penjualan: {feeStd} pada penjualan yang dapat mengambil likuiditas, 0 pada Post only. Pembelian tidak membayar apa pun: kode builder Hyperliquid tidak berlaku pada sisi beli spot, dan batas biaya builder di spot adalah 1%.' }, { p: 'Perdagangan spot Anda ada di [portofolio](/docs/portfolio#history) di samping futures Anda.' }],
      },
      { h2: 'Halaman spot', id: 'spot-page' },
      { p: 'Spot punya halaman sendiri di rxn.gg/spot: pilih pasangan, lihat buku order dan trade-nya, beli atau jual.' },
      {
        more: 'Cara kerjanya',
        body: [{ p: 'Beli atau Jual, Market atau Limit, dan 5 · 10 · 25 · 50 · 100% dari yang Anda pegang — USDC untuk membeli, token untuk menjual. Yang Anda terima dan biayanya tampil sebelum tombol, sisanya di Detail. Order dan biayanya sama dengan [tiket order spot](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Pasar spot', id: 'spot-market' },
      { p: 'rxn.gg/spot sebagai pasar lengkap: pasangan, grafik, buku, saldo.' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!spotPro' },
      {
        more: 'Isi halaman',
        body: [{ ul: ['**Pasangan** — semua pasangan spot dalam USDC yang diperdagangkan, dengan nama yang Anda kenal (BTC, bukan UBTC): pencarian, bintang, harga, perubahan dan volume 24 jam. Tab: Semua, Favorit, Kripto, Meme, Saham, Baru. Daftar terbuka dari nama pasangan, di jendela yang sama dengan pasar terminal perpetual.', '**Pasangan terpilih** — tertinggi, terendah, dan volume 24 jam, basis terhadap perpetual, dan «Trading dengan leverage»; koin dari Unit disebut sekali, di balik «i».', '**Perpetual · Spot** — dua tab di ujung baris pasar, sama seperti di terminal: sekali tekan membuka pasar ini di sisi lain. Tombol di sampingnya membukanya di jendela sendiri untuk monitor kedua; jendela itu mengikuti pasar yang Anda pilih di jendela pertama sampai Anda memilih pasar lain di dalamnya.', '**Grafik dan buku** — grafik terminal pada candle pasangan itu sendiri; lima belas level di tiap sisi dengan langkah harga, Total, dan spread; level yang diklik masuk ke tiket sebagai limit yang menunggu di sana — ask sebagai jual, bid sebagai beli; transaksi di sampingnya.', '**Order** — Beli atau Jual, Limit atau Market, USDC atau koinnya, 25 · 50 · 75 · 100%, setiap harga pada grid spot milik Hyperliquid sendiri — koin murah sampai desimal terakhirnya; order mulai $10.', '**Di bawah minimum** — Ukuran dipotong ke lot koin, dan order market menyisakan ruang untuk pergerakan harga; jika salah satunya membuat nilai di atas $10 jatuh di bawah minimum, order menyebutkan yang mana dan jumlah terkecil yang lolos.', '**Sebelum tombol** — yang Anda dapat, biaya Hyperliquid (seperlima pada pasangan dua dolar, seperti USDT0/USDC) dan biaya RXN (hanya saat jual) serta harga penuh. Limit yang diketik menembus buku disebut langsung tereksekusi — berapa tingkat yang diambil dan pada harga rata-rata berapa; tanpa buku yang hidup tidak ada yang dikirim.', '**Milik Anda** — saldo dengan nilai, biaya rata-rata, dan hasil; order terbuka dengan Batal; transaksi dan order sebagaimana berakhir, tiap order sekali; Perp ⇄ Spot sekali tekan, atau satu baris untuk akun terpadu; BTC, ETH, dan SOL asli lewat Unit — alamat deposit milik tiap koin dengan minimumnya di samping, dan jalan kembali ke alamat Anda sendiri.', '**Simulasi** — order yang sama dengan uang mainan $10.000 yang disimpan di perangkat ini; tidak ada yang dikirim. Di ponsel: grafik, dua tombol besar, lalu buku, perdagangan, dan milik Anda sebagai tab.'] }],
      },
      { h2: 'Screener', id: 'screener' },
      { p: 'rxn.gg/screener: grafik live, yang paling bergerak lebih dulu.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!screener' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Pilihan** — Naik dan Turun menurut perubahan 24 jam; Lonjakan volume — 5 menit terakhir dibandingkan 5 menit biasa dalam dua jam sebelumnya, mulai dua kali dari biasanya; Volatilitas — rentang rata-rata 14 candle lima menit terakhir sebagai persentase harga; Baru — listing dalam 30 hari; Favorit — pasar yang Anda beri bintang.',
              '**Filter** — kelas (kripto, saham, indeks, komoditas…), volume 24 jam (awalnya mulai $1M), perubahan ke arah mana pun, jumlah trade dalam sehari. Pilihan yang Anda suka disimpan sebagai tab tersendiri di perangkat ini.',
              '**Grafik** — candle 15 menit untuk Naik, Turun, dan Baru (sehari penuh), 5 menit untuk lonjakan dan volatilitas; 1 menit atau 1 jam jika Anda pilih. Di bawahnya: volume, volatilitas, dan trade; lonjakan dua kali dari biasanya atau lebih diberi tanda. Ketuk grafik dan pasar terbuka di terminal.',
              '**Data** — data Hyperliquid sendiri: candle 5 menit sehari untuk tiap pasar, lalu live. Grafik di layar didahulukan, beberapa sekaligus; selama masih ada ruang, server RXN yang membacanya, bukan browser Anda. Sisanya terisi dalam beberapa menit; terminal atau Meja Scalping di tab lain selalu didahulukan.',
              '**Gratis** — tanpa langganan: RXN hanya mendapat pemasukan dari trade.',
              '**Rencana Hari & Analis AI** — empat ruang kerja (Plan, Scalp, Smart Money, Bots), Rencana Hari (★) bersama Terminal, Pro Desk dan ponsel, ditambah ringkasan AI harian dan bedah 4 blok dari data Hyperliquid langsung tanpa saran transaksi.',
              '**Strategi, Backtest & Pelatih Replay** — simpan aturan berversi (v1.0 → v1.1), uji pada candle historis asli dengan biaya dan slippage, latih per candle dengan dana demo $10.000, lalu buka draf bot Grid atau DCA sekali klik.',
              '**Peringatan & level server** — peringatan harga dan strategi muncul di browser serta diteruskan ke Telegram tertaut dengan tautan langsung; Dekat level dibaca instan dari server RXN.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'Bagian khusus Elysium, rxn.gg/elysium: token baru dengan tanda bahaya sebagai fakta, penjualan disimulasikan sebelum beli, trader menurut swap nyata.', when: 'elysiumHub' },
      {
        more: 'Arti setiap tanda, cara swap diperiksa, cara trader diperingkat',
        body: [
          { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Pool baru** — pool-nya dibuat kurang dari satu jam lalu (umur pool, bukan umur token). **Likuiditas rendah** — di bawah $1.000 di pool-nya. **10 teratas pegang X%** — porsi sepuluh pemegang terbesar, jika sumber data memberikannya; pool-nya dan alamat burn ikut dihitung di antaranya, jadi tanda ini tidak diberi warna merah.',
              '**Bisa di-mint** — kontraknya, atau kontrak di balik proxy-nya, punya fungsi mint dengan salah satu nama yang lazim: jumlahnya bisa ditambah. **Bisa di-upgrade** — kodenya bisa diganti. **Likuiditas terkunci X%** — porsi likuiditas pool-nya yang menurut sumber data terkunci; berapa lama terkuncinya tidak terbaca. Yang tidak bisa dibaca RXN ditandai **Belum diperiksa**, tidak pernah “tanpa tanda”.',
              '**Swap yang diperiksa** — sebelum Anda membeli, RXN mengutip rute dari akun Hyperliquid Anda ke token itu dan menyimulasikan penjualan di Elysium sendiri: token dikirim dari pool-nya ke pembeli, diteruskan ke wallet lain, lalu dijual kembali ke pool-nya, dengan pajak tiap langkah diukur.',
              '**Papan Peringkat** — swap di pool tersibuk Elysium: volume dan jumlah transaksi tiap trader, serta hasil beli-lalu-jual mereka — hanya token yang dibeli dan dijual kembali dalam periode itu, satu periode untuk semua pool. Solver milik Relay bukan trader, dan swap yang dirutekan lewat dua pool dihitung sekali.',
            ],
          },
          { p: 'Vault, agen on-chain, dan futures dari saldo Elysium Anda ditandai Segera: belum ada angka untuk semua itu sampai fiturnya berjalan.' },
          { h3: 'Swap yang diperiksa' },
          {
            ul: [
              'Lalu RXN mengutip harga jika langsung menjualnya kembali dan menghitung seluruh beli-lalu-jual dengan pajak token dan gas dalam HYPE.',
              'Jika penjualan gagal atau tidak bisa disimulasikan, jalan keluarnya melewati batas, atau HYPE untuk gas tidak cukup, swap tidak ditawarkan.',
              'Anda menandatangani di sini, di wallet Anda sendiri, dan harga dikutip ulang lebih dulu.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Tools',
    description: 'TWAP, Kejar, Scale, trailing stop, tangga TP/SL, hotkey, meja scalping dengan tangga harganya, dan bot grid di RXN, masing-masing dengan biayanya.',
    lead: 'Algoritma yang memasang order untuk Anda, meja untuk scalper, dan bot grid — biayanya tampil sebelum dikirim.',
    blocks: [
      {
        steps: [
          { title: 'Pilih tool di tiket order', text: 'Scale, TWAP, Kejar, dan Trailing ada di samping Market dan Limit.' },
          { title: 'Atur ukuran dan rentang', text: 'Tiket order menampilkan biaya RXN untuk tool itu sebelum Anda mengirim.' },
          { title: 'Jalankan, hentikan kapan saja', text: 'TWAP dan Trailing ada di Hyperliquid; Kejar berjalan selama halaman terbuka.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Kejar di Opsi lainnya: order Post-Only yang mengikuti harga terbaik, sampai batas yang kamu tetapkan.',
        alt: 'Opsi lainnya pada tiket order RXN terbuka di Kejar: market, limit, atau Kejar, batas harga, nasib sisanya — tetap di buku atau ke market setelah 30 detik, 2 atau 10 menit — dan baris bahwa ia berjalan selama halaman terbuka.',
      },
      {
        more: 'Setiap tool dan biaya RXN-nya',
        body: [
          {
            table: {
              head: ['Tool', 'Fungsinya', 'Biaya RXN'],
              rows: [
                ['TWAP', 'Milik Hyperliquid: satu order besar dipecah bertahap seiring waktu', '0'],
                ['Kejar (Chase)', 'Order Post-Only yang mengikuti harga terbaik', '{feeAlgo}'],
                ['Scale', 'Tangga order Post-Only di sepanjang rentang harga', '{feeAlgo}'],
                ['Trailing stop', 'Milik Hyperliquid: stop yang mengikuti harga', '0'],
                ['Tangga TP/SL', 'Beberapa Take Profit dan stop pada satu posisi', 'Tarif penutupan'],
                ['Tutup semua · Balik · BEP', 'Tool posisi dengan satu tombol', 'Tarif order'],
                ['Grid', 'Bot yang membeli rendah dan menjual tinggi di antara dua harga', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Satu order besar dipecah selama {twapMin} menit hingga {twapMaxDays} hari. Milik Hyperliquid sendiri; RXN tidak mengambil apa pun.' },
      {
        more: 'Potongan, ukuran, dan biaya',
        body: [{ p: 'TWAP memecah satu order besar menjadi potongan selama {twapMin} menit hingga {twapMaxDays} hari: satu potongan setiap 30 detik, masing-masing di harga market dalam rentang 3%. Ini algoritma milik Hyperliquid sendiri, jadi tetap berjalan saat Anda menutup RXN. Ukuran minimum {twapMinUsd}. Setiap potongan membayar biaya taker Hyperliquid; RXN tidak mengambil apa pun untuk TWAP.' }],
      },
      { h2: 'Kejar (Chase)', id: 'chase' },
      { p: 'Order Post-Only yang mengikuti harga terbaik, agar Anda masuk sebagai maker, bukan membayar sebagai taker.' },
      {
        more: 'Batas dan akhir sebuah kejar',
        body: [{ p: 'Kejar memasang order Post-Only di harga terbaik dan menggesernya setiap detik mengikuti buku order. Anda bisa membatasi seberapa jauh order itu boleh mengikuti, dan memintanya mengambil sisanya di harga market setelah 30 detik, 2 atau 10 menit. Kejar berjalan selama halaman terbuka; maksimal 3 sekaligus. Fill-nya membayar RXN {feeAlgo}.' }],
      },
      { h2: 'Scale', id: 'scale' },
      { p: 'Tangga order Post-Only di antara dua harga, untuk membangun posisi secara bertahap dalam satu rentang.' },
      {
        more: 'Berapa order, berapa ukurannya',
        body: [{ p: 'Scale memasang tangga 3, 5, atau 10 order Post-Only (hingga 50) di antara dua harga, dengan ukuran sama rata atau meningkat, masing-masing minimal {minOrder}. Fill-nya membayar RXN {feeAlgo}.' }],
      },
      { h2: 'Trailing stop', id: 'trailing' },
      { p: 'Stop yang mengikuti harga sejauh jarak Anda dan menutup posisi saat harga berbalik. Tanpa biaya RXN.' },
      {
        more: 'Seberapa jauh ia boleh mengikuti',
        body: [{ p: 'Jaraknya bisa hingga 50%. Trailing stop menutup seluruh posisi. Ini order milik Hyperliquid sendiri, Reduce-Only, tanpa biaya RXN.' }],
      },
      { h2: 'Tool posisi', id: 'position' },
      { p: 'Tangga Take Profit dan stop, BEP, Tutup semua, Balik, dan tutup sebagian — masing-masing dengan satu ketukan.' },
      {
        more: 'Setiap tool',
        body: [
          {
            ul: [
              '**TP/SL** — untuk seluruh posisi atau tangga hingga 5 Take Profit atau stop, dengan porsi yang berjumlah 100%; dari baris posisi atau langsung dari tiket pasarnya (di Simulasi, untuk seluruh posisi).',
              '**BEP** (Breakeven) — menggeser stop ke harga masuk ditambah kedua biaya.',
              '**Tutup semua** (Flatten) — menghentikan Kejar, menutup di harga market, dan membatalkan sisanya.',
              '**Balik** (Flip) — satu order market sebesar dua kali ukuran: long menjadi short.',
              '**Tutup sebagian** — 25%, 50%, atau 75% dengan satu ketukan.',
            ],
          },
        ],
      },
      { h2: 'Meja Scalping dan hotkey', id: 'scalp' },
      { p: '**Meja Scalping** mengganti buku order biasa dengan buku order scalper. Hotkey nonaktif sampai Anda mengaktifkannya.' },
      {
        more: 'Meja, setiap tombol, dan Scalp Guard',
        body: [
          { p: 'Meja ini menampilkan buku order pada tick Hyperliquid sendiri dengan trade di setiap harga, kedalaman yang terlihat, tape trade besar, dan grafik bar berdasarkan jumlah trade. Hotkey hanya mengirim order jika trading sekali klik aktif:' },
          {
            table: {
              head: ['Tombol', 'Aksi'],
              rows: [
                ['B / S', 'Kejar beli / Kejar jual'],
                ['C', 'Hentikan Kejar'],
                ['F · R · E · H', 'Tutup semua · Balik · BEP · tutup separuh'],
                ['X', 'Batalkan order di pasar ini'],
                ['Shift B / Shift S', 'Order market di meja scalping (ditolak jika buku order lebih lama dari 1 detik)'],
                ['Shift C · Shift X', 'Tutup · Batalkan semua'],
              ],
            },
          },
          { p: '**Scalp Guard** memperlambat Anda saat diperlukan: maksimal 30 order per menit, jeda 5 menit setelah 3 kali rugi berturut-turut, dan tidak ada order saat spread di atas 0,1%.' },
        ],
      },
      { h2: 'Tangga harga', id: 'ladder' },
      { p: 'Di meja Scalping, tangga harga di samping grafik: klik satu baris untuk memasang limit di harga itu, seukuran tiket order.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Tangga (DOM) mencantumkan setiap harga pada tick Hyperliquid beserta ukuran yang menunggu di sana. Klik di sisi beli atau jual sebuah baris menyusun limit di harga itu, seukuran tiket order: membuka pratinjau, atau langsung dikirim dengan trading sekali klik; di Simulasi, order masuk ke akun simulasi.' },
          { p: 'Selama tangga tampil, blok di sebelahnya memuat buku lengkap dan trade, masing-masing di tabnya: blok terbuka di buku dan mengingat tab yang Anda pilih.' },
          { p: 'Beberapa pasar berdampingan: [Beberapa pasar](/docs/tools#multi). Berapa lama satu klik, dan hotkey di harga terbaik: [Kecepatan di meja](/docs/tools#speed). Meja ini di aplikasi Windows: [Ponsel & aplikasi](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Beberapa pasar', id: 'multi' },
      { p: 'Di meja Scalp, hingga empat pasar yang disematkan berdampingan, masing-masing dengan buku order dan trade sendiri.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: '**Sematkan** di kepala sebuah pasar menyimpannya di meja: pilih pasar lain di atas grafik dan sematkan juga, hingga empat. Masing-masing punya buku order sendiri pada tick Hyperliquid, dengan trade di tiap harga, dan pita trade sendiri. Daftarnya tersimpan di perangkat ini, sama di setiap tab dan jendela.' },
          { p: 'Satu pasar berstatus **Di grafik**: grafik, tangga harganya, tiket, dan tombol pintas memperdagangkannya. Klik nama, buku order, atau trade pasar lain untuk membawanya ke grafik; saat trading sekali klik aktif, hanya lewat namanya atau klik dua kali.' },
          {
            ul: [
              'Order lalu berjalan seperti biasa: kartu grafik, lalu tinjauan, atau langsung dengan sekali klik; selama sedetik setelah pergantian, tombol yang membuka, menutup, atau membatalkan semuanya menunggu.',
              'Di pasar yang tidak ada di grafik, hanya Esc serta tombol terminal untuk membatalkan (exit tetap ada) dan menghentikan chase yang berfungsi, pada pasar di grafik; Shift X, yang juga akan menghapus stop dan take-profit-nya, serta tombol yang membuka atau menutup tidak melakukan apa pun.',
            ],
          },
          { p: 'Di aplikasi Windows, tiap jendela meja punya pasarnya sendiri di grafik dan pasar sematan yang sama. Buku order sematan mengikuti aliran langsung; selama tab tersembunyi, pasar sematan berhenti sejenak. Pasar yang tidak lagi terdaftar di Hyperliquid hanya menyisakan nama dan Lepas sematan.' },
        ],
      },
      { h2: 'Kecepatan di meja', id: 'speed' },
      { p: 'Hotkey yang memasang order di bid atau ask terbaik, dan berapa lama klik sampai ke Hyperliquid, diukur di browser Anda.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: '**Q** membeli di bid terbaik, **W** menjual di ask terbaik: limit Post-Only sebesar ukuran tiket, dengan leverage-nya, tanpa TP atau SL. Post-Only diam di buku order atau dibatalkan; tidak pernah mengambil likuiditas, jadi RXN tidak memungut biaya. Seperti semua hotkey, hanya mengirim jika trading sekali klik aktif. Q dan W ada di set tombol baru; jika hotkey Anda sudah aktif, tetapkan keduanya di **?** atau tekan **Bawaan**. Di Simulasi hotkey nonaktif: tiketnya tidak punya hotkey.' },
          { p: 'Di atas buku order meja Scalp, **Klik → Hyperliquid** menunjukkan berapa lama order baru terakhir Anda dari klik atau tombol yang mengirimnya sampai jawaban Hyperliquid, dan median 20 order terakhir di tab ini.' },
          {
            ul: [
              'Yang diukur: order dari tiket, grafik, tangga harga, tombol Q dan W, serta order pertama Kejar.',
              'Yang tidak diukur: penutupan, pembalikan posisi, pembatalan, TP/SL, dan order yang di antara klik dan jawabannya ada aksi lain apa pun yang dikirim ke Hyperliquid (gerakan Kejar, Guard, sebuah penutupan).',
              'Di balik **i**: berapa yang terjadi di sini (pemeriksaan, pembacaan akun, tanda tangan) dan berapa ke Hyperliquid dan kembali.',
              'Angkanya tetap di browser Anda. Order Simulasi hanya di atas kertas dan tidak diukur.',
            ],
          },
          { p: 'Membayar Hyperliquid agar order market didahulukan: [Prioritas order](/docs/fees#priority).' },
        ],
      },
      { h2: 'Tangga trading', id: 'dom' },
      { p: 'Buku order berdampingan di Meja Scalping: tombol kiri membeli, tombol kanan menjual.' },
      {
        more: 'Mouse, tombol, dan pengaman',
        body: [
          { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['Di tangga', 'Tombol mouse = sisi (bawaan)', 'Kolom = sisi'],
              rows: [
                ['Beli atau jual', 'Kiri membeli, kanan menjual, di mana saja pada baris', 'Klik kolom Beli atau Jual'],
                ['Limit atau pasar', 'Sebelum spread, limit Post-Only di harga itu; melewatinya, di harga pasar', 'Limit Post-Only; Shift+klik di harga pasar'],
                ['Batalkan', 'Tanda silang di samping order Anda, atau klik roda pada baris', 'Klik kanan, klik roda, Delete, atau tanda silang'],
                ['V + klik', 'Order stop: beli di atas ask terbaik, jual di bawah bid terbaik', 'Sama, sisinya menurut kolom'],
                ['C + klik', 'Ambil untung atau batas rugi untuk seluruh posisi, menurut sisi harga', 'Sama'],
                ['Seret', 'Limit, ambil untung, atau batas rugi Anda pindah ke baris tempat Anda melepasnya', 'Sama'],
              ],
            },
          },
          { p: 'Pilih mode mouse saat pertama kali membuka meja, atau nanti di pengaturannya. Lima volume kerja ada di atas setiap tangga, tombol 1–5, dalam dolar atau koin; klik dua kali untuk mengubahnya. Leverage dan margin mengikuti tiket order, atau posisi Anda sendiri. Limit Post-Only tidak membayar apa pun ke RXN; order di harga pasar dan stop membayar biaya order manual.' },
          { p: 'Tombol bekerja pada tangga di bawah penunjuk: **T** dan **Y** di harga pasar, **A** dan **S** di harga terbaik, **F** menutup, **X** membatalkan semua, **Z** kembali ke harga, **+** dan **−** mengubah langkah, **V** dan **C** ditahan sambil klik. Ubah di **Tombol pintas** di meja atau di **?**. Tombol yang dipakai browser — dengan Ctrl, Alt, atau Cmd, F1–F12, Space, Enter, Tab — tidak ditawarkan.' },
          { p: 'Setiap tangga menampilkan 40 baris atau lebih di layar 1080, dan barisnya diam di bawah penunjuk. Di sampingnya ada pita: setiap order taker berupa lingkaran di harganya. Di bawahnya: seberapa jauh baris dari harga terbaik, dan apa yang akan dipasang klik, beserta biaya, likuidasi, dan risikonya. Di kaki tangga: posisi Anda, PnL-nya dalam dolar, persen, dan tick, serta **Tutup**, **Balik**, **Batalkan semua**, dan Guard.' },
          { p: 'Klik tidak memasang order di sebuah perangkat sampai Anda mengaktifkan **Trading lewat klik**. Tanpa trading sekali klik, setiap order meminta konfirmasi, dan konfirmasi itu memeriksa buku lagi. Satu klik tidak pernah mengirim lebih dari batas Anda untuk satu klik, $2.500 kecuali Anda mengubahnya.' },
          { p: 'Meja menghitung request Hyperliquid alamat Anda — 10.000 dan satu untuk setiap dolar yang diperdagangkan — dan memperingatkan di bawah 2.000; 200 terakhir disimpan untuk menutup posisi. Tidak ada yang dipasang atau dipindahkan dari buku yang lebih tua dari satu detik, dan satu klik mengirim satu order.' },
          { p: 'Kepala setiap tangga menunjukkan umur harga terbaiknya dan, di sebelahnya, umur kedalamannya: kedalaman setiap tangga dibaca ulang setiap detik atau setiap beberapa detik. Menekan order atau tanda milik Anda sendiri tidak pernah memasang order, dan seretan yang dilepas di luar tangganya tidak memindahkan apa pun. Dolar dan persen di kaki tangga sudah dipotong biaya; Tutup dan Balik baru bilang selesai setelah akun Anda terbaca begitu.' },
          { p: 'Pasar sepi yang harga teratasnya diam tetap hidup selama koneksinya hidup: harganya dihitung dari kabar terakhir Hyperliquid, dan C memasang ambil untung atau batas rugi hanya dari harga yang hidup.' },
          { p: '**Grafik** melipat grafik; **Tiket** membuka tiket order lengkap. Dengan beberapa pasar disematkan, masing-masing punya tangganya sendiri, dan satu klik memperdagangkan pasar tangga itu tanpa menggeser grafik. Di Simulasi, meja memperdagangkan akun simulasi. Tidak ada di ponsel: tangga ini untuk komputer.' },
          { p: 'Setiap tangga adalah jendela tersendiri: seret dari kepalanya, tempelkan ke yang lain, rentangkan, buka layar penuh atau pindahkan ke monitor lain. **+ Tangga** di baris meja menambah tangga pasar mana pun; **Sejajarkan** menyusunnya berjajar lagi; menutup jendela tangga melepas sematan pasarnya. Tangga di jendela browser tersendiri hanya menampilkan buku: trading dari jendela meja.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Garis di antara dua harga dengan order di tiap garis: grid long membeli di satu garis, menjual satu garis di atasnya.' },
      { note: 'Grid live belum diaktifkan di rxn.gg: grid berjalan di Simulasi, dengan harga live tanpa uang.', tone: 'off', when: '!grid' },
      { note: 'Di situs ini grid juga trading secara live, maksimal 2 grid: mulai satu di **Bot**.', tone: 'info', when: 'grid' },
      {
        more: 'Garis, leverage, dan kapan grid berhenti',
        body: [
          { p: 'Grid short melakukan kebalikan dari grid long. Anda memilih 3 hingga 41 garis, jarak aritmetika atau geometris, jumlah berapa pun per order mulai dari minimum $10 Hyperliquid, dan leverage bilangan bulat berapa pun hingga maksimum pasar itu sendiri, Isolated (2× sampai Anda memilih).' },
          {
            ul: [
              'Jika leverage itu membuat likuidasi datang sebelum stop-nya, panel menyebutkannya sebelum Anda mulai: di mana posisi dilikuidasi saat harga melewati rentang, setelah berapa order, dan harga stop-nya.',
              'Setiap eksekusi menambah margin sendiri, jadi sebagian grid dilikuidasi lebih cepat daripada grid penuh; stop tidak akan pernah terpicu, dan yang terburuk adalah kehilangan margin order-order itu. Grid yang posisinya dilikuidasi berakhir dan mencabut order-ordernya.',
              'Bot berhenti sendiri saat mencapai batas rugi, saat margin tersedia turun ke batas minimum, atau saat Anda menekan **Hentikan grid**. Saat harga keluar dari rentang, grid memindah rentang: [Grid mengikuti harga](/docs/tools#grid-follow).',
              'Hasilnya menghitung pasangan tertutup, posisi terbuka di harga mark, funding, dan setiap biaya.',
            ],
          },
          { p: 'Untuk akun live, grid menunggu uji coba di Hyperliquid dan persetujuan pemilik.', when: '!grid' },
          { p: 'Saat live, garisnya Post-Only, order penutupan Reduce-Only, dan Guard terpasang pada posisi jika posisi itu bisa dilikuidasi.', when: 'grid' },
        ],
      },
      { h2: 'Grid mengikuti harga', id: 'grid-follow' },
      { p: 'Di luar rentang, grid sendiri memindah rentang ke harga baru.' },
      {
        more: 'Cara pemindahannya',
        body: [
          { p: 'Di simulasi, rentang mengikuti harga. Grid live masih berhenti di luar rentang sampai uji coba di Hyperliquid.', when: '!gridFollow' },
          { p: 'Di situs ini grid live juga mengikuti harga.', when: 'gridFollow' },
          { p: '**Keluar di ujung jauh** — grid long di atas rentangnya, grid short di bawahnya. Di sana grid tidak memegang apa pun: setiap pasangan sudah tertutup di jalan. Jika harga bertahan di luar ujung selama {gridPause} menit, grid menarik ordernya dan memasang rentang di sekitar harga: garis, jarak, dan lebar yang sama, dolar per order yang sama, posisi terbesar yang sama, atau lebih sedikit order bila sisa batas rugi tidak menutup kasus terburuknya.' },
          { p: '**Keluar di batas henti** — grid long di bawah rentangnya, grid short di atasnya. Batas henti jalan lebih dulu, seketika: grid menutup posisi di harga pasar, lalu menarik ordernya. Setelah {gridPause} menit grid memasang rentang baru, hanya jika batas rugi masih bersisa dan hanya dari sisanya: rentang baru memakai lebih sedikit order bila kasus terburuknya tidak muat. Tidak ada sisa, grid berhenti.' },
          { p: '**Melawan gergaji** — harga yang menembus ujung lalu kembali sebelum jeda habis tidak memindah apa pun. Paling banyak {gridPerDay} pemindahan dalam 24 jam: di batas itu grid menunggu di tempat dan menyebut sampai kapan, dan batas henti tetap jalan seketika.' },
          { p: '**Hanya miliknya** — grid menutup yang ia pegang, tidak lebih. Di batas ruginya grid juga menutup yang ia pegang, lalu berhenti. Setelah kosong usai penutupan, posisi yang Anda buka di pasar itu milik Anda: grid berhenti dan membiarkannya.' },
          { p: '**Setiap pemindahan disebutkan** — dalam satu kalimat di panel grid dan di daftar pemindahan di **Detail**: kapan, ke arah mana, apakah batas henti jalan dulu, rentang barunya.' },
          { p: 'Aturannya sama di simulasi dan live, dan berjalan selama RXN terbuka.' },
        ],
      },
      { h2: 'Anggaran request', id: 'budget' },
      { p: 'Hyperliquid membatasi order per alamat; RXN menyisakan cadangan agar Guard dan Panic selalu bisa lewat.' },
      {
        more: 'Angka-angkanya',
        body: [{ p: 'Hyperliquid mengizinkan satu request per 1 USDC yang diperdagangkan, ditambah 10.000, lalu satu setiap 10 detik. Algoritma memakai anggaran itu, jadi RXN menyimpan cadangan 200 request untuk Guard dan Panic: jalan keluar selalu punya ruang.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portofolio',
    description: 'Portofolio Anda di RXN: riwayat dan PnL dari fill Hyperliquid, kartu hasil, penghitung biaya, struk trade, jurnal algoritma, dan ruang kerja tim.',
    lead: 'Semua yang dilakukan akun Anda, dibaca dari fill Hyperliquid sendiri: posisi, riwayat, biaya, funding, dan hasil.',
    blocks: [
      {
        steps: [
          { title: 'Buka portofolio Anda', text: 'Di [rxn.gg/portfolio](/portfolio): setiap saldo, posisi, dan trade.' },
          { title: 'Lihat yang Anda bayar', text: 'Biaya dan funding di samping volume dan hasil bersih Anda.' },
          { title: 'Bagikan hasil', text: 'Kartu sebuah trade atau periode, dengan jumlah dolar tersembunyi.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Setiap fill, biaya, dan pembayaran funding, di blockchain.' },
          { title: 'RXN membacanya', text: 'Langsung dari bursa, untuk alamat Anda.' },
          { title: 'Portofolio Anda', text: 'Riwayat, hasil, dan kartu, di browser Anda.' },
        ],
        caption: 'Kerugian ditampilkan sama seperti keuntungan.',
      },
      { h2: 'Posisi dan riwayat', id: 'history' },
      { p: 'Nilai, PnL, posisi, order, trade, funding, deposit, dan penarikan — masing-masing dibaca dari Hyperliquid.' },
      {
        more: 'Apa yang dihitung dan bagaimana',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio untuk satu alamat: nilai dan hasilnya dalam 30 hari, aturan Anda, dan ruang yang tersisa sebelum likuidasi pertama.',
            alt: 'Halaman portofolio RXN sebuah dompet: nilai akun, PnL, volume, dan drawdown terdalam dalam 30 hari, grafik nilai, baris Aturan saya, dan panel Risiko — seberapa jauh BTC saja bisa bergerak sebelum likuidasi pertama, dengan eksposur, neto, dan funding per hari.',
          },
          { p: 'Semua di [rxn.gg/portfolio](/portfolio) dibaca dari Hyperliquid untuk alamat dompet Anda: setiap trade beserta biayanya, setiap pembayaran funding, setiap setoran dan penarikan. PnL adalah perubahan nilai akun selama periode, termasuk posisi terbuka, tanpa setoran dan penarikan; hasil bersih di meter biaya hanya menghitung trade yang ditutup. Volume adalah angka Hyperliquid sendiri, sama di mana pun ditampilkan. Grafik bergerak bertangga dari satu titik Hyperliquid ke titik berikutnya, dengan skala dan nilai di bawah kursor atau jari. Belum punya dompet: **Lihat contoh** membuka akun karangan yang ditandai demikian.' },
        ],
      },
      { h2: 'Bagikan hasil', id: 'share' },
      { p: '**Bagikan** membuat kartu dari posisi, trade yang ditutup, atau suatu periode. Jumlah dolar tersembunyi sampai Anda menampilkannya.' },
      {
        more: 'Apa yang ditampilkan kartu',
        body: [{ p: 'Kartu trade menampilkan pasar, sisi, dan return dalam persen setelah biaya; harga dan jumlah dolar hanya jika Anda menampilkannya. Kartu periode menampilkan hasil akun, algoritma, atau agen selama tanggal yang Anda pilih. Kartu dibuat di browser Anda: server RXN tidak pernah melihat trade itu.' }],
      },
      { h2: 'Putar ulang transaksi', id: 'replay' },
      { p: 'Transaksi yang ditutup diputar di grafiknya, dengan tautan sendiri. Di [Portofolio](/portfolio) → Transaksi, tekan **Putar ulang**.' },
      {
        more: 'Apa yang ditampilkan dan disimpan putar ulang',
        body: [
          {
            ul: [
              '**Dibaca dari Hyperliquid** — server RXN sendiri membaca fill, funding, dan order transaksi: putar ulang adalah transaksi nyata, bukan gambarnya. Hyperliquid menyimpan 2.000 order terakhir sebuah akun: untuk transaksi yang lebih lama, halaman menyebut stop-nya tidak diketahui.',
              '**Dompet Anda menandatangani** bahwa transaksi itu milik Anda dan apa yang ditampilkan tautannya — hanya kata-kata: tanpa transaksi blockchain, tanpa persetujuan, tanpa gas. Putar ulang berbicara atas nama Anda, jadi tidak ada orang lain yang bisa membuatnya dari transaksi Anda.',
              '**Dompet Anda tidak disebut** kecuali Anda menyalakannya, dan jumlah dolar juga tetap tersembunyi. Tetapi fill Hyperliquid bersifat publik: siapa pun bisa menemukan dompet dari harga dan waktu transaksi itu.',
              '**Hasilnya** setelah biaya dan funding, dalam persen dari posisi terbesar pada harga masuknya.',
              '**Tautan itu milik Anda** — berlaku setahun; hapus dari halamannya di browser yang membuatnya. X dan Telegram menampilkan kartunya.',
            ],
          },
        ],
      },
      { h2: 'Mode siaran', id: 'stream' },
      { p: 'Overlay langsung akun Anda untuk OBS: posisi terbuka dalam persen, tangga harga, dan transaksi terbaru Anda.', when: 'stream' },
      {
        when: 'stream',
        more: 'Cara menambahkannya ke OBS',
        body: [
          {
            ol: [
              'Di terminal, tekan **Siaran** — ikon antena di samping pasar — lalu **Tanda tangani dan buat tautan**. Dompet Anda hanya menandatangani kata-kata: tanpa transaksi, tanpa persetujuan, tanpa gas.',
              'Salin tautannya. Di OBS, tambahkan sumber peramban dan tempel tautan sebagai alamatnya.',
              'Atur lebar dan tinggi: 1920 × 1080 untuk siaran mendatar, 1080 × 1920 untuk siaran tegak. Latarnya transparan: hanya kartu yang terlihat.',
            ],
          },
          {
            ul: [
              '**Sembunyikan ukuran, dolar, dan dompet** aktif sejak awal: gambar menampilkan pasar, arah, dan persen — tanpa ukuran, dolar, harga masuk, leverage, atau dompet, dan waktu transaksi hanya sampai menit. Tangga harga menandai order Anda menurut arahnya, tanpa ukuran. Umpan transaksi publik Hyperliquid menyebut kedua dompet di setiap transaksi, jadi mencocokkan beberapa transaksi overlay menurut pasar, arah, dan menit tetap bisa mengarah ke dompet Anda. Jika sakelar dimatikan, gambar menambahkan ukuran, dolar, harga masuk, leverage, waktu tepat, dan dompet versi pendek.',
              '**Langsung** — server RXN membaca akun Anda dari data publik Hyperliquid dengan alamat Anda, tanpa kunci: posisi dan buku order setiap 3 detik, order setiap 30 detik, transaksi baru biasanya dalam 10 detik dan paling lama dalam satu menit. Overlay meminta gambarnya ke server setiap 2 detik; halaman di balik tautan tidak pernah menerima alamat dompet Anda. Transaksi disimpan menurut id-nya: tidak ada yang terlewat atau tampil dua kali.',
              '**Langsung · lebih lambat** — saat banyak overlay tayang bersamaan, RXN membaca masing-masing lebih jarang agar semuanya muat: gambar tetap tampil, bergerak dengan laju itu, dan menyatakannya.',
              '**Persen** sebuah posisi adalah imbal hasil atas margin sebelum biaya, seperti di Posisi; transaksi yang ditutup menunjukkan hal yang sama, dengan leverage yang dilihat RXN selama posisi terbuka.',
              '**Mitra** — jika Anda punya kode mitra, gambar menampilkan kode QR-nya dan tautan pendek rxn.gg/r/ dengan kode Anda.',
              '**Satu tautan per akun** — simpan untuk Anda sendiri, seperti kunci siaran; terminal menampilkannya tersamar sampai Anda mengkliknya. Sakelar mengubahnya di tempat dan sampai ke overlay dalam hitungan detik, **Matikan tautan** mengosongkan overlay dalam hitungan detik, dan tautan baru mematikan yang sebelumnya.',
            ],
          },
        ],
      },
      { h2: 'Penghitung biaya dan minggu Anda', id: 'fee-meter' },
      { p: 'Volume, biaya, funding, dan hasil bersih terbaru Anda sekilas — dan 7 hari terakhir Anda: trade per hari, maker dan taker, Guard terpicu.' },
      {
        more: 'Apa yang dihitungnya',
        body: [
          {
            ul: [
              '**Biaya, funding, bersih** — dari fill, hanya trade yang ditutup, biaya RXN dan Hyperliquid terpisah; **volume** — angka Hyperliquid sendiri, sama dengan angka di samping nilai akun Anda.',
              '**Minggu Anda** — trade per hari, maker dan taker, dan berapa kali Guard terpicu.',
              '**Hanya fakta** — tanpa skor dan tanpa nasihat.',
            ],
          },
        ],
      },
      { h2: 'Struk trade', id: 'receipt' },
      { p: 'Setelah setiap order, yang dijanjikan tiket order di samping yang terisi: harga, slippage, biaya, dan selisihnya.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Saat Anda menekan, terminal menyimpan yang ditampilkan tiket order — perkiraan harga rata-rata, slippage, biaya Hyperliquid dan RXN, likuidasi — dengan id order, hanya di perangkat Anda. Saat order terisi, struk menaruh fill di sampingnya dan menyebutkan asal selisihnya.' },
          {
            ul: [
              '**Di mana** — di samping order di riwayat, di **Jurnal** terminal, dan di tab **Jurnal** di [rxn.gg/portfolio](/portfolio).',
              '**Asal selisih** — buku order bergerak antara saat ditekan dan terisi, bagian order yang mengambil dari buku order atau menunggu di sana lebih besar dari perkiraan, atau hanya sebagian terisi. Order yang Anda pindah setelah ditekan hanya dibandingkan biayanya.',
              '**Hanya dari fill** — yang terisi cocok dengan fill sampai sen; fill yang lebih mahal disebut sejelas yang lebih murah.',
              '**Tanpa janji, disebutkan** — penutupan dari posisi, order dari aplikasi atau perangkat lain, stop Guard, take profit atau stop loss, order algoritma atau agen: hanya fill-nya.',
              '**Funding** milik posisi, bukan order: tetap ada di riwayat dan penghitung biaya Anda.',
            ],
          },
        ],
      },
      { h2: 'Jurnal algoritma', id: 'journal' },
      { p: 'Setiap sesi Kejar, Scale, TWAP, grid, atau bot: rencana di samping yang terisi dari order-ordernya.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Saat algoritma mulai, terminal menyimpan rencananya di perangkat Anda: ukuran, harga terburuk, harga tengah buku order, dan harga penuh yang dihitung tiket order untuknya. Setiap order yang dipasangnya dicatat dengan id-nya, dan fill-nya dicari di Hyperliquid dengan id itu.' },
          {
            ul: [
              '**Di mana** — daftar **Algoritma** di **Jurnal** terminal dan di tab **Jurnal** di [rxn.gg/portfolio](/portfolio). Struk order algoritma membuka sesinya.',
              '**Faktanya** — setiap order dan cara ia bertemu buku order, porsi maker dan taker, harga rata-rata dibanding harga tengah saat mulai, biaya Hyperliquid dan RXN, sampai sen.',
              '**Pemeriksaan** — fill dari order-ordernya ditaruh di samping fill yang ditandai Hyperliquid dengan tanda algoritma itu. Jika berbeda, halaman menyebutkan selisihnya.',
              '**Terputus, disebutkan** — kejar berjalan di halaman. Jika halaman ditutup, sesinya ditampilkan sebagai terputus, tidak pernah sebagai selesai. TWAP Hyperliquid dan order Scale berjalan di Hyperliquid.',
              '**Di simulasi** — Kejar dan TWAP dengan uang simulasi, dengan jurnal yang sama; bot dan grid juga ada di sana. Saat simulasi dimatikan, sesi menunggu dan berlanjut ketika simulasi kembali; mengatur ulang akun mengakhirinya.',
              '**Privat** — sesi tetap di browser ini, dan bisa disimpan sebagai CSV. Tidak ada yang dikirim ke server.',
            ],
          },
        ],
      },
      { h2: 'Jurnal trader', id: 'trader-journal' },
      { p: 'Transaksi Anda dan minggu Anda.' },
      {
        more: 'Cara kerjanya',
        body: [
          { note: 'Jurnal trader belum diaktifkan di situs ini.', tone: 'off', when: '!journal' },
          { p: 'Di tab **Jurnal** pada [rxn.gg/portfolio](/portfolio), RXN membaca eksekusi Anda di Hyperliquid dan menyusun ulang setiap transaksi yang Anda buka sendiri — di RXN atau aplikasi lain — beserta apa yang ditunjukkan pasar saat dibuka.' },
          {
            ul: [
              '**Saat masuk** — tren pada 1 jam, 4 jam, dan 1 hari dari candle Hyperliquid, harga, funding jam itu, dan hingga tiga judul berita jam itu dari [Berita RXN](/news), masing-masing dengan sumbernya.',
              '**Rencana Anda** — transaksi yang Anda buka dari tiket dengan rencana menyimpannya: alasan masuk, stop Anda, dan risiko Anda, seperti di tiket saat order dikirim. Rencana tetap di browser ini, per dompet.',
              '**Catatan Anda** — satu baris milik Anda pada sebuah transaksi. Catatan tetap di browser ini, per dompet; tidak ada yang dikirim ke server.',
              '**Putar ulang** — transaksi yang ditutup membuka [putar ulangnya](/docs/portfolio#replay), seperti di riwayat transaksi.',
              '**Minggu ini** — transaksi yang ditutup minggu ini, Senin sampai Minggu menurut jam perangkat Anda: searah tren di ketiga rentang, melawan tren di ketiganya, dan dibuka setelah Guard menutup pasar dan arah yang sama dua kali dalam 6 jam. Masing-masing berupa jumlah dan hasil bersih setelah biaya dan funding; rencana ditepati dan dilanggar setelah ada rencana. Rencana dilanggar bila posisi melebihi ukuran rencana atau transaksi rugi lebih dari 1,5 kali risikonya. Rencana yang dilanggar karena ukuran tidak pernah membuat minggu ini menunggu: ia dilanggar berapa pun funding-nya, dan hasil bersih di bawah «Rencana dilanggar» diperbarui setelah funding-nya terbaca. Selama funding masih dimuat untuk transaksi berencana mana pun minggu ini yang putusannya masih bisa diubah oleh funding (rencana ditepati, atau dilanggar karena rugi), ditepati dan dilanggar menampilkan «setelah funding dimuat», termasuk rencana yang dilanggar karena ukuran, bukan putusan yang bisa berubah.',
              '**Yang tidak dihitung** — transaksi yang dibuka lebih dari 30 hari lalu, atau sebelum eksekusi tertua dari 2.000 eksekusi terakhir yang diberikan Hyperliquid, tidak ada di jurnal, dan minggu ini menyebut berapa transaksi tertutupnya yang karena itu tidak dihitung. Setiap hasil sudah setelah biaya dan funding jam-jam saat transaksi terbuka; Riwayat trade menampilkan eksekusi tanpa funding. Transaksi yang funding-nya tidak termuat ditandai «sebelum funding».',
              '**HIP-3** — transaksi di xyz, io, para, atau mkts membawa funding-nya seperti yang lain. Di dex HIP-3 lain Hyperliquid tidak memberikan funding secara penuh: transaksi itu hanya setelah biaya, barisnya menulis «sebelum funding», dan saat dibuka, «funding pasar ini tidak diberikan penuh oleh Hyperliquid».',
              '**Hanya fakta** — tren adalah apa yang sudah dilakukan harga, bukan ramalan. Tanpa skor dan tanpa saran.',
            ],
          },
        ],
      },
      { h2: 'Jurnal', id: 'journal-page' },
      { p: 'Setiap transaksi secara utuh, dengan grafiknya.' },
      {
        more: 'Rincian',
        body: [
          { note: 'Halaman jurnal belum diaktifkan di situs ini.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) ada di menu di samping Pasar, dan di ponsel di Saya, tepat di bawah akun Anda. Riil dan Simulasi terpisah: Simulasi tidak butuh dompet.' },
          {
            ul: [
              '**Transaksi utuh** — RXN menyusun setiap transaksi dari fill Anda di Hyperliquid, dari fill pertama sampai fill yang mengembalikan posisi ke nol: termasuk penambahan, penutupan sebagian, dan pembalikan melewati nol. Transaksi muncul begitu ditutup.',
              '**Grafiknya** — grafik terminal itu sendiri, dihentikan sedikit setelah transaksi, lengkap dengan alatnya: setiap fill dengan ukurannya, harga masuk rata-rata, serta stop dan take profit sejak masing-masing dipasang hingga dilepas.',
              '**Garis Anda** — garis yang Anda gambar di pasar itu sampai penutupan tampil di grafik transaksi, bersama pembayaran funding dan rentang waktu transaksi terbuka. Level yang Anda gambar di kartu tetap bersama transaksi.',
              '**Detik** — untuk transaksi yang lebih singkat dari 15 menit, RXN menyimpan candle satu detik yang diterima halaman trading selama transaksi terbuka, dari 2 menit sebelum hingga 2 menit sesudah. Hyperliquid tidak menyediakan yang lebih halus dari satu menit: jika halaman ditutup atau itu perangkat lain, kartu mengatakannya dan menampilkan menit.',
              '**Perjalanannya** — di bawah grafik, seberapa jauh transaksi untung dan rugi di setiap saat, puncak masing-masing beserta waktunya, dan apa yang dilakukan harga setelah keluar — misalnya kapan take profit Anda akan tereksekusi.',
              '**Uangnya** — sebelum biaya; biaya Hyperliquid, biaya aplikasi, dan funding terpisah; lalu setelah biaya, sampai sen seperti yang ditulis Hyperliquid. Slippage terhadap harga di tiket, jika perangkat ini menyimpannya, dan seberapa jauh harga harus bergerak untuk menutup biaya.',
              '**Funding-nya** — setiap jam selama transaksi terbuka. Selama belum terbaca, transaksi menulis «Hanya setelah biaya» dan alasannya: baru ditutup; belum terbaca penuh, dan kunjungan berikutnya melanjutkan; atau disimpan dari eksekusi yang tidak lagi diberikan Hyperliquid.',
              '**HIP-3** — di xyz, io, para, dan mkts funding dihitung seperti di pasar Hyperliquid sendiri. Transaksi di dex HIP-3 lain hanya setelah biaya dan menyebut bahwa Hyperliquid tidak memberikan funding-nya secara penuh.',
              '**Rencana vs kenyataan** — transaksi yang dibuka dari tiket dengan rencana menyimpannya: alasan, stop, take profit, dan risiko. R adalah hasil dalam satuan risiko itu; tanpa risiko yang diketahui, tidak ada R.',
              '**Fakta dari order Anda** — ditambah melebihi rencana; stop didekatkan, dipindah ke BEP, atau dijauhkan; ditutup oleh stop, di take profit, atau manual sebelum take profit.',
              '**Catatan Anda** — alasan masuk dan keluar dengan satu ketukan serta alasan Anda sendiri, satu baris, nilai dari lima, dan hal yang perlu diingat. Catatan tersimpan di browser ini; di semua perangkat — [Catatan di semua perangkat](/docs/portfolio#journal-notes).',
              '**Angka-angkanya** — untuk 7 hari, 30 hari, atau semua: hasil setelah biaya, porsi transaksi yang untung, rata-rata untung dan rugi, untung untuk setiap dolar rugi, penurunan terdalam, hasil kumulatif, dan setiap hari dalam bulan itu.',
              '**Hanya fakta** — waktu ditampilkan dalam waktu lokal Anda. Tanpa skor dan tanpa saran; kerugian ditampilkan sejelas keuntungan.',
              '**Cuplikan order book (DOM)** — merekam order book L2 Hyperliquid saat masuk dan keluar, tersinkron dengan replay transaksi agar kedalaman bid/ask, spread, dan dinding likuiditas terlihat jelas.',
              '**Kartu transaksi** — unduh atau salin kartu PNG 1200×675 sekali klik berisi hasil bersih, biaya terbuka, versi strategi, dan porsi bid order book saat masuk.',
              '**Live, Demo & Pelatih** — transaksi asli, Demo, dan Pelatih Replay dipisahkan agar sesi latihan tidak pernah bercampur dengan statistik akun asli.',
            ],
          },
        ],
      },
      { h2: 'Di mana uang Anda hilang', id: 'journal-insight' },
      { p: 'Apa yang membuat Anda rugi.' },
      {
        more: 'Rincian',
        body: [
          { note: 'Bagian jurnal ini belum diaktifkan di situs ini.', tone: 'off', when: '!journalInsight' },
          { p: 'Di [rxn.gg/journal](/journal), di atas transaksi yang sama: filter, tiga kesimpulan dalam dolar, harga aturan yang dilanggar, transaksi menurut pasar dan waktu, setiap minggu dan hari, serta spreadsheet.' },
          {
            ul: [
              '**Filter** — pasar, Long atau Short, untung atau rugi, dengan rencana atau tanpa, alasan yang Anda tandai, aturan ditepati atau dilanggar. Angka, kesimpulan, dan daftar semuanya mengikuti filter.',
              '**Yang membuat Anda rugi** — mulai dari 30 transaksi dalam periode itu; jika kurang, halaman menyebut berapa lagi yang dibutuhkan. Satu kesimpulan berisi 5 transaksi atau lebih, rugi secara total, dan lebih buruk dari rata-rata transaksi Anda; kesimpulan itu menunjukkan hasil transaksi lainnya tanpa kelompok itu, dan transaksi yang membentuknya.',
              '**Tiga jenis** — cara Anda trading (tepat setelah rugi, menambah transaksi yang sedang rugi, ukuran lebih dari dua kali biasanya, tanpa rencana padahal Anda biasa memakai rencana), kapan (jam atau hari dalam seminggu), dan apa (pasar atau alasan): yang paling mahal dari masing-masing.',
              '**Melanggar aturan sendiri** — transaksi yang melebihi ukuran rencananya, rugi lebih dari 1,5 kali risiko rencananya, atau stop-nya dijauhkan dari harga. Halaman menunjukkan dampak transaksi ini dalam dolar dan hasil tanpanya.',
              '**Aturan saya** — dengan aturan ini, juga transaksi yang rugi lebih dari 1,5 kali risiko per trade, dibuka setelah batas rugi harian atau anggaran mingguan habis, atau tanpa rencana saat «Hanya dengan rencana» aktif. Aturan Anda diukur seperti yang berlaku sekarang.',
              '**Simulasi dan akun lain** — di Simulasi hanya stop yang dijauhkan lagi yang dihitung: Simulasi tidak menyimpan rencana. Di akun orang lain, stop-nya dan rencana yang disimpan perangkat ini untuknya dihitung, tidak pernah aturan Anda.',
              '**Rincian** — hasil per transaksi, rentetan untung dan rugi terpanjang, berapa lama Anda menahan masing-masing, dan apa yang diambil biaya: biaya Hyperliquid, biaya aplikasi, dan funding terpisah. Lalu menurut pasar, Long dan Short, jam dan hari Anda membuka (waktu lokal Anda), berapa lama ditahan, ukuran, dan alasan yang Anda tandai.',
              '**Funding terbaca** — «Rincian» menyebut untuk berapa trade funding terbaca; yang belum dihitung 0.',
              '**Hari dan minggu** — setiap minggu dibandingkan dengan minggu sebelumnya, searah tren dan melawannya, rencana ditepati dan dilanggar, serta setiap hari; satu hari membuka transaksinya.',
              '**Ekspor** — transaksi yang ditampilkan sebagai CSV: waktu dalam UTC dan lokal, masuk dan keluar, ukuran, hasil sebelum biaya, kedua biaya dan funding terpisah, hasil setelah biaya, R, cara berakhirnya, apa yang dilanggar, dan alasan Anda. Dibuat di browser Anda dan tidak dikirim ke mana pun.',
              '**File** — hari yang dipilih di kalender membatasi ekspor ke hari itu. Waktu lokal disertai selisihnya dari UTC, alasan dipisahkan dengan « | », dan Excel membuka file tanpa huruf yang rusak.',
              '**Hanya fakta** — setiap angka berasal dari transaksi Anda. Kelompok kecil tidak disebut pola; tanpa saran dan tanpa skor.',
              '**Memori Trader & Coach AI** — mengelompokkan transaksi tertutup berdasarkan pasar, jendela 4 jam lokal, disiplin strategi, dan kesalahan berulang (minimal 3 transaksi), plus obrolan Coach AI murni dari angka Anda.',
            ],
          },
        ],
      },
      { h2: 'Catatan di semua perangkat', id: 'journal-notes' },
      { p: 'Di semua perangkat Anda.' },
      {
        more: 'Rincian',
        body: [
          { note: 'Catatan di semua perangkat belum diaktifkan di situs ini: catatan tetap di browser tempat ditulis.', tone: 'off', when: '!journalStore' },
          { p: 'Satu tanda tangan dompet di setiap perangkat menjaganya di semua perangkat Anda: bukan transaksi, tanpa gas, tanpa persetujuan. Tanpa itu, dan selalu di Simulasi, catatan tetap di browser tersebut.' },
          {
            ul: [
              '**Disimpan untuk Anda** — Hyperliquid menyediakan candle menit hanya untuk beberapa hari, serta 2.000 order dan 10.000 fill terakhir sebuah akun. Dengan catatan di semua perangkat Anda, RXN menyimpan di sisinya fill, funding, stop, take profit, candle menit, dan detik setiap transaksi.',
              '**Dibaca tepat waktu** — beberapa kali sehari RXN membaca transaksi yang belum disimpan perangkat mana pun, sehingga transaksi yang lebih lama tetap terbuka dengan grafiknya.',
              '**Sinkronisasi ruang kerja** — sinkronisasi cloud bertanda tangan yang sama membawa Rencana Hari (★), strategi kustom, tag strategi, dan peringatan screener lintas desktop, web, dan ponsel.',
            ],
          },
        ],
      },
      { h2: 'Mode akun dalam bahasa sederhana', id: 'modes' },
      { p: 'Mode akun Anda di Hyperliquid, ditampilkan di Portofolio, beserta artinya bagi margin Anda dalam satu kalimat.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Hyperliquid punya tiga mode akun. RXN membaca mode Anda dari Hyperliquid dan menampilkannya di [rxn.gg/portfolio](/portfolio) dan di bawah tiket order; satu ketukan menunjukkan beda ketiganya.', when: '!ticket2' },
          { p: 'Hyperliquid punya tiga mode akun. RXN membaca mode Anda dari Hyperliquid dan menampilkannya di [rxn.gg/portfolio](/portfolio); satu ketukan menunjukkan beda ketiganya.', when: 'ticket2' },
          {
            ul: [
              '**Standar** — setiap venue futures perpetual punya saldo sendiri, terpisah dari spot. Posisi cross di satu venue berbagi saldonya dan dilikuidasi bersama; posisi isolated bertumpu pada marginnya sendiri. Tanpa batas harian untuk aksi.',
              '**Akun unified** — satu saldo per token, di spot: USDC-nya jadi margin untuk futures perpetual Hyperliquid dan setiap venue dalam USDC. Hingga {unifiedActions} aksi per hari.',
              '**Margin portofolio** — spot dan futures perpetual dimarginkan sebagai satu portofolio; token seperti HYPE dan BTC dihitung sebagai margin sebagian dari nilainya. Jika rasio margin melewati {pmLiquidation}, akun bisa dilikuidasi secara bertahap. Hingga {unifiedActions} aksi per hari.',
              '**Hanya fakta** — baris itu menyebut mode Anda dan beda mode lainnya, tanpa saran. Mode adalah pengaturan akun Anda di Hyperliquid; kunci RXN tidak pernah mengubahnya.',
            ],
          },
        ],
      },
      { h2: 'Risiko seluruh akun', id: 'risk' },
      { p: 'Satu layar untuk semua venue sekaligus: ruang sampai likuidasi pertama, eksposur per kelas, funding per hari, dan uji tekanan.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Di [rxn.gg/portfolio](/portfolio), RXN membaca posisi Anda di Hyperliquid dan di setiap venue HIP-3 lalu menghitungnya dengan mesinnya. Label di samping nilai akun di terminal mengatakan hal yang sama.' },
          {
            ul: [
              '**Satu angka** — seberapa jauh harga boleh bergerak sebelum likuidasi pertama: satu pasar saja, satu kelas, atau semua harga bersama.',
              '**Per kelas** — kripto, saham, indeks, komoditas, forex, dan lainnya, long dan short, dengan funding per hari dalam dolar.',
              '**Uji tekanan** — semua harga atau satu kelas, turun atau naik 5, 10, atau 20%: perubahannya, akun sesudahnya, dan apa yang terlikuidasi. Posisi cross berbagi saldo venue-nya — di akun unified, saldo token-nya — dan pergi bersama.',
              '**Margin portofolio** — Hyperliquid tidak memberi harga likuidasi di sana: kartu menyebut rasio margin {pmLiquidation} yang di atasnya akun dilikuidasi sebagian demi sebagian.',
              '**Yang tidak terbaca bukan «longgar»** — jika sebuah venue atau ketentuan pasar tidak termuat, chip menyebut «Belum lengkap», tidak pernah «Masih longgar».',
              '**Hanya fakta** — pada harga yang sudah bergerak, sebelum likuidasi apa pun; tanpa saran.',
            ],
          },
        ],
      },
      { h2: 'Aturan saya', id: 'my-rules' },
      { p: 'Satu layar untuk batas Anda sendiri: anggaran mingguan, risiko per trade, batas harian, “Hanya dengan rencana”, peringatan tren, jeda setelah Guard.' },
      { note: '“Aturan saya” belum diaktifkan di situs ini.', tone: 'off', when: '!plan' },
      { note: 'Versi awal: setiap order Anda (tiket, buku order, grafik, atau tombol) dan setiap grid menjalankan aturan; bot lain dan agen menyusul.', tone: 'info', when: 'plan' },
      {
        more: 'Apa yang dilakukan setiap aturan',
        when: 'plan',
        body: [
          {
            ul: [
              '**Di mana** — di [Portofolio](/portfolio), di tiket order, dan di ponsel pada **Saya**. Disimpan di browser ini untuk wallet ini.',
              '**Anggaran mingguan** — rugi maksimal minggu ini: trade yang ditutup, biaya, dan funding, sejak Senin 00:00 di perangkat Anda.',
              '**Risiko per trade** — rugi maksimal satu trade di stop-nya, termasuk biaya dan slippage. Jika kosong: {planRiskShare} dari anggaran mingguan.',
              '**Batas harian** — [batas yang sama](/docs/trading#day-limit) dengan di tiket order, tidak pernah yang kedua.',
              '**Hanya dengan rencana** — nonaktif secara bawaan. Aktif: trade hanya dibuka dengan rencana — kenapa masuk, di mana salah, berapa risikonya.',
              '**Peringatkan jika melawan tren** — aktif secara bawaan: satu baris kuning, tidak pernah memblokir. Tren adalah apa yang sudah dilakukan harga, bukan ramalan.',
              '**Jeda setelah Guard** — setelah Guard menutup posisi, tidak ada entri baru di pasar itu selama {planPauses} jam.',
              '**Yang lebih ketat seketika, yang lebih longgar mulai Senin**; batas harian mulai tengah malam. Menutup, stop, Guard, dan tombol Panic selalu berjalan.',
            ],
          },
        ],
      },
      { h2: 'Pengaman', id: 'safety' },
      { p: 'Agar satu transaksi tidak menghabiskan sepuluh yang bagus: batas yang dijaga jalur order itu sendiri.' },
      { note: 'Pengaman belum diaktifkan di situs ini.', tone: 'off', when: '!safety' },
      {
        more: 'Cara kerjanya',
        when: 'safety',
        body: [
          {
            ul: [
              '**Di mana** — di [Aturan saya](/docs/portfolio#my-rules), dalam grup tersendiri. Disimpan di peramban ini untuk dompet ini.',
              '**Dari jurnal** — **Jadikan aturan** mengambil rugi beruntun terpanjang di periode itu dan membuka Aturan saya dengan jeda lebih pendek terpilih; Anda yang memutuskan menyimpan.',
              '**Risiko per transaksi** — order yang kasus terburuknya melebihi batas: rugi di stop-nya, di pemicu Guard, atau tanpa keduanya, marginnya (isolasi) atau seluruh akun (silang).',
              '**Transaksi per hari** — transaksi baru yang dibuka dari nol sejak tengah malam di perangkat Anda, di semua pasar dan di aplikasi mana pun.',
              '**Rugi beruntun** — setelah 2, 3, atau 5 transaksi rugi beruntun, jeda 1, 4, atau 24 jam tanpa transaksi baru; setiap rugi berikutnya memulainya lagi. Transaksi yang impas sebelum biaya, atau yang masuk dan keluar di harga pasar dan hanya kehilangan spread, bukan kerugian.',
              '**Selalu diingatkan** — order yang lebih besar dari transaksi hari ini yang baru rugi (pembalikan posisi hanya dihitung dari bagian yang dibuka melebihi posisi Anda), dan menambah posisi yang sedang rugi. Posisi yang turun kurang dari biaya masuk dan keluarnya belum dianggap rugi.',
              '**Mode ketat** — mati secara default. Mati: setiap temuan menjadi satu baris di samping tombol dan order tetap jalan. Hidup: order baru yang menambah risiko dan melanggar salah satunya tidak jalan. Menutup, mengurangi, stop, Guard, dan Panik selalu jalan.',
              '**Tanpa menunggu** — dihitung di perangkat Anda dari apa yang sudah dibaca halaman: tanpa permintaan dan tanpa jeda sebelum order.',
              '**Yang bukan** — batas tidak membatasi kerugian itu sendiri: slipage dan likuidasi bisa mengambil lebih dari stop. Batas hanya menahan order yang dikirim lewat RXN; aplikasi lain dengan dompet yang sama tidak dihentikan, meski transaksinya ikut dihitung.',
            ],
          },
        ],
      },
      { h2: 'Tren dan rencana', id: 'plan' },
      { p: 'Tiga lampu tren di dekat Long dan Short, dan rencana tiga baris: kenapa masuk, di mana salah, di mana ambil.' },
      { note: 'Tren dan rencana di tiket order belum diaktifkan di situs ini.', tone: 'off', when: '!plan' },
      {
        more: 'Cara kerjanya',
        when: 'plan',
        body: [
          {
            ul: [
              '**Tren** — naik, turun, atau datar pada candle Hyperliquid 1 jam, 4 jam, dan 1 hari: aturan yang dipakai agen tren RXN. Apa yang dilakukan harga, bukan ramalan.',
              '**Rencana** — satu ketukan di tiket order: kenapa masuk (tren, level harga, berita, lainnya), di mana salah (stop Anda atau Guard), di mana ambil. RXN menghitung ukuran dari risiko Anda di stop, termasuk kedua biaya dan slippage {planSlippage} tiap arah; **Pakai** memasukkan ukuran, stop, dan take ke tiket.',
              '**Hanya rencana saat ini** — dihitung dari harga tengah buku saat Anda menekan. Tanpa diubah {planKeep} menit, kartu mulai lagi.',
              '**Hanya dengan rencana** — mati secara bawaan. Dinyalakan di [Aturan saya](/docs/portfolio#my-rules): trade hanya terbuka dengan rencana untuk pasar dan sisinya, tidak lebih besar dari rencana.',
              '**Aturan Anda menahan tombol** — juga anggaran mingguan yang habis dan jeda setelah Guard, dengan kapan dibuka lagi; memulai grid diperiksa sebagai posisi terbesar yang bisa ia bangun. Menutup, stop, Guard, dan Panik selalu jalan.',
              '**Baris kuning, bukan larangan** — melawan tren di ketiganya; Guard menutup pasar dan sisi ini {planReentry} kali dalam {planReentryHours} jam; dana ditambah setelah batas rugi harian; posisi semalam ({planNight}, sejak {planNightLead} jam sebelumnya): di mana exit Anda, funding, malam terburuk dari {planNights} terakhir.',
              '**Milik Anda, bukan saran** — RXN mengatakan apa yang dilakukan harga dan apa risiko rencana. Tidak ada janji untung.',
            ],
          },
        ],
      },
      { h2: 'Ruang kerja tim', id: 'teams' },
      { p: 'Untuk fund, desk, atau DAO: beberapa akun, peran, batas bersama, dan satu jurnal.' },
      {
        more: 'Cara kerjanya nanti',
        body: [
          {
            ul: [
              '**Sub-akun** — milik Hyperliquid sendiri, terbuka setelah sebuah akun cukup banyak trading; satu kunci bisa menandatangani untuk semuanya.',
              '**Peran** — siapa yang boleh trading dan siapa yang hanya boleh melihat; setiap anggota menandatangani dengan wallet-nya sendiri.',
              '**Batas bersama** — batas harian dan mandat di seluruh akun tim.',
              '**Satu jurnal** — setiap trade dari setiap anggota, di satu tempat.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Prediksi',
    description: 'Pasar prediksi di RXN: HIP-4 milik Hyperliquid dan, lewat AGG, Polymarket dan lainnya — pembayaran per lembar, biaya, lindung nilai, dan radar peluang.',
    lead: 'Beli Ya atau Tidak pada sebuah hasil — pemilu, laga, harga di suatu tanggal — dari saldo yang sama dengan perp.',
    blocks: [
      {
        steps: [
          { title: 'Pilih hasil', text: 'Kripto, olahraga, makro, dan pasar, masing-masing dengan peluangnya.' },
          { title: 'Beli Ya atau Tidak', text: 'Harga satu lembar, dari 0 hingga {sharePays}, terbaca sebagai peluang menurut pasar.' },
          { title: 'Tunggu, atau jual lebih awal', text: 'Lembar yang menang membayar {sharePays}; yang kalah tidak membayar apa pun.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} per lembar ≈ peluang {exChance}', 'Sisi Anda menang: {sharePays} per lembar', 'Sisi Anda kalah: tidak dapat apa pun'], caption: 'Tanpa leverage dan tanpa likuidasi: yang bisa hilang hanya yang Anda bayar.' },
      { note: 'Tab Prediksi tidak bisa dipakai untuk trading di situs ini.', tone: 'off', when: '!predictions' },
      { h2: 'Cara kerja pasar prediksi', id: 'how' },
      { p: 'Lembar **Ya** dan **Tidak** tiap hasil diperdagangkan di buku order. Harganya peluang menurut pasar, bukan perkiraan.' },
      {
        more: 'Peluang, pasar tipis, dan menjual lebih awal',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'Tab Prediksi: peristiwa per topik, yang teratas dengan peluangnya dari waktu ke waktu dan harga Ya dan Tidak.',
            alt: 'Tab Prediksi di terminal RXN: Peristiwa di samping Fast, Radar, dan Bots, kolom pencarian, tab peristiwa yang sedang ramai, segera berakhir, baru, dan tersimpan, filter topik, dan peristiwa teratas — BTC di atas suatu harga pada waktu tertentu — dengan peluangnya, harga Ya dan Tidak, dan grafiknya.',
          },
          { p: 'Setiap pertanyaan memiliki beberapa hasil; setiap hasil memiliki sisi **Ya** dan **Tidak** yang diperdagangkan antarpengguna di buku order. Harga satu lembar, dari 0 hingga {sharePays}, terbaca sebagai peluang menurut pasar: {exShare} berarti sekitar {exChance}. Jika sisi Anda menang, setiap lembar membayar {sharePays}; jika kalah, tidak ada. Anda bisa menjual sebelum berakhir di harga saat itu. Tidak ada leverage dan tidak ada likuidasi.' },
          { p: 'Peluang yang ditampilkan RXN adalah harga tengah buku order jika spread maksimal 10 poin (10¢); jika lebih, tertulis “Pasar tipis”, dan jika tidak ada buku order, RXN menampilkan trade terakhir sebagai trade. Ini pembacaan harga pasar, bukan prediksi dan bukan nasihat. Tombol selalu menampilkan harga yang ditawarkan untuk sebuah sisi. Jika buku order tipis, tombol menampilkan “Tipis” di tempat pengali pembayaran; hanya sisi yang saat itu ditawarkan di 97¢ atau lebih, atau tidak ditawarkan siapa pun, yang tanpa harga. Buku order event menampilkan semua order.' },
        ],
      },
      { h2: 'Pasar hasil Hyperliquid', id: 'hip4' },
      { p: 'Diperdagangkan di Hyperliquid sendiri, di akun Anda, dengan wallet dan kunci yang sama seperti perpetual.' },
      {
        more: 'Saldo, biaya, dan penyelesaian',
        body: [
          { p: 'Kategorinya mengikuti Hyperliquid: kripto, olahraga, makro, pasar. Lembar dibeli dari USDC spot Anda dan tersimpan di antara saldo Anda; jika saldo spot kurang, tiket order menawarkan untuk memindahkan USDC ke sana dengan satu tanda tangan.' },
          {
            ul: [
              'Biaya RXN: {hip4BuyFee} untuk pembelian; {hip4SaleFee} untuk penjualan yang mungkin mengambil likuiditas, 0 untuk Post-Only.',
              'Hyperliquid: tanpa biaya untuk pembelian; penjualan, dan penyelesaian yang menang, membayar biaya spot Hyperliquid seperti penjualan yang mengambil likuiditas.',
              'Sebelum Anda menandatangani, tiket menampilkan biaya RXN dalam dolar, total yang diambil pembelian, dan yang dibayar jika menang, sudah setelah semua biaya; tiket terbuka dengan jumlah terkecil yang diterima pasar.',
              'Penyelesaian berlangsung otomatis, di akun Anda, saat Hyperliquid menyelesaikan hasilnya.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket dan lainnya', id: 'agg' },
      { p: 'Lewat **AGG**, RXN menampilkan event dari Polymarket dan venue lain; event dari {aggViewOnly} hanya untuk dilihat.', when: 'agg' },
      { note: 'Tidak dicantumkan di sini: Prediksi hanya pasar Hyperliquid. Yang dibeli lewat AGG tetap di Milikku.', tone: 'off', when: '!agg' },
      {
        more: 'Empat langkah dengan AGG, dan batasnya',
        body: [
          { p: 'Lewat **AGG** (agg.market), RXN menampilkan event dari Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX, dan venue lain dalam kartu yang sama. Setiap kartu menyebutkan tempat penyelesaiannya — “Diselesaikan di Polymarket · lewat AGG” — dan aturan venue itu sendiri ada di balik “i”.' },
          { p: 'Order di {aggViewOnly} hanya terisi dengan kunci Anda sendiri di venue itu, yang tidak dipegang RXN: event-eventnya bertanda **Hanya lihat** dan tidak punya tombol beli.' },
          { p: 'Untuk saat ini, pembelian dari wallet Anda sendiri berjalan lewat {aggBuyVenues}; venue lain menyusul setelah seluruh jalurnya diuji di sini.', when: 'aggSelf' },
          {
            ol: [
              '**Masuk dengan wallet** — tanda tangan berupa teks (SIWE), tanpa transaksi.',
              '**Isi akun AGG Anda** — AGG memberi wallet Anda alamat deposit sendiri untuk USDC di jaringan yang disebutkannya (Arbitrum dan Base lebih dulu).',
              '**Beli** — masukkan jumlahnya; RXN mendapat kuotasi live: jumlah lembar, harga, potensi kemenangan, dan setiap biaya. Periksa, lalu konfirmasi.',
              '**Tarik** — hanya ke wallet yang Anda pakai untuk masuk. [Tarik dari AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Masuk dengan dompetmu** — tanda tangan teks (SIWE), tanpa transaksi.',
              '**Beli** — ketik jumlahnya; RXN mendapat harga langsung berdasarkan akun Hyperliquid dan dompetmu: saham, harga, yang kamu menangkan, dan setiap biaya. Periksa, lalu konfirmasi.',
              '**Tandatangani tiap langkah** — dompetmu menandatangani order dan apa pun yang diminta pasar, tiap langkah diberi nama; persetujuan adalah transaksi yang kamu kirim.',
              '**Sahammu** — di akunmu sendiri di pasar itu.',
            ],
            when: 'aggSelf',
          },
          { p: 'Pembelian pertama yang terisi di Hyperliquid meminta satu tanda tangan lagi: kunci yang memungkinkan AGG menempatkan order di seluruh akun Hyperliquid Anda, termasuk perpetual, selama {aggKeyDays} hari. Kunci ini tidak pernah bisa menarik dana, tetap tersegel di browser Anda, dan bisa Anda nonaktifkan.', when: 'aggHlKey' },
          { p: 'Satu order AGG boleh membelanjakan maksimal {aggMax}, termasuk biaya, dengan slippage hingga 2%.' },
        ],
      },
      { h2: 'Cairkan', id: 'cash-out' },
      { p: '**Milikku** mencantumkan yang Anda pegang; **Cairkan** menjual sebagian atau seluruhnya.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!cashOut' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Milikku** — hasil Hyperliquid yang Anda pegang, dan hasil AGG jika Anda sudah masuk di Prediksi: sisi, lembar, harga rata-rata dan harga sekarang, nilai dan hasil dalam dolar dan persen — kerugian sejelas keuntungan. Jumlah Hyperliquid dihitung setelah biaya penjualan, jumlah AGG pada harganya sebelum biaya; keduanya tidak pernah dijumlahkan. Yang sudah berakhir tercantum di bawahnya.',
              '**Bagiannya** — 25, 50, atau 75%, atau Semua. Hanya bagian yang bisa diambil penjualan saat ini yang ditawarkan. Sebelum Anda menekan: jumlah yang Anda terima, lembar, setiap biaya, dan sisa yang tetap dipegang; selebihnya di bawah **Rincian**.',
              '**Tahan sampai hasil** — posisi yang saat ini tidak bisa diambil penjualan mana pun menyebutkannya, beserta alasannya: nilainya di bawah penjualan minimum, tidak ada yang membeli, atau lembarnya ada di order terbuka. Posisi itu tetap diselesaikan bersama pasarnya.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Siapa yang menandatangani** — kunci RXN Anda, seperti untuk order apa pun, jadi trading harus aktif. Penjualan ini adalah order limit yang mengambil apa yang ada di buku order pada harganya atau lebih baik, dan tidak lebih. Saat Anda menekan, angkanya dihitung ulang dari buku order saat itu: jika ada yang bergerak, tidak ada yang dikirim.',
              '**Ke mana uangnya** — ke saldo spot Anda di Hyperliquid.',
              '**Biaya** — biaya spot Hyperliquid seperti penjualan yang mengambil likuiditas, dan biaya RXN {hip4SaleFee}. Bagian yang nilainya di bawah penjualan minimum Hyperliquid, {cashOutLeast}, tidak ditawarkan.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**Harganya** — kuotasi AGG sendiri untuk bagian itu: biaya venue dan gas; RXN tidak mengambil apa pun dari penjualan. Bagian yang nilainya di bawah {aggLeast} tidak ditawarkan.',
              '**Dari saldo AGG Anda** — RXN menempatkan penjualan lewat AGG dengan sesi AGG Anda: tidak ada yang perlu ditandatangani. Uangnya masuk ke saldo AGG Anda.',
              '**Dari wallet Polymarket Anda sendiri** — wallet Anda menandatangani setiap langkah, dan RXN mengikat setiap langkah pada penjualan ini: tokennya, jumlah lembarnya, dan hasil terendah yang boleh didapat per lembar. Uangnya tetap di wallet itu; [Tarik](/docs/predictions#agg-withdraw) mengirimkannya kepada Anda.',
              '**Di mana** — hanya di tempat trading AGG terbuka, untuk wallet yang masuk di Prediksi. Selama AGG trading simulasi, angka dan yang terjual bertanda **Simulasi**.',
            ],
          },
        ],
      },
      { h2: 'Tarik dari AGG', id: 'agg-withdraw' },
      { p: 'Hanya ke wallet yang Anda pakai untuk masuk.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Cara kerjanya',
        body: [
          { h3: 'Dari wallet Polymarket Anda sendiri' },
          { note: 'Tidak diaktifkan di situs ini.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Di mana** — jika pembelian dibayar dari wallet Anda sendiri, **Milikku** di tab Prediksi menampilkan **Dompet Polymarket** Anda begitu isinya minimal {aggWithdrawLeast}: pembelian diambil darinya, dan uang hasil penjualan masuk ke sana. **Tarik** ada di kartunya.',
              '**Sebelum Anda menandatangani** — jumlahnya (Semua berarti seluruhnya) dan angka AGG untuk jumlah itu: yang tiba dan biayanya. RXN tidak mengambil apa pun dari penarikan.',
              '**Siapa yang menandatangani** — wallet Anda, di Polygon, di setiap langkah yang diminta AGG. RXN memeriksa setiap langkah lebih dulu: hanya boleh membayar dari wallet itu, hanya ke alamat Anda sendiri, dan tidak lebih dari yang Anda minta. Selain itu tidak ditandatangani, dan penarikan berhenti.',
              '**Ke mana perginya** — ke alamat Anda sendiri di Polygon. Di akhir disebutkan apa yang tiba dan dalam token apa: USDC, atau USDC.e atau pUSD jika itu yang datang. Untuk USDC, **Pindahkan ke Hyperliquid** membuka jembatan; memindahkannya dari Polygon butuh sedikit POL untuk gas.',
              '**Hanya uang sungguhan** — selama AGG trading simulasi, tidak ada yang sungguhan untuk ditarik.',
            ],
          },
          { h3: 'Dari saldo AGG Anda' },
          { note: 'Tidak diaktifkan di situs ini.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Di mana** — kartu saldo AGG di atas pembelian event AGG, dengan **Tambah** dan **Tarik**.',
              '**Sebelum Anda mengonfirmasi** — jumlah, jaringan (dari yang disebutkan AGG), yang tiba, biaya, dan kira-kira berapa lama. Jika yang tiba turun sebelum dikirim, Anda melihat angka barunya dan mengonfirmasi lagi. RXN tidak mengambil apa pun dari penarikan.',
              '**Siapa yang menandatangani** — tidak ada: sesi AGG Anda, yang disegel RXN, memintanya ke AGG, tanpa kunci dan tanpa tanda tangan. Uangnya selalu ke wallet yang Anda pakai untuk masuk; ke jaringan selain jaringan tempat smart wallet masuk, Anda lebih dulu mengonfirmasi bahwa Anda juga menguasai alamat itu di sana.',
              '**Tetap terbuka** — bahkan saat trading dinonaktifkan. Selama AGG trading simulasi, Tambah maupun Tarik tidak ditawarkan.',
              '**Diikuti sampai selesai** — kartu mengikuti penarikan sampai AGG menyelesaikannya; selama statusnya belum diketahui, penarikan baru tidak dimulai.',
            ],
          },
        ],
      },
      { h2: 'Negara', id: 'countries' },
      { p: 'Beberapa tempat tertutup untuk prediksi; hanya Anda yang bertanggung jawab memastikan prediksi diizinkan di tempat Anda.' },
      {
        more: 'Per platform',
        body: [
          { p: 'RXN, AGG, dan tiap platform menutup tempat masing-masing, dan ketentuan terbaru platform yang berlaku — [Yurisdiksi Terbatas](/restricted#predictions).' },
          {
            table: {
              head: ['Platform', 'Tidak tersedia di'],
              rows: [
                ['Semua prediksi di RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG dan setiap platform lewat AGG', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Lindung nilai dengan event', id: 'hedge' },
      { p: 'Lindungi posisi perpetual dengan event harga pada aset yang sama, dalam satu tiket order dengan satu pratinjau.' },
      {
        more: 'Cara kerjanya nanti',
        body: [
          { p: 'Jika sebuah pasar punya event harga dengan buku order — misalnya “BTC di atas suatu level pada suatu tanggal” — posisi dan tiket order akan menawarkan **Lindung nilai dengan event**. Tiket order menampilkan berdampingan berapa kerugian posisi jika harga berakhir melewati level itu, dan berapa yang dibayar lembar event saat itu, dengan setiap biaya. Anda memeriksa keduanya dan menandatangani sekali.' },
          { note: 'Lindung nilai adalah asuransi yang ada harganya: jika event tidak terjadi, yang Anda bayar untuk lembar itu hilang.', tone: 'warn' },
        ],
      },
      { h2: 'Halaman event', id: 'event' },
      { p: 'Di samping peluang sebuah event: kabar terbarunya, peringatan saat peluang bergerak, dan perpetual yang berlawanan dengan taruhan Anda.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Yang baru** — satu baris di atas grafik: fakta terbaru dari kabar pasar RXN untuk aset yang diikuti event (rilis data, listing, funding tak biasa, pergerakan besar, artikel), atau tanggal di kalender untuk keputusan The Fed, inflasi, atau laporan tenaga kerja AS yang menjadi topik event. Tidak ada yang baru — tidak ada baris.',
              '**Beri tahu saya** — lonceng di samping bintang: «bergerak N poin» (1 sampai 50, setiap kali, dihitung dari peringatan terakhir, paling banyak sekali per 5 menit) atau «mencapai X%» (sekali).',
              'Hanya titik tengah buku order selebar paling banyak 10 poin yang dihitung; buku order tipis tidak memberi tahu apa pun. Dikirim lewat notifikasi Anda selama RXN terbuka; peringatan Anda tampil di bawah angka event dan di radar odds, masing-masing dihapus dengan satu ketukan.',
              '**Lindung nilai dengan perpetual** — hanya untuk taruhan nyata: saham Anda di peristiwa harga yang mengikuti perpetual di Hyperliquid, atau jumlah yang Anda ketik saat pembelian terbuka di sini; tidak pernah di Demo, dan di AGG hanya saat memakai uang nyata.',
              '**Kombo** — beberapa event dengan satu pembayaran tidak ditawarkan: AGG mengutip satu hasil setiap kali.',
            ],
          },
          { p: '**Sematkan acara ini** — satu baris untuk situs atau blog mana pun: peluangnya, grafik kecil, dan tombol untuk trading di RXN, dengan kode partner Anda. [Widget](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'Terburuk, harga melewati likuidasi perpetual lalu kembali sebelum penutupan: Anda kehilangan taruhan dan margin perpetual. Perpetual juga punya biaya dan funding.', tone: 'warn' },
          { h3: 'Lindung nilai dengan perpetual' },
          {
            ul: [
              'Perpetual berasal dari model radar peluang tentang gerak taruhan sekarang, dikecilkan sampai margin terisolasinya tidak lebih dari yang masih bisa dimenangkan taruhan — jadi ruginya tak pernah lebih dari itu.',
              'Sebelum apa pun dibuka, kartu menunjukkan kerugian terbesar perpetual, bagian gerak taruhan yang ditutupnya, dan gerak saat ia dilikuidasi. Tidak ditawarkan di jam terakhir, juga selama Anda sudah memegang perpetual itu: order di sana akan bergabung ke posisi tersebut dalam mode marginnya sendiri. Tiket dibuka dengan margin terisolasi.',
              '“Buka di tiket” mengisi tiket terminal; Anda memeriksanya dengan biaya, funding, dan harga likuidasi.',
            ],
          },
        ],
      },
      { h2: 'Menang dan kalah terbesar', id: 'day' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!predictDay' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Apa** — satu pita di atas etalase: kemenangan terbesar dalam 24 jam terakhir di pasar prediksi dan, di sampingnya, kekalahan terbesar di pasar yang sama.',
              '**Dari mana** — data publik Polymarket. Polymarket memeringkat kemenangan tunggal terbesar dari pasar yang diselesaikan dalam 24 jam terakhir; kekalahan tidak diperingkat, jadi kekalahan dicari di antara pemegang pasar tempat kemenangan itu diselesaikan.',
              '**Seluruh dompet** — setiap kartu adalah hasil utuh satu dompet di pasarnya: semua sisi yang dipegangnya, terbuka dan tertutup, dengan modal yang masuk, yang kembali, dan dompet yang disingkat. Lindung nilai yang kalah di satu sisi dan untung lebih besar di sisi lain bukan kekalahan.',
              '**Hyperliquid** — pasar peristiwanya tidak menerbitkan pemegang pasar yang sudah diselesaikan, jadi pita ini belum memuatnya.',
              '**Tidak ada yang ditampilkan** — tidak ada pita. Dibaca paling sering lima menit sekali, dengan beberapa permintaan ke pasar setiap kali.',
              '**Bagikan** — memposting kemenangan di X dengan tautan ke tab prediksi.',
            ],
          },
          { note: 'Hasil orang lain bukan ramalan: hasil itu tidak mengatakan apa pun tentang pasar berikutnya.', tone: 'warn' },
        ],
      },
      { h2: 'Analisis', id: 'brief' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Yang Anda pertaruhkan** — arti Ya dan Tidak, siapa yang menyelesaikan dan dengan sumber apa, kapan hasilnya keluar dan apa yang dihitung: waktu normal atau dengan perpanjangan, rata-rata harga selama beberapa detik.',
              '**Harga sekarang** — peluangnya, perubahannya dalam satu jam, satu hari, dan sepekan, tertinggi dan terendah sepekan. Untuk harga koin: seberapa jauh dari level dan di berapa bagian rentang sebelumnya yang sama panjang ia bergerak sejauh itu — hitungan candle-nya sendiri, bukan prakiraan.',
              '**Biayanya** — untuk jumlah yang Anda ketik, atau jumlah umum: lembar, pembayaran jika menang, biaya Hyperliquid dan RXN saat beli dan saat jual, seberapa jauh order Anda sendiri menggeser harga, dan harga saat penjualan sebelum hasil mengembalikan yang Anda bayar.',
              '**Yang bisa salah** — hanya yang terlihat dari data: sedikit order untuk menjual, sedikit waktu tersisa, harga di ujung, sumber di luar Hyperliquid, dan seluruh taruhan hilang saat kalah. Tanpa data, tanpa kartu.',
              '**Harga koin** — satu baris ke perpetual koin yang sama: di sini kerugian berhenti di taruhan dan tidak ada likuidasi; perpetual punya leverage, likuidasi, dan funding.',
            ],
          },
        ],
      },
      { h2: 'Penyaring prediksi', id: 'screener' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Pilihan** — satu ketukan, satu pilihan, masing-masing dengan urutannya sendiri.',
              '**Bergerak sekarang** — peluang bergerak setidaknya 1 poin dalam satu jam atau 3 poin dalam sehari, dalam poin, bukan persen harga.',
              '**Lonjakan volume** — hari ini setidaknya dua kali biasanya: median hari yang sama selama seminggu sebelumnya.',
              '**Segera berakhir** — hasil keluar dalam kurang dari sehari, dengan penghitung waktu.',
              '**Muat order besar** — setidaknya $1.000 masuk dalam 1% dengan spread paling lebar 1¢.',
              '**Peristiwa vs perpetual** — hanya peristiwa harga: setidaknya 1 poin antara peluang dan model perpetual.',
              '**Hampir pasti** — satu sisi di 90% atau lebih; **50 / 50** — paling jauh 5 poin dari separuh.',
              '**Tabel** — peristiwa dan sisinya, peluang, geraknya dalam 1j dan 24j, volume hari ini, spread dalam sen, berapa yang masuk dalam satu pembelian sebelum harga rata-ratanya 1% di atas harga terbaik, sisa waktu, dan kelas.',
              '**Urutkan dan saring** — menurut kolom mana pun, kelas, kata, dan batas volume; urutan ditahan selama penunjuk ada di atas tabel. Di ponsel, kartu.',
              '**Pasar tipis** — beli dan jual terpaut lebih dari 10 poin: tanpa angka peluang, disembunyikan kecuali Anda menyalakannya.',
              '**Satu baris** membuka peristiwanya dengan tiket di sisi yang ditampilkannya.',
              '**Asal angka** — satu bacaan Hyperliquid untuk semua orang setiap beberapa detik; buku order dan candle per jam pasar paling ramai di server RXN, buku order baris yang terlihat langsung di peramban Anda.',
            ],
          },
          { note: 'Ini data, bukan saran: sebuah pilihan hanya mengurutkan angka pasar itu sendiri dan tidak mengatakan apa pun tentang akhir sebuah peristiwa.', tone: 'warn' },
        ],
      },
      { h2: 'Radar peluang', id: 'radar' },
      { p: 'Satu peristiwa di dua platform dengan peluang berbeda: RXN menunjukkan selisihnya, uang di balik tiap sisi, dan sisanya setelah biaya.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!radar' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Satu peristiwa, atau tidak dibandingkan** — dua pasar dianggap satu peristiwa hanya jika pertanyaan, hasil, waktu, sumber, dan aturannya diketahui dan sama. Yang mirip didaftar terpisah, dengan alasannya: “Berbeda: sumber, aturan”. Di olahraga dan esports, jika AGG menuliskan sumber dua platform dengan kata berbeda tetapi keduanya hanya menyebut situs yang sama untuk hasilnya tanpa syarat lain (gol.gg, espn.com), itu satu sumber. Tidak pernah untuk kripto atau pasar, karena bursa yang sama masih bisa dibaca dengan dua cara.',
              '**Di mana mencari** — platform HIP-4 di Hyperliquid yang mencantumkan pertanyaan yang sama, dan pasar yang dipasangkan AGG di antara Polymarket, Kalshi, dan lainnya, beserta penjelasan AGG tentang cara penyelesaiannya.',
              '**Selisih** — peluang tiap platform (titik tengah buku order, spread paling lebar 10 poin) pada satu skala, dan selisihnya dalam poin. Pasar tipis, atau harga yang disebut platform lebih dari dua setengah menit lalu, tidak dihitung selisihnya; harga AGG menampilkan waktunya.',
              '**Uang dan biaya** — uang dalam 2¢ dari harga terbaik tiap sisi, dan sisanya setelah biaya kedua sisi, hanya jika kedua platform menyebut biayanya. Platform lewat AGG menyebut biayanya di kuotasi: tiketnya menampilkannya.',
              '**Peristiwa vs perpetual** — untuk peristiwa harga Hyperliquid, peluang peristiwa dibandingkan dengan peluang yang tersirat dari harga perpetual-nya dan volatilitas dua hari. Ini model, bukan prediksi.',
              '**Peringatan** — “Beri tahu saya” saat selisih antara dua platform melewati N poin, untuk peristiwa harga aset (kripto dan pasar) yang berakhir paling cepat 15 menit lagi, selama RXN terbuka. Model perpetual hanya memberi peringatan jika Anda menyalakannya.',
            ],
          },
          { note: 'Ada risiko: tiap platform menyelesaikan menurut aturan dan harinya sendiri, harga bergerak sebelum order kedua terisi, dan uang tertahan di dua platform sampai keduanya selesai. Radar hanya membaca; ia tidak pernah bertransaksi.', tone: 'warn' },
        ],
      },
      { h2: 'Bot tangga', id: 'ladder-bot' },
      { p: 'Membeli kedua sisi sebuah pertanyaan harga secara bertahap dan menahannya sampai hasilnya keluar.' },
      { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Cara Simulasi menghitung',
        body: [
          {
            ul: [
              '**Di mana berjalan** — pada pertanyaan harga jangka pendek Hyperliquid (“BTC di atas suatu level pada suatu waktu”), di Simulasi: order di atas kertas pada buku order langsung, disimpan di browser Anda. Tanpa dompet, tidak ada yang ditandatangani, tidak ada yang dikirim.',
              '**Tangga** — satu order di tiap sen dari harga beli terbaik tiap sisi ke bawah, masing-masing senilai {minOrder}, order terkecil Hyperliquid, atau sedikit lebih karena lembar harus utuh, dalam satu anggaran untuk pasar itu dan untuk hari itu. Anak tangga yang sudah tereksekusi tidak dipasang lagi. Jika satu sisi diperdagangkan di 99¢ atau lebih, sisi lain tidak punya ruang dan tidak ada yang dipasang: tangga butuh kedua sisi. Tiap sisi memegang dolar yang kurang lebih sama: satu sisi paling banyak unggul satu order dari sisi lain.',
              '**Sebelum berakhir** — semenit sebelum pertanyaan berakhir, semua order dicabut. Yang terbeli ditahan sampai hasilnya keluar: lembar yang menang membayar {sharePays}, yang kalah tidak membayar apa pun.',
              '**Sesi terakhir** — layar awal menampilkan sesi terakhir yang selesai di browser ini: sisi yang menang, yang dibayar, dan hasil bersih; rugi ditampilkan sejelas untung.',
              '**Biaya yang ditampilkan** — yang akan dibayar sesi nyata: biaya RXN di tiap pembelian dan biaya Hyperliquid atas pembayaran yang menang.',
              '**Yang tidak bisa diketahui Simulasi** — order di atas kertas hanya tereksekusi saat pasar menawarkan harganya; selama RXN tidak berjalan, order tetap di buku order seperti order nyata, dan saat kembali Simulasi hanya menghitung order di harga saat itu atau di atasnya — harga yang turun lalu kembali tidak terlihat; hasil dibaca dari harga aset di akhir dan tidak disebut saat harga itu tepat di levelnya.',
            ],
          },
          { note: 'Ada risiko: jika hanya satu sisi yang tereksekusi lalu kalah, lembar itu tidak membayar apa pun. Paling banyak, satu sesi kehilangan anggarannya. Sesi di Simulasi adalah simulasi, bukan hasil nyata. Order sama dalam dolar, bukan dalam lembar: meski kedua sisi tereksekusi, salah satu hasil bisa rugi.', tone: 'warn' },
        ],
      },
      { h2: 'Tangga nyata', id: 'ladder-bot-live' },
      { p: 'Order nyata di Hyperliquid dalam anggaran Anda.' },
      {
        more: 'Rincian',
        body: [
          {
            ul: [
              '**Di mana berjalan** — di pasar hasil milik Hyperliquid sendiri yang masih tersisa lebih dari beberapa menit, dari papan Bots di Prediksi: Simulasi atau Nyata di atasnya. Keduanya diperlukan: build yang bisa trading dan sakelar milik situs itu sendiri.',
              '**Sebelum mulai** — Anda memilih pasar, anggaran, dan ukuran tiap order ({minOrder}, $25, atau $50). Papan menampilkan berapa order yang dipasang sekarang, paling banyak yang bisa dibelanjakan sesi — anggarannya, sudah termasuk biaya —, biaya RXN paling banyak, biaya Hyperliquid atas kemenangan, dan bahwa lembar bisa kehilangan seluruh nilainya.',
              '**Order** — masing-masing adalah order beli limit Post-Only, order yang sama dengan yang dikirim tiket order sebuah peristiwa, ditandatangani oleh kunci RXN di browser Anda. Order dipasang berjarak satu sen dari harga beli terbaik tiap sisi ke bawah, kedua sisi kurang lebih sama dalam dolar, masing-masing minimal {minOrder} dalam lembar utuh. Yang terbeli ditambah yang menunggu tidak pernah melewati anggaran. Anak tangga yang sudah tereksekusi tidak dipasang lagi.',
              '**Uangnya** — dari USDC spot Anda di Hyperliquid. Bot tidak memindahkan apa pun antarsaldo dan tidak mengirim apa pun ke mana pun; jika spot kurang dari anggaran, bot tidak mulai.',
              '**Berhenti** — mencabut semua order dalam satu tindakan. Semenit sebelum pasar berakhir, semua order dicabut dengan sendirinya. Lembar yang terbeli ditahan sampai hasilnya keluar: {sharePays} per lembar jika sisinya menang, tidak sepeser pun jika kalah.',
              '**Halaman** — order tetap ada di Hyperliquid meski halaman ditutup, dan saat itu tidak ada yang mencabutnya. Saat dibuka lagi, bot menanyakan tiap ordernya ke Hyperliquid dengan id-nya sendiri lalu melanjutkan; order yang jawabannya hilang akan ditanyakan, tidak pernah dikirim dua kali. Satu tab menjalankan satu sesi.',
              '**Yang menghentikannya sendiri** — menit terakhir pasar, sakelar dimatikan, order yang dicabut di luar bot (Panic, secara manual), penolakan yang tidak akan beres dengan menunggu, atau anggaran request Hyperliquid yang sudah mencapai cadangan untuk Guard dan Panic.',
              '**Biaya** — biaya RXN di tiap pembelian adalah biaya yang dikutip tiket order untuk order yang sama, tidak pernah angka buatan bot sendiri. Hyperliquid tidak memungut apa pun untuk pembelian dan memungut biayanya atas pembayaran yang menang.',
            ],
          },
          { note: 'Ada risiko: lembar yang terbeli bisa kehilangan seluruh nilainya. Jika hanya satu sisi yang tereksekusi lalu kalah, sesi kehilangan yang sudah dibayarnya; paling banyak sesi kehilangan anggarannya. Tidak ada di sini yang menjanjikan untung.', tone: 'warn' },
        ],
      },
      { h2: 'Biaya', id: 'fees' },
      { p: 'RXN mengambil {hip4BuyFee} untuk pembelian HIP-4, {hip4SaleFee} untuk penjualan HIP-4 (Post-Only: 0), dan {aggFee} untuk pembelian AGG. Menjual di AGG tanpa biaya RXN.' },
      {
        more: 'Semua biaya',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Pihak lain'],
              rows: [
                ['Pembelian HIP-4', '{hip4BuyFee}', 'Hyperliquid: tanpa biaya untuk pembelian'],
                ['Penjualan HIP-4 atau penyelesaian yang menang', '{hip4SaleFee} untuk penjualan; 0 untuk penyelesaian', 'Biaya spot Hyperliquid seperti penjualan yang mengambil likuiditas'],
                ['Pembelian AGG', '{aggFee} — untuk {aggMax}: {exAggFee}', 'Biaya venue itu sendiri, gas, dan bridge jika ada, ditampilkan di kuotasi'],
                ['Penjualan AGG', '0', 'Biaya venue itu sendiri'],
              ],
            },
          },
        ],
      },
      { h2: 'Risiko', id: 'risks' },
      { p: 'Satu lembar bisa kehilangan seluruh nilainya, dan buku order yang tipis bisa bergerak cepat karena berita.' },
      {
        more: 'Venue, aturan, dan tempat tinggal Anda',
        body: [{ p: 'Venue AGG menyelesaikan hasil menurut aturan dan di chain mereka sendiri; RXN tidak menjalankannya dan tidak bisa membatalkan hasilnya. Jika pasar prediksi dibatasi di tempat Anda, Anda bertanggung jawab mematuhi aturan setempat.' }],
      },
    ],
  },

  automation: {
    title: 'Otomatisasi & bot',
    description: 'Bot di RXN yang trading dalam anggaran rugi yang Anda tanda tangani: Monitor, DCA dan Tren, uji historis, autopilot, bot dari satu kalimat, dan pasar bot.',
    lead: 'Bot trading untuk Anda dalam batas yang Anda tanda tangani, mulai di Simulasi, tanpa memegang dana Anda.',
    blocks: [
      {
        steps: [
          { title: 'Pilih atau jelaskan bot', text: 'Template seperti DCA, atau satu kalimat dengan kata-kata Anda sendiri.' },
          { title: 'Uji, lalu simulasikan', text: 'Di data historis dulu, lalu di harga live dengan dana simulasi.' },
          { title: 'Tanda tangani batasnya', text: 'Kerugian maksimal, pasarnya, dan hari terakhirnya.' },
        ],
      },
      {
        flow: [
          { title: 'Mandat Anda', text: 'Ditandatangani di wallet Anda: anggaran rugi, pasar, leverage, akhir.' },
          { title: 'Bot', text: 'Mengusulkan setiap order; mesin RXN mengeceknya terhadap mandat.' },
          { title: 'Akun Anda', text: 'Order dikirim dengan kunci yang tidak pernah bisa menarik dana.' },
        ],
        caption: 'Bot yang menghabiskan anggarannya berhenti. Jalan keluar — penutupan, pembatalan, stop — tidak pernah diblokir.',
      },
      { h2: 'Mandat', id: 'mandate' },
      { p: 'Setiap bot dan agen di RXN trading di bawah mandat Anda: berapa yang boleh hilang, di mana, leverage berapa, sampai kapan.' },
      { note: 'Bot bisa kehilangan seluruh anggarannya, dan gap yang melompati stop bisa merugikan lebih dari itu.', tone: 'warn' },
      {
        more: 'Isi sebuah mandat',
        body: [
          { scheme: 'can', labels: ['Bot bisa', 'Trading dalam mandat yang Anda tanda tangani', 'Tak pernah bisa', 'Menarik dana atau mengirim order yang dilarang mandat Anda'], caption: 'Mandat Anda menetapkan anggaran rugi, market, leverage, dan akhir; penutupan, pembatalan, atau stop tidak pernah diblokir.' },
          {
            ul: [
              '**Anggaran rugi** — kerugian maksimal, dihitung dari fill, biaya, dan funding, ditambah risiko terbuka hingga stop-nya.',
              '**Pasar dan aksi** — hanya pasar yang Anda izinkan, hanya jenis order yang Anda izinkan.',
              '**Leverage dan hari** — batas leverage dan hari terakhir; setelahnya bot tidak membuka posisi baru.',
              '**Tidak pernah** — penarikan atau transfer: kunci yang dipakainya tidak bisa menandatanganinya, menurut aturan Hyperliquid sendiri.',
            ],
          },
          { p: 'Mesin RXN mengecek setiap order yang diusulkan bot terhadap mandat sebelum ditandatangani. Order di luar mandat ditolak, dan penolakannya dicatat di jurnal bot.' },
        ],
      },
      { h2: 'Halaman bot', id: 'bots-page' },
      { p: 'Semua bot Anda di satu halaman, rxn.gg/bots, dengan satu **Hentikan semua**.' },
      {
        more: 'Isinya',
        body: [
          { note: 'Halaman bot belum diaktifkan di situs ini: bot dimulai dari **Bot** di terminal.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Empat angka di atas** — hasil bot sejak masing-masing dimulai, yang sudah ditutup, untung atau rugi posisi terbukanya di harga mark, dan kasus terburuk dari semuanya: jumlah batas rugi tiap bot. Bukan perkiraan.',
              '**Bot saya** — satu kartu untuk tiap bot dengan statusnya, aturannya, dan **Hentikan**; satu bot per koin, karena Hyperliquid memegang satu posisi per koin. **Hentikan semua** mencabut order semua bot; posisinya tetap, masing-masing dengan stop-nya.',
              '**Bot grid** — **Mulai grid** membuka grid baru: bot ini membeli lebih rendah dan menjual lebih tinggi di dalam rentang yang Anda pilih. [Grid](/docs/tools#grid).',
              '**Grid siap pakai** — untuk koin populer, ayunan sebulan yang dipasang di sekitar harga sekarang, di sisi yang hasilnya lebih baik selama 30 hari terakhir dibanding penurunan terburuknya, sudah termasuk setiap biaya dan funding. Simulasi, bukan hasil.',
              '**Bot lainnya** — **DCA** dimulai di Simulasi; **Salin trader** membawa ke arena, tempat Anda mengikuti pemimpin dengan batas Anda sendiri; **Dari satu kalimat** membawa ke autopilot. Masing-masing hanya muncul jika situs ini memilikinya. [Copy trading](/docs/agents#copy), [Satu kalimat → bot](/docs/automation#sentence).',
              '**Di mana masing-masing berjalan** — di Simulasi, di tab ini, atau, jika situs ini mengaktifkannya, 24/7 di server RXN: setiap kartu menyebutnya. Bot live di sebuah tab berjalan selama RXN terbuka di sana. TWAP dan Kejar adalah order dari tiket order, bukan bot: **Hentikan semua** membiarkannya.',
              '**Dari Screener & Strategi** — strategi yang diuji di Backtest atau Pelatih Replay membuka draf bot Grid atau DCA yang sudah terisi koin, arah, dan batas rugi untuk Anda tinjau dan konfirmasi.',
            ],
          },
        ],
      },
      { h2: 'Monitor', id: 'monitor' },
      { p: 'Aturan yang memantau posisi Anda dan pasar lalu memberi tahu Anda — tanpa model AI, tanpa kredit, tanpa trading.' },
      {
        more: 'Apa yang dipantaunya, dan cara memberi tahu Anda',
        body: [
          {
            ul: [
              '**Aturan** — level harga, pergerakan cepat, funding yang melawan posisi Anda, jarak menuju likuidasi, Guard terpicu, event di kalender, bot yang berhenti merespons.',
              '**Di mana Anda diberi tahu** — di halaman dan aplikasi web; di Telegram begitu Anda menghubungkannya di [rxn.gg/portfolio](/portfolio) dengan tanda tangan wallet; lewat push ke ponsel bahkan saat RXN ditutup, di tempat push aktif.',
              '**Senyap di malam hari** — pukul 23.00–07.00 menurut zona waktu perangkat Anda, aktif sejak awal; Guard dan likuidasi tetap berbunyi.',
              '**Yang tidak pernah dilakukannya** — trading. Sebuah aturan bisa membuka tiket order terisi untuk Anda periksa dan tanda tangani.',
              '**Nanti** — ringkasan singkat tentang apa yang berubah, ditulis model AI dari fakta-fakta ini dan dibayar dengan kredit Asisten.',
              '**Screener & Aturan Saya** — peringatan harga atau strategi dari rxn.gg/screener serta pengingat batas rugi harian, batas jumlah transaksi, dan rentetan rugi diteruskan langsung ke Telegram tertaut.',
            ],
          },
        ],
      },
      { h2: 'Bot DCA dan Tren', id: 'dca-trend' },
      { p: 'DCA membeli jumlah tetap sesuai jadwal; Tren memperdagangkan breakout atau persilangan rata-rata.' },
      {
        more: 'Cara kerja masing-masing',
        body: [
          { note: 'Dengan uang sungguhan, keduanya menunggu autopilot, yang belum diaktifkan di situs ini: di sini keduanya berjalan di Simulasi.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — membeli jumlah tetap sesuai jadwal yang Anda pilih, dari setiap jam hingga setiap minggu, Post-Only tepat di bawah harga; hanya long, di 1×. Bot ini bisa membeli lebih banyak saat harga turun, dengan jumlah yang sama setiap kali, dan menutup semuanya di garis stop Anda.',
              '**Tren** — bot ini mencari breakout dari rentang candle terakhir atau persilangan rata-rata, lalu membuka posisi dengan stop-nya di bursa, berukuran agar stop itu kehilangan jumlah yang Anda tetapkan per trade; sinyal sebaliknya menutupnya. Di pasar yang bergerak datar bot ini rugi: serangkaian stop kecil. Guard dipasang pada setiap posisi yang bisa dilikuidasi.',
              '**Tempat berjalan** — di Simulasi untuk semua orang; dengan uang sungguhan, lewat [autopilot](/docs/automation#autopilot) di komputer Anda, dalam akses awal di tempat fitur itu diaktifkan.',
              '**Biaya** — order bot membayar biaya RXN biasa, yang ditampilkan di template-nya sebelum Anda memulai. [Biaya](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Uji historis', id: 'backtest' },
      { p: 'Sebelum trading, bot dijalankan di harga masa lalu: apa yang akan dilakukannya, bersih dari setiap biaya dan funding.' },
      {
        more: 'Apa yang ditunjukkan uji, dan apa yang tidak bisa',
        body: [
          {
            ul: [
              '**Yang ditunjukkan** — trade, hasil bersih setelah biaya dan funding, drawdown terdalam, dan minggu terburuk.',
              '**Yang tidak bisa** — menjanjikan masa depan: harga masa lalu bukan harga berikutnya, dan uji terisi tanpa slippage dari buku order sungguhan.',
              '**Tidak pernah untuk peringkat** — uji hanya untuk Anda; setiap peringkat publik di RXN berasal dari fill nyata.',
            ],
          },
        ],
      },
      { h2: 'Autopilot di komputer Anda', id: 'autopilot' },
      { p: 'Bot Anda berjalan dari tab browser ini atau aplikasi desktop RXN — DCA dan Tren: satu eksekutor, satu jurnal, satu **Hentikan semua**.' },
      {
        more: 'Cara kerjanya',
        body: [
          { note: 'Belum diaktifkan di situs ini.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Lima langkah untuk mulai** — pilih bot, atur parameter Anda sendiri, uji pada 30 hari terakhir, baca mandatnya dalam kata-kata, tanda tangani di dompet Anda. Setiap langkah terbuka setelah langkah sebelumnya; parameter baru perlu uji baru.',
              '**Satu eksekutor** — satu jendela menjalankan bot Anda; tab atau perangkat lain menampilkannya dan bisa menghentikannya. Mandat menyebut kunci RXN yang menandatangani, jadi salinan di tempat lain tidak bisa menjalankan bot yang sama.',
              '**Setiap order diperiksa sebelum ditandatangani** — tidak pernah penarikan atau transfer, hanya order trading, hanya pasar dalam daftar RXN, dan dalam batas mandat: batas kerugian, kerugian harian, leverage, laju, berapa yang boleh dipegang. Order yang ditolak tidak dikirim, dan penolakannya dicatat di jurnal bot beserta pemeriksaan yang menolaknya.',
              '**Stop di setiap pengisian** — setiap entri dikirim bersama stop-nya, dan setiap langkah memeriksa bahwa stop di Hyperliquid menutup apa yang dipegang bot: pengisian tanpa stop mendapat stop sendiri, atau ditutup.',
              '**Hentikan semua** — membatalkan setiap order bot dari daftar Hyperliquid sendiri dan mempertahankan stop pada posisi terbuka sampai Anda menutupnya; tombol kedua juga menutup posisi bot. Di perangkat yang tidak menjalankan bot, dompet Anda bisa mengganti kunci RXN, dan bot di komputer Anda berhenti.',
              '**Batasnya** — berjalan selama komputer menyala dan terhubung. Jika mati, order terbuka dan stop-nya tetap di Hyperliquid. Gap atau gangguan bisa merugikan lebih dari batas kerugian.',
            ],
          },
        ],
      },
      { h2: 'Satu kalimat → bot', id: 'sentence' },
      { p: 'Tulis apa yang harus dilakukan bot Anda dalam satu kalimat. RXN membuat bot, mengujinya pada {sentenceTestDays} hari terakhir, lalu memulainya di Simulasi.' },
      { note: 'Satu kalimat → bot belum diaktifkan di situs ini.', tone: 'off', when: '!sentence' },
      {
        more: 'Apa yang dilakukan model AI, apa yang diperiksa RXN, dan bagaimana bot dimulai',
        body: [
          {
            ul: [
              '**Di mana** — [rxn.gg/autopilot](/autopilot) terbuka dengan satu kolom: **Katakan apa yang harus dilakukan bot Anda**. Tulis dalam bahasa situs mana pun.',
              '**Contoh** — “Beli BTC $50 setiap hari sampai harganya turun 10%” membuat bot DCA. “Ikuti tren di SOL, risiko $5 per trade” membuat bot Tren. “Jalankan grid di ETH antara 3.000 dan 3.400” membuat Grid.',
              '**Model AI hanya memilah kata-kata Anda** — ia memilih satu dari tiga template dan menyalin angka Anda ke dalamnya. Ia tidak menghitung apa pun, tidak melihat akun, tidak punya alat, dan tidak mengirim apa pun. Angka yang tidak Anda tulis dengan digit dibuang.',
              '**Mesin RXN memeriksa setiap angka** — pasarnya adalah salah satu futures perpetual milik Hyperliquid sendiri yang di-trade bot, leverage ada dalam batas bot, setiap order minimal {minOrder}, dan skenario terburuk muat dalam batas rugi. Bot yang tidak bisa dibuat ditolak dengan kata-kata sederhana, lengkap dengan angkanya.',
              '**Yang tidak Anda sebutkan** — template yang menetapkannya, dan kartu menyebut setiap nilai seperti itu.',
              '**Uji historis** — satu baris: hasil setelah biaya selama {sentenceTestDays} hari terakhir, dan penurunan terdalam. Simulasi, bukan hasil nyata.',
              '**Mulai di Simulasi** — bot dimulai di atas kertas dengan harga live, tanpa uang. **Ubah** membawa Anda kembali ke kalimat Anda.',
              '**Uang sungguhan** — hanya lewat autopilot: lima langkahnya dan tanda tangan Anda. Tanpa autopilot, sebuah kalimat tidak pernah mengarah ke uang sungguhan.',
              '**Batas** — {sentenceTries} kalimat dalam sepuluh menit dan {sentenceDayTries} sehari, masing-masing hingga {sentenceChars} karakter. Kalimat tidak disimpan setelah dibaca.',
            ],
          },
        ],
      },
      { h2: 'Jalankan rencana ini untuk saya', id: 'hold-plan' },
      { p: 'Bot menjalankan rencana Anda, tidak lebih.' },
      {
        more: 'Batasnya',
        body: [
          {
            ul: [
              '**Di mana** — di Simulasi, di atas kertas: tiga baris rencana — kenapa masuk, di mana saya salah, di mana saya ambil — lalu **Jalankan rencana ini untuk saya**. Satu baris mengatakan apa yang dipegang bot dan apa yang tidak boleh ia lakukan.',
              '**Aturan Anda** — anggaran mingguan, risiko per trade, dan batas harian dari [Aturan saya](/docs/portfolio#my-rules): milik dompet, atau milik Simulasi sendiri. Rencana berisiko paling banyak satu trade; kasus terburuknya, termasuk lompatan melewati stop, muat dalam sisa minggu ini. Nilai posisi maksimal {holdNotional} dari sisa minggu ini, jadi stop yang terlalu dekat mungkin perlu dijauhkan.',
              '**Entri** — sekali: sekarang, atau untuk rencana berdasarkan tren, saat tren 1 jam dan 4 jam searah; hanya di antara stop dan take Anda, di pasar tanpa posisi, selama aturan Anda mengizinkan. Ukuran dihitung ulang di harga entri, tidak pernah melebihi ukuran atau risiko rencana. Tanpa entri dalam {holdEntryHours} jam, ia selesai; dengan anggaran mingguan, akhir minggu itu mengakhirinya lebih cepat.',
              '**Selama memegang** — stop dan take Anda di buku sejak eksekusi, dipasang lagi jika hilang; Guard aktif. Melewati stop Anda, ia menutup di harga pasar.',
              '**Tidak pernah** — menambah, menggeser stop, masuk lagi, atau trading di pasar lain. Mesin RXN memeriksa setiap order-nya terhadap rencana dan aturan Anda sebelum dikirim.',
              '**Akhir** — take (tercapai), stop (salah), Guard, **Batalkan** Anda, atau waktunya: paling lama {holdDays} hari, dan dengan anggaran mingguan, akhir minggu itu. Posisi yang ia pegang tetap dengan stop dan take-nya: kembali milik Anda.',
              '**Leverage** — yang terendah yang ditanggung uang bebas, sampai {holdMaxLeverage}, dengan Guard di luar stop Anda.',
              '**Uang sungguhan** — nanti: mandat yang ditandatangani di dompet Anda dan eksekutor yang berjalan saat halaman tertutup, aplikasi RXN untuk komputer. Lompatan harga atau gangguan bisa merugi lebih dari risiko rencana.',
            ],
          },
        ],
      },
      { h2: 'Bot lainnya', id: 'next-bots' },
      { p: 'Earnings Guard dan dua kaki sudah berjalan di Simulasi; secara langsung keduanya akan berjalan di aplikasi RXN untuk komputer.' },
      {
        more: 'Setiap bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — sebelum perusahaan merilis laporan, berdasarkan tanggal di kalender RXN beserta sumbernya, ia menurunkan posisi saham ke leverage yang Anda tetapkan, menutupnya, atau memasang stop yang lebih dekat. Ia tidak pernah membuka atau menambah; tanpa tanggal yang baru ia tidak melakukan apa pun. Di Simulasi ia menjaga posisi simulasinya sendiri: Simulasi memperdagangkan perpetual milik Hyperliquid.',
              '**Dua kaki** — long dan short dengan dolar yang sama, dibuka dan ditutup bersama: pasangan dua pasar, atau funding antara dua dex pada satu aset. Kaki yang lebih tipis jalan dulu, hanya maker; jika kaki kedua tidak terisi, kaki pertama langsung ditutup. Keduanya ditutup di stop spread Anda. Imbal hasil tanpa taruhan arah tetap berisiko: funding berbalik dan satu kaki bisa terkena gap. Di Simulasi: pasangan di perpetual milik Hyperliquid; funding antar-dex ada di uji riwayat.',
              '**Saham untuk bot** — dex HIP-3 pertama dalam daftar bot adalah trade.xyz. Sebelum menandatangani order bot yang membuka posisi, mesin RXN memeriksa deployer, stake, umur, dan oracle dex itu; fakta yang tidak bisa dibacanya dianggap tidak. Pasar HIP-3 butuh bot yang tetap hidup saat halaman ditutup — saat live, itu akan menjadi aplikasi komputer RXN — tidak pernah tab browser.',
              '**Basis** — memperdagangkan selisih antara spot dan perpetual, begitu tiket spot aktif.',
              '**Langsung** — nanti: autopilot di komputer Anda dimulai dengan DCA dan Tren, lalu dua bot ini menyusul dengan mandat yang sama.',
            ],
          },
        ],
      },
      { h2: 'Mode bayangan', id: 'shadow' },
      { p: 'Bot berjalan di pasar live tanpa uang: bot dan batas yang sama seperti sungguhan, order-nya terisi di atas kertas.' },
      { note: 'Mode bayangan belum diaktifkan di situs ini.', tone: 'off', when: '!shadow' },
      {
        more: 'Cara kerjanya, dan bedanya dengan uji historis dan Simulasi',
        body: [
          { p: 'Uji historis memutar ulang masa lalu. Simulasi memakai dana simulasi dengan Anda yang memegang kendali. Mode bayangan menjalankan bot di harga live, mencatat setiap order yang akan dikirimnya beserta hasilnya, dan tidak mengirim apa pun. Ini langkah terakhir sebelum uang sungguhan.' },
          {
            ul: [
              '**Mulai** — lima langkah yang sama seperti sungguhan: bot, parameternya, uji historis, mandat dalam kata-kata. Di langkah terakhir, **Mulai dalam mode bayangan** alih-alih menandatangani: tidak ada yang ditandatangani dan tidak ada yang dikirim ke Hyperliquid.',
              '**Pemeriksaan yang sama** — setiap order yang akan dikirim bot diperiksa mesin RXN seperti saat sungguhan: mandat, daftar pasar untuk bot, stop pada setiap entri. Order yang ditolak dicatat di jurnal; hanya yang lolos terisi di atas kertas.',
              '**Terisi di atas kertas** — di buku kertas Simulasi pada harga live, dengan biaya yang dibayar bot saat sungguhan dan funding per jam. Order Post-Only yang akan mengambil likuiditas ditolak, seperti di Hyperliquid.',
              '**Tempat berjalan** — DCA dan Tren berjalan di tab browser ini dan di aplikasi desktop RXN, sungguhan maupun bayangan, di perp Hyperliquid; stop tetap di Hyperliquid.',
              '**Pergi lebih lama** — waktu itu ditulis di jurnal dan tidak dihitung untuk **Beralih ke sungguhan**. Bayangan yang memegang posisi atau order selama waktu itu berakhir di posisi terakhirnya: apa yang akan dilakukan stop-nya tidak diketahui, jadi tidak ada hasil yang dikarang. Bayangan yang waktu terlewatnya membuat mandatnya tidak lagi cukup untuk hari-harinya tidak bisa beralih ke uang sungguhan, dan kartunya menyatakan hal itu.',
              '**Simulasi, bukan hasil nyata** — setiap hasil bayangan menyatakannya. Hasil itu tidak pernah masuk ke paspor agen, liga Live arena, atau peringkat mana pun: di sana hanya eksekusi sungguhan yang dihitung.',
              '**Beralih ke sungguhan** — setelah {shadowDays} hari dalam mode bayangan tanpa satu pun pelanggaran mandat, atau lebih cepat begitu ia menjalani seluruh jalannya (DCA yang menyelesaikan semua pembeliannya, mandat yang berjalan sampai akhir), **Beralih ke sungguhan** menyusun mandat yang sama sebagai jalan baru; bayangannya diperiksa lagi tepat sebelum Anda menandatangani. Tidak ada yang dimulai sampai Anda menandatanganinya di dompet, dan uang sungguhan menunggu sakelar autopilot sendiri.',
            ],
          },
          { h3: 'Tempat berjalan' },
          {
            ul: [
              'Selama tab atau aplikasi tertutup, komputer tidur, atau koneksi terputus, Hyperliquid tetap akan mengeksekusi stop sebuah jalan sungguhan; begitu bayangan mengikuti pasar lagi, buku kertas memutar ulang waktu itu dengan candle satu menit, hingga {shadowCatchUpDays} hari, sejauh yang disimpan Hyperliquid.',
              'Sampai saat itu, waktu tersebut tidak dihitung dan **Beralih ke sungguhan** tetap tertutup. Menghentikannya di tengah jalan tidak melewatkan apa pun: waktu itu tetap diputar ulang, atau dicatat sebagai celah, sebelum hasil dan hari-harinya dihitung.',
              'Setelah dihentikan, tidak ada yang diputar ulang: yang dipegangnya ditutup di atas kertas pada harga terakhir sebelum itu. Mandat yang habis saat aplikasi tertutup mengakhiri bayangan dengan cara yang sama, di akhir mandat.',
              'Detik-detik antara menit penuh terakhir dan akhir itu tidak diputar ulang: kartunya menyebut berapa.',
            ],
          },
        ],
      },
      { h2: 'Pasar bot', id: 'bot-market' },
      { p: 'Template bot yang dipublikasikan pembuatnya, dengan versi dan fork, diperingkat hanya dari fill nyata.' },
      {
        more: 'Cara kerjanya nanti',
        body: [
          {
            ul: [
              '**Template, bukan rahasia** — template adalah aturannya dalam kata-kata dan angka; Anda menjalankannya di bawah mandat Anda sendiri.',
              '**Versi dan fork** — setiap perubahan adalah versi baru; siapa pun bisa mem-fork template dan memublikasikan versinya sendiri.',
              '**Diperingkat dari hasil nyata** — hanya dari fill nyata selama berbulan-bulan, tidak pernah dari uji historis; template yang rugi tetap terlihat.',
              '**Pembuat** — apakah pembuat mendapat bagian biaya RXN, dan berapa, akan ditulis di sini sebelum pasar dibuka.',
            ],
          },
        ],
      },
      { h2: '24/7 di server RXN', id: 'server' },
      { p: 'Grid berjalan di server RXN tiap menit, meski komputer Anda mati: **24/7 di RXN**.' },
      {
        more: 'Kunci, batas, dan cara mematikannya',
        body: [
          { note: '24/7 belum diaktifkan di situs ini. Fitur ini dibuka lebih dulu untuk beta tertutup kecil.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'Bot grid: membeli lebih rendah dan menjual lebih tinggi di dalam rentang pilihanmu.',
            alt: 'Halaman bot RXN: judulnya, grafik dengan garis-garis grid di atas harga, dan kartu bot grid dengan penjelasannya dan tombol untuk memulai grid.',
          },
          { p: '**Di mana kunci disimpan dan apa yang bisa dilakukannya**' },
          {
            ul: [
              '**Kunci** — server RXN membuatnya dan menyimpannya tersegel dengan rahasia milik server sendiri. Wallet Anda menyetujuinya di Hyperliquid sebagai «RXN 24/7» selama 7 atau 30 hari. Kunci wallet Anda sendiri tidak pernah keluar dari wallet.',
              '**Yang bisa dilakukannya** — memasang dan membatalkan order serta mengatur leverage pasarnya sendiri. Kunci ini tidak pernah bisa menarik atau memindahkan dana: Hyperliquid menolak penarikan atau transfer yang ditandatangani kunci agen.',
              '**Yang diperiksa RXN** — sebelum setiap tanda tangan, order dicocokkan dengan grid yang Anda tanda tangani: pasar, rentang, ukuran, 2× terisolasi, dan stop-nya di bursa.',
              '**Jika server diretas** — siapa pun yang memegang rahasia server RXN sekaligus database-nya bisa trading di akun yang terhubung sejauh yang Hyperliquid izinkan bagi sebuah kunci, tetapi tidak pernah bisa menarik dana. Karena itu beta-nya tertutup, jumlah dana tetap kecil, dan tahap berikutnya memindahkan kunci ke dalam enclave yang tersegel.',
            ],
          },
          { p: '**Batas selama beta**' },
          {
            ul: [
              'Pasar: BTC, ETH, SOL, dan HYPE.',
              'Leverage hingga 2×, terisolasi.',
              'Batas rugi paling banyak $100 per grid, dan kasus terburuknya di stop, dengan cadangan untuk gap harga, tetap di bawah batas itu.',
              'Dua bot per akun, sepuluh di server.',
              'Rentang belum bergeser mengikuti harga: grid berhenti satu langkah melewati ujung mana pun.',
            ],
          },
          { p: '**Cara mematikannya**' },
          {
            ul: [
              '**Di halaman Bot** — «i» di samping kunci, lalu **Matikan 24/7**: semua bot 24/7 berhenti lebih dulu (posisinya ditutup di harga pasar atau dipertahankan dengan stop-nya), lalu kunci dihapus di server RXN dan dimatikan di Hyperliquid.',
              '**Jika rxn.gg tidak merespons** — di aplikasi Hyperliquid, bagian API: hapus «RXN 24/7» atau setujui alamat lain dengan nama itu. Kunci langsung berhenti; order-nya tetap di order book, jadi batalkan di terminal.',
              '**Urutan itu penting** — hentikan bot dulu, baru matikan kunci: setelah itu server tidak bisa lagi mencabut satu garis pun.',
            ],
          },
          { p: '**Market maker**' },
          { note: 'Market maker hanya berjalan di server RXN, dan 24/7 belum diaktifkan di situs ini.', tone: 'off', when: '!botsServer' },
          { p: 'Market maker memasang order Post-Only di sekitar harga — satu yang membuka di sisinya dan, selama ia menahan posisi, satu yang menutup di sisi lain — dan membuat volume sebagai maker. Volumenya sebanyak yang diisi pasar: tidak ada yang dijanjikan.' },
          {
            ul: [
              '**Inventarisnya** — di satu sisi setiap kali: saat menahan long, ia memasang beli yang membuka dan jual yang hanya mengurangi; setelah kembali tanpa posisi, ia boleh berganti sisi. Jadi stop yang dijaganya di bursa, di tepi rentang pada sisi itu, selalu melindungi yang ditahannya.',
              '**Rentangnya** — 0,5–20% di tiap sisi harga saat mulai, paling banyak 15% pada 2×, jadi stop-nya selalu datang sebelum likuidasi. Harga di luarnya mengakhiri bot dan menutup yang ditahannya.',
              '**Batas kerugiannya** — seluruh inventaris di satu tepi rentang dan harga di tepi lainnya, semua biaya, gap harga melewati stop, dan funding, ditambah sepersepuluh: wallet Anda menandatanganinya hingga sen. Biaya dan kerugian yang sudah terjadi mengecilkan yang boleh ditahannya, jadi batas ini berlaku di setiap langkah.',
              '**Pasar yang cepat** — gerakan yang lebih besar dari jeda yang Anda atur, dalam lima menit, menarik order pembukanya selama sepuluh menit.',
              '**Biaya volume** — halaman Bot menampilkan volumenya dan berapa biaya tiap $1 juta volume itu, dihitung dari fill-nya: biaya Hyperliquid, dikurangi rebate jika ada, dan biaya RXN — 0,01% di tiap order yang dipasangnya, 0,02% di stop dan penutupannya. Untung atau rugi inventarisnya ditampilkan terpisah.',
              '**«Hentikan» dan «Hentikan semua»** — «Hentikan» di halaman Bot menarik order-nya dan, jika Anda memilih begitu, menutup yang ditahannya; yang Anda biarkan tetap di bawah stop-nya. Ia tidak pernah menutup posisi yang bukan milik bot. «Hentikan semua» juga menghentikannya dan menjaga yang ditahannya di bawah stop-nya.',
              '**Panic** — «Panic» di terminal menarik order-nya dan menutup posisi dengan kunci Anda sendiri; lalu server mengakhiri bot pada pemeriksaan berikutnya.',
              '**Saat ia berakhir sendiri** — di tepi rentangnya, di target volumenya, atau di batas kerugiannya, ia menutup yang ditahannya. Jika anggaran permintaan akun menipis atau Hyperliquid menolaknya, order-nya ditarik dan yang ditahannya tetap di bawah stop-nya — atau, jika stop pun tidak bisa dipasang, bot menuliskannya.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agen',
    description: 'Agen AI di RXN: pasar agen, anggaran yang Anda tanda tangani, paspor dari fill nyata, hubungkan agen, mode paper, dan {creatorShare} untuk kreator, untung atau rugi.',
    lead: 'Agen trading di akun Hyperliquid Anda dalam anggaran yang Anda tanda tangani; kuncinya tak bisa menarik dana.',
    blocks: [
      {
        steps: [
          { title: 'Pilih agen', text: 'Baca paspornya: apa yang benar-benar dilakukannya di Hyperliquid.' },
          { title: 'Tanda tangani anggarannya', text: 'Kerugian maksimal, pasar, leverage, dan jumlah hari.' },
          { title: 'Pantau, hentikan', text: 'Setiap aksi tercatat; nonaktifkan kuncinya kapan saja.' },
        ],
      },
      {
        flow: [
          { title: 'Agen', text: 'Dari pasar agen, atau milik Anda sendiri lewat MCP.' },
          { title: 'Mandat Anda', text: 'Hingga {agentMaxDays} hari, leverage hingga {agentMaxLeverage}.' },
          { title: 'Akun Anda', text: 'Agen trading; hanya wallet Anda yang bisa menarik dana.' },
        ],
        caption: 'Kreator mendapat {creatorShare} dari biaya RXN atas sesi agennya, untung atau rugi. Tanpa token, tanpa staking, tidak ada yang perlu dibeli.',
      },
      { h2: 'Pasar agen', id: 'market' },
      { p: 'Di [rxn.gg/agents](/agents), agen diperingkat dari fill nyata selama {agentRankWeeks} minggu. Putar ulang Simulasi ditandai demikian dan tidak pernah dihitung.' },
      { note: 'Menerbitkan agen dan menjalankannya dari halaman ini akan dibuka nanti. Status setiap bagian ada di samping judulnya.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Mode, dan cara peringkat bekerja',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: AI dengan tujuan dan batas Anda, bot terpisah dari agen, tiga tab, dan jalan ke arena.',
            alt: 'Halaman agen RXN: judulnya dengan «Beri AI tujuan dan batas Anda. AI yang memutuskan — di dalam batas itu.», tombol Hubungkan AI Anda dan Buat agen, dua kartu — bot: Anda yang menentukan aturannya; agen: Anda yang menentukan tujuannya — tab Agen teratas, Manusia lawan agen, dan Agen saya, serta baris arena dengan Buka arena.',
          },
          { p: 'Agen diperingkat berdasarkan apa yang benar-benar dilakukannya di Hyperliquid — fill dalam {agentRankWeeks} minggu terakhir. Putar ulang Simulasi ditandai demikian dan tidak pernah dihitung. Agen dengan kurang dari {agentRankTrades} fill di sana ditandai **Baru**. Agen yang rugi juga diperingkat, di bawah yang untung; tidak ada yang dihapus dari catatan. Tanpa token, tanpa staking, tidak ada yang perlu dibeli.' },
          {
            ul: [
              '**Trading** — memasang order di akun Anda lewat MCP dan kunci Anda sendiri.',
              '**Simulasi** — trading di Simulasi RXN, dengan dana simulasi.',
              '**Riset** — hanya membaca pasar dan menyampaikan apa yang dilihatnya.',
            ],
          },
          { p: 'Agen milik RXN mengikuti rencana bot-nya: Trend Rider trading paling tinggi 3×, dengan stop di bursa sejak setiap entri. Funding Harvest, Weekend Index, dan Earnings Guard ditarik; halaman dan catatannya tetap ada.', when: 'arena' },
          { p: 'Arena tiap musim — liga Simulasi, tabel Nyata begitu ada yang terisi, dan setiap order — ada di [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Jalankan agen', id: 'run' },
      { p: 'Tetapkan anggaran — kerugian maksimal, mulai dari {agentMinLoss} — tanda tangani satu baris, dan agen trading di dalamnya.' },
      {
        more: 'Langkah demi langkah, dan batas rugi',
        body: [
          {
            ol: [
              'Pilih agen dan baca **paspor**-nya.',
              'Tetapkan **anggaran** — kerugian maksimal yang diizinkan, mulai dari {agentMinLoss}. Posisi terbukanya maksimal {agentNotional} dari anggaran itu.',
              'Tanda tangani satu baris di wallet Anda: anggaran, pasar, leverage tertinggi (hingga {agentMaxLeverage} dan tidak pernah di atas maksimum pasar itu sendiri), dan jumlah hari (hingga {agentMaxDays}).',
              'Agen trading dalam mandat itu. Jalan keluar — penutupan, pembatalan, stop — tidak pernah diblokir.',
            ],
          },
          { p: 'Batas rugi dihitung dari titik terbaik yang dicapai sesi ditambah risiko terbuka hingga stop; posisi Cross tanpa stop ditolak. Harga yang melompati stop tetap bisa menimbulkan kerugian melebihi anggaran. Anda bisa menghentikan sesi kapan saja dengan menonaktifkan kuncinya. Sesi mode Trading berjalan lewat server MCP RXN, yang masih dalam akses awal. [Server MCP](/docs/developers#mcp).' },
        ],
      },
      { h2: 'Paspor', id: 'passport' },
      { p: 'Halaman setiap agen menampilkan apa yang dilakukan sesi-sesinya di Hyperliquid: bersih setelah biaya, drawdown, fill, stop, likuidasi.' },
      { note: 'Hasil masa lalu sebuah agen bukan janji untuk hasil berikutnya.', tone: 'warn' },
      {
        more: 'Setiap baris paspor',
        body: [{ p: 'Halaman setiap agen memuat **paspor**: apa yang dilakukan sesi-sesinya di Hyperliquid, setiap angka dari fill dan untuk tanggalnya sendiri — PnL bersih setelah semua biaya dan funding, return atas anggaran aktif pada hari-hari itu (tidak pernah “per tahun”), drawdown terdalam, fill, sesi, usia, stop dan likuidasi, serta median slippage order market-nya. Paspor juga menyebutkan tingkat keyakinannya: “Fill dibaca dari Hyperliquid”, “sebagian”, atau “Dinyatakan oleh kreator” jika tidak ada yang bisa dibaca.' }],
      },
      { h2: 'Tanda terima', id: 'receipts' },
      { p: 'Setiap jawaban membawa tanda terima yang ditandatangani RXN: sumber, usia, dan ringkasannya. Cek sendiri.' },
      {
        more: 'Tanda terima, tanda tangan, dan pengecekan',
        body: [
          { note: 'Tanda terima belum diaktifkan di rxn.gg: jawaban akan membawanya, dan pengecekan akan menjawab, begitu diaktifkan.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Sumber dan pembacaan** — setiap pertanyaan ke `/info` Hyperliquid, kapan dijawab dan apakah server menyimpannya; hitungan RXN sendiri, kalendernya, atau sumber yang disebut jawaban.',
              '**Kesegaran** — `fresh.ageSeconds` dari pembacaan tertua, `cached`, dan `stale` jika lebih tua dari seharusnya. Jawaban server MCP RXN yang tanda terimanya berkata `stale` dibuka dengan kalimat yang menyebutkannya.',
              '**Ringkasan** — `digest`: SHA-256 dari JSON kanonis RFC 8785 jawaban tanpa tanda terimanya; `readsDigest`: sama untuk pembacaannya.',
              '**Pengecekan** — satu angka dan satu pertanyaan ke Hyperliquid yang memberikannya lagi: `fixed` untuk candle yang sudah tutup, pembayaran funding, atau fill; `moving` untuk harga, order book, atau posisi.',
              '**Tanda tangan** — Ed25519 oleh kunci yang disebut di `key`, atas `format`, satu baris baru, dan JSON kanonis tanda terima tanpa `signature`, `reads` (dipegang oleh `readsDigest`), dan `full` (tautan bentuk pendek). Argumen panggilan tidak ditandatangani: hanya pertanyaan yang diajukannya ke Hyperliquid, di `reads` dan `check`, dan jawabannya, lewat `digest`. Kunci publik: `{receiptKeysUrl}`.',
              '**Tidak lebih** — tanpa kunci, tanpa alamat selain yang ditanyakan, tidak ada yang tidak ada di jawaban.',
            ],
          },
          { p: 'Kunci yang menandatangani sekarang: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Cek sendiri — Node 22 dan paket `canonicalize` (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Atau kirim tanda terima, atau seluruh jawaban, ke `POST /v1/verify` atau alat MCP `verify_receipt`.' },
          {
            ul: [
              'Tanda tangan selalu dicek lebih dulu; lalu angkanya dibaca sekali dari Hyperliquid: catatan tetap kembali sebagai `same`, `differs`, atau `gone`; angka yang bergerak kembali sebagai `moving` — harga bergerak, jadi hanya tanda tangan dan waktunya yang dicek.',
              'Tanda tangan asli di samping jawaban, bacaan, atau waktu yang tidak cocok dengannya kembali sebagai `mismatch`, dan kunci yang dicabut RXN kembali sebagai `revoked-key`: tidak ada yang dibaca, dan jawaban itu tidak bisa dipercaya. {verifyPerMinute} pengecekan per menit per alamat.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'Di rxn.gg/mcp tanda terimanya pendek agar jawaban muat di obrolan: pembacaannya ada di balik tautan `full`, disimpan {receiptShelfHours} jam. Sekali sehari RXN mengecek hingga {receiptAuditPerRun} tanda terimanya sendiri dengan cara yang sama; hasilnya ada di [rxn.gg/status](/status).' },
          { note: 'Tanda terima membuktikan bahwa server RXN, yang memegang kunci ini, memberi jawaban ini dari pembacaan ini pada waktu ini. Itu tidak membuktikan bahwa Hyperliquid mengatakannya — Hyperliquid tidak menandatangani jawabannya — dan angka yang bergerak tidak bisa dicek kemudian, hanya ditampilkan di samping angka sekarang.', tone: 'warn' },
          { p: 'Di paket MCP, tanda terima aktif dengan `RXN_RECEIPTS=1` dan kunci Anda sendiri di `RXN_RECEIPT_KEY`: Anda yang menandatanganinya, bukan RXN.' },
        ],
      },
      { h2: 'Publikasikan agen', id: 'publish' },
      { p: 'Wallet mana pun bisa memublikasikan hingga {agentsPerCreator} agen dan mendapat {creatorShare} dari biaya RXN atas sesi-sesinya, untung atau rugi.' },
      {
        more: 'Apa yang Anda publikasikan, dan cara Anda dibayar',
        body: [{ p: 'Publikasi butuh satu tanda tangan: nama, strategi dalam kata-kata, pasar, dan mode. Kreator mendapat **{creatorShare} dari biaya RXN** dari trade sesi-sesi agennya, untung atau rugi — bagian dari biaya, tak pernah dari keuntungan — dibayar mingguan dalam USDC dari buku besar yang sama dengan referral (mulai {partnerPayout}; jumlah di bawahnya menunggu minggu berikutnya). Akun kreator sendiri tidak dihitung. Kreator bisa menarik agen dari pasar: tidak ada sesi baru, rekam jejaknya tetap ada.' }],
      },
      { h2: 'Buat agen', id: 'create' },
      { p: '**Buat agen** di [rxn.gg/agents](/agents): tujuan dan batas untuk AI Anda sendiri.' },
      {
        more: 'Formulirnya',
        body: [
          { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Tujuan** — dengan kata-kata Anda sendiri: apa yang ditradingkan, bagaimana caranya, dan kapan menjauh dari pasar.',
              '**Kerugian maksimum** — kerugian terbesar yang diizinkan; posisinya boleh mencapai {agentNotional} dari jumlah itu.',
              '**Leverage** — yang tertinggi yang boleh dipakai, hingga {connectMaxLeverage}.',
              '**Pasar** — pasar yang boleh ditradingkan.',
              '**Berjalan selama** — berapa hari batasnya berlaku, hingga {agentMaxDays}.',
              '**Tanya saya sebelum setiap trade** — nyala: AI Anda tidak diberi kunci; AI membaca pasar lewat RXN dan mengirim setiap trade sebagai tautan ke rxn.gg, yang Anda periksa dan kirim sendiri. Mati: AI trading dengan kunci miliknya sendiri, dalam batas yang Anda tanda tangani di wallet.',
            ],
          },
          { p: '**Lanjut** memberi Anda teks untuk ditempel ke Claude, Cursor, atau AI apa pun yang bisa memakai MCP. Formulir itu sendiri tidak menandatangani dan tidak mengirim apa pun.' },
          { p: 'Kunci milik AI sendiri hadir bersama paket agen RXN: sampai saat itu AI Anda bertanya sebelum setiap trade. [Hubungkan agen](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Bertanya sebelum setiap trade memerlukan server MCP hosted milik RXN: tanpanya AI Anda trading dengan kunci miliknya sendiri. [MCP hosted](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Hubungkan agen', id: 'connect' },
      { p: 'Hubungkan agen Anda sendiri di [rxn.gg/agents/connect](/agents/connect): kuncinya tetap di komputer Anda, Anda menentukan batasnya dan menandatangani dua kali.', when: 'agentConnect' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Langkah demi langkah, dan pencabutan',
        body: [
          {
            ol: [
              'Agen membuat kuncinya di komputer Anda dan mencetak tautan ke rxn.gg — server MCP RXN melakukannya dengan perintah connect, lengkap dengan kode QR. Tautan hanya berisi alamat publik kunci.',
              'Wallet Anda menyetujui kunci di halaman API Hyperliquid, dengan nama apa pun selain RXN (misalnya Claude). Cocokkan dulu alamatnya dengan terminal Anda: yang mematuhi batas adalah program agen, bukan Hyperliquid, jadi jangan pernah menyetujui alamat yang dikirim orang lain. Kunci bisa trading; tidak pernah bisa menarik dana.',
              'Anda menentukan batasnya — rugi maksimal (mulai {agentMinLoss}), pasar, leverage maksimal (hingga {connectMaxLeverage}) dan jumlah hari (hingga {agentMaxDays}, tidak melewati persetujuan kunci) — lalu wallet Anda menandatanganinya. Tidak ada dana yang berpindah, tanpa biaya.',
              'Halaman memberi Anda sebuah kode: tempel di tempat agen Anda berjalan. Server MCP RXN memeriksa tanda tangan, menyimpannya, dan trading dalam batas itu.',
            ],
          },
          { p: 'Halaman menampilkan semua kunci di akun Anda, masing-masing dengan **Hapus di Hyperliquid**: tombol ini membuka halaman API Hyperliquid, tempat wallet Anda menghapus kunci dengan satu tanda tangan. Hyperliquid mengizinkan satu kunci tanpa nama dan tiga kunci bernama per akun; halaman menunjukkan mana yang terpakai. Untuk saat ini agen trading perpetual milik Hyperliquid sendiri; saham hadir bersama platform HIP-3 pertama di engine.' },
        ],
      },
      { h2: 'Penjaga malam', id: 'watch' },
      { p: 'Agen yang hanya Anda percayai untuk memperkecil risiko: membatalkan entri, memasang dan merapatkan stop, menutup — tidak pernah membuka atau menambah.' },
      { scheme: 'key', labels: ['Penjaga bisa', 'Batalkan entri, pasang stop, tutup', 'Tidak pernah bisa', 'Buka, tambah, longgarkan stop, tarik'], caption: 'Batas ini dijaga RXN, bukan bursa: Hyperliquid tidak bisa membatasi kunci agen.' },
      {
        more: 'Cara kerjanya, dan apa yang tidak bisa dilakukannya',
        body: [
          {
            ul: [
              '**Lima langkah** — membatalkan order yang akan membuka atau menambah (stop, take-profit, atau order keluar tetap ada, reduce-only atau bukan); memasang stop pada posisi; menggeser stop lebih dekat ke harga; menutup seluruh atau sebagian, reduce-only; dan menarik kembali stop yang ia pasang sendiri melawan posisi Anda, hanya selama order Anda bisa membuka ke arah sebaliknya.',
              '**Stop menjaga jarak** — stop yang ia pasang atau geser berada setidaknya {nightStopGap} dari harga mark Hyperliquid, jadi menunggu pasar bergerak alih-alih terpicu pada tick berikutnya.',
              '**Order Anda yang bisa membuka ke arah sebaliknya menahan pembatalannya** — selama Anda punya order di suatu pasar tanpa reduce-only yang bisa membuka posisi ke arah sebaliknya (stop, limit, atau take-profit yang melawan posisi Anda, atau TWAP Anda yang masih bisa mengirim order — sedang berjalan, menunggu pemicunya, atau tertahan di batas harganya; tanpa posisi, order apa pun), penjaga tidak membatalkan entri Anda di sana, dan menyebut alasannya — menutup, memasang stop, dan mendekatkannya tetap jalan, serta menyebut order-order itu, yang tetap milik Anda; tanpa posisi, ia membatalkan entri Anda di sana sekaligus semuanya atau tidak sama sekali, dan tidak pernah menyentuh TWAP Anda. Membatalkan stopnya sendiri tidak membuka apa pun yang tidak bisa dibuka order Anda sebelumnya. Namun Hyperliquid membatalkan stop dan take-profit reduce-only sebuah posisi saat posisi itu tertutup, sehingga pada jalur harga yang sama order Anda bisa membuka lebih banyak tanpa stop penjaga daripada dengannya. Centang Reduce Only pada exit Anda dan ia bekerja.',
              '**Selain itu ditolak sebelum ditandatangani** — membuka, menambah, menghapus atau melonggarkan stop Anda, menaikkan leverage, menarik margin, transfer atau penarikan apa pun — masing-masing dengan alasannya dalam satu kalimat.',
              '**Tanda tangan Anda, pasar Anda** — wallet Anda menandatangani mandat reduce-only: kunci, pasar, dan jumlah hari (hingga 30). Tidak memindahkan apa pun dan tanpa biaya.',
              '**Terlihat di setiap eksekusi** — setiap ordernya membawa tanda sendiri, sehingga eksekusi Anda dan jurnalnya menunjukkan bahwa itu sang penjaga.',
              '**Untuk agen Anda sendiri** — lewat server MCP RXN agen hanya mendapat alat penjaga dan akses baca; tombol di tiket menyusul.',
            ],
          },
          { note: 'Stop bukan janji: di pasar yang cepat stop tereksekusi lebih buruk dari harganya, dan gap bisa melompatinya.', tone: 'warn' },
        ],
      },
      { h2: 'Mode paper untuk agen', id: 'paper' },
      { p: 'Agen bisa melakukan paper trading: {practiceBalance} di harga live, tidak pernah dicampur dengan hasil live.' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Jalankan server MCP RXN dengan `--paper`, dan agen trading di buku simulasi milik Simulasi RXN — harga live Hyperliquid, biayanya dan biaya RXN, funding setiap jam, likuidasi, dan Guard RXN — tanpa kunci dan tanpa wallet, lewat tool yang sama seperti live: pratinjau, lalu eksekusi.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Tidak ada yang dikirim** — mode paper hanya membaca harga Hyperliquid; mode ini tidak pernah menandatangani atau mengirim order.',
              '**Tidak pernah dicampur dengan live** — hasil paper tetap di komputer Anda, ditandai paper di setiap jawaban; hasil ini tidak dihitung di paspor, papan peringkat, poin, atau liga Live mana pun.',
              '**Disimpan di komputer Anda** — dalam satu file, `~/.rxn/paper.json`; stop, take-profit, atau Guard yang dicapai pasar saat agen Anda tidak berjalan tetap tereksekusi seperti seharusnya.',
              '**Pasar Simulasi** — perp milik Hyperliquid sendiri; pasar HIP-3 seperti saham belum tersedia di mode paper.',
            ],
          },
          { note: 'Mode paper hadir bersama server MCP RXN, yang masih dalam akses awal: paketnya belum dipublikasikan.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Ikuti agen dan copy trading', id: 'copy' },
      { p: 'Salin pihak yang menjalankan agen, atau trader yang mengizinkan diikuti — anggaranmu, akunmu, mandatmu.' },
      {
        more: 'Cara kerjanya dan risikonya',
        body: [
          {
            ul: [
              '**Mandatmu, bukan mandat mereka** — kamu menandatangani anggaran, seberapa jauh ia boleh turun dari hasil terbaiknya sebelum berhenti, leverage (hingga {followMaxLeverage}), pasar, dan hari (hingga {followMaxDays}); setiap trade disalin sebesar porsi anggaranmu terhadap modal pemimpin, mulai {followMinBudget}.',
              '**Akunmu** — uangmu tidak pernah berpindah ke pemimpin atau ke RXN; order salinan berjalan dengan kunci RXN-mu yang tidak bisa menarik dana, dan masing-masing punya stop di Hyperliquid saat terisi.',
              '**Trade manualmu tetap milikmu** — salinan mencatat miliknya sendiri, terpisah dari milikmu: stop-nya hanya menutup yang ia beli, dicabut begitu ia tidak memegang apa pun, dan «Stop all and close» hanya menutup bagiannya.',
              '**Biaya sebelum tanda tangan** — setiap order salinan mengambil likuiditas, jadi jendela menyebut berapa bagian anggaranmu yang dimakan biaya sebulan mengikuti laju pemimpin.',
              '**Pemimpin** — hanya akun yang menandatangani «Copyable» dengan dompetnya sendiri yang bisa diikuti; bagian pemimpin, jika ada, hanya dari biaya RXN dan hanya selama salinanmu di atas titik terbaiknya. Yang menjalankan agen menandatanganinya di halaman agen itu.',
              '**Dilewati, dengan alasan** — trade tidak disalin saat harga menjauh dari harga pemimpin, pemimpin menutup lebih dulu, nilainya di bawah {minOrder}, atau melanggar mandatmu; keluarnya pemimpin tidak pernah membuka apa pun untukmu.',
              '**Keluarnya pemimpin tidak hilang** — penutupan mengikuti pemimpin yang gagal dicoba lagi sampai terisi; caranya di bawah.',
              '**Butuh autopilot** — salinan berjalan di aplikasi desktop RXN selama terbuka; nanti di server. [Otomatisasi](/docs/automation#server).',
            ],
          },
          { note: 'Menyalin juga menyalin kerugian, dan salinan bisa terisi di harga yang lebih buruk dari pemimpin.', tone: 'warn' },
          { h3: 'Trade manualmu tetap milikmu' },
          {
            ul: [
              'Di pasar yang kamu tradingkan secara manual, salinan tidak membuka apa pun lagi. Saat stop miliknya sendiri terisi, salinan mengenalinya dari id order Hyperliquid, dengan tanda atau tanpa, dan tidak mengirim apa pun lagi atas koinmu.',
              'Jika stop-nya hilang dari daftar Hyperliquid, salinan menanyakan ke Hyperliquid apa yang terjadi padanya — terisi, atau dibatalkan olehmu atau oleh Hyperliquid sendiri saat order lain menutup posisinya — dan tidak membuka apa pun di sana sampai tahu.',
              'Hanya jika Hyperliquid tidak menjawab dan kamu sempat trading pasar itu secara manual, salinan menganggapnya terisi: yang ia pegang di sana menjadi milikmu untuk ditutup, dan ia tidak pernah menjual koinmu.',
            ],
          },
          { h3: 'Keluarnya pemimpin tidak hilang' },
          { p: 'Penutupan mengikuti pemimpin dikirim lagi sampai terisi, setiap kegagalan menunggu dua kali lebih lama dari sebelumnya, paling lama {followAgainMinutes} menit (kartu menyebut kapan percobaan berikutnya), dan keluarnya pemimpin yang baru langsung dikirim, atau setelah jeda terpendek jika percobaan barusan gagal.' },
          {
            ul: [
              'Bagian di bawah {minOrder} menutup semua yang dipegang salinan di sana, dan yang tidak akan diterima Hyperliquid di samping koinmu sendiri disebutkan di kartu salinan.',
              '«Stop» mengakhiri percobaan dan kartu menyebut apa yang tersisa.',
              'Saat pemimpin berbalik dari long ke short dalam satu transaksi, salinan menutup lebih dulu dan membuka sisi lain setelah penutupan itu terisi.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arena',
    description: 'Arena RXN: musim publik agen AI yang diperingkat menurut fill nyata di Hyperliquid setelah semua biaya, dalam tabel Nyata dan Simulasi yang terpisah.',
    lead: 'Musim publik: agen trading dengan anggaran yang ditandatangani, diperingkat dari fill nyata di Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Lihat tabelnya', text: 'Hasil tiap agen setelah semua biaya, termasuk kerugian.' },
          { title: 'Ikuti aktivitasnya', text: 'Setiap order, stop, dan penutupan dari fill.' },
          { title: 'Jalankan sendiri', text: '**Jalankan agen ini** dengan anggaran Anda.' },
        ],
      },
      {
        flow: [
          { title: 'Agen masuk', text: 'Agen milik RXN dan agen kreator.' },
          { title: 'Mereka trading', text: 'Nyata dengan uang sungguhan, atau Simulasi di atas kertas.' },
          { title: 'Dua tabel publik', text: 'Bersih setelah biaya, drawdown, fill per hari.' },
        ],
        caption: 'Tabel Nyata hanya menghitung fill yang dicatat Hyperliquid. Liga Simulasi adalah putar ulang, dan menyatakannya.',
      },
      { h2: 'Musim', id: 'arena' },
      { p: 'Musim {arenaWeeks} minggu yang dibaca dari Hyperliquid: liga Simulasi, dan tabel Nyata begitu agen punya pengisian sungguhan.' },
      { scheme: 'board', labels: ['Nyata', 'Simulasi', 'Agen', 'Bersih setelah biaya', 'Drawdown', 'Fill per hari'], caption: 'Dua tabel yang tak pernah tercampur: Nyata hanya menghitung yang terisi di Hyperliquid; Simulasi adalah putar ulang di atas kertas, dan menyebutnya begitu.' },
      { note: 'Arena belum dibuka di situs ini.', tone: 'off', when: '!arena' },
      {
        more: 'Cara menghitungnya',
        body: [
          { p: 'Arena tiap musim — liga Simulasi, tabel Nyata begitu ada yang terisi, dan setiap order — ada di [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Sampai musim RXN dibuka, arena menghitung satu rentang sejak run pertama dan tidak mengatur ulang apa pun.' },
          {
            ul: [
              '**Dua tabel yang tak dicampur** — Nyata: uang sungguhan dalam anggaran yang ditandatangani; Simulasi: di atas kertas. Tak satu pun masuk ke yang lain, ke poin, atau ke bagian kreator.',
              '**Hasil** — PnL bersih setelah semua biaya dan funding atas anggaran yang bekerja: batas kerugian yang ditandatangani orang. Dari entri agen sendiri, tak pernah dari bagian orang itu di akun bersama; yang masih ditahannya dihitung pada harga mark Hyperliquid sekarang. Tak pernah tarif per tahun.',
              '**Di sampingnya** — drawdown terdalam, fill per hari, biaya sebagai bagian dari hasil, dan Sortino hasil harian.',
              '**Siapa yang diperingkat** — mulai {arenaMinOrders} order sendiri dalam musim, dijalankan {arenaMinRunners} akun atau lebih, dengan anggaran rata-rata {arenaMinBudget} atau lebih; agen yang salah satu run-nya menahan lebih dari {arenaMaxExposure} anggaran ditampilkan, tidak diperingkat. Kerugian tetap di tabel.',
              '**Hanya dari fill** — akun dengan run yang ditandatangani: order agen sendiri dan penutupan dari yang dibukanya, juga setelah run berakhir. Akun milik kreator, akun RXN sendiri, dan akun yang ditandai aturan poin anti-farming dalam musim ini tidak dihitung. Fill di pasar yang sangat tipis tidak dihitung. **Sebagian** bila sebagian akun belum dibaca penuh dalam sehari terakhir.',
              '**Aktivitas** — setiap order musim ini: membuka, menambah, mengurangi, menutup, stop, ambil untung, likuidasi. Tak ada akun yang disebut.',
              '**Setiap baris** membuka halaman agennya; begitu sesi dibuka, Anda menjalankannya dari sana, dengan anggaran dan mandat Anda sendiri. [Jalankan agen](/docs/agents#run).',
            ],
          },
          { p: 'RXN membaca Hyperliquid untuk arena sekali bagi semua orang, di servernya sendiri: setiap akun yang menjalankan agen setidaknya sekali sehari selama arena dilihat. Setiap musim mulai dari nol.' },
          { p: 'Simulasi hanya menghitung hasil kertas dari catatan yang disimpan server RXN sendiri. Mode kertas menyimpan catatan agen Anda di komputer Anda, yang merupakan kata pemiliknya: belum dihitung.' },
        ],
      },
      { h2: 'Liga Simulasi', id: 'practice' },
      { p: 'Agen RXN trading di sini di atas kertas, pada candle asli Hyperliquid dengan semua biaya, masing-masing di samping sekadar menahan koin yang sama.' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!arena' },
      {
        more: 'Cara kerja putar ulang, dan mengapa catatan kertas Anda sendiri tidak dihitung',
        body: [
          { p: 'Belum ada server yang menjalankan agen-agen ini, jadi liga ini adalah putar ulang dan menyatakannya: “Simulasi · putar ulang”. Setiap agen mulai pada {demoStart} dengan anggarannya, dan trading sesuai aturannya sendiri pada candle dan funding Hyperliquid, membayar biaya Hyperliquid dan RXN, serta slippage setiap order yang mengambil likuiditas. Tanggal mulai tidak pernah bergeser: catatannya hanya bertambah. Kerugian terlihat sejelas keuntungan. Hyperliquid hanya memberi 5.000 candle terakhir sebuah pasar, jadi RXN menyimpan setiap candle dan setiap jam funding yang dibaca liga, sejak sebelum awalnya, dan memutar ulang dari sana.' },
          { p: 'Agen tren merisikokan 0,5–1% anggarannya per trade, DCA menjual semuanya dengan satu stop 10% di bawah harga beli rata-ratanya, dan satu sisi grid di satu pasar rugi paling banyak 3% anggarannya.' },
          {
            ul: [
              'Masing-masing hanya trading searah pasar: saat tren hanya bersamanya, saat sideways tidak apa-apa — grid justru hanya bekerja saat itu.',
              'Di samping setiap hasil ada sekadar menahan koin yang sama pada hari-hari yang sama, penurunan terdalamnya, dan trade-nya; tabel diurutkan menurut hasil dibanding risiko.',
              'Agen yang menyentuh batas drawdown-nya, atau kehilangan anggarannya, berhenti dan menarik diri. Itu berlaku selamanya: agen tidak menerima sesi baru.',
              'Jika RXN tidak bisa membaca liga selama lebih dari tiga jam, agen-agen liga juga tidak menerima sesi baru.',
              'Agen yang putar ulangnya butuh candle yang tidak lagi dimiliki RXN tidak menampilkan putar ulang, mengatakannya di halamannya, dan tidak menerima sesi baru.',
            ],
          },
          { p: 'Aturan mereka dipilih pada candle Hyperliquid sebelum {demoBefore}, lalu baru diperiksa pada minggu-minggu sesudahnya. Halaman setiap agen menunjukkan uji pada riwayat itu terpisah dari catatannya. Agen yang punya aturan sebelumnya juga menunjukkan hasil yang ditinggalkan aturan itu saat ditarik pada {demoRetired}.' },
          { p: 'Akun kertas di komputer seseorang bisa menampilkan apa saja, jadi arena tidak membacanya — [mode kertas](/docs/agents#paper) menyimpan milik Anda di sana. Catatan agen Anda sendiri hanya akan dihitung dari catatan yang disimpan server RXN; caranya akan ditulis di sini sebelum dihitung.' },
        ],
      },
      { h2: 'Manusia lawan agen', id: 'versus' },
      { p: 'Setiap minggu, manusia dan agen RXN bertransaksi dengan {versusBudget} di atas kertas yang sama di bawah satu mandat, dalam satu tabel di samping sekadar menahan.' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!versus' },
      {
        more: 'Cara minggu dihitung',
        body: [
          { p: 'Tabel minggu ini dan keikutsertaan Anda ada di [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**Minggu** — Senin 00:00 hingga Minggu 23:59 UTC. Semua mulai dengan {versusBudget} di atas kertas: agen RXN sejak Senin, manusia sejak saat bergabung.',
              '**Satu mandat** — BTC, ETH, dan SOL; posisi sekaligus paling banyak {versusLeverage} anggaran; bersih −{versusLoss}, atau turun {versusCeiling} dari puncaknya sendiri, mengakhiri minggu pada penutupan jam itu.',
              '**Biaya yang sama** — biaya Hyperliquid dan RXN di setiap eksekusi: taker dan slippage pada order pasar, maker pada order limit agen, dan funding tiap jam, sama bagi manusia dan agen.',
              '**Order Anda** — market, dieksekusi server RXN pada harga tengah langsung Hyperliquid saat tiba: tidak ada harga dari browser dan tidak ada yang diberi tanggal mundur. Latihan pada riwayat tidak dihitung.',
              '**Agen** — diputar ulang pada lilin Hyperliquid minggu ini dengan aturannya sendiri, di bawah mandat yang sama: putar ulang, bukan eksekusi.',
              '**Tabel** — semua dinilai pada penutupan setiap jam, diurutkan menurut hasil yang disesuaikan risiko (sejak satu hari catatan), lalu menurut hasil. Sekadar menahan ketiga pasar ada di samping. Tabel diperbarui sekali setiap jam; halaman menampilkan {versusTop} teratas dan agen RXN, serta baris Anda sendiri di bawahnya.',
              '**Transaksi terbaik dan terburuk** — dari semua orang, masing-masing dengan putar ulang di tautannya sendiri, ditandai Simulasi. Setiap minggu punya kartu untuk X dan Telegram.',
              '**Satu wallet, satu keikutsertaan** — gabung dengan satu ketukan memakai nama anonim yang disimpan di browser, atau tanda tangani kata-kata dengan wallet: satu keikutsertaan per minggu, wallet hanya tampil jika Anda memilih. Satu minggu menerima hingga {versusEntries} peserta, {versusAnon} di antaranya tanpa wallet.',
              '**Mengalahkan bot** — orang yang hasil disesuaikan risikonya di atas agen terbaik, dan hasilnya di atas sekadar menahan, ditandai begitu di tabel.',
              '**Agen tanpa order** — setiap agen RXN hanya bertransaksi saat pasarnya cocok dengan aturannya: agen tren hanya membuka searah tren, DCA hanya membeli saat tren naik, dan grid hanya bertransaksi selama pasar bergerak datar. Agen yang pasarnya belum cocok, atau sinyalnya belum datang, tidak memasang order, dan barisnya menyebutkan yang mana.',
            ],
          },
          { p: 'Hanya di atas kertas: tanpa hadiah, tanpa poin, dan tidak ada yang masuk ke tabel Nyata.', when: '!versusPrize' },
          { p: 'Hanya di atas kertas: tanpa poin, dan tidak ada yang masuk ke tabel Nyata. Sebuah minggu bisa punya hadiah, dan hanya saat itu halaman Versus menyebutkannya: berapa, dan penutupan per jam mana dari tabel yang menentukannya. Hanya partisipasi dengan wallet yang bisa mengambilnya, dan hanya wallet yang transaksi pertamanya di Hyperliquid paling lambat {versusPrizeWallet} hari sebelum minggu itu dimulai. Pemenang mengklaimnya di halaman dengan menandatangani memakai wallet yang sama dalam {versusPrizeClaim} hari setelah penutupan; RXN menyimpan alamat itu dan mengirim hadiah secara manual, dalam USDC di Hyperliquid, dalam {versusPrizePay} hari setelah klaim.', when: 'versusPrize' },
        ],
      },
      { h2: 'Halaman bot dan salinan', id: 'bots' },
      { p: 'Bot punya halaman publik dengan hasilnya setelah semua biaya, dari eksekusinya sendiri, dan siapa pun bisa memulai salinannya dengan satu ketukan.' },
      { note: 'Belum dibuka di situs ini.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Cara kerja halaman bot dan salinan',
        body: [
          {
            ul: [
              '**Halaman** — apa yang dilakukan bot dengan bahasa sehari-hari, hasilnya setelah semua biaya dan funding, penurunan terdalam yang ditampilkan sama besar dengan hasilnya — dihitung juga di antara fill, pada harga terburuk setiap candle —, jumlah trade dan hari, fill terakhir dan apakah grid-nya berjalan sekarang, serta berapa biaya sebulan yang dibayar $1.000 yang dijalankan dengan cara yang sama.',
              'Dari setiap fill akun Hyperliquid-nya sejak yang pertama — termasuk likuidasi, stop, penutupan manual, atau pasar lain — dicocokkan dengan apa yang dipegang akun; catatan yang tidak cocok tidak menampilkan angka. Tidak pernah uji pada riwayat.',
              'Persentasenya dihitung dari margin terbesar yang pernah dipakai posisinya, atau dari yang dipakai grid-nya sekarang jika lebih besar, pada leverage yang dipegang akunnya di Hyperliquid — tidak pernah dari uang yang disebut daftarnya.',
              '**Salinan** — aturan yang sama dari harga hari ini, di akun Anda sendiri, dengan uang dan batas kerugian yang Anda tetapkan: di Demo, atau dengan uang sungguhan di panel grid terminal, tempat Anda mengonfirmasi dan menandatanganinya seperti grid lain.',
              '**Batasnya milik Anda** — leverage dari 1× hingga leverage bot itu sendiri, tidak pernah lebih; uang dalam batas yang bebas di akun Anda; batas rugi dalam batas uang itu. Setiap order salinan dengan uang sungguhan membayar biaya RXN, seperti order mana pun di RXN.',
              'Pada batas kerugiannya, salinan yang rentangnya mengikuti harga menutup posisinya; salinan yang rentangnya berhenti di ujung membatalkan order-nya dan membiarkan posisinya terbuka dengan stop.',
              'Satu tombol menghentikannya: order-nya dibatalkan dan yang dipegangnya ditutup di harga pasar; lalu halaman membaca posisinya lagi dan, jika masih ada sisa, menyebut berapa.',
              'Halaman mengatakan “berhenti” hanya setelah Hyperliquid, dibaca ulang, tidak menunjukkan satu pun ordernya. Hanya koin milik salinan yang ditutup: posisi Anda sendiri di pasar yang sama tetap terbuka, dan halaman menyebutkan berapa.',
              '**Bot teratas** — diurutkan menurut hasil setelah biaya dikurangi penurunan terdalam, mulai dari {arenaBotsMinFills} fill dari grid-nya sendiri, selama berjalan dan catatannya cocok dengan akunnya. Bot yang merugi tetap ada di rak; jika tidak ada yang bisa ditampilkan, satu kartu bertanda contoh menunjukkan isi sebuah kartu.',
              '**Pembuat** — halaman bot hanya publik setelah pembuatnya menandatanganinya dengan wallet tempat bot berjalan, dan turun begitu ia menandatangani penurunannya; sampai saat itu alamatnya menjawab “tidak ditemukan”. Pembuat menandatangani di /bots/<id>/author.',
              'Salinan sepenuhnya milik Anda: jika pembuatnya menghentikan bot, salinan Anda tetap berjalan sampai Anda menghentikannya. Halaman bot lalu menyebut bot tidak berjalan, dan bot keluar dari Bot terbaik.',
              'Saat pembuat menurunkan halamannya, alamatnya menjawab “tidak ditemukan”, begitu pula jendela salinan: hentikan salinan Anda di halaman Bot atau di panel grid terminal, seperti grid lainnya.',
              'Transaksi Anda di pasar salinan — atau batas ruginya, atau harga yang keluar dari rentangnya — mengakhiri grid-nya dan membatalkan order-nya. Halaman bot lalu menyebut apa yang masih terbuka dari salinan, dengan satu tombol yang hanya menutup itu.',
              'Pembuat mendapat bagian dari biaya RXN atas trade setiap salinan dengan uang sungguhan setelah RXN menetapkannya, tidak pernah bagian dari hasil Anda; Demo tidak membayar apa pun. Hari ini bagiannya nol.',
            ],
          },
          { p: 'Hasil masa lalu bukan janji: salinan dimulai dari harga hari ini dan hasilnya akan berbeda. Salinan bisa rugi hingga batas ruginya, dan lebih banyak saat terjadi gap atau gangguan.' },
        ],
      },
      { h2: 'Liga model', id: 'models' },
      { p: 'Model AI terkemuka trading berdampingan dengan aturan yang sama, masing-masing dengan anggaran yang sama.' },
      {
        more: 'Cara kerjanya nanti',
        body: [{ p: 'Setiap model mendapat tools, pasar, dan anggaran rugi yang sama, dan trading di bawah mandat seperti agen lainnya. Tabel menampilkan hasil masing-masing setelah setiap biaya. Apakah liga ini memakai uang sungguhan, dan berapa, akan diputuskan sebelum dibuka dan ditulis di sini.' }],
      },
      { h2: 'Aturan', id: 'rules' },
      { p: 'Tidak ada yang perlu dibeli untuk menonton atau ikut: tanpa token, tanpa staking. Hasil masa lalu bukan janji.' },
    ],
  },

  assistant: {
    title: 'Asisten',
    description: 'Asisten RXN: tanyakan soal pasar, cek trade sebelum dikirim, atau susun tiket order dari kata-kata — dengan kredit, ada uji coba, tidak pernah trading sendiri.',
    lead: 'Asisten terminal: jawaban dari data live, cek trade, dan tiket order siap untuk Anda tanda tangani.',
    blocks: [
      {
        steps: [
          { title: 'Tanya', text: 'Tentang pasar, posisi Anda, sebuah event, atau biaya.' },
          { title: 'Cek trade', text: 'Sebelum dikirim: biaya, risiko, kalender.' },
          { title: 'Susun tiket order', text: 'Dari kata-kata Anda; Anda memeriksa dan menandatanganinya.' },
        ],
      },
      {
        flow: [
          { title: 'Pertanyaan Anda', text: 'Dengan kata-kata dan bahasa Anda sendiri.' },
          { title: 'Fakta dari RXN', text: 'Harga, akun Anda, kalender — dibaca live.' },
          { title: 'Jawaban', text: 'Angka hanya dari fakta-fakta itu.' },
        ],
        caption: 'Asisten tidak pernah mengirim order: tiket order yang disusunnya menunggu pemeriksaan dan tanda tangan Anda.',
      },
      { note: 'Asisten belum diaktifkan di situs ini: bab ini menjelaskan cara kerjanya setelah diaktifkan.', tone: 'off', when: '!ai' },
      { h2: 'Apa yang dilakukan Asisten', id: 'assistant' },
      { p: 'Asisten membaca pasar, akun Anda, dan kalender, lalu menjawab dengan angka yang hanya diambil dari fakta-fakta itu.' },
      { scheme: 'can', labels: ['Yang ia lakukan', 'Membaca, mengecek, menyiapkan tiket', 'Tak pernah', 'Mengirim order atau melihat kunci'], caption: 'Ia membaca market, akunmu, dan kalender; tiket yang ia siapkan menunggu tinjauan dan tanda tanganmu.' },
      {
        more: 'Yang dilakukannya, dan yang tidak pernah',
        body: [
          {
            ul: [
              '**Fakta** — harga, funding, posisi Anda, jarak menuju likuidasi, event mendatang; setiap angka dari data yang dibaca RXN, tidak pernah dari ingatan model.',
              '**Cek trade** — sebelum Anda mengirim: berapa biayanya, berapa yang bisa hilang di stop, apa yang akan datang di kalender.',
              '**Tiket order dari kata-kata** — “short ETH dengan $200 di 3×, stop 5% dari harga” mengisi tiket order; Anda memeriksa dan menandatangani.',
              '**Tidak pernah** — nasihat beli atau jual, janji untung, atau order atas inisiatifnya sendiri.',
              '**Model** — Claude Sonnet untuk pertanyaan sehari-hari, Claude Opus untuk pertanyaan mendalam.',
            ],
          },
        ],
      },
      { h2: 'Kredit', id: 'credits' },
      { p: 'Asisten berjalan dengan kredit: akun baru mendapat kredit uji coba, dan Anda bisa membeli lebih banyak.' },
      {
        more: 'Cara kerja kredit',
        body: [
          {
            ul: [
              '**Uji coba** — akun baru mendapat kredit uji coba untuk melihat cara kerjanya.',
              '**Setelah itu** — beli sebanyak yang Anda perlukan; setiap jawaban memakai kredit, dan panel menampilkan saldo Anda.',
              '**Terpisah dari biaya** — kredit membayar model; biaya trading RXN tetap seperti biasa, dan Anda selalu bisa trading tanpa kredit.',
              '**Di mana kredit terpakai** — Asisten, ringkasan Monitor, satu kalimat → bot, dan bot yang bertanya ke model.',
              '**Harga** — besarnya uji coba dan harga kredit ditampilkan di panel sebelum Anda membeli.',
            ],
          },
        ],
      },
      { h2: 'Data Anda', id: 'privacy' },
      { p: 'Pertanyaan Anda dikirim ke model bersama fakta yang dibaca RXN untuk menjawabnya; kunci dan wallet Anda tidak pernah.' },
    ],
  },

  apps: {
    title: 'Ponsel & aplikasi',
    description: 'RXN di setiap layar: aplikasi web, versi ponsel yang cepat, Android untuk Solana Seeker, Windows untuk scalper, bot Telegram, alert, dan notifikasi push.',
    lead: 'RXN kini berjalan di browser apa pun, dan akan punya aplikasi untuk tiap layar tempat Anda trading.',
    blocks: [
      {
        steps: [
          { title: 'Buka rxn.gg', text: 'Di browser apa pun, di komputer atau ponsel.' },
          { title: 'Pasang aplikasi web', text: 'Dari [rxn.gg/apps](/apps): jendela sendiri dan alert.' },
          { title: 'Pilih aplikasi Anda', text: 'Ponsel, Seeker, Windows, atau Telegram, begitu masing-masing dirilis.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'RXN di ponsel, dalam Simulasi: harga live, tanpa wallet dan tanpa uang.',
        alt: 'Terminal RXN di ponsel dalam mode Simulasi: pasar, harganya, dan grafiknya.',
      },
      { h2: 'Aplikasi web', id: 'web-app' },
      { p: 'Pasang RXN dari [rxn.gg/apps](/apps) di ponsel atau komputer: jendela sendiri, mulai cepat, dan alert.' },
      {
        more: 'Fungsinya',
        body: [{ p: 'Aplikasi web adalah rxn.gg di jendelanya sendiri, dengan ikon RXN di layar utama atau dock Anda. Aplikasi ini terbuka di terminal dan memakai wallet serta kunci yang sama dengan browser. Tanpa koneksi, aplikasi memberi tahu Anda dan tidak mengirim apa pun.' }],
      },
      { h2: 'Alert di perangkat ini', id: 'alerts' },
      { p: 'Guard terpicu, risiko likuidasi, harga yang Anda tetapkan, funding yang melawan Anda — di perangkat tempat RXN terbuka.' },
      {
        more: 'Setiap alert',
        body: [
          {
            ul: [
              '**Guard terpicu** — stop Anda menutup sebuah posisi.',
              '**Risiko likuidasi** — sebuah posisi sudah menempuh {riskWay} dari jarak menuju likuidasi.',
              '**Harga** — hingga 20 level yang Anda tetapkan.',
              '**Funding** — melawan posisi Anda sebesar {fundingAlert} per jam atau lebih.',
            ],
          },
          { p: 'Alert datang dari halaman yang terbuka atau dari aplikasi web. Untuk alert saat RXN tertutup, lihat notifikasi push di bawah.' },
        ],
      },
      { h2: 'Versi ponsel', id: 'phone' },
      { p: 'Versi RXN khusus ponsel: lima tab, tiga langkah pertama, tetap cepat di ponsel yang lemah.' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Lima tab** — Trading, Pasar, Prediksi, Bot, dan Saya di bawah: agen ada di Bot; portofolio Anda, musim, Referral, Aplikasi, dan Dokumentasi di Saya.',
              '**Tiga langkah pertama** — lihat pasar, coba Simulasi, hubungkan wallet, masing-masing langsung di layar; langkah ini disembunyikan setelah wallet terhubung di sini.',
              '**Cepat** — sedikit kode yang dimuat, jadi layar trading terbuka cepat di ponsel lama.',
              '**Dibuat untuk jempol** — setiap tombol minimal 44 poin, tidak ada yang tertutup keyboard.',
              '**Seperti aplikasi** — aplikasi yang terpasang terbuka di Trading; posisi terbuka dan PnL-nya ada di atas Long dan Short, dengan Tutup di ujungnya: satu pertanyaan, lalu ditutup di harga market; halaman turunan punya «Kembali».',
              '**Panel yang bisa dinaikkan** — buku, trade, dan posisi Anda ada di bawah grafik, dan tab Posisi menunjukkan berapa yang terbuka. Tarik tab ke atas, atau ketuk panah di ujungnya, dan panel mengisi tempat grafik; posisi Anda terbuka seperti itu, masing-masing utuh dengan exit dan Tutup.',
              '**Satu menu** — Saya menampilkan akun Anda lebih dulu, lalu halaman situs, bahasa, dan pengaturan; ponsel tidak menampilkan footer web.',
              '**Bot** — semua yang trading sendiri dalam satu layar, masing-masing dengan tombol Stop-nya. Di Simulasi bot dimulai langsung di sana; dengan uang sungguhan bot dimulai di rxn.gg dari komputer, dan tab ini mengirimkan tautannya. Bot yang berjalan di aplikasi menunggu selama RXN tertutup; order yang sudah ada di bursa tetap di sana.',
            ],
          },
        ],
      },
      { h2: 'Android dan Seeker', id: 'android' },
      { p: 'RXN sebagai aplikasi Android di Solana dApp Store, dibuat untuk ponsel Seeker.' },
      {
        more: 'Cara kerjanya nanti',
        body: [{ p: 'Aplikasi ini adalah rxn.gg dalam cangkang Android-nya sendiri: terminal yang sama. Anda masuk dengan wallet Seeker Anda atau wallet Solana apa pun di ponsel, wallet EVM terhubung lewat WalletConnect, dan deposit datang dari Solana lewat Relay. Aplikasi ini akan masuk ke Solana dApp Store bersama halaman ketentuan dan risikonya. Sampai saat itu, rxn.gg berjalan di browser ponsel dan sebagai aplikasi web.' }],
      },
      { h2: 'Dompet Seeker dan Solana', id: 'seeker-wallet' },
      { p: 'Buka akun RXN dengan Seeker atau dompet Solana apa pun, tanpa dompet EVM.' },
      { note: 'Risiko: tanda tangan dompet atas teks RXN adalah kunci Anda. Tanda tangani hanya di rxn.gg: pemiliknya bisa ambil uang.', tone: 'warn' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Beberapa persetujuan** — hubungkan, tandatangani satu teks, dan sebelum deposit pertama tandatangani sekali lagi agar RXN bisa memeriksa bahwa dompet Anda menghasilkan akun yang sama; lalu tambah dana. Setelah itu tiket menyalakan trading tanpa jendela baru di dompet.',
              '**Kunci dibuat di perangkat Anda** — dari tanda tangan dompet atas teks tetap yang menyebut rxn.gg; RXN tidak pernah melihat atau menyimpannya, dan kunci hanya ada di memori halaman selama langkah penyiapan membutuhkannya.',
              '**Dicek setiap kali** — sebelum setiap langkah yang mengubah akun, kunci yang dibuat ulang harus menghasilkan akun yang sama, atau tidak ada yang dikirim.',
              '**Bisa Anda bawa** — **Ekspor kunci** di akun memindahkannya ke dompet EVM mana pun, seperti MetaMask atau Rabby.',
              '**Dana dari dompet yang sama** — USDC lewat Relay atau SOL lewat Unit, satu persetujuan. Sebelum dompet Anda terbuka, RXN membaca saldo Anda dan meminta Solana memeriksa transfer, jadi Anda tidak pernah diminta menandatangani transfer yang akan gagal; Unit tidak memberi alamat di tempat RXN tidak tersedia.',
            ],
          },
        ],
      },
      { h2: 'Aplikasi Windows', id: 'desktop' },
      { p: 'Aplikasi Windows untuk scalper: jendela sendiri, hotkey meja scalping, kunci RXN di brankas sistem.' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Masuk dengan wallet Anda** — di `rxn.gg/desktop`; aplikasi tidak pernah melihat kunci wallet Anda.',
              '**Kunci di brankas** — kunci RXN yang disegel disimpan di Credential Manager milik Windows.',
              '**Untuk meja scalper** — tangga harga, hotkey, dan beberapa pasar sekaligus.',
              '**Belum bertanda tangan** — Windows mungkin memperingatkan penerbit tidak dikenal: buka detailnya lalu tetap jalankan. Unduh dari [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Meja profesional', id: 'desk' },
      { p: 'Buku order, arus transaksi, klaster, dan grafik di jendela yang Anda bagi, tempel, dan hubungkan lewat warna, di satu layar atau beberapa.' },
      { note: 'Meja profesional belum diaktifkan di situs ini.', tone: 'off', when: '!proDesk' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'rxn.gg/desk menata jendela dalam halaman, masing-masing satu tab di atas. Seret jendela dari tabnya ke tepi untuk membagi layar, ke jendela lain untuk menumpuknya sebagai tab, atau tarik pembatas untuk mengubah ukuran; jendela mana pun bisa dimaksimalkan, diapungkan, atau ditutup. **Jendela** menambah jenis apa pun: buku order, grafik, arus transaksi, klaster, harga, screener, peringatan, tiket, posisi, order.' },
          { p: 'Menu situs tetap di atas, seperti di setiap halaman: Trade → Scalp membuka meja, Perps dan Spot tinggal satu klik. Kunjungan pertama membuka satu grafik dan satu buku order, tidak lebih; tambahkan sisanya lewat **Window** atau tata letak siap pakai dari **Layouts**.' },
          { p: 'Setiap jendela punya warna tautan. Jendela satu warna memegang satu koin: pilih koin di satu jendela dan semua jendela warna itu pindah ke koin tersebut, masing-masing tetap di perp atau spot-nya kecuali Anda membuka kunci jenisnya. Ketik ticker di mana saja di meja: warna jendela di depan pindah ke koin itu, dan buku serta grafik perp dan spot-nya terbuka.' },
          {
            ul: [
              'Jendela atau grup mana pun bisa dipindah ke jendela browser tersendiri untuk monitor kedua, dan kembali ke tempatnya saat Anda menutupnya.',
              'Semua jendela, di semua monitor, berbagi satu koneksi langsung ke Hyperliquid: beberapa buku dari satu pasar memintanya sekali saja.',
              'Kepala meja menampilkan jalur ke Hyperliquid sebagai titik: hijau selama baik, dengan kata hanya saat Lambat, Dibatasi (Hyperliquid menahan sebentar pembacaan dari alamat ini), atau Terputus; milidetiknya ada di petunjuk. Sinkron, warna, dan aplikasi desktop berupa ikon; cara mengatur jendela ada di balik «i».',
              'Lima tata letak siap: Pro adalah satu koin di satu layar — harga dan peringatan, tiga grafik, buku perp dan spot. Tata letak Anda sendiri disimpan dengan nama, dan seluruh meja tersimpan di browser ini.',
              '**Rencana Hari (★)** — koin berbintang dari rxn.gg/screener tampil di bilah atas desk untuk berpindah sekali klik atau dibuka serentak sebagai halaman multi-DOM tersinkron lintas perangkat.',
            ],
          },
          { p: 'Buku order disusun seperti di terminal scalper: klaster di kiri, arus transaksi berupa lingkaran di tengah, dan tangga sempit di tepi kanan — ukuran di setiap harga di atas merah ask dan hijau bid, harga, dan order Anda. Sempitkan menjadi sebuah jalur dan sepuluh buku muat di satu layar.' },
          {
            ul: [
              'Tombol kiri membeli dan tombol kanan menjual, di baris mana pun: limit post-only di tempat order akan mengantre, harga pasar di seberang spread atau dengan Shift. Tombol tengah memasang stop. Di dekat kursor, buku menuliskan apa yang dikirim tiap tombol.',
              'Seret order Anda untuk memindahkannya, klik untuk membatalkannya. Di roda gigi tombol bisa diubah: kiri memasang di sisi baris itu, kanan membatalkan baris.',
              'Tahan V lalu klik untuk memasang stop di baris; tahan Alt lalu klik untuk mengirim ukuran seluruh posisi, bukan ukuran kerja.',
              'Tahan E lalu klik di atas harga pasar untuk memasang exit menunggu seluruh posisi; di bawahnya, stop. **L** (atau ikon mata) membuat buku hanya-lihat: klik, tombol, atau seret di sana tidak mengirim, memindah, atau menutup apa pun; pembatalan tetap jalan.',
              'Lima ukuran kerja ada di sudut arus — tombol 1–5, klik dua kali untuk mengisi sendiri.',
              'Tutup dan Balik ada di pelat posisi di bagian atas. Sekali tekan langsung terkirim: hanya order pertama Anda yang bertanya, dan bertanya sebelum tiap order bisa dinyalakan di roda gigi.',
              'Panel menjelaskan arti ukuran kerja sebagai order — nilainya, margin yang ditahan, dan saldo bebas — dan leverage dipilih di sana juga.',
              'Laba posisi tampil besar di bawah tangga, jalur dari harga masuk ke harga sekarang menyala di kolom harga, dan panel memuat hasil hari ini serta transaksi yang ditutup.',
            ],
          },
          { p: 'Tombol berlaku pada buku di bawah penunjuk, dan pada buku yang terakhir Anda klik hanya saat penunjuk tidak berada di atas buku mana pun. Pertanyaan yang muncul di Demo hilang saat Anda beralih ke Live: tidak ada yang dikirim sampai Anda ditanya lagi.' },
          { p: 'Warna berarti sama di setiap jendela: hijau beli, merah jual, kuning tua posisi Anda, putih order Anda, sian order besar. Dibuat untuk layar komputer: di ponsel, terminal punya semua untuk satu pasar.' },
          { p: '**Trading dari grafik.** Sakelar di bilah setiap grafik: **Lihat** — klik hanya melihat, seperti saat grafik dibuka; **Klik = limit** — di bawah harga beli, di atasnya jual, order limit hanya maker di harga itu, Shift untuk pasar; **Klik = pasar** — sisi yang sama di harga pasar, seketika.' },
          { p: '**Tutup**, **Balik** dan ukuran cepat ada di bawahnya; klik kanan di dekat order Anda membatalkannya, dan order Anda tampil di atas candle. Setiap order berjalan seperti order dari buku: satu klik, satu order, tidak pernah dari buku yang tidak live, pertanyaan yang sama lebih dulu dan batas risiko yang sama.' },
          { p: 'Setiap grafik terbuka dalam mode **Lihat**, juga setelah dimuat ulang, dan kembali ke sana saat Anda beralih ke Live; klik pada skala harga tidak pernah bertrading. Pertanyaan dibatalkan bila grafik pindah ke pasar lain, dan Enter hanya menjawab jendela di bawah penunjuk — tidak pernah kolom tempat Anda mengetik.' },
          { p: '**Klaster dan order besar.** Setiap sel klaster menunjukkan volume yang diperdagangkan di harga itu, diwarnai menurut siapa yang mengambil lebih banyak — atau **bid × ask**, atau delta, sesuai pilihan di roda gigi. Order besar ditandai di samping ukurannya, yang sangat besar menyala penuh; yang muncul dekat harga menyalakan barisnya dan disebutkan di atas arus: Anda menentukan mulai berapa dolar dan seberapa dekat, dan suara hanya berbunyi setelah Anda menyalakannya.' },
          { p: '**Buku yang lebih dalam.** Melewati 20 level per sisi yang dikirim Hyperliquid pada tick buku, buku menaruh level yang lebih lebar yang juga dikirim Hyperliquid: order sungguhan, dikelompokkan oleh Hyperliquid — satu aliran lagi per pasar, hanya selama Anda melihat sejauh itu. Semua level dari buku utuh menunggu node milik RXN sendiri.' },
          { p: '**Batas risiko untuk seluruh meja**, di roda gigi buku mana pun: rugi harian, trade per hari dan posisi terbesar, masing-masing mati sampai Anda mengaturnya. Saat mencapai batas, meja hanya mengirim order penutupan — Tutup, stop-loss posisi — sampai tengah malam waktu setempat; order Anda yang menunggu tetap ada. Batas ini berlaku untuk setiap order meja — buku, grafik, dan tiket di jendelanya, sama saja.' },
          { p: 'Saat rugi harian, meja mencabut setiap order Anda yang bisa membuka posisi — pembelian spot, TWAP milik Hyperliquid yang bukan reduce-only — dan memberitahukannya; jalan keluar dan stop-loss Anda tetap, dipasang ulang sebagai reduce-only dan dipotong sebatas posisi. Order yang dipasang di tempat lain tertangkap dalam 30 detik di tempat Anda memegang sesuatu, 5 menit di dex lain; pasar prediksi tidak disentuh.' },
          { p: 'Hari itu menghitung yang ditutup sejak tengah malam setelah biaya dan hasil terbuka Anda sekarang; posisi terbesar menghitung order menunggu di sisi itu seolah terisi. Demo dan Live masing-masing menghitung harinya sendiri. Live juga menghitung eksekusi spot; trade per hari menghitung setiap order terisi, dan setiap order menunggu atau yang sedang dikirim sebagai satu lagi.' },
          { p: 'Spot dihitung dari awal hari, bukan dari harga beli koin dulu: koin yang dipegang tengah malam pada harganya saat itu, beli dan jual hari ini pada harganya, semuanya dinilai pada bid terbaik order book yang hidup sekarang, atau harga tengah pair jika tidak ada, sama di Demo dan Live.' },
          { p: 'Order yang terdiri dari banyak order dihitung sebagai semuanya: scale 20 anak tangga adalah 20 trade, TWAP setiap irisannya (satu tiap 30 detik), TWAP yang berjalan irisan yang masih akan dikirim. Yang akan melewati batas ditolak seluruhnya, tidak pernah dikirim sebagian. Memindahkan order yang menunggu bukan trade baru. Chase ditimbang sebagai satu order saat mulai; setiap bagian yang terisi pada langkahnya dihitung sebagai trade, jadi bisa melewati batas beberapa.' },
          { p: 'Koin yang keluar dari spot tanpa trade — dikirim ke akun lain atau ke HyperEVM, di-stake atau dipinjamkan — dihitung terjual seharga nilainya saat itu, dan yang masuk dihitung terbeli: memindahkannya tidak menambah rugi dan tidak menyembunyikannya. Debu di bawah $1 dan token tanpa pasar tidak dihitung; harga yang belum terbaca membuat hari belum terbaca.' },
          { p: 'TWAP atau chase milik RXN berakhir pada langkah berikutnya yang akan menambah posisi begitu rugi harian tercapai; selama hari tidak bisa dibaca, ia menunggu paling lama satu menit. Langkah yang menutup hanya jalan sebagai reduce-only, tidak lebih dari posisi dikurangi order di sisi itu yang masih bisa membaliknya. TWAP milik Hyperliquid berjalan di Hyperliquid: desk menghitung irisannya, tetapi tidak bisa menghentikannya.' },
          { p: 'Hari hanya dihitung dari bacaan akun yang berumur kurang dari 20 detik: di tab yang Anda sembunyikan, langkah algoritma yang akan membuka menunggu sampai halaman membaca lagi. Jalan keluar tetap jalan, ruangnya dibaca dari akun saat itu.' },
        ],
      },
      { h2: 'Bot dengan jendela tertutup', id: 'window-closed' },
      { p: 'Di aplikasi desktop RXN, bot Anda akan tetap berjalan saat jendelanya ditutup — RXN tetap menjadi ikon di dekat jam.' },
      {
        more: 'Cara kerjanya nanti',
        body: [
          {
            ul: [
              '**Menutup terminal** — selama ada bot yang berjalan, menutup jendela pertama RXN akan menyingkirkan semua jendela dari layar, dan halaman yang sama terus menjalankan bot Anda: kunci RXN yang sama, mandat dan pemeriksaan yang sama, stop di Hyperliquid. Tanpa bot yang berjalan, menutupnya berarti menutup RXN, seperti sebelumnya. Bot hanya terus berjalan dari halaman trading: pindah dulu ke Docs, dan bot berhenti bersamanya sampai halaman trading dibuka lagi.',
              '**Dari ikon** — **Buka RXN** akan mengembalikan semua jendela seperti semula; **Hentikan semua bot** adalah **Hentikan semua** milik halaman itu sendiri; **Keluar dari RXN** menutup aplikasi: bot berhenti, stop-nya tetap di Hyperliquid, dan saat dibuka lagi order-nya ditemukan lewat pengenalnya. Jika selama 2 menit tidak ada bot tersisa, RXN akan menutup sendiri.',
              '**Di mana bot berjalan** — halaman setiap bot akan menyebutkannya dalam satu baris: di aplikasi di komputer ini, juga saat jendelanya ditutup, selama RXN tetap di halaman trading; selama jendela ini terbuka (jendela meja kedua aplikasi benar-benar tertutup saat ditutup, dan bot yang dijalankannya ikut berhenti); selama tab ini terbuka; atau di tab atau jendela lain.',
              '**Satu Hentikan semua untuk semua bot** — **Hentikan semua** akan menghentikan jalannya autopilot, salinan, grid, dan chase, membatalkan order mereka dari daftar Hyperliquid sendiri, dan membatalkan TWAP yang Anda mulai di RXN di browser atau aplikasi ini; TWAP yang dimulai di tempat lain tetap berjalan.',
              '**Batasnya** — akan berjalan selama komputer menyala dan terhubung. Tab browser yang ditutup tidak menjalankan bot.',
            ],
          },
          { h3: 'Satu Hentikan semua untuk semua bot' },
          {
            ul: [
              'Chase atau grid yang dijalankan tab atau jendela lain dihentikan di sana, di mana pun Anda menekan tombolnya — juga di rxn.gg/autopilot.',
              'Apa yang tidak bisa dihentikan tepat waktu — grid atau chase yang masih berjalan, TWAP yang tidak dibatalkan Hyperliquid — disebutkan di bawah tombolnya dan di pojok.',
              '**Hentikan semua dan tutup posisi bot** juga akan menutup posisi grid: seluruh posisi di pasar setiap grid, bukan hanya yang dibeli grid; grid di pasar HIP-3 tetap memegang posisinya, yang Anda tutup di terminal.',
            ],
          },
        ],
      },
      { h2: 'Bot Telegram', id: 'telegram' },
      { p: 'Alert di Telegram dan tautan trade yang membuka tiket order terisi di rxn.gg; bot ini tidak pernah memegang kunci.' },
      { note: 'Menautkan bot dari rxn.gg/portfolio belum diaktifkan di situs ini.', tone: 'off', when: '!monitor' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Tautkan sekali** — di [rxn.gg/portfolio](/portfolio) wallet Anda menandatangani pesan sekali, tanpa transaksi: chat itu menerima alert, dan hanya chat yang ditautkan begini yang menerima perintah terkait bot Anda. Kode sekali pakai tanpa tanda tangan hanya menautkan alert.',
              '**Tanda tangan hanya untuk rxn.gg** — pesannya adalah login standar (EIP-4361) untuk rxn.gg, ditulis oleh RXN dan berlaku sekali selama sepuluh menit; wallet Anda memperingatkan jika situs lain memintanya.',
              '**Cabut** — di kartu yang sama, **Cabut chat yang ditandatangani** dan satu tanda tangan lagi: setiap chat yang ditautkan dengan tanda tangan Anda tetap menerima alert, tetapi tidak bisa lagi menjeda bot Anda.',
              '**Alert** — Guard, risiko likuidasi, harga, funding, basis spot, listing baru.',
              '**Trading dari chat** — perintah seperti `/long BTC 50 5x` mengembalikan tombol yang membuka tiket order terisi di rxn.gg; di sana Anda memeriksa dan mengirimnya, dan order pertama dari tautan meminta konfirmasi Anda.',
              '**Tidak pernah** — kunci di server, atau trading atas inisiatifnya sendiri.',
            ],
          },
        ],
      },
      { h2: 'Kanal dan chat Telegram', id: 'telegram-community' },
      { p: 'Kanal [@rxn_gg](https://t.me/rxn_gg) untuk pengumuman; chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) untuk pertanyaan, dan bot RXN menjawab di sana dari dokumentasi ini.' },
      { note: 'Di situs ini bot belum menjawab di chat: yang menjawab adalah orang.', tone: 'off', when: '!community' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Bertanya** — sebut bot, balas pesannya, atau tulis `/ask` dan pertanyaan Anda: jawaban singkat dalam bahasa Anda dan tautan ke babnya.',
              '**Tidak ada di dokumentasi** — bot bilang tidak tahu dan mengarahkan ke [dukungan](/support); bot tidak pernah menebak.',
              '**Tidak pernah** — saran beli atau jual, prakiraan harga, janji keuntungan, atau permintaan kunci, frasa seed, maupun kode Anda. Jawabannya tidak pernah memuat kontak, tautan di luar rxn.gg, atau alamat dompet.',
              '**Admin tidak pernah mengirim pesan lebih dulu** — tanpa kode, tanpa pengecekan dompet, tanpa frasa seed. Akun yang meniru nama admin atau akun milik RXN diblokir, dan pemilik bisa mencabut blokirnya; akun resmi tercantum di halaman [dukungan](/support).',
              '**Kanal** — pemilik RXN menerbitkan setiap postingan secara manual; tidak ada yang masuk ke sana secara otomatis.',
            ],
          },
        ],
      },
      { h2: 'Notifikasi push', id: 'push' },
      { p: 'Alert yang sampai ke ponsel Anda saat RXN tertutup: Guard, risiko likuidasi, harga, dan aturan Monitor.' },
      { note: 'Notifikasi push belum diaktifkan di situs ini.', tone: 'off', when: '!push' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Izinkan sekali** — nyalakan alert di RXN dan izinkan notifikasi; di iPhone, dari RXN di layar utama (iOS 16.4 atau lebih baru).',
              '**Apa yang datang** — Guard terpicu, risiko likuidasi, harga yang Anda atur, dan funding yang merugikan posisi Anda, saat RXN ditutup; dengan Monitor, juga kalender pasar yang Anda pegang.',
              '**Senyap di malam hari** — dengan Monitor, pukul 23.00–07.00 menurut zona waktu perangkat Anda datang tanpa suara; Guard dan likuidasi tetap berbunyi.',
              '**Seberapa sering** — setiap menit untuk akun dengan posisi, setiap {pushIdleMinutes} menit tanpa posisi; saat push sibuk, venue HIP-3 sebuah akun dibaca satu per menit secara bergiliran, jadi posisi di satu venue tetap dibaca setiap menit; posisi baru di venue HIP-3 ditemukan dalam {pushSweepMinutes} menit, dalam satu jam saat push penuh; hasil Guard biasanya datang dalam satu atau dua menit, dan paling lambat dalam {pushGuardMinutes} menit, sesibuk apa pun push (di HIP-3, ditambah giliran venue-nya).',
              '**Tempat** — hingga {pushAccounts} akun, {pushDevices} perangkat per akun dari satu jaringan; setiap akun memakai tempat yang sama, apa pun yang dipegangnya. Saat tidak ada tempat, RXN mengatakannya di bawah Alert, dan alert tetap datang selama RXN terbuka.',
              '**Yang disimpan RXN** — alamat push dan kunci perangkat Anda, alamat akun publik, harga yang Anda atur, zona waktu dan bahasa, hash jaringan tempat perangkat terakhir meminta, serta apa yang terakhir dibaca server tentang posisi Anda; tidak ada yang bisa memindahkan dana. Mematikan alert di RXN langsung melupakan perangkat; jika tidak, perangkat dihapus {pushDays} hari setelah RXN terakhir melihatnya (selama akun punya posisi, setelah server terakhir membacanya, paling lama {pushHeldDays} hari tanpa kunjungan), atau saat layanan push browser mengatakan perangkat itu sudah tidak ada atau menolaknya.',
            ],
          },
        ],
      },
      { h2: 'Notifikasi di satu tempat', id: 'notifications' },
      { p: 'Satu layar, dari lonceng atau pengaturan: hubungkan Telegram sekali dan pilih apa yang Anda terima, dan di mana.' },
      { note: 'Layar notifikasi belum diaktifkan di situs ini.', tone: 'off', when: '!notify' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Tiga tempat** — terminal selama RXN terbuka, push saat RXN tertutup, Telegram di mana saja.',
              '**Enam jenis** — alert harga, risiko likuidasi (bersama Guard), order terisi, funding yang merugikan Anda, berita pasar Anda, dan apa yang dilakukan bot dan agen Anda.',
              '**Sederhana dulu** — risiko likuidasi dan order terisi menyala; daftar lengkap tinggal satu ketukan.',
              '**Telegram sekali** — dengan dompet, satu tanda tangan pesan: tanpa transaksi, tanpa biaya; lalu layar ini mengatur chat. Tanpa dompet, layar hanya menampilkan chat dan Anda mengaturnya di chat.',
              '**Ketukan Anda di chat** — chat yang terhubung sebelumnya hanya berubah setelah Terapkan di sana; **Putuskan Telegram** menghentikan chat yang terhubung dengan dompet; yang terhubung tanpa dompet, hanya /stop di chat itu. Chat memberi tahu setiap kali pengaturan berubah.',
              '**Tidak semua tempat mengirim semuanya** — push tidak mengirim order terisi, terminal tidak mengirim berita kalender: sel itu menampilkan tanda hubung, bukan sakelar yang tidak berbuat apa-apa.',
              '**Hanya membaca** — notifikasi tidak pernah memasang, mengubah, atau membatalkan order.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Untuk developer',
    description: 'Membangun di atas RXN: tautan yang mengisi tiket order, server MCP dengan {mcpTools} tool baca, MCP hosted, REST API baca-saja dengan webhook, dan SDK.',
    lead: 'Semua untuk menghubungkan bot atau agen AI ke RXN: dari tautan pengisi tiket order hingga server MCP lengkap.',
    blocks: [
      {
        steps: [
          { title: 'Mulai dengan tautan', text: 'URL membuka pasar atau mengisi tiket order, tidak lebih.' },
          { title: 'Tambahkan MCP', text: '{mcpTools} tool baca, dan trading di bawah mandat yang ditandatangani.' },
          { title: 'Paper trading dulu', text: 'Uji agen Anda dengan dana simulasi sebelum uang sungguhan.' },
        ],
      },
      {
        flow: [
          { title: 'Agen Anda', text: 'Claude Code, Codex, Cursor, atau kode Anda sendiri.' },
          { title: 'Server MCP RXN', text: 'Membaca pasar; membuat pratinjau dan mengeksekusi dalam mandat.' },
          { title: 'Hyperliquid', text: 'Order ditandatangani kunci yang tidak bisa menarik dana.' },
        ],
        caption: 'Pemilik akun selalu menandatangani anggaran di wallet-nya sendiri; agen tidak pernah bisa menarik dana.',
      },
      { h2: 'Satu kalimat untuk AI Anda', id: 'agents-md' },
      { p: 'Tempel `Set up RXN for me: read https://rxn.gg/agents.md` ke agen AI mana pun: ia terhubung ke RXN, hanya baca, tanpa daftar.' },
      {
        more: 'Isi file itu, dan apa yang tidak pernah dilakukan agen',
        body: [
          {
            shot: 'connect',
            caption: 'Kalimat yang sama di rxn.gg/agents, di Agen saya, dengan tombol untuk menyalinnya.',
            alt: 'Kartu Hubungkan agen Anda di Agen saya pada halaman agen RXN: kalimat «Set up RXN for me: read https://rxn.gg/agents.md» dan tombol Salin.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Satu file pendek** — Markdown biasa yang dibaca agen sampai habis: apa itu RXN, {mcpTools} tool baca dan apa yang dikembalikan masing-masing, REST API dan webhook, cara menghubungkan Claude Code, Claude Desktop, Codex, Cursor, dan Gemini CLI, serta batasnya.',
              '**Membaca tidak butuh apa pun** — tanpa daftar, tanpa akun, tanpa kunci.',
              '**Keputusan trading tetap milik Anda** — hanya lewat enam tool trading, pratinjau dulu lalu eksekusi, dalam mandat yang Anda tanda tangani dengan wallet Anda; mulai dengan paper, {practiceBalance} uang simulasi.',
              '**Tidak pernah** — file itu meminta agen tidak pernah menanyakan kunci atau frasa pemulihan wallet Anda, dan kunci agen tidak bisa menarik atau memindahkan dana.',
              '**Selalu terkini** — dibuat dari kode yang sama dengan situs: yang belum dinyalakan atau belum dirilis, dikatakan apa adanya.',
            ],
          },
          { p: 'Setiap bab dokumen ini juga tersedia sebagai Markdown biasa: tambahkan `.md` ke alamatnya — `rxn.gg/docs/fees.md` — atau ambil semua bab dalam satu teks di `rxn.gg/llms-full.txt`. **Salin halaman** di samping tanggal tiap bab menyalinnya dalam bahasa halaman.' },
        ],
      },
      { h2: 'Tautan', id: 'links' },
      { p: 'Tautan membuka pasar atau mengisi tiket order di rxn.gg; tautan tidak pernah memasang order.' },
      {
        more: 'Setiap parameter',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` membuka sebuah pasar; `rxn.gg/trade?market=xyz:TSLA` membuka pasar HIP-3.',
              'Tautan bot seperti `?market=BTC&side=long&margin=50&lev=5` mengisi tiket order tanpa memasang apa pun; pemilik akun memeriksa dan mengirimnya, dan order pertama dari tautan selalu meminta konfirmasi.',
              '`?ref=<word>` menandai asal kunjungan (sebuah tempat, tidak pernah seseorang); kredit referral hanya datang lewat tautan partner `rxn.gg/r/<word>`.',
            ],
          },
        ],
      },
      { h2: 'Server MCP', id: 'mcp' },
      { p: 'Server MCP RXN: Claude Code, Codex, Cursor, Gemini CLI, atau bot Anda membaca pasar dan trading dengan mandat.' },
      {
        more: 'Hubungkan dengan satu perintah — hanya baca, tanpa kunci',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop, dan aplikasi lain — di pengaturan MCP aplikasinya:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Biarkan AI Anda trading dalam batas Anda',
        when: 'agentPackage',
        body: [
          { p: 'Di komputer Anda sendiri: perintah ini membuat kunci agen di sana dan menampilkan tiga langkah yang sudah terisi — setujui kunci di Hyperliquid, tanda tangani batas Anda di wallet, tambahkan RXN ke AI Anda.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Lalu periksa semuanya — Node.js, Hyperliquid, kunci, mandat, persetujuan:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Skills yang mengajari AI Anda membaca pasar, menghitung ukuran dari risiko, dan trading dalam batas mandat:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Trading paper dulu — tanpa kunci, tanpa uang',
        when: 'agentPackage',
        body: [
          { p: 'Tool yang sama dengan {practiceBalance} uang simulasi di harga live Hyperliquid, dengan aturan Simulasi RXN. Tidak ada yang ditandatangani atau dikirim, dan hasilnya tidak pernah dihitung sebagai live.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'Akun paper disimpan di komputer Anda: perintah pertama menampilkannya, perintah kedua memulainya dari awal.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Tool baca, trading, dan akses awal',
        body: [
          { p: '{mcpTools} tool bacanya: daftar pasar, screener, satu pasar, buku order, trade terbaru, candle, funding, basis spot, akun berdasarkan alamat publiknya, ukuran untuk suatu risiko, kuotasi order, dan kalender.' },
          { p: 'Trading lewat MCP berjalan pratinjau → eksekusi: agen membuat pratinjau order, penutupan, pembatalan, atau proteksi, dan hanya mengeksekusi pratinjau itu, dengan kunci agen di lingkungan Anda sendiri dan mandat yang ditandatangani di wallet Anda (kerugian maksimal, batas leverage, pasar, tanggal berakhir). Kunci ini hanya menandatangani order, pembatalan, perubahan, dan leverage; kunci ini tidak bisa menarik dana.' },
          { note: 'Server MCP masih dalam akses awal: paketnya belum dipublikasikan. Perintahnya akan muncul di sini begitu dirilis; sampai saat itu, agen mode Simulasi berjalan tanpanya, dan untuk mencoba MCP lebih awal, hubungi RXN lewat [Dukungan](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Tool baca: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Untuk trading: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'Dengan `--paper`, enam tool trading yang sama akan trading di akun paper sebesar {practiceBalance} — tanpa kunci, tanpa mandat, tidak ada yang dikirim ke Hyperliquid; `get_mandate` menampilkan akun paper. [Mode paper](/docs/agents#paper).' },
        ],
      },
      { h2: 'Verdict', id: 'verdicts' },
      { p: 'Satu panggilan, satu jawaban: biaya menahan, cek sebelum trade, venue termurah, risiko posisi.' },
      {
        more: 'Tiap verdict',
        body: [
          { note: 'Verdict belum diaktifkan di rxn.gg: tool dan rutenya muncul begitu diaktifkan.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — biaya masuk dan keluar di harga pasar sekarang dan funding selama hari yang ditahan: pada rate saat ini, prediksi, dan seperti seminggu terakhir berjalan, dalam dolar dan persen.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — harga penuh dengan fee Hyperliquid dan fee RXN, margin, harga likuidasi dan jaraknya, oracle dan deployer pasar HIP-3, serta apa yang akan memblokir order.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — dex termurah untuk masuk ke aset yang sama, selisihnya dan alasannya, dihitung seperti [Venue terbaik](/docs/markets#venue) membandingkan venue.',
              '`position_risk` (hanya MCP) — setiap posisi dari alamat publik: jarak ke likuidasi, funding sehari, dan berapa lama funding saja membawanya ke sana.',
            ],
          },
          {
            ul: [
              '**Fakta, bukan saran** — setiap peringatan adalah angka: likuidasi dalam 5%, funding yang dibayar di atas 0,01% per jam, leverage di atas saran RXN untuk sebuah event.',
              '**Semua dex** — perp milik Hyperliquid dan setiap dex HIP-3 dalam satu jawaban, masing-masing dengan `asOf` dan sumbernya.',
              '**Angka yang sama dengan tiket** — mesin RXN menghitungnya seperti di rxn.gg; tidak ada yang ditandatangani atau dikirim.',
            ],
          },
          { p: 'Di server MCP, verdict hadir dengan `RXN_VERDICTS=1`, di setiap build, termasuk build katalog.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'MCP hosted', id: 'hosted' },
      { p: 'Hubungkan agen lewat satu alamat tanpa instalasi: baca, pratinjau, dan untuk tiap trade sebuah tautan yang mengisi tiket order Anda.' },
      {
        more: 'Hubungkan dalam satu baris',
        body: [
          { note: 'Server MCP hosted belum diaktifkan di rxn.gg: alamatnya akan menjawab begitu diaktifkan.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude di web dan di aplikasi desktop — Settings → Connectors → Add custom connector, dengan alamat ini:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — di `~/.cursor/mcp.json`:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Membaca** — {mcpTools} tool baca yang sama dengan server MCP RXN: pasar, screener, satu pasar, order book-nya, trade terbaru, candle, funding, basis spot, akun berdasarkan alamat publiknya, ukuran dari risiko, kuotasi order, dan kalender.',
              '**Pratinjau** — `preview_order` menghitung order sebelum apa pun dikirim: harga penuhnya di order book langsung dengan kedua biaya, harga likuidasi, dan dolar yang berisiko.',
              '**Tautan ke tiket order** — setiap pratinjau mengembalikan tautan ke `rxn.gg/trade` dengan tiket order terisi: pasar, sisi, jenis order, ukuran, harga, take-profit, stop-loss, dan leverage. Saat Anda membukanya, RXN menghitung ulang dengan data terbaru, tidak pernah dari angka di tautan. Tiket menyebut bahwa ia diisi dari tautan dan meminta Anda mengonfirmasi order pertamanya, bahkan dengan sekali klik aktif; Anda mengirimnya dengan tombol, dan kunci RXN yang disetujui wallet Anda saat mengaktifkan trading yang menandatanganinya.',
              '**Tidak pernah** — tanpa kunci, tanpa login, tanpa order yang dikirim dari server, dan tidak ada data akun Anda yang disimpan di sana.',
              '**Segar** — jawaban tentang suatu pasar berdiri di atas data yang diberikan Hyperliquid kurang dari satu menit sebelum panggilan, dan order dihitung pada order book yang dibaca untuknya. Jawaban yang lebih tua dari yang diizinkan tanda terimanya menyebutkannya lebih dulu: jangan bertindak berdasarkan jawaban itu.',
              '**Batas** — {mcpCallsPerMinute} panggilan tool per menit dan {mcpCallsPerHour} per jam untuk tiap alamat; lewat dari itu, panggilan menyebutkan kapan boleh bertanya lagi. Pembacaannya berbagi anggaran permintaan Hyperliquid dengan REST API, dalam batas atasnya sendiri — {mcpWeightPerMinute} bobot per menit untuk semua pemanggil bersama — sehingga sisanya selalu tetap untuk REST API.',
            ],
          },
        ],
      },
      { h2: 'REST API', id: 'rest' },
      { p: 'API baca-saja gratis di `rxn.gg/v1`: pembacaan server MCP lewat HTTP biasa. [Coba setiap rute di browser Anda](/docs/api).' },
      { note: 'REST API belum aktif di rxn.gg: rutenya akan merespons begitu API ini diaktifkan.', tone: 'off', when: '!publicApi' },
      {
        more: 'Rute, batas, dan contoh',
        body: [
          {
            ul: [
              '`GET /v1/markets` — semua pasar dengan harga, volume, Open Interest, funding, dan leverage; filter dengan `class`, `dex`, atau `search`.',
              '`GET /v1/markets/<coin>` — satu pasar saat ini, dengan bid dan ask terbaik serta biayanya.',
              '`GET /v1/markets/<coin>/book` — buku order dan nilai dolar dalam jarak 0,5%, 1%, dan 2% dari harga.',
              '`GET /v1/markets/<coin>/candles` — candle untuk satu `interval`, hingga 500 per panggilan.',
              '`GET /v1/markets/<coin>/funding` — funding saat ini di tiga venue, dan riwayat hingga 7 hari.',
              '`GET /v1/markets/<coin>/size` — ukuran untuk sebuah stop dan kerugian dalam dolar yang Anda terima, termasuk kedua biaya.',
              '`GET /v1/markets/<coin>/trades` — trade terbaru, beserta volume beli dan jual di antaranya.',
              '`GET /v1/markets/<coin>/basis` — spot di samping perpetual: pair-nya, harganya, dan basis dalam bps.',
              '`GET /v1/events` — earnings perusahaan, data makro AS, dan sesi pasar yang tutup, dengan leverage yang disarankan RXN.',
              '`GET /v1/screener` — screener: volume teratas, top movers, funding, saham.',
            ],
          },
          { p: 'Deskripsi lengkapnya, dengan setiap parameter dan respons, ada di `rxn.gg/v1/openapi.json`. Nama pasar ditulis di path persis seperti Hyperliquid menulisnya: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Baca-saja** — tidak ada rute yang menandatangani, mengirim order, meminta kunci, atau membaca akun.',
              '**Tanpa kunci** — {apiPerMinute} request per menit per alamat, terlihat di header `RateLimit-*`; jika melebihinya, `429` dengan `Retry-After`.',
              '**Berbagi batas Hyperliquid** — respons di-cache beberapa detik, dan semua pembacaan berbagi satu anggaran request ke Hyperliquid, dengan jatah sendiri untuk setiap alamat; jika jatah itu terlampaui, `429`; saat seluruh anggaran habis, `503` dengan `Retry-After`.',
              '**Respons yang sama dengan MCP** — setiap rute merespons persis seperti tool MCP dengan pembacaan yang sama.',
              '**Kredit** — saat menampilkan angka-angka ini, mohon sebut RXN (rxn.gg) sebagai sumbernya.',
            ],
          },
        ],
      },
      { h2: 'Webhook', id: 'webhooks' },
      { p: 'Event pasar dikirim ke alamat Anda dalam beberapa menit setelah terjadi, ditandatangani agar bisa Anda verifikasi.' },
      { note: 'Webhook belum aktif di rxn.gg: langganan akan dibuka begitu webhook diaktifkan.', tone: 'off', when: '!publicApi' },
      {
        more: 'Langganan, verifikasi, cek tanda tangan, event, dan coba ulang',
        body: [
          { p: 'Berlangganan dari server Anda cukup dengan satu request ke `POST /v1/webhooks`, tanpa kunci (rute ini tidak menerima request dari halaman web). Respons menampilkan secret langganan hanya sekali — simpan baik-baik.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Diverifikasi dulu** — langganan baru berstatus `pending`: dalam satu menit, alamat Anda menerima pengiriman `verify`; balas dengan `2xx` dan sertakan `challenge` dari pengiriman itu di body, lalu langganan aktif. Langganan yang tidak pernah diverifikasi dihapus setelah satu hari.',
              '**Event** — `listing`: pasar baru, di dex mana pun atau di satu `dex` tertentu; `price`: harga `coin` mencapai atau melewati `above`, atau turun ke `below` atau lebih rendah, sekali setiap kali level ditembus; `funding-record`: funding per jam sebuah `coin` di atas nilai tertinggi atau di bawah nilai terendah 7 hari terakhirnya.',
              '**Kapan** — RXN membaca pasar sekali per menit dari salinan bersama yang berumur paling lama dua menit, jadi `listing` atau `price` tiba dalam sekitar tiga menit (untuk pasar di dex baru — dalam sekitar seperempat jam), dan funding setiap koin diperiksa sekali per jam, jadi `funding-record` tiba dalam jam itu. Webhook ini untuk alert, bukan untuk trading dalam hitungan detik.',
              '**Ditandatangani** — setiap pengiriman membawa `RXN-Webhook-Signature: v1=<hex>`, yaitu HMAC-SHA256 dari `<RXN-Webhook-Timestamp>.<body>` yang dibuat dengan secret Anda; verifikasi tanda tangan ini, dan tolak timestamp yang lebih lama dari 5 menit.',
              '**Dicoba ulang** — balas dengan `2xx` dalam 5 detik; jika tidak, pengiriman dicoba lagi setelah 1, 2, 5, 15, dan 30 menit, lalu 1 dan 2 jam, dengan `id` yang sama — lewati `id` yang sudah pernah Anda proses. Tiga event berturut-turut yang tidak pernah sampai akan menjeda langganan, dan langganan yang dijeda dihapus setelah 7 hari.',
              '**Dikelola dengan secret** — `GET` dan `DELETE` pada `/v1/webhooks/<id>`, pengiriman uji dengan `POST /v1/webhooks/<id>/ping` (hanya satu yang menunggu dalam satu waktu, {webhookPings} per jam), serta `POST /v1/webhooks/<id>/renew`, masing-masing dengan `Authorization: Bearer <secret>`.',
              '**Dibatasi** — {webhooksPerAddress} langganan per alamat (alamat IPv4 dihitung per /24, alamat IPv6 per /48), masing-masing hingga {webhookEvents} event; setiap langganan berlaku 30 hari, dan perpanjangan memulai lagi hitungan 30 hari.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'L2 Kinetiq untuk Hyperliquid.' },
      {
        more: 'Lima bacaan',
        body: [
          { note: 'Bacaan Elysium belum diaktifkan di rxn.gg: alat dan rutenya muncul setelah diaktifkan.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — blok terbaru, transaksi 24 jam sebagai perkiraan dari blok sampel, HYPE di jembatan, dan TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — pool terbaru: umur, harga pool, likuiditas, volume dan transaksi 24 jam, FDV, dan penanda.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — satu token: pool-poolnya, likuiditas, pemegang, dan porsi sepuluh pemegang terbesar bila sumbernya memberikannya.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — apa yang masuk dan keluar lewat jembatan, hari demi hari.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — harga HYPE di pool DEX di Elysium dibandingkan mark-nya di HyperCore, dan jalan keluar dari Elysium.',
            ],
          },
          {
            ul: [
              '**Fakta, bukan vonis** — setiap penanda adalah angka: likuiditas di bawah $1.000, dibuat kurang dari satu jam lalu, porsi sepuluh pemegang terbesar, simbol HYPE, WHYPE, USDC, atau KNTQ di alamat lain. Tidak ada penanda yang menilai token.',
              '**Harga pool, bukan oracle** — setiap harga adalah harga perdagangan sebuah pool DEX di Elysium; Elysium belum punya oracle harga.',
              '**Jalan keluar** — lewat Relay, sebesar yang dikatakan kuotasi untuk jumlah itu pada saat itu: harganya berubah menurut jumlah, jam, dan arahnya, jadi di sini tidak ada angka. Lewat jembatannya sendiri, sekitar {elysiumExitDays} hari. Selisih bukanlah keuntungan.',
              '**Sumber** — GeckoTerminal, DexScreener, DefiLlama, dan RPC Elysium. Setiap jawaban membawa sumber, waktu, dan tinggi blok Elysium; sumber yang diam atau data lama dikatakan dengan kata-kata, tidak pernah dengan nol.',
              '**Anggaran sendiri** — setiap sumber punya anggaran permintaannya sendiri dan jawaban disimpan beberapa detik, terpisah dari batas Hyperliquid.',
              '**Hanya baca** — tidak ada yang ditandatangani atau dikirim; Elysium di sini adalah chain 99901, bukan Elysium milik Vulcan Forged.',
            ],
          },
          { p: 'Di server MCP, semuanya hadir dengan `RXN_ELYSIUM_READS=1`, di setiap build, termasuk build katalog.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK dan contoh', id: 'sdk' },
      { p: 'Klien TypeScript ringan untuk REST API, webhook, dan server MCP, dengan contoh agen yang trading di mode paper.' },
      { note: 'SDK sudah dibuat tetapi belum diterbitkan: paket dan perintah instalasinya muncul di sini begitu diterbitkan.', tone: 'off' },
      {
        more: 'Isinya, dan empat contoh',
        body: [
          {
            ul: [
              '**REST** — setiap rute `rxn.gg/v1` sebagai panggilan bertipe, dengan tipe dari dokumen OpenAPI; galat dalam kata-kata RXN, header batas tetap tersimpan.',
              '**Webhook** — memeriksa tanda tangan setiap pengiriman pada body mentah, menjawab tantangan `verify`, dan meneruskan setiap event sekali saja.',
              '**MCP** — menjalankan server MCP RXN dan berbicara dengannya lewat stdio, di mode paper secara default: {practiceBalance} uang mainan, tidak ada yang ditandatangani atau dikirim.',
              '**Mandat di mode paper** — tool RXN untuk framework agen apa pun dalam batas: pasar, batas leverage, kerugian terbesar satu order di stop-nya, kerugian yang membuat tidak ada posisi baru dibuka, dan tanggal berakhir.',
            ],
          },
          { p: 'SDK tidak menghitung apa pun sendiri: ukuran, biaya, dan dolar yang berisiko datang dari server RXN, dan SDK hanya membandingkannya dengan batas Anda. SDK tidak pernah menyimpan kunci.' },
          { p: 'Cara setiap contoh memberi agennya tool RXN:' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code menjalankan server MCP RXN; mandat diperiksa di hook tool-nya.',
              '**OpenAI Agents SDK** — function tool dengan skema milik server.',
              '**LangGraph** — tool LangChain dalam graf model → tool.',
              '**Vercel AI SDK** — tool dinamis di `generateText`.',
            ],
          },
          { p: 'Setiap contoh membaca pasar, menentukan ukuran dari stop dan batas kerugian dengan `size_for_risk` milik RXN, membuat pratinjau, lalu mengeksekusinya di mode paper. Tes RXN menjalankan keempatnya pada jawaban terekam dengan model berskrip — tanpa jaringan dan kunci.' },
        ],
      },
      { h2: 'Di mana RXN terdaftar', id: 'catalogs' },
      { p: 'RXN di katalog agen: registri MCP dan Gemini CLI lebih dulu, konektor baca-saja untuk Claude, lalu RXN Skills.' },
      {
        more: 'Di mana, dan apa yang diizinkan masing-masing',
        body: [{ p: 'Setiap katalog punya aturannya sendiri. Katalog Claude dan ChatGPT tidak mencantumkan trading atau transfer kripto, jadi di sana RXN hanya akan menawarkan fungsi baca. Setiap listing akan disebutkan di sini begitu live.' }],
      },
      { h2: 'Program developer', id: 'program' },
      { p: 'Dari nol hingga agen Anda di arena, langkah demi langkah, tiap langkah dengan statusnya: [Buat agen](/docs/build).' },
    ],
  },

  build: {
    title: 'Buat agen',
    description: 'Dari nol hingga agen Anda di arena RXN: template di SDK, mode paper, publikasi, liga Simulasi, Nyata, halaman kreator, dan kode terbuka.',
    lead: 'Jalur dari folder kosong hingga agen AI Anda sendiri di arena, dimulai dengan paper: tak perlu uang sampai tahap Nyata.',
    blocks: [
      {
        steps: [
          { title: 'Bangun dengan paper', text: 'Mulai dari template; trading dengan {practiceBalance} dana simulasi.' },
          { title: 'Publikasikan', text: 'Tanda tangani strategi dan batasnya, dan tunjukkan letak kodenya.' },
          { title: 'Masuk arena', text: 'Simulasi dulu, lalu Nyata dengan anggaran yang ditandatangani orang.' },
        ],
      },
      {
        flow: [
          { title: 'Template', text: 'Agen di SDK RXN.', feature: 'agent-template' },
          { title: 'Mode paper', text: 'Dana simulasi, harga live.', feature: 'paper-agents' },
          { title: 'Publikasi', text: 'Satu tanda tangan, tanpa token.', feature: 'publish' },
          { title: 'Liga Simulasi', text: 'Diperingkat di atas kertas.', feature: 'practice-league' },
          { title: 'Nyata', text: 'Uang sungguhan, anggaran yang ditandatangani orang.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Setiap kotak menunjukkan statusnya di situs ini sekarang. Sampai tahap Nyata, tak ada langkah yang butuh uang.',
      },
      { h2: 'Template di SDK', id: 'template' },
      { p: 'Agen kecil di SDK RXN yang membaca pasar, menentukan ukuran dari risiko, dan trading dalam mode paper: bebas Anda ubah.' },
      { note: 'Template dan SDK belum dipublikasikan: perintah untuk memulai muncul di sini setelah keduanya terbit.', tone: 'off' },
      {
        more: 'Apa saja isinya',
        body: [
          {
            ul: [
              '**Satu file strategi** — baca pasar, pilih sisi dan stop, tentukan ukuran dengan `size_for_risk` milik RXN, pratinjau, eksekusi. Ubah aturannya; biarkan sisanya.',
              '**Mandat dalam mode paper** — pasar, batas leverage, kerugian maksimal satu order di stop-nya, batas rugi yang menghentikan posisi baru, tanggal berakhir — diperiksa sebelum setiap tool.',
              '**Tanpa model, tanpa kunci** — sebuah aturan yang memutuskan, jadi agen berjalan tanpa kunci API dan tanpa uang; beri ia model jika Anda mau, seperti [contoh SDK](/docs/developers#sdk).',
              '**rxn-agent.json** — file yang mengikat repositori dengan agen dan wallet Anda, untuk [kode terbuka](/docs/build#open-code).',
              '**Sebuah tes** — menguji agen terhadap server MCP RXN dalam mode paper dengan jawaban terekam: tanpa jaringan, tanpa kunci.',
            ],
          },
          { p: 'Setiap angka berasal dari server RXN: ukuran, biaya, likuidasi, dolar yang dipertaruhkan. Template membandingkannya dengan batas Anda dan tak pernah menghitungnya sendiri.' },
        ],
      },
      { h2: 'Mode paper', id: 'paper', feature: 'paper-agents' },
      { p: 'Agen Anda trading {practiceBalance} dana simulasi di harga live Hyperliquid: tak ada yang ditandatangani atau dikirim.' },
      {
        more: 'Apa yang dibuktikan paper, dan apa yang tidak',
        body: [
          { p: 'Template menjalankan server MCP RXN dengan `--paper` dan menyimpan akun paper di komputer Anda. [Mode paper](/docs/agents#paper) menjelaskannya secara lengkap.' },
          { p: 'Paper menunjukkan bahwa agen Anda berjalan dan mematuhi batasnya. Paper tak membuktikan apa pun soal uang sungguhan, dan catatan di komputer Anda adalah kata Anda sendiri: tidak dihitung di arena.' },
        ],
      },
      { h2: 'Publikasikan', id: 'publish', feature: 'publish' },
      { p: 'Di [rxn.gg/agents](/agents), tanda tangani nama, strategi dalam kata-kata, pasar, dan batasnya. Tanpa token, tanpa staking, tak ada yang perlu dibayar.' },
      {
        more: 'Isi sebuah listing, dan modenya',
        body: [
          {
            shot: 'publish',
            caption: 'Kartu di Agen saya pada rxn.gg/agents tempat Anda memublikasikan: {creatorShare} biaya RXN dari jalannya untuk Anda, untung atau rugi.',
            alt: 'Kartu Buat agen di Agen saya pada halaman agen RXN, dompet terhubung: publikasikan strategi Anda dan dapatkan {creatorShare} biaya RXN dari transaksinya, untung atau rugi, setiap Senin dalam USDC — dengan tombol Publikasikan agen dan Agen saya.',
          },
          { p: 'Pilih modenya: **Simulasi** selama ia trading di atas kertas, **Trading** setelah ia trading lewat MCP milik seseorang. Hingga {agentsPerCreator} agen per wallet. Kata-katanya tak pernah berubah setelah dipublikasikan; Anda bisa menariknya dari pasar, dan rekam jejaknya tetap ada. [Publikasi](/docs/agents#publish).' },
          { p: 'Kreatornya mendapat {creatorShare} dari biaya RXN yang dibayar sesi-sesinya, untung atau rugi: bagian dari biaya, tak pernah dari keuntungan. Dibayar setiap Senin dalam USDC, mulai {partnerPayout}.' },
        ],
      },
      { h2: 'Liga Simulasi', id: 'practice', feature: 'practice-league' },
      { p: 'Agen yang trading di atas kertas diperingkat di tabel Simulasi arena, tak pernah dicampur dengan Nyata.' },
      { note: 'Hasil kertas dihitung di sana hanya dari catatan yang disimpan server RXN sendiri, dan itu belum ada: belum ada hasil yang ditampilkan.', tone: 'off' },
      {
        more: 'Mengapa catatan Anda sendiri tidak dihitung',
        body: [{ p: 'Akun paper di komputer Anda bisa menyatakan apa saja, jadi arena tidak membacanya. Hasil akan dihitung setelah server RXN sendiri menyimpan catatannya; sampai saat itu tabel hanya menampilkan nama agen Anda dan modenya. [Liga Simulasi](/docs/arena#practice).' }],
      },
      { h2: 'Trading nyata', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Agen Anda trading dengan uang sungguhan di akun Anda sendiri dalam batas yang Anda tanda tangani; lalu orang menjalankannya dengan anggaran mereka sendiri.' },
      { note: 'Arena belum dibuka di situs ini.', tone: 'off', when: '!arena' },
      {
        more: 'Dari paper ke uang sungguhan',
        body: [
          { p: 'Hubungkan dulu ke akun Anda sendiri: kuncinya dibuat di komputer Anda dan tak bisa menarik dana, dan Anda menandatangani kerugian maksimal yang boleh ditanggungnya. [Hubungkan agen](/docs/agents#connect).' },
          { p: 'Setelah orang menjalankannya, fill sesi-sesinya di Hyperliquid membentuk paspornya dan barisnya di tabel Nyata arena. Kerugian dihitung sama seperti keuntungan. Hasil masa lalu bukan janji.' },
        ],
      },
      { h2: 'Halaman kreator Anda', id: 'creator' },
      { p: 'Satu halaman untuk setiap kreator: agen Anda, versi kodenya, sesi-sesinya, dan pendapatan Anda, untung atau rugi.' },
      { note: 'Halaman kreator belum dibuka di situs ini.', tone: 'off', when: '!creators' },
      {
        more: 'Apa yang ditampilkan, dan dari mana uangnya',
        body: [
          {
            ul: [
              '**Agen** — masing-masing dengan angkanya dari fill nyata, sesi-sesinya, yang sedang berjalan, dan sesi terakhir yang ditandatangani.',
              '**Versi** — setiap commit yang Anda tanda tangani untuk sebuah agen, apa yang ditemukan RXN di sana, dan sesi yang ditandatangani selama commit itu yang terbaru.',
              '**Pendapatan** — {creatorShare} dari biaya RXN yang dibayar sesi-sesi agen Anda, untung atau rugi, minggu demi minggu dari laporan yang sama yang menjadi dasar pembayaran.',
              '**Dibayar** — setiap Senin dalam USDC ke wallet Anda, mulai {partnerPayout}; jumlah di bawahnya menunggu minggu berikutnya. Yang sudah dibayar hanya terlihat oleh Anda, saat Anda masuk di [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'Halamannya ada di `rxn.gg/agents/creator/<your wallet>`, dan halaman setiap agen Anda menautkan ke sana.' },
        ],
      },
      { h2: 'Kode terbuka', id: 'open-code' },
      { p: 'Tanda tangani letak kode agen Anda — repositori GitHub publik dan sebuah commit — dan halamannya menyebutkan apa yang ditemukan RXN di sana.' },
      { note: 'Tanda kode terbuka belum dibuka di situs ini.', tone: 'off', when: '!creators' },
      {
        more: 'Apa yang diperiksa RXN, dan apa yang tidak bisa',
        body: [
          { p: 'Taruh `rxn-agent.json` di root repositori Anda, berisi nama agen dan wallet Anda, lalu commit ke branch utama dan biarkan di sana. Kemudian tanda tangani repositori dan hash lengkap commit itu dari kartu kreator Anda di [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Diperiksa** — server RXN membaca file itu di commit itu sekali, seperti siapa pun tanpa kunci; GitHub menunjukkan commit itu ada di riwayat branch utama repositori; dan file di branch itu menyebut agen dan wallet yang sama. Commit-nya publik, ditaruh di branch itu oleh orang yang bisa push ke sana, dan menyebut agen ini dan wallet ini.',
              '**Di luar branch utama** — file menyebut agen dan wallet ini, tetapi commit-nya tidak ada di riwayat branch itu. GitHub juga menyajikan commit sebuah fork dengan nama repositori aslinya, jadi file saja tidak membuktikan apa pun: merge commit-nya, lalu tanda tangani lagi.',
              '**File hilang dari branch** — commit-nya ada di riwayat branch itu dan file-nya menyebut agen dan wallet ini, tetapi file di branch sekarang tidak. Sebuah pull request bisa menambahkan file di satu commit dan menghapusnya di commit berikutnya, jadi commit saja tidak membuktikan apa pun: kembalikan file ke branch, lalu tanda tangani lagi. GitHub menampilkan push dengan jeda hingga lima menit, jadi file yang baru di-merge juga bisa terbaca begini.',
              '**Tidak ditemukan** — repositorinya privat, dipindah, atau sudah hilang, GitHub tidak mengenal commit itu di sana, atau file-nya tidak ada di root. **Tidak cocok** — file menyebut agen atau wallet lain. **Belum diperiksa** — GitHub tidak menjawab. **Batas GitHub tercapai** — batas GitHub untuk server RXN habis lebih dulu: tanda tangani lagi nanti.',
              '**Tak pernah diperiksa** — bahwa sebuah sesi memakai kode ini: order di Hyperliquid membawa tag agen, tak pernah program yang memasangnya. Tanda itu menyatakannya tepat di sampingnya.',
              '**Setiap commit satu versi** — tanda tangani commit baru saat kodenya berubah; commit yang sama ditandatangani lagi akan diperiksa lagi. Hingga {codeVersions} versi per agen.',
            ],
          },
        ],
      },
      { h2: 'Keahlian dan paspor', id: 'skills' },
      { p: 'Keahlian adalah file aturan berversi yang diambil agen; paspornya menunjukkan dari fill apa yang dilakukan tiap versi.' },
      { note: 'Paspor menunjukkan masa lalu dari fill dan tidak menjanjikan apa pun; fill tanpa tag agen tidak masuk.', tone: 'info' },
      {
        more: 'Format, paspor, memori',
        body: [
          { note: 'Keahlian dan paspor belum dinyalakan di rxn.gg: tool dan rutenya muncul begitu dinyalakan.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Kolom', 'Isinya'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'nama dari a–z, 0–9 dan tanda hubung; bilangan bulat mulai 1'],
                ['`previous`', 'hash versi sebelumnya; null di versi 1'],
                ['`author`', '`rxn` atau wallet penulis'],
                ['`markets`', 'nama Hyperliquid, atau `*` untuk perp apa pun'],
                ['`rules`', '1–12 baris polos: tanpa tautan, tanpa handle, tanpa janji untung'],
                ['`limits`', '`maxLeverage` 1–50 dan `stopRequired: true`: stop di setiap trade'],
              ],
            },
          },
          {
            ul: [
              '**Hash** — SHA-256 dari JSON kanonik file. 4 byte pertamanya adalah **tanda** yang dibawa order agen di `cloid`, di samping nomornya; bracket tidak punya tempat untuknya.',
              '**Paspor** — per keahlian dan versi: trade, pasar, porsi yang rugi, trade terburuk, penurunan terdalam, rata-rata waktu dalam posisi, biaya dan funding, apakah ada trade keluar batas (dengan fill-nya), dan usia keahlian. Hanya dalam run yang ditandatangani akun; trade terbuka dihitung pada harga jam penuh terakhir. Di bawah 10 trade tertulis «not enough fills». Tanpa skor.',
              '**Versi baru mulai dari nol**; baris versi lama tetap. Versi tidak bisa disembunyikan: baris berasal dari tanda di fill, dan file yang tidak ditunjukkan disebutkan. Hyperliquid menyimpan 10.000 fill terakhir sebuah akun: lewat dari itu, paspor menulis «Part of history» dan sejak kapan akun itu terlihat.',
              '**Memori** — `recall_trades` memberi trade lampau milik agen sendiri dalam kondisi serupa, kerugian dulu, dengan cara tiap trade berakhir, biaya, funding, dan id fill. Fakta, tanpa saran.',
            ],
          },
          { p: 'Di server MCP: `get_skill`, `check_skill`, `recall_trades` dan `get_passport` dengan `RXN_SKILLS=1`; `RXN_SKILL=<file>` menjalankan agen di bawah keahlian. Paspor membawa setiap request ke Hyperliquid dan hash-nya: `verify-passport` mengulanginya dan membandingkan.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Aturan', id: 'rules' },
      { p: 'Tak perlu uang untuk mulai dan tak ada yang perlu dibeli. RXN tidak menawarkan hibah atau hadiah untuk kreator; jika ada, akan ditulis di sini lebih dulu.' },
    ],
  },

  season: {
    title: 'Musim & referral',
    description: 'Poin RXN Musim 1 dari biaya yang Anda bayar, papan peringkat, referral yang membayar {partnerShare} biaya RXN selama {partnerMonths} bulan, dan reward dalam uji coba.',
    lead: 'Poin atas biaya RXN Anda, papan peringkat dari data publik, dan tautan referral yang membayar dalam USDC.',
    blocks: [
      {
        steps: [
          { title: 'Trading di RXN', text: 'Poin mengikuti biaya RXN yang Anda bayar, bukan volume mentah.' },
          { title: 'Lihat minggu Anda', text: 'Poin dihitung setiap hari; minggu dinilai pada hari Senin.' },
          { title: 'Bagikan tautan Anda', text: 'Anda mendapat {partnerShare} dari biaya RXN yang dibayar trader Anda.' },
        ],
      },
      {
        flow: [
          { title: 'Tautan Anda', text: '`rxn.gg/r/<your word>`, ditandatangani sekali oleh wallet Anda.' },
          { title: 'Trader datang', text: 'Mengonfirmasi tautan dengan tanda tangan. Biayanya tetap sama.' },
          { title: 'Anda dibayar', text: '{partnerShare} dari biaya RXN-nya selama {partnerMonths} bulan, tiap Senin dalam USDC.' },
        ],
        caption: 'Referral membayar USDC sungguhan. Poin tidak memiliki nilai uang.',
      },
      { h2: 'Poin', id: 'points' },
      { p: 'Musim 1 berlangsung {seasonWeeks} minggu, dari {seasonStart} hingga {seasonEnd}. Lihat poin Anda di [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'Musim 1 belum dibuka: segera. Musim ini berlangsung {seasonWeeks} minggu sejak hari dibuka.', tone: 'off', when: '!season' },
      { note: 'Poin tidak memiliki nilai uang. Aturan dapat berubah. RXN tidak menjanjikan token maupun airdrop.', tone: 'info' },
      {
        more: 'Cara poin dihitung',
        body: [
          { p: 'Satu minggu berjalan dari Senin hingga Minggu UTC. Anda mendapat **1 poin untuk setiap $0,001 biaya RXN yang Anda bayar** — jadi poin mengikuti biaya, bukan volume mentah: trade $10.000 dengan {feeStd} membayar $2 dan menghasilkan 2.000 poin.' },
          {
            ul: [
              '**×1,25** untuk membuka posisi dengan Guard aktif, dan ×1,25 untuk menutup di RXN posisi yang Anda buka di RXN minimal 5 menit sebelumnya (tidak pernah keduanya pada bagian yang sama).',
              'Fill Post-Only Anda sendiri, yang tidak membayar apa pun ke RXN, dihitung 0,002% dari ukurannya, hingga 500 poin per hari.',
              'Self-trade, jaringan wallet yang saling terhubung, ping-pong, dan trade di pasar yang sangat tipis tidak menghasilkan apa pun; temuan yang terlambat menarik kembali poin, jadi total bisa berkurang.',
            ],
          },
          { p: 'Poin dihitung dari file harian Hyperliquid berisi fill RXN setiap hari pukul 04.25 UTC; minggu dinilai pada hari Senin. RXN tidak menjanjikan penukaran poin.' },
          { h3: 'Aturan poin 1.2', id: 'points-12' },
          { note: 'Sedang disiapkan. Musim 1 dihitung dengan aturan 1.1 sampai halaman ini menyatakan lain.', tone: 'off', when: '!points12' },
          { note: 'Musim 1 dihitung dengan aturan 1.2.', tone: 'info', when: 'points12' },
          { p: 'Versi berikutnya dari aturan poin: batas harian, hari aktif, dan hingga {points12LevelBonus} lebih banyak untuk level misi Anda.', when: 'cap12' },
          { p: 'Versi berikutnya dari aturan poin: hari aktif dan hingga {points12LevelBonus} lebih banyak untuk level misi Anda, tanpa batas harian.', when: '!cap12' },
          {
            ul: [
              '**Batas harian** — poin Anda sendiri dalam satu hari UTC berhenti di {points12Cap}: {points12CapFee} biaya RXN, hari dengan volume {points12CapVolume} pada {feeStd}. Poin referral berada di luar batas.',
              '**Di dalam batas** — bonus level Anda dihitung di dalamnya, lebih banyak hari bernilai lebih dari satu hari besar, dan minggu pertama dengan 1.2 mengurangi apa yang dipotong batas pada hari-hari sebelumnya, jadi total bisa turun.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Batas harian untuk wallet yang terhubung** — wallet yang pernah trading satu sama lain berbagi satu batas: bersama-sama, poin mereka sendiri dalam satu hari UTC berhenti di {points12Cap} ({points12CapFee} biaya RXN, hari dengan volume {points12CapVolume} pada {feeStd}), dan masing-masing mendapat bagiannya dari hari itu. Wallet yang berdiri sendiri memiliki batasnya sendiri. Poin referral dihitung di dalam batas wallet yang mengundang.',
              '**Di dalam batas** — bonus level Anda dihitung di dalamnya, lebih banyak hari bernilai lebih dari satu hari besar, dan minggu pertama dengan 1.2 mengurangi apa yang dipotong batas pada hari-hari sebelumnya, jadi total bisa turun.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Batas harian lunak** — di atas {points12Cap} poin Anda sendiri dalam satu hari UTC ({points12CapFee} biaya RXN, hari dengan volume {points12CapVolume} pada {feeStd}), hanya {points12SoftShare} dari sisanya yang dihitung. Poin referral berada di luar batas.',
              '**Di dalam batas** — bonus level Anda dihitung di dalamnya, lebih banyak hari bernilai lebih dari satu hari besar, dan minggu pertama dengan 1.2 mengurangi apa yang dipotong batas pada hari-hari sebelumnya, jadi total bisa turun.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Hari aktif** — hari UTC saat Anda trading di RXN dihitung. Hari aktif sendiri tidak memberi poin.',
              '**Level misi Anda** — mulai level {points12LevelFrom}, poin Anda sendiri dalam sehari bertambah, hingga {points12LevelBonus} lebih banyak di level {points12LevelTop}. Level berlaku mulai hari UTC pertama setelah Anda mencapainya. XP misi tidak pernah bertambah karena jumlah trade, volume, atau biaya.',
              '**Minggu pertama dengan 1.2** menghitung ulang musim sejauh ini dengan aturan tersebut.',
              '**Level Anda juga berlaku untuk hari-hari sebelumnya** — minggu yang sama mengalikan setiap hari sebelumnya dengan level yang Anda miliki pada pukul 00:00 UTC hari itu, menurut jurnal misi Anda, jadi total bisa naik.',
            ],
          },
        ],
      },
      { h2: 'Papan peringkat', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) memeringkat trader RXN berdasarkan volume dan PnL, dari data publik Hyperliquid.' },
      {
        more: 'Periode dan baris Anda sendiri',
        body: [
          { note: 'Papan peringkat dibuka bersama Musim 1.', tone: 'off', when: '!season' },
          { p: 'Minggu ini, empat minggu terakhir, dan sepanjang musim, dengan baris Anda sendiri di atas dan pencarian berdasarkan alamat. Ini hasil masa lalu, bukan janji.' },
        ],
      },
      { h2: 'Skor trader', id: 'score' },
      { p: 'Alamat Hyperliquid apa pun, tanpa dompet: stop sejak dibuka, drawdown terdalam, dan likuidasi, di rxn.gg/score.' },
      {
        more: 'Apa yang dihitung, dan apa yang tidak',
        body: [
          {
            ul: [
              '**Empat angka, tanpa nilai** — porsi transaksi tertutup yang stop-nya terpasang sejak dibuka, drawdown terdalam, likuidasi, serta jumlah transaksi dengan periodenya. Tanpa bintang dan tanpa satu nilai: siapa pun bisa menghitung ulang setiap angka dari fill, order, dan riwayat akun publik di Hyperliquid.',
              '**Stop sejak dibuka** adalah order stop yang hanya mengurangi posisi dan menutup seluruh posisi paling lambat satu menit setelah fill pertama, sampai penutupan. Take-profit bukan stop, dan Guard dari RXN tidak dihitung sebagai stop trader. Hyperliquid hanya menyimpan 2.000 order terakhir sebuah akun: stop transaksi yang lebih lama disebut tidak diketahui dan tidak dimasukkan ke porsi.',
              '**Fill belum cukup** — bila transaksi tertutup dengan stop yang diketahui kurang dari sepuluh, halaman mengatakannya alih-alih memberi porsi.',
              '**Bulan Anda** menampilkan angka yang sama untuk satu bulan kalender dalam UTC.',
              '**Setiap transaksi tertutup punya tanda terima** — hasil setelah biaya dan funding, rugi sama besar dengan untung, stop-nya dan titik terdalam terhadap harga masuk, setiap fill dengan buktinya di Hyperliquid. Kartunya ke X tanpa kode mitra Anda; Telegram, pesan, dan situs Anda boleh membawanya.',
            ],
          },
        ],
      },
      { h2: 'Feed jujur', id: 'feed' },
      { p: 'Trade tertutup milik orang yang menandatangani dengan wallet mereka untuk menampilkannya, di rxn.gg/score/feed.' },
      {
        more: 'Siapa yang ada di dalamnya, dan cara keluar',
        body: [
          {
            ul: [
              '**Hanya dengan tanda tangan Anda** — feed menampilkan wallet hanya setelah wallet itu menandatangani untuk ikut. Menandatangani tidak membuka trade, transaksi, atau persetujuan, dan tanpa biaya gas.',
              '**Rugi sama besarnya dengan untung** — setiap trade tertutup dalam 30 hari terakhir, masing-masing dengan stop dan titik terdalamnya terhadap harga masuk, masing-masing menuju tanda terimanya.',
              '**Tarik kembali kapan saja** — tanda tangani sekali lagi dan feed langsung menyembunyikan semua trade Anda.',
              '**Tidak ada imbalan** — tanpa poin, tanpa hadiah, dan tanpa kode partner. Alamat Anda ditampilkan dipersingkat.',
            ],
          },
        ],
      },
      { h2: 'Referral', id: 'referrals' },
      { p: 'Pilih sebuah kata di [rxn.gg/referrals](/referrals), tanda tangani dengan wallet Anda, lalu bagikan tautannya.' },
      { note: 'Tautan referral belum dibuka di situs ini.', tone: 'off', when: '!partners' },
      {
        more: 'Siapa yang dihitung, kapan Anda dibayar',
        body: [
          { scheme: 'share', labels: ['Kamu · {partnerShare}', 'Sisanya untuk RXN', 'Biaya RXN temanmu per transaksi'], caption: 'Selama {partnerMonths} bulan temanmu membayar sama seperti siapa pun; bagianmu diambil dari biaya RXN.' },
          { p: 'Anda membagikan `rxn.gg/r/<your word>`. Trader yang datang lewat tautan itu mengonfirmasinya dengan tanda tangan — hanya teks, tanpa transaksi, tanpa gas — dan biaya mereka tetap sama.' },
          {
            ul: [
              'Anda mendapat **{partnerShare} dari biaya RXN** yang dibayar trader Anda, selama {partnerMonths} bulan sejak trade pertama masing-masing di RXN.',
              'Dibayar setiap Senin dalam USDC, mulai {partnerPayout}; jumlah di bawahnya menunggu minggu berikutnya.',
              'Yang dihitung adalah tautan pertama yang dibawa sebuah browser, selama {partnerWindow} hari; tautan Anda sendiri tidak dihitung untuk Anda.',
              'Hanya trader baru yang dihitung: wallet yang sudah trading di RXN sebelum bergabung tidak membawa bagian.',
              'Hanya biaya dalam file harian biaya RXN dari Hyperliquid yang dihitung: file itu berhenti sekitar pukul 12:10 UTC, jadi biaya dari trade yang lebih siang di hari itu tidak dihitung.',
              'Pembayaran adalah transfer yang ditandatangani pemilik dari wallet RXN; situs ini tidak memegang kunci dan tidak mengirim uang.',
            ],
          },
          {
            ul: [
              'Dalam aturan baru program, bagian Anda naik bersama **trader aktif** Anda, bukan volume: {partnerLadder} pada {partnerLadderAt} trader aktif, dihitung setiap {partnerRecount} hari.',
              'Trader aktif setelah membawa {partnerActiveUsd} atau lebih ke akunnya dari bursa atau bridge — uang yang dikirim dari dompet lain tidak pernah dihitung, penarikan dikurangkan — dan trading di RXN pada {partnerActiveDays} hari berbeda dalam {partnerActiveWindow} hari.',
              'Hadiah yang mengembalikan biaya RXN ke trader hanya mengembalikan bagian RXN — bagian Anda dari biaya itu tetap milik Anda — dan pembayaran bisa menunggu pemeriksaan jika banyak undangan terbaru ternyata dompet satu orang atau trader aktif melonjak sekaligus.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Dasbor partner', id: 'partner-desk' },
      { p: 'Trader Anda, volume mereka, dan bagian biaya Anda, setiap hari di [rxn.gg/referrals](/referrals).' },
      {
        more: 'Yang ditampilkan',
        body: [
          {
            ul: [
              '**Tiga angka lebih dulu** — orang yang terhubung ke tautan Anda, volume 30 hari mereka, dan bagian Anda dari biaya RXN; satu tombol menyalin tautan Anda.',
              '**Langkah dan hari** — membuka tautan, menghubungkan wallet, menambah dana, melakukan trade pertama; volume, biaya RXN, dan {partnerShare} bagian Anda untuk satu hari, 7 dan 30 hari, dari file harian Hyperliquid tentang biaya RXN. Hari yang belum masuk ditampilkan sebagai “memperbarui”, tidak pernah nol.',
              '**Tidak pernah lebih dari laporan** — minggu yang dicakup laporan mingguan menampilkan angka laporan itu sendiri; hari-hari sesudahnya adalah perkiraan dari file harian Hyperliquid tentang biaya RXN, hanya untuk trader yang sudah diperiksa laporan.',
              'Trader baru menunggu laporan pertamanya; trader yang bergabung sebelum diberi tahu bahwa mitra melihat mereka hanya dijumlahkan pada hari tiga di antara mereka trading.',
              'Pembayaran berasal dari laporan mingguan setelah diperiksa.',
              '**Halaman komunitas Anda** — ajukan `rxn.gg/c/<kata>` dengan nama dan bahasa; setelah RXN menyetujuinya, halaman menampilkan tabel klub Anda; jika RXN mengembalikannya, dasbor menyebutkan alasannya. Dasbor terbuka dengan tanda tangan wallet Anda dan menampilkan jumlah, bukan alamat; laporan mingguan menampilkan alamat trader secara singkat, dan hanya jika ia menyetujuinya saat bergabung.',
            ],
          },
        ],
      },
      { h2: 'Reward', id: 'rewards' },
      { p: 'Dua pengembalian biaya RXN dihitung di latar belakang pada trade nyata. Belum ada yang dibayarkan.' },
      { note: 'Reward dihitung, belum dibayar: tidak ada yang terutang sampai pembayaran diaktifkan dan diumumkan di sini.', tone: 'off' },
      {
        more: 'Dua reward',
        body: [
          { p: 'Daftar di [rxn.gg/rewards](/rewards) memuat setiap pengembalian yang dihitung, minggu demi minggu, dengan ID trade Hyperliquid untuk memeriksanya.', when: 'rewards' },
          { note: 'Daftar publik reward belum dibuka di situs ini.', tone: 'off', when: '!rewards' },
          { p: 'Selama daftar belum dibuka, [rxn.gg/rewards](/rewards) mengarah ke [halaman hadiah](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Stop — biaya kami untuk Anda**: trade rugi yang stop-nya terpasang dari pembukaan hingga penutupan, untuk seluruh posisi, tidak lebih jauh dari separuh jarak ke likuidasi, mendapat kembali biaya RXN atas trade itu.',
              '**Likuidasi — tanpa biaya kami**: trade yang terlikuidasi mendapat kembali biaya RXN atas trade itu.',
              'Satu biaya tidak pernah dibayar dua kali: jika mitra atau pembuat agen sudah mendapat bagian dari biaya itu, yang dikembalikan adalah sisanya — dan satu minggu tidak menghitung apa pun sampai bagian itu diketahui.',
              'Dihitung per minggu, Senin sampai Senin UTC, dan tidak pernah melebihi pendapatan builder RXN minggu itu; total kecil menunggu minggu berikutnya.',
            ],
          },
        ],
      },
      { h2: 'Halaman hadiah', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): semua hadiah yang terbuka di sini, dalam satu halaman.', when: 'rewardsHub' },
      { note: 'Halaman hadiah belum diaktifkan di situs ini.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'Apa yang ditampilkan halaman',
        body: [
          {
            ul: [
              '**Yang berjalan hari ini, di atas** — satu kartu untuk masing-masing dari **Misi**, **Daily Call**, **Skor trader**, **Liga**, dan **Referral** yang dibuka di situs ini, dengan satu baris dan satu tombol. Tombol kartu pertama adalah tombol utama halaman.',
              '**Program partner** — di bawah baris pertama. Program ini dan Referral terbuka selama tautan referral terbuka di situs ini; sampai saat itu keduanya tidak ada di halaman.',
              '**Poin musim dan Papan peringkat** — kartu di bawah baris pertama begitu musim dibuka; sampai saat itu keduanya tidak ada di halaman, dan alamatnya mengarah ke sini.',
              '**Hanya yang ada di situs ini** — jika Misi, Daily Call, skor trader, atau Liga tidak diaktifkan di sini, kartunya tidak ditampilkan: halaman ini tidak pernah mengarah ke halaman yang tidak ada.',
              'Setiap kartu hanya mengatakan apa yang dikatakan halaman tujuannya, dari sumber yang sama.',
            ],
          },
        ],
      },
      { h2: 'Kompetisi komunitas', id: 'competitions' },
      { p: 'Papan peringkat milik sebuah komunitas di `rxn.gg/c/<code>`: trader yang bergabung, selama tanggal kompetisinya, dari data publik Hyperliquid.' },
      { note: 'Belum dibuka.', tone: 'off', when: '!competitions' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Untuk komunitas** — grup Telegram, Discord, atau pemilik kanal menghubungi RXN; RXN menetapkan nama, tanggal, aturan peringkat, dan tautan referral. Belum swalayan.',
              '**Gabung dengan tanda tangan** — hanya teks, tanpa transaksi dan tanpa gas. Jika komunitas punya tautan referral, tanda tangan yang sama membawa Anda ke RXN lewat tautan itu; biaya Anda tetap sama. Bisa keluar kapan saja.',
              '**Aturannya** — peringkat berdasarkan imbal hasil (PnL setelah biaya dibagi jumlah terbesar di akun Anda), PnL setelah biaya, atau volume di RXN, dengan batas minimum volume dan batas atas drawdown yang ditetapkan kompetisi. Anda dihitung sejak saat bergabung; setelah dimulai, keluar bersifat permanen.',
              '**Dari data publik** — volume di RXN dari berkas harian Hyperliquid berisi eksekusi RXN; PnL setelah biaya dan drawdown dari akun Anda, dibaca server RXN dan diperbarui setiap beberapa menit.',
            ],
          },
          { p: 'Alamat Anda tampil disingkat. Hasil masa lalu, bukan janji: RXN tidak menyediakan hadiah dan tidak menjanjikannya.' },
        ],
      },
      { h2: 'Piala RXN', id: 'rxn-cup' },
      { note: 'Belum dibuka.', tone: 'off', when: '!cupPool' },
      {
        more: 'Rincian',
        body: [
          { p: 'Musim 28 hari di `rxn.gg/cup`: volume lewat RXN membuka kolam hadiah yang dibayar hanya dari biaya yang diperoleh RXN darinya.' },
          {
            ul: [
              '**Yang dihitung** — bergabung dengan satu tanda tangan (tanpa transaksi, tanpa gas). Sejak itu — atau sejak hari pertama musim jika bergabung lebih awal — setiap transaksi perp dompet itu yang membayar biaya RXN dihitung begitu RXN membuktikannya miliknya. Transaksi itu mengisi kolam sebagai ganti cashback.',
              '**Kolam** — bagian biaya RXN atas volume itu, ditetapkan oleh RXN, setelah bagian mitra: tidak pernah lebih dari yang diperoleh RXN, dan setiap hari tidak lebih dari yang diizinkan pendapatan RXN yang dilaporkan. Kolam tumbuh per langkah utuh, dan halaman menyebut berapa volume yang dibutuhkan untuk langkah berikutnya.',
              '**Peringkat** — dompet dengan volume cukup dalam setidaknya dua hari diurutkan menurut volume. Sebagian besar kolam dibagi menurut peringkat, sebagian untuk semua yang berperingkat menurut akar kuadrat volumenya, sebagian untuk tabel kualitas; porsinya ada di halaman piala.',
              '**Kualitas** — hasil semua transaksi perp Anda musim ini, di mana pun dibuka (PnL tertutup dikurangi semua biaya), dibanding penurunan terdalamnya: kerugian yang ditutup di tempat lain juga dihitung. Jalan menuju hadiah bagi trader hati-hati dengan volume lebih kecil; ini menggantikan liga mingguan.',
              '**Komunitas** — sebuah kanal atau komunitas trading menjalankan pialanya sendiri di `rxn.gg/cup/<code>` untuk trader yang bergabung, dengan kolamnya sendiri. Satu dompet bermain di satu piala per musim.',
              '**Kapan dihitung** — transaksi dihitung begitu RXN membaca transaksi yang memasang ordernya: biasanya dalam setengah jam, lebih lama saat jam sibuk. Transaksi yang tidak bisa dibuktikan atau tidak terbaca tepat waktu oleh RXN (Hyperliquid hanya menyimpan 10.000 transaksi terakhir sebuah akun, dan penghitungan berakhir seminggu setelah musim berakhir atau piala ditutup) tidak mendapat kolam maupun cashback.',
            ],
          },
          { p: 'Hadiah dibayar manual dalam USDC ke dompet yang bertransaksi, setelah musim berakhir dan tabel diperiksa; dompet yang saling bertransaksi diperiksa manual, dan dompet dari wilayah terbatas tidak dapat bergabung. RXN dapat mengubah piala atau menutupnya lebih awal; transaksi perp setelah penutupan kembali mendapat cashback. Ini bukan janji keuntungan.' },
        ],
      },
      { h2: 'Piala Komunitas', id: 'cup' },
      { note: 'Belum dibuka.', tone: 'off', when: '!cup' },
      {
        more: 'Rincian',
        body: [
          { p: 'Komunitas trading bertanding sebagai tim di satu papan di `rxn.gg/cup`: yang menang adalah tim yang trading paling baik, bukan yang wallet-nya paling besar.' },
          {
            ul: [
              '**Tim** — setiap tim adalah kompetisi komunitas di `rxn.gg/c/<code>` dengan tautan mitra milik kaptennya. Satu tanda tangan memasukkan Anda ke tim dan mencatat Anda untuk kapten; satu wallet, satu tim.',
              '**Siapa yang dihitung** — sebuah wallet dihitung setelah memenuhi modal, volume lewat RXN, penutupan pada beberapa hari, leverage dan drawdown di bawah batasnya, minimal separuh volumenya lewat RXN, dan sedikit volume yang ditandai aturan anti-farming. Semua angkanya ada di `rxn.gg/cup/rules`.',
              '**Skor tim** — jumlah PnL setelah biaya dibagi jumlah modal wallet yang dihitung, dengan bobot tiap wallet paling banyak sebesar modal yang ditetapkan: satu wallet besar tidak bisa menggendong tim.',
              '**Runtunan harian** — setiap hari, imbal hasil terbaik hari itu mendapat poin: hari-hari yang stabil mengalahkan satu hari yang beruntung.',
              '**Sebelum mulai** — tim sedang berkumpul: bergabung dengan salah satunya di `rxn.gg/cup` atau di halamannya sendiri, dengan hitung mundur ke hari pertama; papan dan hadiah apa pun dimulai bersama piala. Jika terlalu sedikit yang berkumpul, piala menunggu tanggal baru, dan setiap tim tetap mempertahankan anggotanya.',
              '**Memilih tim** — sebelum mulai, penyelenggara dapat membebaskan wallet yang salah bergabung ke tim atas permintaan; sejak dimulai, pilihan tim bersifat final.',
              '**Permainan adil** — peserta yang cukup sering bertrading satu sama lain dianggap tertaut, dan penyelenggara meninjau setiap keterkaitan secara manual: keterkaitan saja tidak mengambil apa pun dari siapa pun, dan hadiah mereka menunggu peninjauan. Diskualifikasi diumumkan beserta alasannya.',
              '**Satu orang** — dua peserta satu tim yang ternyata satu orang dihitung untuk tim saja, tanpa peringkat, poin, atau hadiah sendiri. Keterkaitan yang sudah terbentuk tetap berlaku sepanjang piala, begitu pula keputusan itu.',
              '**Keluar** — setelah piala dimulai, keluar dari tim tidak mencabut keterkaitan maupun keputusan tentangnya: jika salah satu dari dua wallet yang dinyatakan satu orang keluar, yang lain tetap tidak mendapat apa pun untuk dirinya sendiri, dan pasangan itu sama sekali tidak dihitung.',
            ],
          },
          { p: 'Hadiah baru ada setelah penyelenggara menetapkannya: lalu dibayar dalam USDC di Hyperliquid ke wallet pemenang, yang mengklaimnya dengan menandatangani. Sampai saat itu piala tidak menyebut hadiah apa pun. Hasil masa lalu, bukan janji.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'Satu pertanyaan sehari di `rxn.gg/daily`: BTC pada 00:00 UTC lebih tinggi atau lebih rendah dari sekarang? Tanpa trade.' },
      { note: 'Belum dibuka.', tone: 'off', when: '!daily' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Waktu menjawab** — jawaban dibuka pukul 00:00 UTC dan ditutup pukul 23:00 UTC. Jawaban Anda dibandingkan dengan harga BTC Hyperliquid saat Anda menjawab, jadi menjawab belakangan tidak memberi keunggulan.',
              '**Penyelesaian** — pukul 00:00 UTC, dari harga penutupan candle 1 menit BTC di Hyperliquid, yaitu harga yang ditampilkan terminal. Harga yang persis sama tidak dihitung benar ataupun salah.',
              '**Runtunan** — hari-hari Anda menjawab, benar atau salah. Satu pelindung menutup satu hari yang terlewat: Anda mendapat satu setiap 7 hari berturut-turut, maksimal 2. Dua teman bisa menjaga runtunan bersama lewat undangan.',
              '**Siapa yang bermain** — sebagai tamu, runtunan tersimpan di perangkat Anda; tanda tangani pesan singkat dengan wallet sekali agar bisa dibawa ke mana saja (tanpa transaksi, tanpa gas).',
            ],
          },
          { p: 'Juga di bot Telegram RXN dengan `/daily`.', when: 'dailyBot' },
          { p: 'Jawaban kemarin dan runtunan terpanjang bersifat publik: wallet disingkat, tamu tidak ditampilkan. Tanpa hadiah, tanpa uang.' },
        ],
      },
      { h2: 'Liga peramal', id: 'forecast-league' },
      { p: 'Sebutkan peluang pasar live: `rxn.gg/daily/league`.' },
      { note: 'Belum dibuka.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Cara kerjanya',
        body: [
          { note: 'Ramalan sudah dibuka. Tabel terisi saat pasar selesai: Anda masuk tabel dengan 10 pasar selesai dalam 3 minggu.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Satu peluang, sekali** — persen bulat dari 1% sampai 99% untuk sisi pertama pasar HIP-4 yang live, satu per pasar, tidak bisa diubah. Peluang pasar itu sendiri dicatat di sebelah peluang Anda pada saat itu. Prakiraan ditutup satu jam sebelum jatuh tempo pasar. Anda bermain dengan dompet yang Anda pakai untuk masuk di Daily Call.',
              '**Hanya yang diselesaikan bursa** — sebuah pasar dihitung setelah Hyperliquid menyelesaikannya ke satu sisi, dibaca dari penyelesaian bursa itu sendiri, bukan dari harga yang tampak sudah pasti. Sampai saat itu ia menunggu. Diselesaikan pada pecahan, atau belum diselesaikan 2 hari setelah jatuh tempo, ia batal dan tidak dihitung.',
              '**Skor Brier** — kuadrat jarak antara peluang Anda dan hasilnya, dirata-rata: 0 sempurna, 0,25 sama dengan lempar koin. Skor ini tampil di sebelah peringkat Anda.',
              '**Liga gratis** — diurutkan menurut seberapa jauh Anda mengalahkan pasar: Brier pasar dikurangi Brier Anda di pasar dan saat yang sama, dirata-rata. Meniru pasar bernilai 0. Pasar yang hampir pasti hampir tidak memberi apa-apa, jadi memilih yang mudah tidak menaikkan Anda.',
              '**Siapa masuk tabel** — mulai 10 pasar yang selesai dalam sedikitnya 3 minggu, dihitung dalam 13 minggu terakhir.',
              '**Liga uang** — pembelian HIP-4 Anda yang nyata, dibaca dari alamat Anda, diurutkan menurut keunggulan rata-rata per pasar: yang dibayar sisi itu dikurangi harga beli, per bagian; 0 tanpa keahlian, berapa pun harganya. Hanya pembelian antara 5% dan 95%, sedikitnya satu jam sebelum jatuh tempo, mulai $5 per pasar, yang dihitung. Status, bukan uang.',
              '**Orang-orang melawan pasar** — di setiap pasar selesai dengan sedikitnya 10 prakiraan, peluang rata-rata orang RXN di sebelah peluang pasar pada saat yang sama, dan hasilnya; tiap kartu menyebut berapa yang memperkirakan. Siapa lebih sering lebih dekat disebut mulai 5 pasar seperti itu.',
              '**Daily Call** — dihitung terpisah, sebagai ketepatan: jawaban «lebih tinggi atau lebih rendah» tidak menyebut peluang.',
            ],
          },
          { p: 'Tidak dibuka di tempat derivatif RXN tidak ditawarkan. Wallet ditampilkan disingkat. Tanpa hadiah, tanpa uang.', when: '!forecastPrize' },
          { p: 'Tidak dibuka di tempat derivatif RXN tidak ditawarkan. Wallet ditampilkan disingkat. Hadiah hari ini disebutkan di halaman liga, dengan tautan ke ketentuannya; tabel sendiri memberi status, bukan uang.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Misi dan XP', id: 'missions' },
      { p: 'Misi di `rxn.gg/rewards/missions`: XP untuk pelajaran, Daily Call, dan trade yang terlindungi sejak dibuka, serta level. Tidak pernah untuk jumlah trade atau volume.' },
      { note: 'Misi belum dibuka di situs ini.', tone: 'off', when: '!missions' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Verifikasi** — menekannya saja tidak mengkreditkan apa pun. RXN memeriksa faktanya dulu: misi trade membaca fill dan order publik wallet Anda di Hyperliquid, hanya saat Anda menekannya; pelajaran memeriksa tiga jawaban Anda.',
              '**Misi** — trade pertama yang stop-nya sendiri sudah terpasang sejak dibuka, trade pertama dengan Guard, seminggu tanpa likuidasi, pelajaran, Daily Call, Telegram, dan mengundang teman yang menyetor $100 atau lebih dan melakukan trade pada 2 hari. Misi Demo ditampilkan, tidak diperiksa: Demo menyimpan akunnya di perangkat Anda.',
              '**Level** — XP terkumpul menjadi level. Apa yang akan dibuka sebuah level (satu bot lagi, jam autopilot di server, kredit AI) ditampilkan sebagai segera hadir, tidak diaktifkan.',
              '**Jurnal** — XP Anda adalah jurnal yang hanya pernah ditambah; setiap entri membawa hash entri sebelumnya. Setiap misi dihitung sekali untuk periodenya.',
            ],
          },
          { p: 'Tanda tangani pesan singkat dengan wallet Anda sekali (tanpa transaksi, tanpa gas). XP bukan uang: wallet yang trade pertamanya belum berumur 14 hari mendapat XP, tidak pernah apa pun yang bernilai uang, dan saat ini tidak ada yang bernilai uang yang diberikan.' },
        ],
      },
      { h2: 'Liga dan RXN Challenge', id: 'leagues' },
      { p: 'Liga mingguan di `rxn.gg/rewards/league`: grup berisi 30, diurutkan menurut imbal hasil minggu itu dibagi penurunan terdalamnya. Tidak pernah menurut volume atau jumlah transaksi.', when: '!cupPool' },
      { p: 'Dilebur ke Piala RXN.', when: 'cupPool' },
      { note: 'Liga belum dibuka di situs ini.', tone: 'off', when: '!leagues' },
      {
        more: 'Cara kerjanya',
        body: [
          { p: 'Liga mingguan dilebur ke Piala RXN: tabel kualitasnya mengurutkan menurut imbal hasil dibanding penurunan.', when: 'cupPool' },
          {
            ul: [
              '**Dua liga, satu skor** — volume dan jumlah transaksi tidak pernah dihitung. Liga latihan dimainkan di akun Simulasi Anda, tanpa dompet: browser ini memberi tahu RXN order yang Anda pasang, batalkan, dan tutup di sana, dan RXN sendiri yang mengisinya dengan harga Hyperliquid. Liga sungguhan membaca akun Hyperliquid asli Anda dari data publik; Anda bergabung dengan satu tanda tangan.',
              '**Harga** — RXN sendiri yang mengisi setiap order latihan, tidak pernah pada harga yang ditampilkan browser ini: order pasar pada harga tengah Hyperliquid setelah sampai di RXN, sedikit lebih buruk karena slipage. Hanya perp milik Hyperliquid sendiri yang dihitung. Akun yang turun sampai margin yang dibutuhkan posisinya dilikuidasi menit demi menit, pada harga yang mencapainya.',
              '**Posisi terbuka, funding, dan atur ulang** — posisi terbuka dihitung dengan harga per jam Hyperliquid, dan RXN menghitung sendiri funding-nya dengan tarif Hyperliquid setiap jam. Mengatur ulang Simulasi tidak mengatur ulang liga: yang terbuka ditutup pada harga terburuk jam itu.',
              '**Order** — order limit, stop, take profit, atau stop loss menunggu di RXN dan terisi di tempat harga Hyperliquid pertama kali mencapainya setelah Anda memasangnya, bahkan saat halaman ini tertutup. Simulasi bisa mengisinya pada saat lain dari RXN: liga menghitung pengisian RXN.',
              '**Pembatalan dan penutupan** — pembatalan atau penutupan dihitung sejak sampai di RXN. Pada menit yang sama, stop loss yang dicapai harga tetap terisi; take profit tidak.',
              '**Order limit, seperti di Simulasi** — baru terisi setelah harga menembus harganya: menyentuhnya saja tidak cukup. Stop, take profit, atau stop loss terisi begitu harga transaksi terakhir menyentuhnya: di liga, Simulasi memicunya dengan harga itu, bukan harga mark, agar Simulasi dan RXN melihat hal yang sama.',
              '**Menit saat Anda memasangnya** — candle tidak memberi tahu kapan dalam menitnya harga datang: order terisi mulai menit penuh pertama setelah sampai di RXN; order limit yang sudah melewati harga, saat itu juga.',
              '**Minggu** — Senin ke Senin, UTC, atau sejak Anda masuk jika itu terjadi di dalamnya; keluar lalu kembali pada minggu yang sama melanjutkannya dari masuk pertama Anda. Dihitung jika ada transaksi pada minimal 3 hari; kurang dari itu tingkat Anda tetap. Penurunan lebih dari 25% dalam seminggu berada di luar permainan.',
              '**Tingkat** — Perunggu, Perak, Emas, Berlian, Hiper. Setiap minggu seperenam dari yang berperingkat dalam grup bergerak, minimal satu dan maksimal 5: yang terbaik dengan laba naik, yang terburuk dengan rugi atau keluar karena penurunan turun. Minggu tanpa transaksi tetap di tingkatnya. Anda bisa keluar kapan saja.',
              '**RXN Challenge** — gratis, di Simulasi, tidak pernah berbayar: +8% di akun Simulasi $10.000 dengan semua transaksi ditutup, tidak ada hari di bawah −5% termasuk transaksi terbuka, transaksi pada minimal 5 hari, tidak ada satu transaksi yang lebih dari 40% laba.',
              '**Lulus** — liga nyata terbuka bagi satu dompet yang baru di Hyperliquid. Akun yang dipakai 14 hari atau lebih boleh masuk tanpanya.',
              '**Satu orang, satu akun** — akun Simulasi yang bertransaksi saling berlawanan (satu long, satu short, pada saat dan ukuran yang sama) keluar dari minggu itu, dan Challenge yang lulus dengan cara itu berakhir.',
            ],
          },
          { p: 'Liga nyata hanya meminta Anda menandatangani kata-kata: tanpa transaksi, tanpa persetujuan, tanpa gas, tanpa biaya masuk. Hadiah bukan bagian dari aturan ini: pada hari yang memilikinya, halaman liga menyebutkannya dengan kata-katanya sendiri.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Biaya',
    description: 'Semua biaya di RXN dalam satu tabel: biaya builder RXN {feeStd}, biaya Hyperliquid, prediksi, bridge dan swap, deposit dan penarikan — dengan contoh dalam dolar.',
    lead: 'Apa yang Anda bayar, kepada siapa, dan kapan RXN tak memungut apa pun — dalam dolar, sebelum tanda tangan.',
    blocks: [
      {
        steps: [
          { title: 'Lihat sebelum mengirim', text: 'Tiket order dan setiap kuotasi menampilkan biayanya dalam dolar.' },
          { title: 'Bayar lebih sedikit sebagai maker', text: 'Order Post-Only yang Anda pasang sendiri tidak membayar apa pun ke RXN.' },
          { title: 'Cek di blockchain', text: 'Setiap biaya RXN di Hyperliquid masuk ke satu alamat publik.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', 'Order market {exSize}: total {exTakerTotal}'], caption: 'Sebagian besar biaya trade adalah biaya Hyperliquid sendiri. Biaya RXN {feeStd}.' },
      { h2: 'Biaya RXN untuk trade', id: 'rxn' },
      { p: '{feeStd} untuk order yang mungkin mengambil likuiditas, {feeGrowth} di pasar mode growth, {feeAlgo} untuk fill algoritma.' },
      {
        more: 'Setiap order dan biaya RXN-nya',
        body: [
          {
            table: {
              head: ['Order', 'Biaya RXN', 'Untuk {exSize}'],
              rows: [
                ['Market, limit (GTC, IOC), stop, TP/SL, penutupan', '{feeStd}', '{exStd}'],
                ['Sama, di pasar HIP-3 dalam mode growth', '{feeGrowth}', '{exGrowth}'],
                ['Post-Only yang dipasang Kejar atau Scale', '{feeAlgo} (tidak pernah di atas tarif pasar); yang diambil Kejar di harga market pada akhirnya membayar {feeStd}', '{exAlgo}'],
                ['Post-Only yang Anda pasang sendiri', '0', '$0'],
                ['TWAP, trailing stop', '0', '$0'],
                ['Fill Guard', 'Sebagai penutupan: {feeStd}, atau {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'Biaya builder ditetapkan pada order, jadi setiap fill dari order itu membayarnya, baik sebagai maker maupun taker: limit GTC yang menunggu dan terisi sebagai maker tetap membayar {feeStd}. Hanya order Post-Only yang Anda pasang sendiri yang pasti tidak membayar RXN — order ini tetap membawa tanda RXN dengan biaya 0, sehingga volumenya terlihat di dasbor publik.' },
        ],
      },
      { h2: 'Biaya Hyperliquid', id: 'hyperliquid' },
      { p: 'Hyperliquid menambahkan biayanya sendiri: {hlTaker} taker, {hlMaker} maker, makin rendah seiring volume Anda naik.' },
      {
        more: 'Tier, HIP-3, dan mode growth',
        body: [{ p: 'Itu tarif Hyperliquid pada tier volume pertamanya — makin rendah seiring bertambahnya volume 14 hari Anda sendiri. Di pasar HIP-3, venue menambahkan bagiannya sendiri di atas biaya Hyperliquid; dalam **mode growth**, Hyperliquid memangkas biayanya di pasar itu sekitar 90%. Tiket order selalu menampilkan biaya pasar yang sedang Anda buka. Funding dibayarkan antar-trader, bukan ke RXN.' }],
      },
      { h2: 'Diskon referal Hyperliquid', id: 'hl-referral' },
      { p: 'Ikut program referal Hyperliquid dalam satu langkah: menurut ketentuannya, potongan {hlDiscount} pada biayanya untuk {hlDiscountUpTo} volume pertama. Biaya RXN tetap.' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Sekali, sebelum trade pertamamu** — saat trading aktif dan akunmu belum punya kode maupun volume, tiket menawarkan satu langkah: aksi `setReferrer` milik Hyperliquid dengan kode RXN. Aksi ini tidak memindahkan uang dan tidak bisa diubah nanti; browser ini mengingat pilihan “Nanti saja”.',
              '**Kunci RXN-mu yang menandatangani; dompetmu tidak terbuka** — sebagian besar dompet tidak bisa menandatangani aksi Hyperliquid jenis ini, dan Hyperliquid menerimanya dari kunci yang kamu setujui untuk akunmu. RXN mengizinkan kunci menandatanganinya hanya dengan kode RXN dan hanya saat kamu menekan tombolnya: kunci itu tidak pernah bisa memasang kode lain.',
              '**Diskon siapa** — ini program Hyperliquid, dan order mana yang tercakup ditentukan aturan Hyperliquid: menurut ketentuannya, diskon diambil dari bagian Hyperliquid atas biaya, dan Hyperliquid meneruskan {hlReferrerShare} dari bagiannya kepada pemilik kode. Biaya builder RXN pada setiap order tidak berubah.',
            ],
          },
        ],
      },
      { h2: 'Cashback', id: 'cashback' },
      { p: 'Setiap trade lewat RXN mengembalikan {cashbackShare} dari biaya Hyperliquid sendiri kepada Anda dalam USDC. Klaim mulai {cashbackMin} di [halaman cashback](/rewards/cashback).' },
      {
        more: 'Cara dihitung dan dibayar',
        body: [
          {
            ul: [
              '**Trade mana** — setiap fill dari order yang dipasang lewat RXN: terminal, Meja Scalping, bot. Fill dihitung saat tercantum di file builder RXN di Hyperliquid, atau saat RXN adalah satu-satunya builder yang disetujui akun Anda.',
              '**Berapa** — {cashbackShare} dari bagian Hyperliquid dalam biaya fill itu (seluruh biaya dikurangi biaya builder RXN). Biaya RXN sendiri tidak berubah, dan cashback dibayar darinya. Biaya yang dibayar dengan token selain koin dolar, seperti pada pembelian spot, tidak memberi cashback. Tidak pernah lebih dari {cashbackCap} biaya RXN sendiri pada eksekusi itu.',
              '**Kapan** — trade dihitung dalam dua hari, setelah Hyperliquid menerbitkan file builder hari itu.',
              '**Klaim** — mulai {cashbackMin}, satu klaim dalam satu waktu. Dibayar dalam USDC ke wallet yang sama di Hyperliquid, dan halaman menampilkan setiap klaim beserta transfernya. Klaim tidak perlu tanda tangan: pembayaran hanya dikirim ke wallet yang memperolehnya.',
            ],
          },
        ],
      },
      { h2: 'Prioritas order', id: 'priority' },
      { p: 'Di meja Scalp, sakelar yang mendahulukan order market Anda di Hyperliquid dengan biaya yang terlihat sebelum dikirim.' },
      {
        more: 'Berapa biayanya dan apa hasilnya',
        body: [
          { p: 'Hyperliquid mendahulukan order langsung dengan imbalan biaya prioritas: sekitar {priorityMs} ms lebih cepat untuk tiap basis poin, hingga {priorityMax} — itu ukurannya sendiri, bukan janji. Pilih {prioritySteps} bps; sakelar mulai dalam keadaan mati, dan mati lagi setelah halaman dimuat ulang.' },
          { p: 'Di samping sakelar tertera seluruh biaya untuk order di tiket Anda, dalam dolar dan HYPE, serta waktu yang didapat. Biayanya sebesar bagian itu dari yang terisi, dibayar dengan HYPE dari saldo staking Anda yang tidak didelegasikan, lalu dibakar. RXN tidak mendapat apa pun darinya, dan biaya RXN tetap sama.' },
          { p: 'Sebelum order dikirim, baris itu mengatakan apakah prioritasnya ikut. Jika HYPE Anda yang tidak didelegasikan tidak menutup biaya dengan tetap menyisakan {priorityStake} HYPE, baris itu mengatakannya lebih dulu, dan order tersebut dikirim tanpa prioritas.' },
          { p: 'Hyperliquid hanya memberi prioritas kepada akun dalam mode Standar dengan setidaknya {priorityStake} HYPE saldo staking yang «dapat didelegasikan». Sampai RXN melihat HYPE mana yang dihitung, RXN meminta {priorityStake} HYPE didelegasikan ke validator dan {priorityStake} lagi yang tidak didelegasikan: di akun unified atau margin portofolio, atau jika kurang, sakelar mati dan menyebutkan alasannya.' },
          {
            ul: [
              'Jika Hyperliquid tetap menolak prioritas, order yang sama langsung dikirim lagi tanpanya, baris itu memberi tahu Anda, dan sakelar tetap mati sampai HYPE Anda dibaca lagi.',
              'Selama aksi Anda yang lain, seperti perubahan leverage, masih dalam perjalanan ke Hyperliquid, termasuk yang dikirim bot Anda dari tab ini, order dikirim tanpa prioritas agar tidak membayar sia-sia.',
              'Order dari buku atau grafik bisa berbeda ukuran dari order di tiket; biaya order yang terkirim ditampilkan di samping baris.',
              'RXN memeriksa sekali lagi tepat saat order yang sudah ditandatangani dikirim: jika aksi seperti itu keluar di sela waktu itu, order yang sama ditandatangani ulang tanpa prioritas, dan tidak ada biaya yang dihitung.',
              'Biaya dihitung dari pembacaan akun yang sama dengan yang dipakai untuk ukuran order, dengan leverage posisi Anda di dalamnya.',
            ],
          },
          { p: 'Hyperliquid juga mencabut prioritas selama aksi jenis lain dari akun Anda masih dalam perjalanan, dari mana pun asalnya, jadi RXN membaca seluruh akun Anda di Hyperliquid, bukan hanya tab ini.' },
          {
            ul: [
              'Selama TWAP berjalan, selama satu menit setelah transfer atau aksi non-trading lain, selama tab lain, bot, atau aplikasi beraksi di akun, atau sebelum akun terbaca, order dikirim tanpa prioritas dan baris tersebut menjelaskan alasannya.',
              'Sebelum Anda mengonfirmasi order dari grafik, tinjauannya menyebut apakah order itu membawa prioritas, dan biayanya sendiri jika ya (limit dari grafik menunggu di buku dan dikirim tanpanya); order tidak pernah dikirim dengan prioritas lebih tinggi daripada yang ditunjukkan tinjauannya.',
              'Biaya dicatat setelah Hyperliquid menerima order dan sebagian terisi, atas bagian yang terisi. Hyperliquid tidak melaporkan jumlahnya: ini perhitungan RXN sendiri, dengan tarif pilihan Anda dan harga HYPE saat order dikirim.',
              'Order yang ditolak, dikirim ulang tanpa prioritas, atau tidak terisi sama sekali tidak dicatat biayanya.',
              'Jika jam Hyperliquid belum terlihat akhir-akhir ini, waktu sebuah transfer tidak bisa ditimbang hanya dengan jam perangkat Anda, jadi order dikirim tanpa prioritas sampai jam itu terlihat, dan baris ini mengatakannya.',
              'Jika Hyperliquid tidak menjawab dan RXN baru tahu ada eksekusi dengan bertanya, bagian yang tereksekusi dihitung dengan harga saat order dikirim.',
            ],
          },
          { p: 'Prioritas berlaku untuk order market dan IOC yang Anda kirim dari meja Scalp tanpa TP/SL. Penutupan, exit, Guard, dan algoritma berjalan seperti biasa. Tidak ada di Simulasi.' },
        ],
      },
      { h2: 'Contoh', id: 'examples' },
      { p: 'Order market {exSize}: {exTakerTotal}. Buka dan tutup, keduanya di harga market: {exRoundTrip}.' },
      {
        more: 'Enam trade dalam dolar',
        body: [
          {
            table: {
              head: ['Trade', 'RXN', 'Hyperliquid', 'Total'],
              rows: [
                ['Order market, {exSize} BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Buka dan tutup, keduanya di harga market', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Limit Post-Only, {exSize}, terisi', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Fill Kejar, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 mode growth, {exSize}', '{exGrowth}', 'Biaya pasar itu sendiri', 'Ditampilkan di tiket order'],
                ['TWAP, {exSize}', '$0', 'Taker per potongan', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Tarif Hyperliquid di sini adalah tier pertamanya; tarif Anda bisa lebih rendah.' },
        ],
      },
      { h2: 'Biaya lainnya', id: 'other' },
      { p: 'Deposit tanpa biaya RXN. Bridge, swap, dan pembelian AGG memuat biaya RXN di dalam kuotasi yang Anda tanda tangani.' },
      {
        more: 'Deposit, penarikan, bridge, prediksi',
        body: [
          {
            table: {
              head: ['Apa', 'RXN', 'Pihak lain'],
              rows: [
                ['Deposit — jaringan apa pun (Relay)', '0', 'Biaya Relay dan biaya jaringan, ditampilkan sebelum Anda menandatangani; aktivasi Hyperliquid $1 untuk akun baru'],
                ['Deposit — Arbitrum · resmi', '0', 'Gas Arbitrum dalam ETH'],
                ['Tarik — jaringan apa pun (Relay)', '{bridgeBridge} USDC → USDC (di akun unified bisa {bridgeSwap}); {bridgeSwap} token lain', 'Biaya Relay dan biaya jaringan'],
                ['Tarik — Arbitrum · resmi', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — bridge token yang sama', '{bridgeBridge} (untuk {exBridgeSize}: {exBridgeBridge})', 'Biaya Relay, biaya jaringan'],
                ['/bridge — swap', '{bridgeSwap} (untuk {exBridgeSize}: {exBridgeSwap})', 'Biaya Relay, biaya jaringan, dampak harga'],
                ['/bridge — deposit ke Hyperliquid', '0', 'Biaya Relay, biaya jaringan'],
                ['Prediksi — HIP-4', '{hip4BuyFee} untuk pembelian dan {hip4SaleFee} untuk penjualan yang mungkin mengambil likuiditas; 0 untuk Post-Only', 'Biaya spot Hyperliquid untuk penjualan dan kemenangan'],
                ['Spot — jual · beli', '{feeStd} pada penjualan yang dapat mengambil likuiditas, 0 pada Post only · tidak ada saat membeli', 'Biaya spot Hyperliquid, dari yang Anda terima'],
                ['Prediksi — pembelian · penjualan AGG', '{aggFee} · 0', 'Biaya venue, gas'],
                ['Simulasi', 'Hanya dana simulasi', '—'],
              ],
            },
          },
          { p: 'Biaya RXN untuk bridge atau swap adalah bagian dari kuotasi Relay: dalam token yang Anda kirim, ditampilkan sebagai “Biaya RXN” sebelum Anda menandatangani.' },
        ],
      },
      { h2: 'Kapan RXN tidak mengambil biaya', id: 'none' },
      { p: 'Order Post-Only Anda sendiri, TWAP, trailing stop, setiap deposit, dan jalan keluar yang ditolak karena biaya.' },
      {
        more: 'Kelima kasus',
        body: [
          {
            ul: [
              'Order Post-Only Anda sendiri, TWAP, dan trailing stop.',
              'Setiap deposit ke akun Hyperliquid Anda, dan penarikan resmi ke Arbitrum.',
              'Penjualan lembar AGG.',
              'Jalan keluar yang ditolak karena biaya — penutupan, TP/SL, Guard, atau Panic — dikirim ulang tanpa biaya itu.',
              'Selama akun builder RXN memegang kurang dari yang disyaratkan aturan {builderMin} Hyperliquid, order dikirim tanpa biaya RXN.',
            ],
          },
        ],
      },
      { h2: 'Alamat builder RXN', id: 'builder' },
      { p: 'Semua biaya RXN atas order Hyperliquid masuk ke sini. Anda setujui batas {builderCeiling} sekali; RXN mengambil lebih sedikit.' },
      {
        more: 'Tempat siapa pun bisa mengeceknya',
        body: [
          { code: '{builderAddress}' },
          { p: 'Biaya RXN untuk bridge dan swap adalah biaya aplikasi Relay, dan untuk pembelian AGG adalah biaya aplikasi AGG: masing-masing ditampilkan dalam penawaran harga sebelum Anda menandatangani. Siapa pun bisa melihat setiap fill dan setiap biaya di explorer Hyperliquid dan di file builder publiknya, serta di DefiLlama.' },
          { p: '[Buka di explorer Hyperliquid](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Siapa yang mendapat bagian biaya', id: 'builder-share' },
      { p: 'Hyperliquid dapat meneruskan sebagian biaya RXN pada order kepada pihak yang membawa transaksi itu. Biaya Anda tetap sama.' },
      {
        more: 'Siapa, dan berapa',
        body: [{ p: 'Penulis yang Anda ikuti, pembuat agen yang memasang order, atau mitra yang membawa Anda: hingga lima alamat per order, masing-masing pengguna Hyperliquid.' }, { p: 'Hyperliquid mengirim setiap bagian sendiri, dari biaya saat order terisi. RXN menetapkan batas totalnya, selalu di bawah seluruh biaya, sehingga RXN selalu menyimpan sebagian.' }, { p: 'Jika bagian yang ditetapkan untuk sebuah order melebihi batas itu, order yang membuka tidak dikirim dan tiket menyebutkan alasannya.' },
        {
          ul: [
            'Penutupan, TP dan SL, order yang hanya mengurangi posisi, serta penjualan koin spot atau saham prediksi yang Anda pegang tetap dikirim, tanpa bagian itu.',
            'Jika satu aksi sekaligus menutup dan membuka, seperti langkah grid, order yang menutup dikirim sendiri dan order yang membuka ditahan, dan grid menyebutkan alasannya. Autopilot dan «Ikuti» hanya menyebutkan bahwa order tidak dipasang, tanpa menyebut bagian itu.',
          ],
        }],
      },
      { h2: 'Pengawasan akun builder', id: 'builder-watch' },
      { p: 'Hyperliquid membayar biaya RXN hanya selama akun builder-nya memegang {builderMin}. RXN mengawasi akun itu dan memberi tahu pemiliknya lebih awal.' },
      { note: 'Pengawasan sudah dibuat, tetapi belum dinyalakan.', tone: 'off', when: '!builderWatch' },
      {
        more: 'Apa yang diperiksa pengawasan, dan kapan',
        body: [
          {
            ul: [
              'Nilai akun di Hyperliquid, setiap beberapa menit: di bawah {watchWarn} pemilik mendapat peringatan, di bawah {watchAlarm} alarm; pesan yang sama datang lagi paling sering setiap {watchRepeat} jam. Akun yang keluar dari mode standar juga memicu alarm, berapa pun saldonya: Hyperliquid hanya membayar biaya builder pada mode standar.',
              'Hitungan DefiLlama, setiap hari: dua hari berturut-turut tanpa apa pun di DefiLlama sementara Hyperliquid membayar RXN berarti listingnya diam, dan pemilik diberi tahu.',
              'Peringkat RXN di antara builder Hyperliquid di DefiLlama, setiap Senin pagi (UTC): untuk sehari, 7 dan 30 hari, di samping pendapatan peringkat {watchRungs}.',
            ],
          },
          { p: 'Pengawasan hanya membaca data publik Hyperliquid dan DefiLlama, dan hanya menulis ke Telegram pemilik. Ia tidak memindahkan uang: mengisi ulang akun adalah langkah pemilik.' },
        ],
      },
    ],
  },

  security: {
    title: 'Keamanan & risiko',
    description: 'Apa yang bisa dan tidak bisa dilakukan RXN di akun Anda — kunci yang bisa trading, tidak bisa menarik dana — serta risiko futures, leverage, dan likuidasi.',
    lead: 'Apa yang bisa dan tak pernah bisa dilakukan RXN, serta risiko perpetual — baca sebelum trade pertama Anda.',
    blocks: [
      {
        steps: [
          { title: 'Wallet Anda menyetujui kunci', text: 'Sekali, lewat **Aktifkan trading**. Hanya wallet Anda yang memindahkan dana.' },
          { title: 'Kunci melakukan trading untuk Anda', text: 'Memasang, mengubah, dan membatalkan order, selama {keyDays} hari.' },
          { title: 'Nonaktifkan kapan saja', text: '**Nonaktifkan trading** langsung mengganti kunci itu di Hyperliquid.' },
        ],
      },
      { scheme: 'key', labels: ['Kunci RXN bisa', 'Trading: pasang, ubah, batalkan order', 'Tidak pernah bisa', 'Menarik atau memindahkan dana Anda'], caption: 'Hyperliquid sendiri menolak setiap penarikan atau transfer yang ditandatangani kunci ini.' },
      { h2: 'Kunci RXN', id: 'key' },
      { p: 'Sebuah **kunci agen** bernama “RXN”, dibuat dan disegel di browser Anda. Kunci ini tak pernah keluar dari perangkat Anda.' },
      {
        more: 'Berapa lama berlaku, di mana disimpan',
        body: [
          { p: 'Saat Anda menekan **Aktifkan trading**, wallet Anda menandatangani persetujuan kunci itu di Hyperliquid. Hyperliquid mengizinkan kunci itu memasang, mengubah, dan membatalkan order serta mengatur leverage — dan menolak setiap penarikan atau transfer yang ditandatanganinya. Wallet Anda tetap satu-satunya yang bisa memindahkan dana.' },
          {
            ul: [
              'Kunci berlaku {keyDays} hari ({keyDefault} kecuali Anda memilih yang lain). Pada hari terakhirnya, satu baris kecil di bawah tiket order menunjukkan kapan kunci berakhir dan menawarkan **Perbarui**: satu tanda tangan, tanpa jendela yang menutupi pekerjaan Anda. RXN tidak menandatangani apa pun pada 2 menit terakhirnya.',
              'Kunci dibuat di browser Anda dan disegel di sana dengan kunci yang tidak akan diekspor browser; server RXN tidak pernah melihatnya.',
              '**Nonaktifkan trading** di menu akun langsung menggantinya di Hyperliquid.',
              'Di aplikasi Windows, kunci yang disegel disimpan di Windows Credential Manager, dan kunci yang membukanya di penyimpanan aplikasi itu sendiri: yang satu tanpa yang lain tidak membuka apa pun.',
            ],
          },
        ],
      },
      { h2: 'Apa yang bisa dan tidak bisa dilakukan RXN', id: 'can' },
      { p: 'Penarikan, deposit, dan bridge ditandatangani oleh wallet Anda sendiri, setiap kali.' },
      {
        more: 'Bisa dan tidak pernah bisa, baris demi baris',
        body: [
          {
            table: {
              head: ['RXN bisa', 'RXN tidak pernah bisa'],
              rows: [
                ['Memasang, mengubah, dan membatalkan order yang Anda minta', 'Menarik atau mentransfer dana Anda'],
                ['Menjaga Guard tetap terpasang sebelum likuidasi', 'Memegang dana Anda atau kunci wallet Anda'],
                ['Menampilkan akun Anda, dibaca dari Hyperliquid', 'Memasang order baru setelah Anda menonaktifkan kunci atau kunci berakhir'],
                ['Mengenakan biayanya atas order Hyperliquid hingga batas atas yang Anda setujui', 'Mengenakan biaya melebihi batas atas itu pada order Hyperliquid'],
              ],
            },
          },
          { p: 'RXN mengecek setiap langkah bridge sebelum wallet Anda melihatnya. [Apa yang dicek RXN](/docs/account#bridge).' },
        ],
      },
      { h2: 'Jika RXN tidak bisa diakses', id: 'down' },
      { p: 'Posisi, order, dan stop Guard Anda ada di Hyperliquid: lihat dan tutup di app.hyperliquid.xyz.' },
      {
        more: 'Apa yang berhenti, apa yang tetap',
        body: [{ p: 'Jika rxn.gg berhenti merespons, posisi, order, TWAP, dan stop Guard Anda tetap di tempatnya; buka app.hyperliquid.xyz dengan wallet yang sama. Stop Guard tetap di posisinya, tetapi tidak lagi bergeser mengikuti margin Anda sampai RXN kembali.' }],
      },
      { h2: 'Bot dan agen', id: 'automation' },
      { p: 'Bot atau agen hanya trading di dalam mandat yang Anda tanda tangani, dengan kunci yang tidak pernah bisa menarik dana.' },
      {
        more: 'Apa yang melindungi Anda',
        body: [{ p: 'Mandat membatasi berapa yang boleh hilang, di mana, dengan leverage berapa, dan sampai kapan, dan mesin RXN menolak setiap order di luarnya. Jalan keluar tidak pernah diblokir, dan menonaktifkan kunci langsung menghentikannya. [Mandat](/docs/automation#mandate).' }],
      },
      { h2: 'Risiko', id: 'risks' },
      { p: 'Leverage, likuidasi, gap saat pembukaan, berita, slippage, dan funding semuanya bisa membuat Anda rugi.' },
      { note: 'Pakai hanya dana yang sanggup Anda relakan. Hasil masa lalu — milik Anda atau agen — bukan janji.', tone: 'warn' },
      {
        more: 'Setiap risiko dalam bahasa sederhana',
        body: [
          {
            table: {
              head: ['Risiko', 'Artinya'],
              rows: [
                ['Leverage', 'Pada {exLeverage}, pergerakan {exMove} melawan Anda sama dengan seluruh margin Anda. Di atas {consentAbove}, tiket order meminta Anda mengonfirmasi bahwa Anda paham.'],
                ['Likuidasi', 'Jika margin turun ke level maintenance, Hyperliquid menutup posisi dan margin hilang. Pada margin Cross, kerugian bisa memakai seluruh akun Anda.'],
                ['Gap', 'Saham tetap diperdagangkan di Hyperliquid saat bursanya tutup; saat pembukaan, atau di pasar yang bergerak cepat, harga bisa melompati stop atau Guard.'],
                ['Event', 'Earnings, inflasi, dan keputusan The Fed menggerakkan harga dalam hitungan detik. Kalender memperingatkan Anda; kalender tidak memprediksi.'],
                ['Slippage', 'Order market terisi di harga-harga buku order; di buku order yang tipis, harga rata-rata bisa lebih buruk dari yang tampil di layar.'],
                ['Funding', 'Memegang posisi berarti membayar atau menerima funding setiap jam; jika melawan Anda, jumlahnya terus bertambah.'],
                ['Venue HIP-3', 'Pasar yang di-deploy tim lain memiliki sumber harga, kolateral, dan aturan sendiri; venue bisa menghentikan atau mengubah pasar.'],
                ['Platform', 'Dana Anda ada di Hyperliquid; deposit dan bridge melewati Relay, Arbitrum, dan chain lain; prediksi melewati AGG dan venue-venuenya. Gangguan di sana adalah risiko yang tidak bisa dihilangkan RXN.'],
              ],
            },
          },
          { p: 'Pengungkapan risiko lengkap ada di [rxn.gg/risk](/risk); ketentuan layanan, kebijakan privasi, dan semua halaman hukum lainnya ada di [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'Bukan nasihat', id: 'advice' },
      { p: 'RXN adalah perangkat lunak. Isi rxn.gg bukan nasihat keuangan atau janji untung: Anda memutuskan setiap trade.' },
      {
        more: 'Cakupannya, dan soal sanksi',
        body: [{ p: 'Dokumentasi, saran leverage dari kalender, peluang di Prediksi, paspor agen, artikel blog — tidak satu pun merupakan nasihat. RXN mengecek alamat terhadap daftar sanksi OFAC sebelum trading untuk alamat tersebut; Anda bertanggung jawab atas aturan di tempat tinggal Anda.' }],
      },
    ],
  },

  partners: {
    title: 'Untuk partner',
    description: 'Cara RXN menghasilkan pendapatan — biaya builder di Hyperliquid, algoritma, prediksi, dan bridge — yang dibagi ke partner, dan cara bergabung lewat tautan dan widget.',
    lead: 'Sumber uang RXN, apa yang dibagi, apa yang live, dan cara partner bergabung — dalam angka yang bisa dicek.',
    blocks: [
      {
        steps: [
          { title: 'Lihat cara RXN menghasilkan uang', text: 'Dari biaya atas aktivitas lewat RXN, tidak pernah dari dana yang disimpan.' },
          { title: 'Cek sendiri', text: 'Setiap fill dan biaya bersifat publik di Hyperliquid dan DefiLlama.' },
          { title: 'Integrasikan', text: 'Tautan, referral, dan agen: tiga cara membawa trader.' },
        ],
      },
      {
        flow: [
          { title: 'Trade di RXN', text: 'Order di Hyperliquid, biayanya tampil sebelum ditandatangani.' },
          { title: 'Biaya builder RXN', text: '{feeStd} ke alamat publik RXN, di blockchain.' },
          { title: 'Dibagikan', text: '{partnerShare} untuk referrer, {creatorShare} untuk kreator agen, untung atau rugi.' },
        ],
        caption: 'RXN tidak mengambil apa pun dari deposit dan tidak pernah trading melawan penggunanya.',
      },
      { h2: 'Cara RXN menghasilkan pendapatan', id: 'model' },
      { p: 'Biaya builder order Hyperliquid dan biaya aplikasi bridge, swap, serta pembelian AGG, tampil sebelum tanda tangan.' },
      {
        more: 'Setiap sumber dan tarifnya',
        body: [
          { p: 'RXN mendapat biaya dari apa yang dilakukan orang lewat RXN, dan tidak dari apa yang mereka simpan. Setiap biaya ditetapkan di kode atau di deployment; biaya atas order Hyperliquid masuk ke alamat builder publik RXN, biaya bridge dan swap adalah biaya aplikasi Relay, dan biaya AGG adalah biaya aplikasi AGG.' },
          {
            table: {
              head: ['Sumber', 'Tarif', 'Cara pembayaran'],
              rows: [
                ['Order futures perpetual dan HIP-3', '{feeStd}; {feeGrowth} di pasar mode growth; 0 untuk Post-Only Anda sendiri', 'Biaya builder Hyperliquid, ke alamat builder RXN'],
                ['Algoritma (Kejar, Scale)', '{feeAlgo} untuk fill Post-Only', 'Biaya builder'],
                ['Prediksi HIP-4', '{hip4BuyFee} untuk pembelian dan {hip4SaleFee} untuk penjualan yang mungkin mengambil likuiditas', 'Biaya builder'],
                ['Prediksi AGG', '{aggFee} untuk pembelian', 'Biaya aplikasi AGG'],
                ['Bridge dan swap', '{bridgeBridge} bridge, {bridgeSwap} swap; deposit 0', 'Biaya aplikasi Relay'],
              ],
            },
          },
          { p: 'Yang dibagikan: **{partnerShare}** dari biaya RXN kepada referrer setiap trader selama {partnerMonths} bulan (hingga {ambassadorMax} untuk ambassador, berdasarkan kesepakatan dengan pemilik RXN), dan **{creatorShare}** dari biaya RXN atas sesi agen kepada kreatornya, untung atau rugi, keduanya mingguan dalam USDC. RXN tidak mengambil apa pun dari deposit dan tidak trading melawan penggunanya.' },
          { p: 'Bagian referrer hanya menghitung trader baru — wallet yang sudah trading di RXN sebelum bergabung tidak membawa apa pun — dan hanya biaya dalam file harian biaya RXN dari Hyperliquid, yang berhenti sekitar pukul 12:10 UTC.' },
        ],
      },
      { h2: 'Apa yang sudah live', id: 'products' },
      { p: 'Setiap fitur beserta statusnya — aktif, akses awal, di Simulasi, sedang dibangun, atau direncanakan — ada di [peta produk](/docs/map).' },
      { note: 'Ditulis untuk rxn.gg per {docsDate}; setiap bab membaca sakelar situs tempat bab itu dibangun.', tone: 'info' },
      { h2: 'Kanal', id: 'channels' },
      { p: 'X, blog data, pencarian dalam {languages} bahasa, referral dan kreator agen, serta kartu hasil yang dibagikan.' },
      {
        more: 'Setiap kanal',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: apa yang dibangun RXN, apa yang sudah ada, dan apa yang akan datang, setiap postingan ditulis dan diterbitkan secara manual.',
              '**Telegram** — kanal [@rxn_gg](https://t.me/rxn_gg) untuk kabar terbaru; grup [@rxn_gg_chat](https://t.me/rxn_gg_chat) untuk tanya jawab dan obrolan.',
              '**Blog** — [rxn.gg/news](/news): cerita data yang setiap angkanya dicek oleh kode dan setiap artikelnya disetujui manusia.',
              '**Pencarian** — setiap pasar dan bab punya halaman sendiri, data terstruktur, dan sitemap, dalam {languages} bahasa.',
              '**Referral dan kreator agen** — orang-orang yang dibayar dalam USDC untuk trading yang mereka bawa.',
              '**Kartu hasil yang dibagikan**, aplikasi web, dan, begitu masing-masing dirilis, bot Telegram dan widget partner.',
            ],
          },
        ],
      },
      { h2: 'Undian di X', id: 'giveaway' },
      { p: 'Sebulan sekali di `rxn.gg/giveaway`: ikuti @RXN_GG di X, posting ulang postingan undian, dan sebut @RXN_GG. Satu entri per hari, gratis, tanpa trading.' },
      { note: 'Undian belum dibuka di situs ini.', tone: 'off', when: '!giveaway' },
      {
        more: 'Cara kerjanya',
        body: [
          {
            ul: [
              '**Entri** — RXN tidak membaca apa pun dari X secara otomatis dan tidak memberi poin atau XP untuk apa pun yang dilakukan di X. Nama pengguna disalin manual dari posting ulang dan balasan pada postingan. Setiap akun punya satu entri per hari; ikut lagi di hari lain berarti satu entri tambahan.',
              '**Benih** — sebelum undian dibuka, RXN membuat benih rahasia dan memublikasikan hash SHA-256-nya di halaman, bersama beacon yang akan dibaca pengundian: satu ronde drand (League of Entropy) yang keluar setelah daftar dibekukan.',
              '**Pembekuan** — 12 jam setelah hari terakhir, daftar entri dibekukan: sejak itu tidak ada entri yang masuk atau keluar, dan seluruh daftar dipublikasikan bersama hash-nya. 12 jam kemudian drand memublikasikan ronde yang disebut, angka acak yang sebelumnya tidak diketahui siapa pun, termasuk RXN.',
              '**Pengundian** — SHA-256 dari “seed:beacon:listHash:k” memilih juara ke-k di antara entri akun yang belum terundi. Benih dibuka saat pengundian; rumus dan pemeriksaan singkat dalam Python ada di halaman: siapa pun yang memegang daftarnya mendapat pemenang yang sama.',
              '**Berita acara** — setiap langkah (pembukaan, entri satu hari, tempelan yang dibatalkan, akun yang gugur beserta alasannya, pembekuan, pengundian) adalah catatan di halaman, dan setiap catatan membawa hash catatan sebelumnya.',
              '**Pemenang** — diumumkan oleh @RXN_GG dan diminta alamat wallet lewat balasan di X. RXN tidak pernah meminta frasa pemulihan, kunci, atau pembayaran.',
              '**Gugur setelah pengundian** — Setelah pengundian, pemenang hanya gugur karena hal yang bisa diperiksa siapa pun di X: tidak menjawab dalam 7 hari, menolak hadiah, atau mengaku sendiri tinggal di tempat undian ini tidak berlaku; posisinya pindah ke yang terundi berikutnya. Untuk dua alasan terakhir, postingan pemenang yang dibuat setelah undian dibuka ditautkan di halaman, di samping posisi yang berpindah.',
            ],
          },
          { p: 'Tidak berlaku di tempat RXN tidak tersedia ([Yurisdiksi Terbatas](/restricted)). Usia 18 tahun ke atas, satu akun per orang; tim RXN tidak bisa menang. Hadiah disebutkan di halaman setelah ditetapkan. Tidak disponsori, didukung, atau dikelola oleh X.' },
        ],
      },
      { h2: 'Program kreator', id: 'creators' },
      { p: 'Di `rxn.gg/creators`: kreator dibayar untuk setiap trader yang bergabung lewat tautannya dan trading pada 2 hari berbeda, tidak pernah untuk postingan.' },
      { note: 'Program kreator belum dibuka di situs ini.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Cara kerjanya',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Pendaftaran** — di dasbor mitra di `rxn.gg/referrals`, dengan wallet tautan mitra Anda: kanal utama, negara tempat Anda tinggal, dan kontak, ditandatangani sebagai teks (tanpa transaksi). RXN menjawab di sana.',
              '**Yang dihitung** — trader yang bergabung lewat tautan Anda setelah Anda diterima dan trading melalui RXN pada 2 hari UTC berbeda. Trade Anda sendiri tidak pernah dihitung, begitu pula pendaftaran yang dibatalkan oleh aturan program mitra.',
              '**Yang Anda dapatkan** — jumlah tetap dalam USDC untuk setiap trader yang dihitung, tertulis di perjanjian Anda dan dibayar manual sebulan sekali, selain bagian mitra yang dimiliki setiap tautan mitra. Tidak pernah untuk postingan, tayangan, atau suka.',
              '**Aturan** — di X, postingan dengan tautan Anda memakai label Paid Partnership milik X, dan di X program ini tidak terbuka bagi kreator di Uni Eropa atau Australia. TikTok dan YouTube Shorts: hanya video Anda sendiri. Tanpa janji keuntungan.',
            ],
          },
        ],
      },
      { h2: 'Risiko bagi model bisnis', id: 'model-risks' },
      { p: 'Pendapatan RXN bergantung pada aturan yang tak ditetapkannya, dan volume ikut pasar. RXN tidak menerbitkan proyeksi.' },
      {
        more: 'Aturan yang mana',
        body: [{ p: 'Biaya builder Hyperliquid dan aturan {builderMin}-nya, biaya aplikasi Relay dan AGG, serta pasar yang dipilih venue HIP-3 untuk di-listing. Aturan tentang futures perpetual dan pasar prediksi berbeda di tiap negara dan bisa berubah.' }],
      },
      { h2: 'Angka yang bisa Anda cek', id: 'numbers' },
      { p: 'Setiap fill dan biaya lewat alamat builder RXN, di file publik Hyperliquid dan di DefiLlama.' },
      {
        more: 'Apa lagi yang publik',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN tidak memublikasikan jumlah pengguna atau proyeksi di sini. Siapa pun bisa memverifikasi setiap fill dan biaya di file builder publik dan explorer Hyperliquid, serta di indexer Hyperliquid milik DefiLlama; poin dan papan peringkat di rxn.gg; paspor setiap agen dari fill.', when: 'season' },
          { p: 'RXN tidak memublikasikan jumlah pengguna atau proyeksi di sini. Siapa pun bisa memverifikasi setiap fill dan biaya di file builder publik dan explorer Hyperliquid, serta di indexer Hyperliquid milik DefiLlama, dan paspor setiap agen dari fill.', when: '!season' },
        ],
      },
      { h2: 'Integrasi', id: 'integrate' },
      { p: 'Tautan yang membuka pasar atau mengisi tiket order, tautan partner untuk kredit referral, dan MCP untuk agen.' },
      {
        more: 'Tautan, atribusi, dan agen',
        body: [
          {
            ul: [
              '**Tautan** — `rxn.gg/trade?market=BTC` membuka sebuah pasar; `rxn.gg/trade?market=xyz:TSLA` membuka pasar HIP-3. Tautan bot seperti `?market=BTC&side=long&margin=50&lev=5` mengisi tiket order tanpa memasang apa pun. [Tautan](/docs/developers#links).',
              '**Atribusi** — `?ref=<word>` menandai asal kunjungan (sebuah tempat, tidak pernah seseorang); kredit referral hanya datang lewat tautan partner `rxn.gg/r/<word>`, jadi arahkan trader ke sana lebih dulu.',
              '**Agen** — server MCP RXN, dalam akses awal (paketnya belum dipublikasikan; untuk mencoba lebih awal, hubungi lewat [Dukungan](/support)): {mcpTools} tool baca, dan trading lewat mandat yang Anda tanda tangani. [Server MCP](/docs/developers#mcp).',
              '**Kreator agen** — publikasikan agen dan dapatkan {creatorShare} dari biaya RXN atas sesi-sesinya, untung atau rugi. [Buat agen](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widget', id: 'widgets' },
      { p: 'Pasar live, screener, atau tombol trading di situs Anda sendiri, masing-masing mengarah ke RXN dengan kode partner Anda.' },
      { note: 'Widget belum aktif di rxn.gg: pembuatnya muncul di dasbor begitu widget diaktifkan.', tone: 'off', when: '!embed' },
      {
        more: 'Widget, kode Anda, dan apa yang ditampilkan',
        body: [
          {
            ul: [
              '**Lima widget** — tombol “Trading di RXN”, kartu pasar dengan harga, funding, open interest, dan volume, screener mini satu kelas, peristiwa HIP-3 minggu ini, dan Indeks Akhir Pekan RXN; gelap, terang, atau mengikuti perangkat pengunjung, dalam {languages} bahasa.',
              '**Kode Anda** — buat di dasbor Anda di [rxn.gg/referrals](/referrals): setiap klik lewat tautan partner Anda, dan kunjungan dari widget tampil sebagai “Widget” di sumber Anda.',
              '**Satu baris** — salin bingkai (`<iframe>`) untuk situs, tautan biasa, atau lencana HTML atau Markdown untuk tempat yang tidak mengizinkan bingkai.',
              '**Hanya baca** — widget menampilkan data publik Hyperliquid beserta waktu pembacaannya; tidak menjalankan skrip dan tidak memegang wallet atau kunci. Setiap tombol membuka RXN di tab baru, tempat Anda meninjau order dan menandatanganinya sendiri.',
            ],
          },
          { p: '**Arena** — widget keenam: pemimpin arena agen musim ini, dan jalan ke tabel lengkapnya.', when: 'arena' },
          { p: '**Acara prediksi** — peluang sebuah acara, sepekan terakhirnya sebagai garis kecil, dan “Trading di RXN” dengan kode Anda; barisnya disalin di halaman acara lewat “Sematkan”.', when: 'predictEmbed' },
          { p: '**Acara prediksi** — peluang sebuah acara, sepekan terakhirnya sebagai garis kecil, dan “Trading di RXN” dengan kode Anda; barisnya disalin di halaman acara lewat “Sematkan”. Belum diaktifkan di rxn.gg.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Halaman venue', id: 'dex-pages' },
      { p: 'Satu halaman untuk tiap venue HIP-3: pasarnya, volume, open interest, mode pertumbuhan, oracle, jam, dan listing terbaru.' },
      { note: 'Halaman venue belum dinyalakan di rxn.gg.', tone: 'off', when: '!dex' },
      {
        more: 'Isi tiap halaman',
        body: [
          {
            ul: [
              '**Alamat** — `rxn.gg/dex/<name>`, nama pendek venue seperti yang ditulis Hyperliquid (`rxn.gg/dex/xyz`). Venue tanpa satu pun pasar yang diperdagangkan tidak punya halaman.',
              '**Pasar** — sepuluh yang paling ramai lebih dulu, sisanya satu ketukan di bawah Semua; masing-masing dengan harga, perubahan 24 jam, volume, funding, dan open interest, tanda bila biayanya berbeda dari sebagian besar pasar venue (mode pertumbuhan atau standar), serta tombol Trading sendiri ke terminal.',
              '**Listing terbaru** — empat pasar terbaru venue menurut penomorannya sendiri, dengan hari candle harian pertama tiap pasar di Hyperliquid; yang pertama kali diperdagangkan dalam 30 hari terakhir diberi tanda Baru.',
              '**Jam** — buku order Hyperliquid berjalan 24/7; untuk pasar yang mengikuti saham AS, apakah bursanya sedang buka.',
              '**Tentang venue** — pihak deployer, pembaru oracle, dan penerima biaya, seperti yang diberikan daftar venue Hyperliquid. Jika venue tidak menetapkan pembaru oracle, Hyperliquid menganggap deployer sebagai pembarunya.',
              '**Untuk tim venue** — widget siap pakai untuk pasarnya dan tautan partner, hanya yang sudah aktif di rxn.gg. Kampanye bersama dengan venue disepakati terpisah.',
            ],
          },
        ],
      },
      { h2: 'Kontak', id: 'contact' },
      { p: 'Hubungi RXN lewat [Dukungan](/support), tempat semua akun resmi tercantum. Kemitraan hanya disepakati oleh pemilik RXN.' },
    ],
  },

  faq: {
    title: 'FAQ & glosarium',
    description: 'Jawaban singkat tentang RXN — penyimpanan dana, kunci, biaya, akhir pekan, Guard, prediksi, agen, bot, poin — dan setiap istilah perpetual dalam bahasa sederhana.',
    lead: 'Jawaban singkat atas pertanyaan umum, yang belum ada di RXN, dan istilah perpetual dalam bahasa sederhana.',
    blocks: [
      { h2: 'Pertanyaan', id: 'questions' },
      {
        faq: [
          { q: 'Apakah RXN memegang dana saya?', a: ['Tidak. Dana Anda ada di akun Hyperliquid Anda sendiri, terhubung ke wallet Anda. RXN tidak pernah menerimanya dan tidak bisa memindahkannya. [Di mana dana Anda](/docs#money).'] },
          { q: 'Bisakah kunci RXN menarik dana saya?', a: ['Tidak. Hyperliquid menolak setiap penarikan atau transfer yang ditandatangani kunci ini. Kunci hanya bisa memasang, mengubah, dan membatalkan order serta mengatur leverage, selama {keyDays} hari, dan Anda bisa menonaktifkannya kapan saja.'] },
          { q: 'Apakah saya perlu wallet untuk melihat-lihat?', a: ['Tidak. Setiap pasar, grafik, dan buku order tampil live tanpa wallet, dan Simulasi memperdagangkan {practiceBalance} dana simulasi di harga live.'] },
          { q: 'Berapa biaya sebuah trade?', a: ['RXN: {feeStd} untuk order yang mungkin mengambil likuiditas, 0 untuk Post-Only Anda sendiri. Hyperliquid: {hlTaker} taker, {hlMaker} maker pada tier pertamanya. Untuk {exSize}, order market berbiaya sekitar {exTakerTotal}. [Biaya](/docs/fees).'] },
          { q: 'Bisakah saya trading saham pada hari Minggu?', a: ['Bisa. Pasar HIP-3 untuk saham dan indeks AS diperdagangkan 24/7 di Hyperliquid, saat bursa New York tutup. Saat pembukaan, harga bisa melompati stop. [Jam trading dan akhir pekan](/docs/trading#hours).'] },
          { q: 'Apa itu Guard?', a: ['Stop otomatis yang dipasang RXN di Hyperliquid untuk seluruh posisi, di {guardWay} dari jarak menuju harga likuidasi Anda. Guard aktif secara default dan menutup posisi sebelum likuidasi. Di pasar yang bergerak cepat, Guard tidak selalu berhasil. [Guard](/docs/trading#guard).'] },
          { q: 'Berapa leverage yang bisa saya pakai?', a: ['Hingga maksimum yang ditetapkan Hyperliquid untuk setiap pasar. Di atas {consentAbove}, tiket order meminta satu persetujuan.'] },
          { q: 'Bagaimana cara deposit dan tarik dana?', a: ['Deposit dari chain mana pun lewat Relay atau dari Arbitrum lewat jalur resmi; RXN tidak mengambil biaya untuk deposit. Tarik ke chain mana pun lewat Relay, atau ke Arbitrum dengan biaya Hyperliquid {hlWithdrawFee}. [Akun & dana](/docs/account).'] },
          { q: 'Apa yang terjadi jika rxn.gg tidak bisa diakses?', a: ['Posisi dan order Anda tetap di Hyperliquid; kelola di app.hyperliquid.xyz dengan wallet yang sama.'] },
          { q: 'Bagaimana prediksi membayar?', a: ['Satu lembar membayar $1 jika sisinya menang dan tidak membayar apa pun jika kalah; Anda bisa menjual sebelum berakhir. [Prediksi](/docs/predictions).'] },
          { q: 'Bisakah agen AI trading untuk saya?', a: ['Bisa, dalam anggaran dan tanggal berakhir yang Anda tanda tangani, dengan kunci yang tidak bisa menarik dana. [Agen](/docs/agents).'] },
          { q: 'Apakah RXN punya bot atau copy trading?', a: ['Ya: bot grid, DCA dan Tren, autopilot yang menjalankannya dari komputer Anda, dan copy trading di bawah mandat Anda sendiri — masing-masing juga berjalan di Simulasi. Mana yang trading dengan uang sungguhan di situs ini disebutkan di [peta produk](/docs/map). [Ikuti agen](/docs/agents#copy). [Otomatisasi & bot](/docs/automation).'] },
          { q: 'Apakah poin bernilai uang? Apakah ada token?', a: ['Poin tidak memiliki nilai uang, dan aturan dapat berubah. RXN tidak menjanjikan token maupun penukaran poin.'] },
          { q: 'Apakah RXN broker atau bursa?', a: ['Bukan keduanya. RXN adalah perangkat lunak di depan Hyperliquid, bursa yang berjalan di blockchain-nya sendiri. RXN tidak mengambil sisi lawan trade dan tidak menetapkan harga.'] },
          { q: 'Di mana ketentuan layanan dan pengungkapan risiko?', a: ['Di [rxn.gg/legal](/legal): ketentuan layanan, kebijakan privasi, dan lainnya; pengungkapan risiko lengkap ada di [rxn.gg/risk](/risk).'] },
          { q: 'Wallet apa saja yang didukung?', a: ['Wallet EVM di browser Anda — Rabby, MetaMask, Coinbase Wallet, dan lainnya. Di ponsel, buka rxn.gg di browser aplikasi wallet Anda.'] },
        ],
      },
      { scheme: 'key', labels: ['Kunci RXN bisa', 'Trading: pasang, ubah, batalkan order', 'Tidak pernah bisa', 'Menarik atau memindahkan dana Anda'], caption: 'Hyperliquid sendiri menolak setiap penarikan atau transfer yang ditandatangani kunci ini.' },
      { h2: 'Belum tersedia', id: 'not-yet' },
      { p: 'Fitur yang dibangun atau direncanakan ada di [peta produk](/docs/map) beserta statusnya. Token tidak ada dan tak dijanjikan.' },
      { h2: 'Glosarium', id: 'glossary' },
      { p: 'Setiap istilah perpetual dalam bahasa sederhana, dari basis hingga TWAP.' },
      {
        more: 'Buka glosarium',
        body: [
          {
            terms: [
              { term: 'Futures perpetual (perp)', def: 'Kontrak atas harga suatu aset tanpa tanggal jatuh tempo: Anda membuka long atau short dengan leverage, dan funding menjaga harganya tetap dekat dengan harga aset.' },
              { term: 'Long / Short', def: 'Long untung saat harga naik; short untung saat harga turun.' },
              { term: 'Margin', def: 'Dana yang Anda pasang untuk sebuah posisi. Pada posisi Isolated, inilah yang bisa hilang.' },
              { term: 'Leverage', def: 'Ukuran posisi dibagi margin. Pada {exLeverage}, margin {exMargin} menahan posisi {exSize}.' },
              { term: 'Isolated / Cross', def: 'Isolated hanya mempertaruhkan margin posisi itu sendiri; Cross memakai seluruh akun.' },
              { term: 'Likuidasi', def: 'Hyperliquid menutup posisi yang marginnya turun ke level maintenance; margin hilang.' },
              { term: 'Maintenance margin', def: 'Margin minimum yang harus dijaga sebuah posisi: separuh margin awal pada leverage maksimum pasar.' },
              { term: 'Harga mark', def: 'Harga yang dipakai Hyperliquid untuk PnL dan likuidasi, dibangun dari beberapa sumber sehingga satu trade tidak bisa menggerakkannya.' },
              { term: 'Funding', def: 'Pembayaran per jam antara long dan short yang menjaga perpetual tetap dekat dengan harga asetnya.' },
              { term: 'Open Interest (OI)', def: 'Total ukuran posisi terbuka di sebuah pasar.' },
              { term: 'Buku order', def: 'Semua order beli dan jual yang menunggu di setiap harga.' },
              { term: 'Maker / Taker', def: 'Order maker menunggu di buku order; order taker langsung terisi melawannya. Taker biasanya membayar lebih.' },
              { term: 'Post-Only', def: 'Order limit yang hanya menunggu dan tidak pernah mengambil likuiditas. Order yang Anda pasang sendiri tidak membayar apa pun ke RXN.' },
              { term: 'Slippage', def: 'Selisih antara harga yang Anda lihat dan harga rata-rata yang Anda dapat.' },
              { term: 'TP / SL', def: 'Take Profit dan Stop Loss: order yang menutup posisi pada keuntungan atau kerugian yang Anda tetapkan.' },
              { term: 'Guard', def: 'Stop otomatis RXN sebelum likuidasi, di {guardWay} dari jarak menuju harga likuidasi.' },
              { term: 'Biaya builder', def: 'Cara Hyperliquid agar front end seperti RXN bisa mengenakan biaya atas order yang dikirimnya, hingga batas atas yang Anda setujui.' },
              { term: 'Kunci agen', def: 'Kunci yang disetujui wallet di Hyperliquid untuk trading atas namanya. Kunci ini tidak pernah bisa menarik dana.' },
              { term: 'HIP-3', def: 'Pasar yang di-deploy tim lain di Hyperliquid — saham, indeks, komoditas, forex.' },
              { term: 'Mode growth', def: 'Pengaturan HIP-3 tempat Hyperliquid memangkas biayanya di suatu pasar; RXN mengenakan {feeGrowth} di sana.' },
              { term: 'HIP-4', def: 'Pasar hasil (prediksi) milik Hyperliquid.' },
              { term: 'Venue', def: 'Tim yang men-deploy pasar HIP-3, atau tempat sebuah prediksi diselesaikan.' },
              { term: 'Akun unified', def: 'Akun Hyperliquid dengan satu saldo spot per token, yang USDC-nya menjadi margin untuk futures perpetual.' },
              { term: 'Relay', def: 'Layanan lintas chain yang dipakai RXN untuk deposit, penarikan, bridge, dan swap.' },
              { term: 'AGG', def: 'Layanan yang meneruskan order prediksi ke Polymarket dan venue lain; RXN menampilkan event-eventnya dalam satu tab.' },
              { term: 'MCP', def: 'Model Context Protocol: cara asisten AI seperti Claude menggunakan tool RXN.' },
              { term: 'Mandat', def: 'Yang Anda tanda tangani untuk agen atau bot: kerugian maksimal, pasar, leverage, tanggal berakhir.' },
              { term: 'Autopilot', def: 'RXN menjalankan bot Anda di dalam mandatnya: di komputer Anda dulu, nanti di server.' },
              { term: 'Copy trading', def: 'Mengulang trade seorang leader di akun Anda sendiri, dalam batas Anda sendiri.' },
              { term: 'Basis', def: 'Selisih antara harga perpetual dan harga spot aset yang sama.' },
              { term: 'TWAP', def: 'Time-weighted average price (harga rata-rata tertimbang waktu): satu order dipecah menjadi potongan seiring waktu.' },
              { term: 'Simulasi', def: 'Trading dengan dana simulasi di harga live.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
