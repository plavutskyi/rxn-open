---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "locale": "id",
  "of": "a3648d78fd79f8ef",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "Cara trading dari keyboard di meja Scalping RXN",
  "description": "Buka tata letak Scalping, atur jumlah yang dikirim tombol, aktifkan sekali klik dan tombol pintas, lalu ubah tombol mana pun. Lima langkah di layar asli.",
  "lead": null,
  "imageAlt": "Meja Scalping RXN miring di langit malam: buku scalper, aliran trade, dan grafik di samping tiket order.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menyiapkan meja Scalping dan trading dari keyboard: sebuah tombol bekerja pada pasar yang tampil di layar dan langsung mengirim order.

Kecepatan membuat kesalahan lebih mahal. Tombol pintas tetap mati sampai Anda menyalakannya, dan tidak mengirim apa pun tanpa sekali klik.

```step keys-view
Buka menu Tata letak di kanan atas lalu pilih Scalping. | Menu Tata letak dengan tampilan Scalping, ditandai (1).
```

Buku scalper menggantikan buku order: trade di setiap harga, seberapa dalam buku terlihat, dan aliran trade besar di bawahnya.

```step keys-amount
Tekan Lanjutan di tiket order lalu ketik jumlah yang akan dikirim sebuah tombol. | Tiket order Lanjutan dengan jumlah dalam USDC, ditandai (2).
```

```step keys-oneclick
Centang Trading sekali klik di bawah tiket order. | Trading sekali klik di bawah tombol tiket order, ditandai (3).
```

```step keys-on
Tekan tombol tanda tanya lalu centang Tombol pintas aktif. | Daftar tombol dengan Tombol pintas aktif, ditandai (4).
```

```step keys-change
Klik sebuah tombol di daftar, lalu tekan tombol yang Anda inginkan sebagai gantinya. | Sebuah tombol di daftar menunggu tombol barunya, ditandai (5).
```

Delete menghapus sebuah tombol. Di bawah Di meja Scalping, daftar menampilkan tombol milik meja itu sendiri.

```details Apa yang dilakukan setiap tombol, dan remnya
- **B dan S** memulai kejar beli atau kejar jual dengan jumlah di tiket order, dan **C** menghentikannya. Kejar dari tombol memakai jumlah dalam USDC atau koin, tidak pernah Risiko.
- **F, R, E, dan H** menutup semua, membalik posisi, memindahkan stop ke BEP, dan menutup separuh posisi pasar di layar. **X** membatalkan order pasar itu.
- **Di meja Scalping**, Shift B dan Shift S mengirim order market, yang ditolak jika buku order lebih tua dari 1 detik. Shift C menutup posisi dan Shift X membatalkan semua order.
- **Sekali klik** langsung mengirim dari grafik, buku order, atau tombol, tanpa tekanan kedua. Fitur ini mati lagi saat Anda memuat ulang halaman.
- **Scalp Guard** memperlambat Anda saat itu penting: paling banyak 30 order per menit, jeda 5 menit setelah 3 kali rugi berturut-turut, dan tidak ada order ke spread di atas 0,1%.
- **Tombol Anda** dan Tombol pintas aktif disimpan di perangkat ini. Tombol tidak pernah bekerja saat Anda mengetik di sebuah kolom atau saat sebuah jendela terbuka.
```

```wrong Apa yang bisa salah
Tombol menampilkan sebuah baris, bukan trading | Sekali klik mati: centang Trading sekali klik di bawah tiket order. Tombol tidak pernah mengirim tanpanya.
Kejar dari tombol meminta jumlah dalam USDC atau koin | Ukuran tiket order diatur berdasarkan Risiko: tekan Margin atau Ukuran lalu ketik jumlahnya.
Tombol menyatakan tidak ada posisi | R, E, dan H bekerja pada posisi pasar di layar: buka dulu pasar yang posisinya Anda pegang.
```

## Dari mana angkanya

[Dokumentasi RXN: tombol pintas dan meja scalping](https://rxn.gg/docs/tools#scalp) dan [Dokumentasi RXN: konfirmasi dan sakelar](https://rxn.gg/docs/trading#confirm). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
