import type { Messages } from '../index.ts';

/**
 * Kata-kata venue terbaik: di tab Market tiket, untuk pasar yang ada di beberapa venue, satu baris menyebut di mana
 * masuk dengan ukuran ini di harga pasar paling murah secara total, dengan funding di bawahnya, dan perbandingan sekali
 * ketuk. Hanya masuk yang dibandingkan. Perbandingan, bukan saran atau janji.
 */
const venue = {
  line: {
    cheaper: 'Masuk di {venue} lebih murah {bps}',
    here: 'Masuk paling murah di sini untuk ukuran ini',
    hereOf: 'Masuk paling murah di sini: {n} dari {m} venue dibandingkan',
    thinHere: 'Order book terlalu tipis di sini; {venue} menampung ukuran ini',
    thinAll: 'Order book terlalu tipis di setiap venue untuk ukuran ini',
    reading: 'Membandingkan venue…',
    noRate: 'Biaya di sini belum terbaca: tidak ada perbandingan',
    alone: 'Tidak ada venue lain dengan syarat yang sama',
    staleAll: 'Order book venue lain tidak diperbarui: tidak ada yang dibandingkan',
    funding: 'Funding sekarang: {there} di sana, {here} di sini',
    fundingHere: 'Funding sekarang: {here}',
  },
  why: {
    price: 'harga lebih baik',
    book: 'order book lebih dalam',
    fees: 'biaya lebih rendah',
    growth: 'mode pertumbuhan',
  },
  fund: {
    pays: 'Anda membayar {bps}/jam',
    gets: 'Anda menerima {bps}/jam',
    zero: 'nol',
    unknown: 'belum terbaca',
  },
  compare: 'Bandingkan',
  hide: 'Sembunyikan',
  region: 'Venue yang dibandingkan untuk ukuran ini',
  head: 'Untuk {usd} di harga pasar sekarang, dibanding harga acuan',
  headSize: 'Untuk ukuran Anda',
  about: 'Cara venue dibandingkan',
  aboutText: 'Setiap venue dihitung untuk jumlah dolar yang sama, masuk di harga pasar sekarang, dari satu harga: oracle venue tempat tiket Anda berada. Harga penuhnya adalah spread dan kedalaman order book-nya (slippage dari harga tengahnya), biaya Hyperliquid di sana — termasuk bagian venue HIP-3 dan mode pertumbuhan — dan biaya RXN, ditambah jarak harganya dari oracle itu. Harga yang berjarak lebih dari {apart} adalah kontrak lain, dan venue yang margin-nya dalam token lain akan membuat token Anda menganggur: keduanya tidak disebut lebih murah. Cara yang Anda pilih ditampilkan sebagai acuan; yang dibandingkan adalah order pasar. Funding adalah tarif jam ini di setiap venue dan berubah setiap jam. Kedalaman adalah yang tersedia di sisi yang diambil order Anda, dalam {slip} dari harga tengah. Ini perbandingan, bukan saran: order book, biaya, dan funding bergerak. RXN tidak pernah memindahkan order Anda: berpindah venue mengganti pasar, dan Anda meninjau order seperti biasa.',
  aboutSign: 'Setiap angka adalah biaya masuk dibanding harga acuan: di bawah nol, harga venue lebih baik dari acuan melebihi biayanya. Biayanya tetap dibayar, dan baris di bawahnya menyebut berapa.',
  tag: {
    here: 'Di sini',
    cheapest: 'Termurah',
    margin: 'Margin dalam {token}',
    marginUnknown: 'Token margin belum terbaca',
    apart: 'Kontrak lain · selisih {pct}',
  },
  anotherToken: 'token lain',
  fees: 'Biaya {price}',
  slip: 'Spread dan kedalaman {bps} · {gap}',
  slipOnly: 'Spread dan kedalaman {bps}',
  thin: 'Order book terlalu tipis',
  reading: 'Membaca order book…',
  stale: 'Order book tidak diperbarui',
  noRate: 'Biaya belum terbaca',
  gap: {
    same: 'harga sama dengan acuan',
    dearer: 'harga {bps} lebih mahal',
    better: 'harga {bps} lebih baik',
  },
  wayRef: '{way}, sebagai acuan: {price}',
  funding: {
    pays: 'Funding sekarang: Anda membayar {bps} · {usd} per jam',
    gets: 'Funding sekarang: Anda menerima {bps} · {usd} per jam',
    zero: 'Funding sekarang: nol',
    unknown: 'Funding belum terbaca',
  },
  depth: {
    usd: 'Kedalaman {usd}',
    none: 'Kedalaman —',
  },
  switch: 'Pindah',
  switchTo: 'Trading di {venue}',
} satisfies Messages['venue'];

export default venue;
