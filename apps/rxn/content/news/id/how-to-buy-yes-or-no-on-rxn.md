---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "id",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "Cara membeli Ya atau Tidak di pasar prediksi RXN",
  "description": "Pilih sebuah event, pilih Ya atau Tidak, ketik jumlah dan beli, di pasar hasil milik Hyperliquid sendiri, di akunmu sendiri. Lima langkah di layar sungguhan.",
  "lead": null,
  "imageAlt": "Koin polos berputar di tepinya di atas batu sabak gelap, di samping event prediksi RXN.",
  "corrections": []
}
---
Dalam pelajaran ini kamu membeli Ya (Yes) atau Tidak (No) atas sebuah hasil, seperti harga pada suatu tanggal atau sebuah pertandingan, di pasar prediksi milik Hyperliquid sendiri, di akunmu sendiri.

Satu bagian membayar $1 jika sisinya menang dan tidak ada apa-apa jika kalah, jadi yang bisa hilang hanyalah yang kamu bayar.

```step predict-open predict-open-phone
Buka Prediksi di bagian atas RXN. | Bagian atas RXN dengan Prediksi, ditandai (1).
```

```step predict-event
Tekan Buka pada event yang ingin kamu tradingkan. | Daftar event, dengan Buka ditandai pada event teratas (2).
```

Peluang di kartu adalah harga pasar, bukan ramalan: harga satu bagian, sampai $1, dibaca sebagai peluang yang diberikan pasar.

```step predict-side predict-side-phone
Pilih Yes atau No di tiket. | Tiket dengan Yes dan No, ditandai (3).
```

```step predict-amount predict-amount-phone
Ketik jumlahnya dan tekan tombol Beli. | Tiket dengan jumlah, baris, dan tombol Beli, ditandai (4).
```

Baris di atas tombol mengatakan berapa bagian yang dibeli jumlah itu dan berapa yang dimenangkan jika sisimu menang; pembelian tidak dikenai biaya.

```step predict-review
Periksa bagian dan harganya, lalu tekan Beli di peninjauan. | Peninjauan dengan Beli, ditandai (5).
```

Bagianmu ada di akun Hyperliquid: temukan di Portofolio → Prediksi, tempat setiap baris membuka event-nya di sisimu. Jual di sana dengan Jual semua di harga saat itu, atau tunggu: Hyperliquid menyelesaikan hasilnya di akunmu sendiri. Bagian yang bernilai kurang dari $10 di harga bid tidak bisa langsung dijual, karena order minimum Hyperliquid $10: tahan sampai hasilnya, atau jual dengan limit di harga yang disebut tiket.

Di ponsel: Prediksi adalah tab di bagian bawah layar. Di sebuah event, Yes dan No juga ada di bawah, dan tiket terbuka sebagai lembar dengan jumlah dan tombol yang sama.

```details Biaya, penyelesaian, dan angkanya
- Bagian yang menang membayar $1 dan yang kalah tidak membayar apa pun. Tidak ada leverage dan tidak ada likuidasi.
- Pembelian tidak dikenai biaya: Hyperliquid membayar RXN hanya dari penjualan, jadi RXN mengambil 0,02% dari penjualan yang bisa mengambil likuiditas, dan tidak ada dari Limit Post-Only. Penjualan, dan penyelesaian yang menang, membayar biaya spot Hyperliquid.
- Bagian dibayar dari USDC spot milikmu. Jika kurang, tiket menawarkan memindahkan USDC dari perp ke spot dengan satu tanda tangan di dompetmu; uangnya tetap di akun Hyperliquid-mu.
- Market membeli pada harga buku, tidak lebih buruk dari harga yang ditunjukkan peninjauan. Limit menaruh hargamu sendiri di buku.
- Buku yang tipis bisa bergerak cepat karena berita; RXN menulis Pasar tipis saat spread lebar.
- Kartu yang diselesaikan di Polymarket, Kalshi, atau platform lain lewat AGG ditradingkan melalui AGG: kamu masuk dengan dompet dan mengisi akun AGG-mu lebih dulu. RXN mengambil 0,5% dari pembelian lewat AGG, dan satu order AGG membelanjakan paling banyak $25, termasuk biaya.
- Jika pasar prediksi dibatasi untukmu, kamu bertanggung jawab mengikuti aturan setempat.
```

```wrong Apa yang bisa salah
Tombolnya bertuliskan Pindahkan ke spot, bukan Beli | Bagian dibayar dengan USDC spot: tekan tombol itu, tanda tangani sekali di dompetmu, lalu beli.
Tiket mengatakan jumlahnya di bawah minimum Hyperliquid | Naikkan sedikit di atas $10: bagian utuh harus bernilai minimal $10 pada harga order.
Satu sisi menampilkan Tipis, bukan harganya | Hanya sedikit order di sisi itu: buka Buku order di bawah event, atau gunakan Limit dengan hargamu sendiri.
```

## Dari mana angkanya

[Dokumentasi RXN: prediksi](https://rxn.gg/docs/predictions) dan [Dokumentasi RXN: biaya prediksi](https://rxn.gg/docs/predictions#hip4). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
