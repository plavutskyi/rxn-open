---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "id",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:59Z"
  },
  "title": "Pasar HIP-3 mencatat volume sekitar $4,5 miliar dalam sehari, dipimpin minyak",
  "description": "Dalam 24 jam hingga pukul 15:35 UTC tanggal 3 November, 167 pasar HIP-3 di Hyperliquid mencatat volume sekitar $4,5 miliar, 43% dari seluruh volume perpetual di Hyperliquid. Minyak mentah memimpin.",
  "lead": {
    "value": "$4,5 miliar",
    "label": "volume HIP-3 dalam 24 jam"
  },
  "imageAlt": null,
  "corrections": []
}
---
Dalam 24 jam hingga pukul 15:35 UTC pada 3 November 2026, 167 pasar HIP-3 di Hyperliquid mencatat volume perdagangan sekitar $4,5 miliar. Perpetual utama Hyperliquid mencatat sekitar $6,0 miliar pada jam-jam yang sama, sehingga HIP-3 menyumbang 43% dari seluruh volume perpetual di sana.

```figures
$4,5 miliar | volume HIP-3 dalam 24 jam
43% | dari seluruh volume perpetual di Hyperliquid
$4,4 miliar | Open Interest HIP-3
```

## Minyak memimpin hari itu

Pasar HIP-3 tersibuk adalah minyak mentah (WTI), dengan volume sekitar $580 juta. Minyak mentah Brent menyusul dengan sekitar $470 juta, lalu perpetual indeks `XYZ100` dengan sekitar $380 juta. Lebih jauh di bawah dalam daftar, perak mencatat sekitar $190 juta.

Pasar-pasar ini adalah futures perpetual atas saham, indeks, komoditas, dan mata uang, yang di-deploy oleh builder di bawah HIP-3. Pasar ini diperdagangkan sepanjang waktu. Saat bursa yang mencatatkan aset acuannya tutup, harga berasal dari buku order, dan harga itu bisa menjauh dari harga pembukaan aset acuannya.

## Metode

- **Sumber.** API publik Hyperliquid: daftar dex HIP-3, lalu data harian setiap pasar dari `metaAndAssetCtxs`.
- **Waktu.** Satu kali pembacaan, pukul 15:35 UTC, 3 November 2026. Volume adalah angka 24 jam bergulir yang diberikan API pada saat itu.
- **Volume.** Nosional, dalam dolar. Open Interest dinilai pada harga mark masing-masing pasar.
- **Pembulatan.** Dua angka penting.

```details Apa yang tidak dikatakan angka-angka ini
Rentang 24 jam bergulir bukan satu hari kalender, dan satu kali pembacaan bukan tren: jam yang lain memberi angka yang lain.

Volume bukan Open Interest, dan keduanya tidak menunjukkan ke mana harga bergerak selanjutnya.
```
