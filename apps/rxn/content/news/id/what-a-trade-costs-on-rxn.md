---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "id",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:59Z"
  },
  "title": "Berapa biaya satu trade di RXN, terlihat sebelum Anda klik",
  "description": "Biaya RXN ditambahkan di atas biaya Hyperliquid sendiri. Tiket order menelusuri buku order sesuai ukuran Anda dan menunjukkan harga penuh sebelum Anda tanda tangan.",
  "lead": {
    "value": "2 bps",
    "label": "biaya RXN di sebagian besar pasar"
  },
  "imageAlt": null,
  "corrections": []
}
---
Setiap order di RXN dikirim ke Hyperliquid dan diselesaikan di sana. Order membayar biaya Hyperliquid, ditambah biaya RXN di atasnya. Sebelum Anda tanda tangan, tiket order menampilkan harga penuh order pada ukuran Anda: di harga berapa order terisi, seberapa jauh itu dari harga tengah, dan kedua biayanya.

```figures
2 bps | biaya RXN di sebagian besar pasar
0,5 bps | di pasar HIP-3 dalam mode growth
0,045% | biaya taker dasar Hyperliquid, perpetual utama
```

## Dua biaya

**Biaya Hyperliquid.** Di perpetual utamanya, jadwal biaya Hyperliquid dimulai dari 0,045% untuk taker dan 0,015% untuk maker, dan turun seiring akun makin banyak trading. Pasar HIP-3 punya tarifnya sendiri, yang ditetapkan bersama deployer-nya. Tiket order memakai tarif Anda sendiri di setiap pasar.

**Biaya RXN.** 2 bps (0,02%) di pasar kripto dan standar, dan 0,5 bps (0,005%) di pasar HIP-3 dalam mode growth, yang diatur deployer-nya per pasar. Order limit Post-Only yang Anda pasang tidak membayar biaya RXN. Order kejar atau scale membayar 1 bp untuk setiap order Post-Only yang dipasangnya di buku order, atau tarif pasar itu sendiri jika lebih rendah.

## Contoh perhitungan

Order market senilai $10.000 di perpetual kripto, pada tarif dasar Hyperliquid: biaya Hyperliquid $4,50, dan biaya RXN $2. Totalnya $6,50 sebelum slippage. Tiket order menambahkan selisih yang hilang saat order menembus buku order, jadi angka yang Anda lihat adalah angka yang Anda bayar pada saat itu.

## Cara menghitung harga penuh

“Biaya total” menelusuri buku order live level demi level untuk ukuran Anda: rata-rata fill, jaraknya dari harga tengah, biaya Hyperliquid pada tarif Anda, dan biaya RXN. Order limit yang menunggu di buku order tidak menghitung slippage dan memakai biaya maker. Jika 20 level yang ditampilkan Hyperliquid di setiap sisi tidak cukup untuk ukuran itu, tiket order menulis “buku order terlalu tipis” alih-alih menebak.

```details Cara biaya disetujui
Wallet Anda menyetujui batas atas biaya RXN sekali, 5 bps, dan Hyperliquid tidak pernah mengambil lebih dari yang Anda setujui. Setiap order kemudian membawa tarif untuk pasarnya. Tanpa persetujuan itu, order dikirim tanpa biaya RXN: order tidak pernah ditolak karena itu.

Hyperliquid mengenakan biaya builder per order, bukan per fill. Order limit yang menunggu di buku order tetap membayar biaya RXN meski terisi sebagai maker; hanya order Post-Only yang Anda pasang yang pasti tidak membayar apa pun.
```
