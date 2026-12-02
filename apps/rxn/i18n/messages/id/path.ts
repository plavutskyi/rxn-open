import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Panduan Simulasi',
  of: '{n} dari {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Langkah {n} dari {total}: {title}',
  close: 'Tutup Panduan Simulasi selamanya',
  fold: 'Lipat Panduan Simulasi',
  folded: 'Panduan Simulasi',
  skip: 'Lewati',
  done: 'selesai',
  skipped: 'dilewati',
  steps: {
    trade: 'Trade',
    stop: 'Stop',
    exit: 'Keluar',
    plan: 'Rencana',
    bot: 'Bot',
  },
  trade: {
    title: 'Trade pertama Anda',
    do: 'Pilih jumlah, lalu Long atau Short.',
    why: 'Sebelum Anda mengetuk, tiket menunjukkan kerugian terbesar dan biaya yang Anda bayar.',
    go: 'Buka tiket',
    glow: 'Baca sebelum mengetuk',
  },
  stop: {
    title: 'Jangan biarkan rugi membesar',
    do: 'Pasang stop pada posisi Anda.',
    why: 'Stop membatasi rugi di dekat harga Anda; di pasar cepat bisa terisi sedikit lebih buruk.',
    at: 'Posisi Anda tertutup di {price}.',
    none: 'Buka trade dulu: langkah 1.',
    go: 'Pasang stop',
    change: 'Ubah stop',
    glow: 'Stop Anda',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Posisi Anda',
  },
  exit: {
    title: 'Cara keluar',
    do: 'Tutup setengah, lalu sisanya — di posisi Anda.',
    why: 'Menutup setengah mengunci sebagian hasil; sisanya tetap terbuka.',
    go: 'Buka posisi saya',
    glow: 'Tutup setengah atau semua',
  },
  plan: {
    title: 'Rencana Anda sendiri',
    do: 'Tiga baris sebelum trade berikutnya.',
    why: 'Tentukan di mana Anda salah sebelum pasar mengujinya.',
    lights: 'Gerak harga',
    lightsAbout: 'Arah harga dalam 1 jam, 4 jam, dan sehari. Yang sudah terjadi, bukan ramalan.',
    frame: '{frame, select, 1h {1 jam} 4h {4 jam} other {1 hari}}',
    way: '{way, select, up {naik} down {turun} flat {datar} other {belum dibaca}}',
    side: 'Sisi',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Alasan saya masuk',
    whys: {
      trend: 'Tren',
      level: 'Level harga',
      news: 'Berita',
      other: 'Lainnya',
    },
    wrong: 'Di mana saya salah',
    take: 'Di mana saya ambil untung',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard menutup di sini di harga pasar; bisa terlewati.',
    keep: 'Simpan rencana',
    kept: 'Rencana disimpan. Stop dan take ada di posisi Anda.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Rencana disimpan. Stop ada di posisi Anda.',
    keptNoPosition: 'Rencana disimpan. Trade berikutnya bisa memakainya.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Browser ini tidak menyimpan rencana: hanya berlaku untuk kunjungan ini.',
    notKeptOnPosition: 'Stop dan take ada di posisi Anda, tetapi browser ini tidak menyimpan rencana.',
    notKeptOnPositionStop: 'Stop ada di posisi Anda, tetapi browser ini tidak menyimpan rencana.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Harga disesuaikan ke langkah pasar. Periksa lalu tekan lagi.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Lanjut',
    change: 'Ubah',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Jika stop tersentuh, posisi rugi sekitar {usd}, termasuk biaya.',
    lossShare: 'Jika stop tersentuh, trade rugi sekitar {pct} dari ukurannya, termasuk biaya.',
    problems: {
      price: 'Menunggu harga…',
      wrong: 'Untuk long, stop di bawah harga; untuk short, di atasnya.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard menutup posisi sebelum stop ini. Pasang stop lebih dekat ke harga.',
      take: 'Untuk long, take di atas harga; untuk short, di bawahnya.',
    },
  },
  bot: {
    title: 'Serahkan ke bot',
    do: 'Jalankan bot di Simulasi.',
    doPlanTake: 'Satu kalimat menyerahkan rencana Anda, dengan stop dan take, ke bot di Simulasi.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Satu kalimat menyerahkan rencana Anda, dengan stop, ke bot di Simulasi.',
    why: 'Bot berjalan selama RXN terbuka — di kertas dulu.',
    sentence: 'Bot dari satu kalimat',
    grid: 'Grid di tiket',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Buka Bot',
    say: '{side} {coin}, stop di {wrong}',
    sayTake: '{side} {coin}, stop di {wrong}, take di {take}',
    sayTrend: '{side} {coin} saat tren searah, stop di {wrong}',
    sayTrendTake: '{side} {coin} saat tren searah, stop di {wrong}, take di {take}',
    glow: 'Bot di Simulasi',
  },
  end: {
    title: 'Lima dari lima',
    line: 'Siap dengan uang sungguhan? Hubungkan wallet. Akun Simulasi Anda tetap ada.',
    wallet: 'Hubungkan wallet',
    learn: 'Cara kerja wallet',
    finish: 'Selesai',
  },
  offer: {
    title: 'Baru di futures?',
    line: 'Lima langkah singkat di Simulasi, dengan {amount} uang latihan.',
    go: 'Mulai di Simulasi',
    close: 'Nanti saja',
  },
} satisfies Messages['path'];

export default path;
