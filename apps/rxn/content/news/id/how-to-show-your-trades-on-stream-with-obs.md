---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "id",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:52Z"
  },
  "title": "Cara menampilkan trade Anda secara langsung saat siaran dengan overlay OBS dari RXN",
  "description": "Buat tautan akun Anda di terminal dan tambahkan ke OBS: posisi terbuka dalam persen, tangga harga, dan transaksi terbaru, dengan ukuran dan wallet disembunyikan.",
  "lead": null,
  "imageAlt": "Overlay siaran RXN miring di langit malam, kartu-kartunya di atas terminal yang disiarkannya.",
  "corrections": []
}
---
Dalam pelajaran ini Anda memasang overlay langsung akun Anda di OBS: posisi terbuka dalam persen, tangga harga pasar yang Anda perdagangkan, dan transaksi terbaru Anda.

Ukuran, dolar, dan wallet Anda tetap tersembunyi kecuali Anda mematikannya. Anda perlu komputer dan wallet yang terhubung.

```step stream-button
Tekan Siaran, ikon antena di samping pasar. | Bagian atas terminal dengan Siaran di samping pasar, ditandai (1).
```

```step stream-make
Biarkan Sembunyikan ukuran, dolar, dan dompet tetap aktif lalu tekan Tanda tangani dan buat tautan. | Jendela Mode siaran dengan Tanda tangani dan buat tautan, ditandai (2).
```

```step stream-copy
Tekan Salin tautan. | Jendela di bawah tautan Anda, yang tetap tersembunyi di layar, dengan Salin tautan ditandai (3).
```

```step stream-obs
Di OBS, tambahkan sumber peramban, tempel tautannya, dan atur ukurannya. | Overlay seperti yang digambar OBS di atas sebuah siaran, ditandai (4).
```

```step stream-off
Tekan Matikan tautan saat Anda tidak memerlukannya lagi. | Jendela dengan Matikan tautan, ditandai (5).
```

```details Apa yang ditampilkan overlay, seberapa sering, dan apa yang tetap tersembunyi
- **Ukuran**: lebar 1920 dan tinggi 1080 untuk siaran horizontal, lebar 1080 dan tinggi 1920 untuk siaran vertikal. Latarnya transparan: hanya kartu-kartunya yang tampil di atas siaran Anda.
- **Tersembunyi**: dengan Sembunyikan ukuran, dolar, dan dompet aktif, gambar menampilkan pasar, arah, dan persen, menandai order Anda di tangga harga tanpa ukuran, dan memberi waktu transaksi hanya sampai menit. Jika dimatikan, gambar menambahkan ukuran, dolar, harga masuk, leverage, waktu persis, dan alamat wallet yang dipendekkan.
- **Yang masih bisa mengarah ke Anda**: umpan transaksi publik Hyperliquid menyebut kedua wallet di setiap transaksi, jadi beberapa transaksi overlay yang dicocokkan menurut pasar, arah, dan menit tetap bisa mengarah ke wallet Anda.
- **Siapa membaca apa**: server RXN membaca akun Anda dari data publik Hyperliquid berdasarkan alamatnya, tanpa kunci, dan overlay meminta gambar baru dari server itu setiap 2 detik. Halaman di balik tautan tidak pernah menerima alamat wallet Anda.
- **Apa yang Anda tanda tangani**: kata-kata bahwa akun ini milik Anda, tidak lebih. Tanpa transaksi, tanpa persetujuan, tanpa gas.
- **Satu tautan per akun**: tautan baru mematikan yang sebelumnya. Simpan untuk Anda sendiri, seperti kunci siaran: siapa pun yang membukanya melihat overlay yang sama.
- **Persen** sebuah posisi adalah imbal hasil atas margin sebelum biaya, seperti di Posisi.
```

```wrong Apa yang bisa salah
Tidak ada Siaran di samping pasar | Hubungkan wallet Anda di komputer: overlay dibuat di sana, dan ponsel tidak punya Siaran.
Overlay berbunyi Menghubungkan ulang… | Server RXN sedang menunggu jawaban Hyperliquid. Gambar terakhir tetap tampil, dan overlay melanjutkan dengan sendirinya.
Overlay berbunyi Langsung · lebih lambat | Banyak overlay sedang tayang sekaligus, jadi masing-masing dibaca lebih jarang. Gambar tetap bergerak dengan laju itu.
```

Overlay menunjukkan apa yang dilakukan akun Anda, bukan saran bagi siapa pun yang menonton. Perpetual dengan leverage bisa menghabiskan margin Anda dengan cepat, saat siaran maupun tidak.

## Dari mana angkanya

[Dokumentasi RXN: mode siaran](https://rxn.gg/docs/portfolio#stream), dengan cara menambahkan tautan ke OBS. Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
