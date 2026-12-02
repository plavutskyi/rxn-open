---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "id",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cara membuat bot trading dari satu kalimat di RXN dan memulainya di Simulasi",
  "description": "Tulis dengan kata-kata biasa apa yang harus dilakukan bot Anda, cek apa yang dipahami RXN dan ujinya pada 30 hari terakhir, lalu mulai di Simulasi tanpa uang.",
  "lead": {
    "value": "30",
    "label": "hari riwayat untuk menguji setiap bot"
  },
  "imageAlt": "Pilot otomatis RXN miring di langit malam: satu kalimat, bot yang dipahami RXN dari kalimat itu, dan ujinya pada data historis.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menulis satu kalimat, melihat bot yang dibuat RXN darinya beserta ujinya pada riwayat, lalu memulainya di Simulasi: di atas kertas, dengan harga live, tanpa uang.

Model hanya memilah kata-kata Anda, dan mesin RXN memeriksa setiap angka.

```step sentence-open sentence-open-phone
Buka Bot di bagian atas dan tekan Katakan apa yang harus dilakukan bot Anda. | Halaman Bot dengan kartu Katakan apa yang harus dilakukan bot Anda, ditandai (1).
```

Di ponsel, Bot adalah tab di bagian bawah.

```step sentence-write
Tulis apa yang harus dilakukan bot Anda lalu tekan Buat bot. | Kolom berisi kalimat dan Buat bot, ditandai (2).
```

```step sentence-card
Baca kartunya: apa yang dipahami RXN, apa yang diatur templat, dan ujinya. | Kartu bot dengan angka-angkanya dan uji pada riwayat, ditandai (3).
```

Ujinya ditandai Simulasi, bukan hasil nyata. Ubah membawa Anda kembali ke kalimat Anda.

```step sentence-demo
Tekan Mulai di Simulasi. | Kartu dengan Mulai di Simulasi, ditandai (4).
```

```step sentence-run sentence-run-phone
Pantau bot Anda di Simulasi dan tekan tombol Hentikan miliknya untuk mengakhirinya. | Bot yang berjalan di Simulasi dengan tombol Hentikan, ditandai (5).
```

Terminal terbuka di Simulasi dengan bot di Algo, dan halaman Bot mencantumkannya di bawah Bot saya. Bot itu berjalan selama RXN terbuka.

```details Apa yang dilakukan model, apa yang diperiksa RXN, dan batasnya
- **Tiga bot**: bot DCA yang membeli sesuai jadwal, bot Tren, atau Grid. Tulis dalam bahasa situs mana pun, dengan angka dalam digit.
- **Model hanya memilah kata-kata Anda**: ia memilih satu dari tiga templat dan menyalin angka Anda ke dalamnya. Ia tidak menghitung apa pun, tidak melihat akun, dan tidak mengirim apa pun.
- **Mesin RXN memeriksa setiap angka**: pasarnya salah satu perp milik Hyperliquid sendiri yang diperdagangkan bot, leverage dalam batas bot, setiap order minimal $10, dan kasus terburuk muat dalam batas rugi. Bot yang tidak bisa dibuatnya ditolak dengan kata-kata sederhana.
- **Yang tidak Anda sebutkan** diatur oleh templat, dan kartu menyebut setiap nilai seperti itu.
- **Uji** adalah satu baris: hasil setelah biaya selama 30 hari terakhir dan penurunan terdalam.
- **Uang sungguhan** hanya lewat autopilot: langkah-langkahnya dan tanda tangan Anda. Tanpa autopilot, kalimat tidak pernah mengarah ke uang sungguhan.
- **Batas**: 10 kalimat dalam sepuluh menit dan 40 sehari, masing-masing hingga 280 karakter. Kalimat tidak disimpan setelah dibaca.
```

```wrong Apa yang bisa salah
RXN tidak bisa membuat bot ini | Baca setiap baris di bawahnya: baris itu menyebut angka yang harus diubah, seperti leverage atau order di bawah $10. Ubah kalimat Anda lalu tekan Buat bot lagi.
Ia balik bertanya kepada Anda | Sebutkan pasarnya, seperti BTC atau ETH, dan apa yang harus dilakukan bot, lalu kirim lagi.
Terlalu banyak percobaan | Tunggu sebanyak menit yang disebutkan: satu orang boleh mengirim 10 kalimat dalam sepuluh menit dan 40 sehari.
```

## Dari mana angkanya

[Dokumentasi RXN: dari satu kalimat ke bot](https://rxn.gg/docs/automation#sentence) dan [Dokumentasi RXN: autopilot](https://rxn.gg/docs/automation#autopilot). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
