---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "locale": "id",
  "of": "220ce4d91d7d6b54",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cara merencanakan trade sebelum membukanya di RXN: aturan Anda, tren, dan stop",
  "description": "Atur anggaran mingguan di Aturan saya, baca tren di bawah Long dan Short, lalu rencana tiga baris menghitung ukuran trade dari stop. Lima langkah di layar asli.",
  "lead": {
    "value": "5%",
    "label": "dari anggaran mingguan: risiko satu trade secara default"
  },
  "imageAlt": "Tiket order RXN miring di langit malam, dengan Aturan saya dan rencana tiga baris di samping buku order.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menetapkan batas Anda sekali, membaca apa yang dilakukan harga, dan membiarkan rencana tiga baris menghitung ukuran trade berikutnya dari stopnya.

Aturan Anda disimpan di browser ini untuk wallet Anda, dan tidak ada apa pun di sini yang membuka trade dengan sendirinya.

```step plan-rules plan-rules-phone
Tekan Pasang di baris Aturan saya di atas tombol tiket order. | Tiket order dengan Aturan saya dan Pasang, ditandai (1).
```

Di ponsel, buka Saya di bagian bawah: Aturan saya adalah salah satu ubin di sana.

```step plan-budget
Ketik anggaran mingguan Anda lalu tekan Simpan. | Aturan saya dengan anggaran mingguan yang sudah diketik dan Simpan, ditandai (2).
```

Aturan yang lebih ketat langsung berlaku, yang lebih longgar mulai Senin. Menutup posisi, stop, Guard, dan Panic selalu jalan.

```step plan-lights
Baca lampu Tren di bawah Long dan Short. | Lampu tren pasar, ditandai (3).
```

```step plan-card
Tekan Tambah di baris Rencana, pilih kenapa Anda masuk, lalu ketik di mana Anda salah dan di mana Anda ambil untung. | Rencana dengan Kenapa saya masuk, Di mana saya salah, dan Di mana saya ambil, ditandai (4).
```

```step plan-use
Tekan Pakai untuk memasukkan ukuran, stop, dan take profit ke tiket order. | Risiko dan ukuran rencana dengan Pakai, ditandai (5).
```

Di bawah tiga baris itu, rencana menunjukkan berapa risiko Anda di stop, ukurannya, dan sisa anggaran minggu ini. Lalu tekan Long atau Short seperti biasa: stop dan take profit ikut bersama order.

```details Cara rencana menghitung, dan baris kuning
- **Risiko per trade** adalah kerugian terbesar yang boleh dialami satu trade di stopnya, termasuk biaya dan slippage. Jika dikosongkan, nilainya 5% dari anggaran mingguan.
- **Ukuran** dihitung dari risiko Anda di stop, kedua biaya, dan slippage 0,1% di tiap arah. Hanya rencana saat ini yang ikut bersama order: harganya diambil dari tengah buku order saat Anda menekan, dan rencana dimulai ulang setelah 30 menit tidak disentuh.
- **Tren** adalah naik, turun, atau mendatar pada tiga rentang waktu candle Hyperliquid, dari jam hingga hari. Itu adalah apa yang dilakukan harga, bukan prakiraan.
- **Baris kuning memperingatkan dan tidak pernah memblokir**: trade melawan tren di ketiga rentang waktu, Guard menutup pasar dan sisi ini 2 kali dalam 6 jam, dana ditambahkan setelah batas rugi harian, posisi yang ditahan melewati malam.
- **Hanya dengan rencana** mati secara default. Jika menyala, trade hanya terbuka dengan rencana untuk pasar dan sisinya, dan tidak pernah lebih besar dari rencana.
- **Anggaran mingguan** menghitung trade yang ditutup, biaya, dan funding sejak Senin di perangkat Anda. Begitu habis, trade baru menunggu Senin, dan menutup posisi tetap jalan.
```

```wrong Apa yang bisa salah
Tiket order tidak punya baris Aturan saya dan Rencana | Hubungkan wallet Anda: aturan dan rencana Anda disimpan untuk satu wallet. Tanpa wallet, tiket order hanya menampilkan lampu tren.
Rencana menanyakan berapa yang mau dirisikokan | Atur anggaran mingguan di Aturan saya, atau ketik risikonya di kolom rencana itu sendiri.
Long atau Short menunggu, dengan satu baris di atasnya | Baca baris itu: Hanya dengan rencana meminta rencana untuk sisi ini dulu, atau anggaran minggu ini sudah habis. Menutup posisi selalu jalan.
```

## Dari mana angkanya

[Dokumentasi RXN: Aturan saya](https://rxn.gg/docs/portfolio#my-rules) dan [Dokumentasi RXN: tren dan rencana](https://rxn.gg/docs/portfolio#plan). Aturannya milik Anda; RXN menunjukkan apa yang dilakukan harga dan apa yang dirisikokan rencana. Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
