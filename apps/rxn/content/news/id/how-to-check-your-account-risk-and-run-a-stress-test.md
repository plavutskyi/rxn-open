---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "id",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:51Z"
  },
  "title": "Cara memeriksa risiko seluruh akun Anda di RXN dan menjalankan uji tekanan",
  "description": "Satu kartu di Portofolio menghitung setiap venue tempat Anda trading: seberapa jauh harga bisa bergerak sebelum likuidasi pertama, isi akun per kelas, dan uji tekanan.",
  "lead": null,
  "imageAlt": "Kartu Risiko RXN miring di langit malam: ruang hingga likuidasi pertama, uji tekanan, dan eksposur per kelas.",
  "corrections": []
}
---
Dalam pelajaran ini Anda membaca risiko seluruh akun di satu layar: seberapa jauh harga bisa bergerak sebelum ada yang terlikuidasi, apa yang Anda pegang per kelas, dan apa akibatnya jika semua harga, atau satu kelas, bergerak.

Kartu ini menghitung posisi Anda di Hyperliquid dan di setiap venue HIP-3, jadi Anda perlu wallet yang terhubung dengan posisi terbuka.

```step risk-mark
Buka akun Anda di bagian atas terminal dan tekan baris risiko di bawah nilainya. | Menu akun dengan label risiko, angkanya, dan jalan ke Portofolio, ditandai (1).
```

```step risk-room
Baca angka pertama: seberapa jauh harga bisa bergerak sebelum likuidasi pertama. | Bagian atas kartu Risiko: jarak Sampai likuidasi pertama dan apa yang bergerak untuk sampai ke sana, ditandai (2).
```

```step risk-stress
Di Uji tekanan, pilih Yang bergerak dan Seberapa jauh. | Uji tekanan dengan satu kelas dan satu gerak terpilih, serta apa yang berubah karenanya, ditandai (3).
```

```step risk-positions
Cari posisi yang paling dekat ke likuidasi di Per posisi. | Per posisi, dengan posisi yang paling dekat ke likuidasi ditandai (4).
```

```details Apa kata labelnya, dan cara menghitungnya
- **Masih longgar**: tidak ada likuidasi dalam gerak 20%. **Waspada**: ada likuidasi dalam 20%. **Dekat likuidasi**: dalam 5%.
- **Angka pertama** adalah gerak terkecil yang melikuidasi apa pun: satu pasar sendiri, satu kelas bersama-sama, atau semua harga bersama-sama. Baris di bawahnya menyebut yang mana.
- **Uji tekanan** menggerakkan semua harga, atau satu kelas, 5%, 10%, atau 20% turun atau naik: perubahannya, akun sesudahnya, dan apa yang terlikuidasi, pada harga itu dan sebelum likuidasi apa pun.
- **Posisi cross** berbagi saldo venue-nya (di akun unified, saldo token-nya) dan dilikuidasi bersama; posisi isolated bertumpu pada marginnya sendiri.
- **Funding per hari** adalah tarif jam ini selama 24 jam, dalam dolar.
- **Margin portofolio** tidak punya harga likuidasi: angkanya berupa tanda pisah, dan barisnya menyebut rasio margin 95% yang bila terlewati membuat Hyperliquid melikuidasi akun sebagian demi sebagian.
- **Belum lengkap**: sebuah venue atau ketentuan sebuah pasar tidak termuat. Yang tidak terbaca tidak pernah dihitung sebagai longgar.
```

```wrong Apa yang bisa salah
Label berbunyi Belum lengkap | Sebuah venue atau ketentuan sebuah pasar tidak termuat. Buka Portofolio lagi dalam satu menit: yang belum terbaca tidak pernah dihitung sebagai longgar.
Kartu berbunyi Tidak ada posisi terbuka di venue mana pun | Wallet yang terhubung tidak punya posisi. Periksa apakah itu wallet yang Anda pakai untuk trading.
Angkanya berupa tanda pisah dan label berbunyi Menurut rasio margin | Akun Anda memakai margin portofolio, yang tidak punya harga likuidasi: baca rasio margin di baris di bawahnya.
```

Kartu ini menyebut fakta pada harga yang sudah digerakkan, bukan apa yang harus dilakukan. Likuidasi bisa menghabiskan seluruh margin di balik sebuah posisi, dan harga bisa bergerak melewati angka mana pun di kartu ini.

## Dari mana angkanya

[Dokumentasi RXN: risiko di seluruh akun](https://rxn.gg/docs/portfolio#risk) dan [Dokumentasi Hyperliquid: likuidasi](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
