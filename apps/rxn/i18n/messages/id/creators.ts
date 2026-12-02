import type { Messages } from '../index.ts';

/** Bahasa Indonesia: halaman kreator — agen, versi kode, sesi, dan pendapatan, untung atau rugi — serta tanda kode terbuka. */
const creators = {
  metaTitle: 'Kreator {who}: agen AI di RXN',
  metaDescription: '{n, plural, other {# agen}} oleh {who} di RXN: versi kodenya, sesi-sesinya, dan pendapatan kreator dari biaya RXN, untung atau rugi.',
  missing: 'Kreator tidak ditemukan',
  eyebrow: 'Kreator',
  sub: 'Agen yang dipublikasikan wallet ini, kode yang ditandatanganinya untuk agen-agen itu, sesi-sesinya, dan bagiannya dari biaya RXN, untung atau rugi.',
  go: 'Lihat agen',
  build: 'Buat agen',
  figures: {
    agents: 'Agen',
    runs: 'Sesi',
    running: 'Sedang berjalan',
    earned: 'Pendapatan, untung atau rugi',
  },

  agents: {
    title: 'Agen',
    count: '{n, plural, other {# agen}}',
    runs: '{n, plural, =0 {Belum ada sesi} other {# sesi}}',
    running: '{n} sedang berjalan',
    lastRun: 'terakhir ditandatangani {day}',
    earned: 'Pendapatan {usd}, untung atau rugi',
    withdrawn: 'Ditarik dari pasar pada {day}',
    removed: 'Diturunkan oleh RXN',
    partial: 'Sebagian halaman ini tidak bisa dibaca barusan: yang tampil mungkin lebih sedikit dari yang ada.',
  },

  code: {
    title: 'Kode',
    open: 'Kode terbuka',
    none: 'Belum ada kode yang ditandatangani',
    noneLine: 'Kreatornya belum menyebutkan letak kodenya.',
    commit: 'Commit {commit}',
    checkedOn: 'Diperiksa {day}',
    asOf: 'Per {day}',
    cannot: 'RXN tidak bisa memastikan bahwa sebuah sesi memakai kode ini: order di Hyperliquid membawa tag agen, tak pernah program yang memasangnya.',
    versions: '{n, plural, other {# versi}}',
    signed: 'Ditandatangani {day}',
    runs: '{n, plural, =0 {tidak ada sesi yang ditandatangani selama versi ini yang terbaru} other {# sesi ditandatangani selama versi ini yang terbaru}}',
    before: '{n, plural, other {# sesi}} ditandatangani sebelum ada kode',
    how: 'Cara pemeriksaannya',
  },
  checks: {
    matches: 'Diperiksa',
    mismatch: 'Tidak cocok',
    missing: 'Tidak ditemukan',
    outside: 'Di luar branch utama',
    dropped: 'File hilang dari branch',
    limited: 'Batas GitHub tercapai',
    unread: 'Belum diperiksa',
  },
  checkLines: {
    matches: 'Commit ini publik dan ada di riwayat branch utama repositori, dan rxn-agent.json-nya, seperti file di branch itu saat diperiksa, menyebut agen ini dan wallet ini.',
    mismatch: 'rxn-agent.json di commit ini menyebut agen lain atau wallet lain.',
    missing: 'Tidak ada apa pun di alamat ini: repositorinya privat, dipindah, atau sudah hilang, GitHub tidak mengenal commit itu di sana, atau rxn-agent.json tidak ada di root-nya.',
    outside: 'rxn-agent.json-nya menyebut agen ini dan wallet ini, tetapi commit-nya tidak ada di riwayat branch utama repositori: mungkin ada di branch lain, atau hanya di sebuah fork.',
    dropped: 'Commit ini ada di riwayat branch utama repositori dan rxn-agent.json-nya menyebut agen ini dan wallet ini, tetapi file di branch itu sekarang tidak: file itu dihapus, diubah, atau baru di-push beberapa menit lalu. Commit saja tidak membuktikan apa pun.',
    limited: 'Batas GitHub untuk server RXN sudah tercapai, jadi commit ini tidak diperiksa. Tanda tangani lagi nanti.',
    unread: 'Sumbernya tidak menjawab, jadi tidak ada yang diperiksa.',
  },

  earned: {
    title: 'Pendapatan',
    line: '{share} dari biaya RXN yang dibayar sesi-sesinya, untung atau rugi: bagian dari biaya, tak pernah dari keuntungan — orang yang menjalankan agen-agen ini bisa rugi.',
    week: 'Minggu',
    fee: 'Biaya RXN',
    share: 'Bagian kreator',
    total: 'Total semua minggu tercatat',
    none: 'Belum ada pendapatan: satu minggu dihitung pada hari Senin sesudahnya, dari fill sesi-sesinya.',
    paid: 'Dibayar setiap Senin dalam USDC ke wallet ini setelah jumlah terutang mencapai {min} atau lebih, dari buku besar yang sama dengan referral; jika kurang, menunggu minggu berikutnya. Yang sudah dibayar terlihat oleh pemiliknya di rxn.gg/agents.',
  },

  form: {
    open: 'Kode',
    title: 'Tanda tangani letak kodenya',
    repo: 'Repositori GitHub publik',
    commit: 'Hash commit',
    commitHint: 'Hash lengkap 40 karakter',
    file: 'Di commit itu, di branch utama repositori, rxn-agent.json di root menyebut agen ini dan wallet Anda — dan tetap ada di branch itu:',
    sign: 'Tanda tangani',
    badRepo: 'Repositori GitHub: github.com/owner/name.',
    badCommit: 'Hash commit lengkap: 40 karakter, 0–9 dan a–f.',
    fine: 'Anda menandatangani pesan. Bukan transaksi, tanpa gas. RXN membaca file itu sekali di commit dan di branch utama, lalu menanyakan ke GitHub apakah commit-nya ada di branch itu; RXN tidak bisa memeriksa kode apa yang dipakai sebuah sesi.',
    done: 'Ditandatangani: {check}.',
    page: 'Halaman kreator Anda',
    latest: 'Terbaru: {repo} di commit {commit} · {check}',
  },

  errors: {
    versions: 'Agen ini sudah punya {n} versi yang ditandatangani: batas maksimal untuk satu agen.',
    notYours: 'Hanya wallet yang memublikasikan agen ini yang bisa menandatangani letak kodenya.',
  },
} satisfies Messages['creators'];

export default creators;
