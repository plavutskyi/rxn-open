import type { Messages } from '../index.ts';

/**
 * Kata-kata spot di tiket: membeli dan menjual pasangan spot dari sebuah futures di Hyperliquid (UBTC/USDC di samping BTC) dengan kunci RXN yang sama. Spot membeli token itu sendiri: tanpa leverage dan tanpa likuidasi — dikatakan jelas, tanpa janji. Biaya RXN hanya pada penjualan.
 */
const spotTicket = {
  market: { label: 'Futures atau spot', perp: 'Futures', spot: 'Spot' },
  head: { about: 'Tentang {pair}' },
  about: 'Spot: Anda membeli {base} itu sendiri, dibayar penuh dari {quote} di spot. Tanpa leverage, tanpa likuidasi, tanpa funding. Untuk menjual, Anda perlu {base} yang Anda pegang. Hyperliquid memotong biaya spot dari yang Anda terima; biaya RXN hanya berlaku pada penjualan.',
  side: { label: 'Beli atau jual', buy: 'Beli', sell: 'Jual' },
  unit: { label: 'Jumlah dalam', coins: '{base}', usd: 'USD' },
  amount: 'Jumlah',
  held: 'Di spot: {coins} {base} · {usd} {quote}',
  reading: 'Membaca saldo spot Anda…',
  lines: { pay: 'Anda bayar', get: 'Anda terima', hyperliquid: 'Biaya Hyperliquid', hyperliquidUpTo: 'Biaya Hyperliquid, paling banyak', rxn: 'Biaya RXN', rxnNone: 'tidak ada saat membeli', slippage: 'Selip harga', total: 'Harga penuh', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} dalam {base}', worst: 'Terisi tidak lebih buruk dari {price}' },
  linesAbout: 'Biaya order ini',
  linesAboutText: 'Hyperliquid memotong biaya spot dari yang diterima order: {base} saat membeli, {quote} saat menjual. Biaya RXN adalah {rate} pada penjualan yang dapat mengambil likuiditas, 0 pada Post only, dan tidak ada saat membeli. Selip harga adalah perjalanan menembus buku di layar dibanding harga tengahnya. Order pasar terisi sekarang tidak lebih buruk dari harga yang ditampilkan, atau tidak terisi sama sekali.',
  act: { buy: 'Beli {base}', sell: 'Jual {base}', buyFor: 'Beli {base} senilai {usd}', sellFor: 'Jual {base} senilai {usd}' },
  simple: { cost: 'Biaya dan selip harga paling banyak {usd}', none: 'Anda tidak punya {base} untuk dijual' },
  problem: { NO_AMOUNT: 'Masukkan jumlah', NO_PRICE: 'Belum ada harga {pair}', NO_TOKEN: 'Anda tidak punya {base} untuk dijual', NOT_ENOUGH_TOKEN: '{base} Anda lebih sedikit dari penjualan ini', NOT_ENOUGH: '{quote} di spot tidak cukup untuk pembelian ini', BELOW_MINIMUM: 'Hyperliquid menerima order mulai $10', POST_ONLY_CROSSES: 'Pada harga ini, Post only akan mengambil likuiditas: order akan dibatalkan', DEPTH: 'Buku saat ini berisi kurang dari ukuran ini', NOT_ENABLED: 'Perdagangan spot belum aktif di build ini', NO_BOOK: 'Saat ini tidak ada buku hidup untuk {pair}: tidak ada yang dikirim', STALE: 'Buku {pair} tidak diperbarui selama beberapa detik: tidak ada yang dikirim' },
  move: { needed: 'Spot Anda berisi {quote} lebih sedikit dari pembelian ini. Pindahkan dulu {usd} dari futures.', act: 'Pindahkan {usd} ke spot', confirm: 'Konfirmasi di dompet Anda', after: 'Dipindahkan. Saldo diperbarui sebentar lagi.' },
  done: { bought: 'Membeli {size} {base} di {price}', sold: 'Menjual {size} {base} di {price}', boughtSize: 'Membeli {size} {base}', soldSize: 'Menjual {size} {base}', resting: 'Order Anda menunggu di {price}', unmatched: 'Tidak ada yang terisi: buku tidak punya lawan dalam batas harga', silent: 'Hyperliquid belum menjawab. Periksa saldo spot Anda sebelum mencoba lagi', expired: 'Hyperliquid menolaknya karena terlambat. Tidak ada yang diperdagangkan', cancelled: 'Order dibatalkan' },
  orders: { title: 'Order spot terbuka', cancel: 'Batalkan', cancelLabel: 'Batalkan order: {side} {size} di {price}', side: { buy: 'Beli', sell: 'Jual' } },
  confirm: { title: '{act}?', send: 'Kirim' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket.
  page: {
    title: 'Spot',
    sub: 'Beli dan simpan token di Hyperliquid. Tanpa leverage, tanpa likuidasi.',
    metaTitle: 'Spot: beli dan jual token di Hyperliquid | RXN',
    metaDescription: 'Beli dan jual token di spot Hyperliquid dari wallet Anda sendiri. Tanpa leverage, tanpa likuidasi, biaya terlihat sebelum Anda menekan tombol.',
    pairs: 'Pasangan',
    noLeverage: 'Tanpa leverage',
    available: 'Tersedia {amount}',
    shares: 'Bagian dari yang Anda pegang',
    unit: 'Jumlah dalam {unit}. Ubah',
    youGet: 'Anda terima',
    fee: 'Biaya',
    details: 'Detail',
    hide: 'Sembunyikan',
    go: '{side, select, buy {Beli} other {Jual}} {base} · {amount}',
    reading: 'Membaca pasangan spot Hyperliquid…',
    none: 'Belum ada pasangan spot untuk ditampilkan. Coba lagi dalam satu menit.',
    perp: 'Trading {coin} dengan leverage →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
