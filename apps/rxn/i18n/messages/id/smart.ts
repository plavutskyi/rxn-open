import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Cara eksekusi',
  passive: 'Pasif',
  balanced: 'Seimbang',
  urgent: 'Segera',
  risk: { mayNot: 'Mungkin tidak terisi', after: 'Market setelah {s} dtk', now: 'Terisi sekarang' },
  line: '{risk} · biaya RXN {usd}',
  sum: { thin: 'Buku tipis', pastCap: 'Spread lebar' },
  thin: 'Buku order terlalu tipis',
  pastCap: 'Spread lebih lebar dari {cap}',
  noExits: 'Seimbang tidak membawa TP/SL atau ukuran risiko',
  about: 'Tentang tiga cara',
  aboutText: 'Order yang sama, tiga cara mengeksekusinya, masing-masing dihitung untuk ukuran Anda pada buku order saat ini: harga eksekusi, biaya Hyperliquid dan biaya RXN, total dari harga tengah. Pasif: satu order post-only di bid terbaik (ask terbaik untuk jual) — biaya maker Hyperliquid; order menunggu dan bisa tidak pernah terisi jika harga menjauh. Seimbang: kejar — post-only di harga terbaik, mengikutinya hingga {cap}, selama halaman ini terbuka; setelah {s} detik sisanya masuk ke market, tidak pernah melewati harga itu. Segera: order market sekarang, dalam {slip} dari harga tengah. Ini perbandingan, bukan saran: buku order bergerak. Pilihan Anda disimpan di perangkat ini.',
  button: {
    way: '{way, select, reduce {Kurangi} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Seimbang: tanpa TP/SL',
  },
  allIn: 'Biaya total {price}',
  press: {
    STALE: 'Buku order tidak diperbarui: tidak ada harga untuk menaruh order. Tekan lagi setelah diperbarui.',
    MOVED: 'Harga terbaik bergeser sejak baris ditampilkan. Periksa lalu tekan lagi.',
    NO_PRICE: 'Belum ada harga terbaik untuk menaruh order. Tekan lagi sebentar lagi.',
  },
} satisfies Messages['smart'];

export default smart;
