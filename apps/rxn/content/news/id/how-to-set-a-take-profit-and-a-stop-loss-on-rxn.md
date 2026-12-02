---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "id",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cara memasang take profit dan stop loss di RXN dan menentukan ukuran dari risiko",
  "description": "Ketik berapa yang siap Anda rugikan, pasang take profit dan stop loss, dan biarkan tiket order menghitung ukurannya. Lalu pasang exit pada posisi Anda, seluruhnya atau bertahap.",
  "lead": null,
  "imageAlt": "Tiket order RXN miring di langit malam: ukuran dari risiko dengan take profit dan stop loss, serta garisnya di grafik.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menentukan ukuran trading dari kerugian yang Anda terima di stopnya dan memasang take profit dan stop loss sebelum posisi dibuka. Lalu Anda memasang exit pada posisi yang sudah Anda pegang.

Dengan Risiko, Anda menyebut berapa yang bisa hilang, dan tiket order menghitung ukurannya dari stop loss Anda.

```step exit-risk
Tekan Lanjutan di bagian atas tiket order, lalu Risiko, dan ketik berapa yang siap Anda rugikan. | Tiket order dengan Lanjutan dan Risiko terpilih dan Bisa rugi terketik, ditandai (1).
```

```step exit-prices
Ketik take profit Anda di TP dan stop loss Anda di SL. | TP dan SL terketik, masing-masing dengan jaraknya dari harga, ditandai (2).
```

Kedua harga ikut bersama order, untuk bagian yang dibukanya.

```step exit-line
Baca ukuran dan kerugian di stop di atas tombol, lalu tekan tombolnya. | Baris dengan ukuran dan kerugian di SL, dan tombolnya, ditandai (3).
```

```step exit-position
Pada posisi yang Anda pegang, tekan Tambah TP/SL di barisnya. | Posisi dengan Tambah TP/SL pada long BTC, ditandai (4).
```

```step exit-parts
Pilih Seluruhnya atau Bertahap, ketik harganya, dan tekan Pasang. | Jendela TP/SL bertahap: dua take profit masing-masing separuh, ditandai (5).
```

Di ponsel, tekan Long atau Short di bagian bawah layar trading: tiket order yang sama terbuka sebagai lembar, dan kartu tiap posisi punya TP/SL sendiri.

```details Cara Risiko menentukan ukuran trading, dan angkanya
- **Risiko** adalah kerugian Anda jika stop loss terisi di harganya: pergerakan sampai stop dan kedua biaya. Tiket order mengubahnya menjadi ukuran, dan baris di atas tombol menyebut kerugian Anda di stop.
- **Margin** menentukan ukuran dari USDC yang Anda pasang, termasuk biaya; **Ukuran** dalam koin.
- **Bertahap** memasang sampai 5 take profit atau stop pada satu posisi, bagiannya berjumlah 100%. Di Lainnya pada baris posisi, BEP memindahkan stop ke harga masuk Anda ditambah kedua biaya.
- **Biaya**: take profit atau stop membayar 0,02% untuk RXN, sama seperti penutupan.
- **Cek biaya**: saat biaya dua arah, dampak harga, dan funding sehari akan memakan lebih dari 10% margin, tiket order menolak dan meminta leverage yang lebih rendah.
- Di belakang stop Anda ada Guard, aktif secara bawaan di mana pun posisi bisa dilikuidasi.
```

```wrong Apa yang bisa salah
Tiket order meminta Anda memasang Stop Loss untuk menghitung ukuran dari risiko | Ketik stop loss Anda di SL: Risiko menghitung ukuran darinya.
Tiket order menyebut biaya dan funding sehari akan memakan terlalu banyak margin | Turunkan leverage: biaya yang sama lalu menjadi bagian margin yang lebih kecil.
Stop terisi lebih jauh dari harganya | Stop terisi di harga berikutnya yang ada: di pasar yang cepat, pakai ukuran lebih kecil.
```

Stop tidak menjanjikan harganya: lompatan melewatinya bisa merugikan lebih dari Risiko yang Anda pasang.

## Dari mana angkanya

[Dokumentasi RXN: order](https://rxn.gg/docs/trading#orders) dan [Dokumentasi RXN: alat posisi](https://rxn.gg/docs/tools#position). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
