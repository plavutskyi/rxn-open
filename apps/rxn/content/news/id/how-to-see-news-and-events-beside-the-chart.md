---
{
  "slug": "how-to-see-news-and-events-beside-the-chart",
  "locale": "id",
  "of": "b9ab5a1a84f33dff",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:51Z"
  },
  "title": "Cara melihat berita dan peristiwa sebuah pasar di samping grafik di RXN",
  "description": "Satu baris di atas grafik menyebut apa yang baru di sebuah pasar: laporan keuangan, rilis inflasi atau ketenagakerjaan, pencatatan baru, funding yang tidak biasa. Empat langkah dengan layar asli.",
  "lead": null,
  "imageAlt": "Terminal RXN miring di langit malam, dengan baris berita dan peristiwa di atas grafik dan daftarnya terbuka.",
  "corrections": []
}
---
Dalam pelajaran ini Anda melihat apa yang baru di sebuah pasar tanpa meninggalkan grafik: apa yang akan datang, apa yang baru saja terjadi, dan dari mana setiap fakta berasal. Fitur ini berjalan di Riil dan di Simulasi, dengan wallet maupun tanpa wallet.

```step wire-line
Buka sebuah pasar di terminal dan baca baris di atas grafik. | Terminal pada NVIDIA dengan baris di atas grafik, ditandai (1).
```

```step wire-feed
Ketuk baris itu untuk membuka umpan. | Umpan terbuka di bawah baris, dengan Akan datang, ditandai (2).
```

```step wire-scope
Ganti umpan ke Semua posisi saya untuk melihat setiap pasar yang Anda pegang. | Umpan dengan Semua posisi saya terpilih, ditandai (3).
```

```step wire-source
Beralih ke Terperinci dan ketuk sebuah fakta untuk melihat sumbernya. | Umpan terperinci dengan sebuah fakta terbuka ke sumbernya, ditandai (4).
```

```details Dari mana faktanya, dan seberapa sering
- **Dari kalender**: laporan keuangan perusahaan, inflasi (CPI), ketenagakerjaan dan keputusan Fed, jadwal EIA dan OPEC+ untuk minyak, serta hari libur bursa saham. Kripto tidak punya satu pun, sama seperti di kalender.
- **Dari Hyperliquid**: pasar dalam 7 hari pertamanya, funding yang melewati titik tertinggi atau turun di bawah titik terendah pekan yang sudah diselesaikan, dan gerak saham atau indeks lebih dari 5% dalam sehari dengan nilai transaksi $1 juta.
- **Dari RXN**: artikel rxn.gg/news tentang pasar itu, dan dokumen SEC yang sudah dibaca editor RXN.
- **Kapan**: laporan keuangan masuk ke umpan 7 hari sebelumnya, hari libur 3 hari dan jadwal lain 2 hari; pasar baru, dokumen SEC, atau artikel bertahan 7 hari, sisanya 1 sampai 3 hari. Baris lebih dulu menampilkan apa yang akan datang atau terjadi dalam sehari, dan halaman membaca ulang umpan setiap 2 menit selama terbuka.
- **Semua posisi saya**: hingga 8 pasar yang Anda pegang, dari akun Simulasi Anda atau akun wallet Anda.
- **Sederhana atau Terperinci**: kalimat sederhana, atau waktu persis dan jenis setiap fakta. Faktanya sama.
- **Di ponsel**: baris berada di antara pasar dan grafik, dan umpan terbuka sebagai lembar yang bertumpu di atas Long dan Short.
```

```wrong Apa yang bisa salah
Baris berbunyi Berita dan peristiwa dengan sebuah angka | Tidak ada yang akan datang atau terjadi di pasar dalam sehari. Angka itu adalah jumlah fakta di umpan: ketuk baris untuk melihat Akan datang, Terbaru, dan Semua posisi saya.
Cincin setengah terisi ada di samping baris | Satu sumber tidak menjawab kali ini; yang ditampilkan baris sudah terbaca. Baris mencoba lagi dengan sendirinya.
Berita dan peristiwa tampil dengan cincin setengah terisi tanpa angka | Tidak ada sumber yang menjawab. Tunggu satu menit: grafik dan tiket berjalan seperti biasa.
```

Setiap baris adalah fakta dengan waktu dan sumbernya, bukan saran dan bukan ramalan. Laporan atau rilis data bisa menggerakkan harga dengan cepat, dan perpetual dengan leverage bisa menghabiskan margin Anda.

## Dari mana angkanya

[Dokumentasi RXN: berita dan peristiwa di samping grafik](https://rxn.gg/docs/markets#wire) dan [kalender laporan keuangan Nasdaq](https://www.nasdaq.com/market-activity/earnings). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
