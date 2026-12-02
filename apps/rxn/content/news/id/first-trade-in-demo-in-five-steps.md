---
{
  "slug": "first-trade-in-demo-in-five-steps",
  "locale": "id",
  "of": "d6f9ee459c7c1aa9",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:52Z"
  },
  "title": "Cara melakukan trade pertama di Simulasi dalam lima langkah, dengan stop dan rencana",
  "description": "Lima langkah di Simulasi dengan uang latihan pada harga live: trade pertama, stop, jalan keluar, rencana tiga baris, dan bot. Tanpa wallet, tanpa pendaftaran.",
  "lead": null,
  "imageAlt": "Terminal RXN di Simulasi dengan kartu panduan lima langkah di atas tiket dan dua barisnya menyala.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menempuh Panduan Simulasi RXN: lima langkah singkat dari dua tombol hingga rencana yang bisa dijalankan bot, dengan $10.000 uang latihan pada harga live Hyperliquid.

Tanpa wallet dan tanpa pendaftaran. Setiap langkah berisi satu tindakan dan satu baris alasan, dan menyalakan bagian terminal yang dibahasnya.

```step demo-path-trade demo-path-phone
Buka Simulasi, pilih jumlah, lalu tekan Long atau Short. | Langkah pertama panduan di atas tiket, dengan Long dan Short ditandai (1) dan dua baris di bawahnya menyala.
```

```step demo-path-stop
Pasang stop pada posisi Anda. | Langkah stop, dengan stop posisi sudah diketik dan Pasang ditandai (2).
```

```step demo-path-exit
Tutup setengah posisi, lalu sisanya. | Langkah keluar di atas tiket, serta Tutup dan Tutup ½ pada posisi, ditandai (3).
```

```step demo-path-plan
Tulis rencana Anda: alasan Anda masuk, di mana Anda salah dan, jika mau, di mana Anda ambil untung. | Harga-harga rencana, baris di bawahnya, dan Simpan rencana, ditandai (4).
```

```step demo-path-bot
Serahkan rencana ke bot dari satu kalimat, atau mulai grid. | Langkah bot dengan Bot dari satu kalimat, ditandai (5).
```

```details Apa yang ditunjukkan setiap langkah
- **Trade pertama Anda**: sebelum Anda menekan, dua baris di bawah tombol menyebut kerugian terbesar posisi ini dan biaya yang Anda bayar untuk membukanya: biaya Hyperliquid, biaya RXN, dan tambahan dari order book untuk ukuran Anda.
- **Stop Anda**: langkah ini menyebut harga tempat posisi Anda tertutup. Di mana pun sebuah posisi bisa dilikuidasi, Guard sudah berjaga sebelum likuidasi; stop Anda sendiri adalah rencananya.
- **Cara keluar**: menutup setengah mengunci sebagian hasil, dan sisanya tetap terbuka. Langkah yang sama menunjukkan funding pada posisi Anda dalam dolar.
- **Rencana Anda**: pertama alasan Anda masuk, dengan tiga lampu di sampingnya: tren dalam 1 jam, 4 jam, dan sehari, yaitu apa yang sudah dilakukan harga, bukan ramalan. Lalu harga-harganya, dan di bawahnya berapa yang hilang jika stop tersentuh, termasuk biaya. Jika belum ada stop, di mana Anda salah dimulai dari harga Guard, tepat sebelum likuidasi, dan baris di bawahnya menyebut bahwa Guard menutup di harga pasar di sana dan lonjakan harga bisa terisi melewatinya. Stop yang melewati harga Guard tidak disimpan. Simpan rencana memasang stop pada posisi Anda, dan take hanya jika Anda mengisinya.
- **Bot**: bot dari satu kalimat mengambil stop rencana Anda, dan take-nya jika ada; grid dimulai di tiket, atau di Bot pada ponsel. Bot di Simulasi berjalan selama RXN terbuka.
- **Berpindah**: Lewati menyisakan satu langkah untuk nanti, deretan lima langkah membawa kembali langkah mana pun, dan tanda silang menutup panduan selamanya. Di ponsel, panduan berupa lembar di bawah grafik, jadi grafik serta Long dan Short tetap terlihat.
```

```wrong Apa yang bisa salah
Tidak ada panduan di atas tiket | Panduan muncul di Simulasi pada perangkat yang belum pernah terhubung ke wallet. Jika ditutup dengan tanda silang, panduan tetap tertutup.
Simpan rencana tetap nonaktif, dengan baris tentang Guard | Stop Anda melewati harga Guard, jadi Guard akan menutup posisi lebih dulu. Pasang stop lebih dekat ke harga.
Stop terisi di harga yang lebih buruk dari yang Anda pasang | Stop menjadi order market di harga Anda, dan di pasar yang cepat harga bisa melompat melewatinya.
```

Semua yang ada di panduan adalah uang latihan: tidak ada order yang pernah sampai ke Hyperliquid.

Perpetual dengan leverage bisa menghabiskan margin Anda dengan cepat. Panduan ini ada agar saat pertama kali Anda mengambil risiko itu dengan uang sungguhan, Anda sudah punya stop, jalan keluar, dan rencana. Setelah kelima langkah selesai, panduan menawarkan wallet; akun Simulasi Anda tetap seperti semula.

## Dari mana angkanya

[Dokumentasi RXN: lima langkah di Simulasi](https://rxn.gg/docs/start#path), [Dokumentasi RXN: trading](https://rxn.gg/docs/trading) dan [Dokumentasi Hyperliquid: funding](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
