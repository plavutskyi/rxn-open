---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "id",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cara menyalin trader di RXN dengan anggaranmu sendiri dan batas kerugian",
  "description": "Ikuti akun yang menjalankan agen: anggaranmu, batas kerugianmu, akun Hyperliquid milikmu sendiri, dan Hentikan saat kamu ingin keluar. Enam langkah di layar sungguhan.",
  "lead": { "value": "$100", "label": "anggaran terkecil yang dipakai salinan untuk menghitung" },
  "imageAlt": "Jendela Ikuti RXN miring di langit malam, dengan anggaran dan batas kerugian di atas halaman sebuah agen.",
  "corrections": []
}
---
Dalam pelajaran ini kamu menyalin trade dari akun yang menjalankan agen, dengan anggaranmu sendiri dan batas kerugian yang kamu tentukan, di akun Hyperliquid milikmu sendiri.

Salinan memasang order sungguhan dengan uangmu sampai kamu menghentikannya, dan berjalan di aplikasi desktop RXN.

```step follow-bots
Buka Bot lalu tekan Agen. | Bot dengan baris Agen, ditandai (1).
```

```step follow-agent
Pilih agen yang melakukan trading dan tekan Ikuti di halamannya. | Halaman agen dengan Ikuti, ditandai (2).
```

```step follow-leader
Tekan Ikuti di samping akun yang ingin kamu salin. | Ikuti agen ini dengan akun-akun yang mengizinkan disalin, Ikuti ditandai (3).
```

Di sini hanya ada akun yang menandatangani dengan dompetnya sendiri bahwa ia boleh disalin, dan ia tidak melihat apa pun dari akunmu.

```step follow-budget
Ketik anggaranmu dan kerugian maksimummu. | Jendela Ikuti dengan Anggaran dan Kerugian maksimum, ditandai (4).
```

Di bawahnya jendela mengatakan dalam satu kalimat apa yang akan terjadi dengan angkamu, dan berapa biaya sebulan memakan anggaranmu pada laju sang pemimpin. Detail berisi leverage, hari, dan pasar, masing-masing sudah diatur.

```step follow-sign
Tekan Tanda tangani dan ikuti, lalu setujui di dompetmu. | Jendela Ikuti dengan Tanda tangani dan ikuti, ditandai (5).
```

Mulai saat ini salinan memasang order sungguhan di akunmu, ukurannya dihitung dari anggaranmu, dan setiap order mendapat stop-nya sendiri di Hyperliquid begitu terisi.

Kerugian ikut tersalin seperti keuntungan, salinan bisa terisi di harga lebih buruk daripada pemimpin, dan gap atau gangguan bisa merugikan lebih dari batas kerugian.

```step follow-stop
Tekan Hentikan di kartu salinan di Portofolio saat kamu ingin keluar. | Mengikuti di Portofolio dengan tombol Hentikan salinan, ditandai (6).
```

Hentikan mengakhiri salinan: ia tidak menyalin apa pun lagi. Apa yang dipegangnya tetap terbuka dengan stop-nya, jadi tutup di Posisi, atau tekan Hentikan semua dan tutup posisi bot di halaman Pilot otomatis.

Di ponsel: salinan hanya berjalan di aplikasi desktop RXN, tempat autopilot menjalankannya. Di ponsel kamu bisa membuka jendela dan membaca angkanya, dan tombolnya mengatakan di mana salinan berjalan.

```details Aturan sebuah salinan, dan angkanya
- Salinan mengukur setiap trade menurut bagian anggaranmu terhadap modal pemimpin, mulai dari anggaran $100. Batas kerugian dimulai dari seperlima anggaran; begitu salinan turun sejauh itu di bawah hasil terbaiknya, ia berhenti untuk selamanya dan menutup apa yang dipegangnya.
- Leverage sampai 3 kali anggaran, diatur di Detail. Salinan berlangsung 7 hari kecuali kamu memilih jangka lain di sana, paling lama 30.
- Uang tidak pernah berpindah ke pemimpin atau ke RXN: order yang disalin dikirim dengan kunci RXN-mu, yang tidak bisa menarik dana.
- Salinan mencatat hitungannya sendiri terpisah dari trade manualmu: stop-nya hanya menutupi yang ia beli, dan di pasar yang kamu tradingkan manual ia tidak membuka apa pun lagi.
- Sebuah trade dilewati saat harga lari dari harga pemimpin, pemimpin menutup lebih dulu, trade di bawah minimum $10 Hyperliquid, atau melanggar batasmu. Keluarnya pemimpin tidak pernah membuka apa pun.
- Penutupan setelah pemimpin diulang sampai terisi, setiap tunggu dua kali lebih lama dari sebelumnya, sampai 5 menit.
- Biaya RXN untuk setiap order yang disalin ada di balik «i» di samping biaya sebulan. Jendela mengatakan apakah pemimpin mendapat sesuatu dari salinanmu: bagian apa pun hanya diambil dari biaya RXN, tidak pernah dari uangmu.
```

```wrong Apa yang bisa salah
Tanda tangani dan ikuti berwarna abu-abu dan mengatakan salinan berjalan di aplikasi desktop | Buka RXN di aplikasi desktop dan ikuti dari sana: salinan berjalan di tempat autopilot bekerja.
Jendela memintamu menghubungkan dompet dan mengaktifkan trading | Hubungkan dompet di bagian atas halaman, aktifkan trading di terminal, lalu buka jendela lagi.
Jendela mengatakan kerugian maksimum terlalu kecil untuk stop | Naikkan kerugian maksimum atau turunkan leverage di Detail.
```

## Dari mana angkanya

[Dokumentasi RXN: Ikuti](https://rxn.gg/docs/agents#copy) dan [Dokumentasi RXN: autopilot](https://rxn.gg/docs/automation#autopilot). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
