import type { Messages } from '../index.ts';

/**
 * Teks pengaman dalam bahasa Indonesia; sumbernya `en/safety.ts`. Batas menahan, tidak menjanjikan.
 */
const safety = {
  group: 'Pengaman',
  strict: {
    label: 'Mode ketat',
    hint: 'Batas yang dilanggar menahan transaksi baru',
  },
  trades: {
    label: 'Transaksi per hari',
    hint: 'Paling banyak transaksi baru sejak tengah malam',
    empty: 'Tanpa batas',
  },
  streak: {
    label: 'Rugi beruntun',
    hint: 'Lalu jeda tanpa transaksi baru',
    off: 'Mati',
    pause: 'Jeda',
    hours: '{h} jam',
  },
  honest: 'Batas tidak membatasi kerugian itu sendiri: slipage dan likuidasi bisa mengambil lebih dari stop. Batas hanya menahan order yang dikirim lewat RXN.',
  warns: 'Selalu diingatkan: transaksi lebih besar setelah rugi, dan menambah posisi yang sedang rugi.',
  glance: {
    strict: 'ketat',
    trades: '{n, plural, other {# transaksi}} per hari',
    streak: 'jeda setelah {n, plural, other {# rugi}}',
  },
  find: {
    RISK_OVER: 'Risiko {risk}: di atas batas {limit} per transaksi',
    RISK_OVER_MARGIN: 'Tanpa stop: margin {risk} dipertaruhkan, di atas batas {limit} per transaksi',
    RISK_OVER_ACCOUNT: 'Tanpa stop: seluruh akun dipertaruhkan; batas Anda {limit} per transaksi',
    TRADES_DAY: 'Transaksi hari ini: {n} dari {limit}; yang baru mulai {when}',
    LOSS_STREAK: '{n, plural, other {# rugi}} beruntun: jeda sampai {when}',
    SIZE_UP: 'Lebih besar dari transaksi yang baru rugi: {usd} dibanding {last}',
    ADD_TO_LOSER: 'Menambah {side, select, long {long} other {short}} yang sedang rugi: {usd} sekarang',
    UNREAD: 'Membaca transaksi hari ini…',
    UNREAD_POSITION: 'Membaca posisi…',
    UNREAD_PRICE: 'Menghitung harga order…',
  },
  held: 'Mode ketat: {say}. Menutup posisi tetap bisa.',
  open: 'Aturan saya',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Rugi beruntun terpanjang: {n, plural, other {# transaksi}} berturut-turut, {usd}',
    make: 'Jadikan aturan',
  },
} satisfies Messages['safety'];

export default safety;
