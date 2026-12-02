---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "id",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "Cara bridge dan swap token di RXN, dengan setiap biaya terlihat sebelum Anda menandatangani",
  "description": "Pindahkan token ke chain lain, tukar, atau kirim langsung ke akun Hyperliquid Anda di halaman Bridge. Enam langkah di layar asli.",
  "lead": null,
  "imageAlt": "Halaman Bridge RXN miring di langit malam: yang Anda bayar, yang Anda terima, dan setiap biaya sebelum Anda menandatangani.",
  "corrections": []
}
---
Dalam pelajaran ini Anda memindahkan token ke chain lain, menukarnya dengan token lain, atau mengirimnya langsung ke akun Hyperliquid Anda, dan membaca setiap biaya sebelum wallet Anda menandatangani.

Relay yang memindahkan uangnya dan RXN tidak pernah memegangnya: setiap langkah ditandatangani di wallet Anda sendiri.

```step swap-open swap-open-phone
Buka Bridge di bilah atas halaman RXN mana pun. | Bilah atas RXN dengan Bridge, ditandai (1).
```

Di ponsel, ketuk Saya di bagian bawah: Bridge adalah salah satu ubin di sana.

```step swap-pay
Tekan token di bawah Anda bayar lalu pilih jaringan dan tokennya. | Pilih token, dengan Base dan USDC dipilih, ditandai (2).
```

```step swap-get
Tekan token di bawah Anda terima lalu pilih apa yang harus tiba. | Pilih token, dengan Base dan ETH dipilih, ditandai (3).
```

Swap berjalan di satu chain maupun antara dua chain. Untuk mengisi akun trading Anda, pilih Hyperliquid di bawah Anda terima, atau tekan Deposit ke Hyperliquid di bagian atas formulir.

```step swap-fees
Ketik jumlahnya lalu tekan Rincian biaya untuk melihat setiap biaya sebelum Anda menandatangani. | Formulir dengan jumlah, minimum yang Anda terima, biaya total, dan setiap biaya, ditandai (4).
```

```step swap-sign
Tekan Swap, atau Deposit ke Hyperliquid, lalu tandatangani setiap langkah di wallet Anda. | Tombol di bawah baris harga, ditandai (5).
```

```step swap-transfers
Tekan Transfer Anda untuk mengikuti setiap order sampai tiba. | Transfer Anda, setiap order dengan statusnya, ditandai (6).
```

```details Apa yang diambil, diperiksa, dan ditolak RXN
- **Biaya RXN** adalah 0,1% untuk token yang sama ke chain lain dan 0,2% jika tokennya berubah. Deposit ke Hyperliquid tidak membayar apa pun ke RXN. Biaya ini bagian dari kuotasi Relay dan punya barisnya sendiri.
- **Biaya Relay dan biaya jaringan** juga punya baris sendiri, di samping dampak harga, biaya total, dan minimum yang Anda terima.
- **RXN membaca setiap langkah** sebelum wallet Anda melihatnya, dan menolak seluruh rute jika satu langkah melakukan sesuatu yang tidak bisa dibacanya.
- **Batas:** rute yang kehilangan lebih dari 30% karena dampak harga, atau yang minimumnya di bawah 90% dari jumlah yang menurut Relay akan tiba, ditolak.
- **Jaringan:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, dan Arbitrum tampil lebih dulu, dan setiap jaringan lain yang dilayani Relay cukup dicari sekali. Bitcoin hanya bisa menjadi tujuan.
- **Harga bisa bergerak** antara kuotasi dan eksekusi: order tereksekusi tidak kurang dari minimum yang ditampilkan, atau dananya dikembalikan.
```

```wrong Apa yang bisa salah
Tombol bertuliskan Hubungkan wallet | Hubungkan wallet yang menyimpan token itu: wallet EVM untuk Ethereum, Base, Arbitrum, dan Hyperliquid, wallet Solana untuk Solana.
Formulir menyatakan tidak ada rute, atau RXN tidak bisa memeriksanya | Coba jumlah atau token lain: RXN hanya menawarkan rute yang bisa dibacanya langkah demi langkah.
Sebuah order menunjukkan Dikembalikan di Transfer Anda | Relay tidak bisa mengeksekusinya pada minimum yang ditampilkan dan mengirim uangnya kembali ke asalnya. Minta harga baru sekali lagi.
```

## Dari mana angkanya

[Dokumentasi RXN: bridge dan swap](https://rxn.gg/docs/account#bridge) dan [Dokumentasi RXN: semua biaya](https://rxn.gg/docs/fees#other). Harga dan jumlah di layar hanyalah ilustrasi. Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
