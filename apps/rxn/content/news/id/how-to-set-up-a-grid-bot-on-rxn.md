---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "id",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cara menyiapkan bot grid di RXN",
  "description": "Atur rentang, garis, dan dolar tiap order, baca berapa yang bisa hilang dari grid sebelum dimulai, lalu mulai dan hentikan grid. Lima langkah di layar sungguhan.",
  "lead": null,
  "imageAlt": "Panel grid RXN miring di langit malam: rentang, garis, dolar tiap order, dan tiga angka.",
  "corrections": []
}
---
Dalam pelajaran ini Anda menyiapkan grid di komputer: rentang, garis, dan dolar tiap order. Lalu Anda membaca berapa yang bisa hilang, memulai grid, dan menghentikannya.

Grid memasang order sungguhan di akun Hyperliquid milik Anda sendiri dan berjalan selama RXN terbuka. Panel yang sama berjalan di Simulasi dengan harga langsung tanpa uang: coba dulu di sana.

```step grid-open
Tekan Lanjutan di bagian atas tiket order, lalu Algo dan Grid. | Tiket order dengan Lanjutan, Algo, dan Grid terpilih, ditandai (1).
```

Long atau Short di atasnya menentukan sisi grid: grid long membeli di satu garis dan menjual satu garis di atasnya, grid short menjual di satu garis dan membeli kembali satu garis di bawahnya.

```step grid-form
Atur rentang, garis, dan dolar tiap order. | Batas bawah dan Batas atas, rentang di sekitar harga, Garis, dan Tiap order, ditandai (2).
```

```step grid-numbers
Pilih leverage dan baca tiga angka di bawahnya. | Leverage dan tiga angka: Dalam order, Per pasangan, dan Keluar rentang, ditandai (3).
```

Jika muncul baris merah di bawahnya, leverage Anda membuat likuidasi datang sebelum stop grid, dan baris itu menyebut harganya. Turunkan leverage sampai baris itu hilang.

```step grid-start
Tekan Mulai grid. | Mulai grid di bawah angka-angka, ditandai (4).
```

```step grid-stop
Tekan Hentikan grid di panelnya saat Anda ingin mengakhirinya. | Grid yang berjalan, dengan Hentikan grid, ditandai (5).
```

Hentikan grid mencabut order grid. Yang dipegangnya tetap terbuka, dengan Guard jika posisi bisa dilikuidasi: tutup di Posisi.

Di ponsel, grid di akun sungguhan tidak dimulai: tiket order menyebut bahwa grid itu dimulai dari komputer, sedangkan di Simulasi grid dimulai dari tab Bot. Grid yang berjalan tetap tampil di sana, dengan Hentikan grid miliknya.

```details Cara grid bertrading, dan angkanya
- **Garis**: dari 3 sampai 41 di antara Batas bawah dan Batas atas, 11 di awal. Jarak Sama $ atau Sama % ada di Detail.
- **Tiap order**: jumlah berapa pun mulai dari $10 milik Hyperliquid, satu order sebesar itu di tiap garis.
- **Leverage**: bilangan bulat berapa pun sampai batas maksimum pasar itu sendiri, isolated. Mulai dari 2.
- **Dalam order** adalah posisi terbesar yang bisa dibangun grid. **Per pasangan** adalah hasil satu pasangan yang tertutup setelah kedua biaya. **Keluar rentang** adalah kerugian terbesar grid jika harga menembus rentang: di stopnya, atau jika likuidasi datang lebih dulu, margin order yang terisi sampai saat itu.
- **Biaya**: tiap garis adalah Post-Only, dan tiap pengisian membayar biaya maker Hyperliquid dan 0,01% untuk RXN.
- **Di luar rentang**: melewati ujung jauh, grid menunggu 15 menit, lalu memasang rentang yang sama di sekitar harga. Di stop, grid menutup posisi lebih dulu, lalu memasang rentang baru hanya dari sisa batas rugi. Paling banyak 6 kali pindah dalam sehari.
- **Grid berhenti sendiri** di batas ruginya atau di batas bawah margin tersedia, keduanya di Detail. Paling banyak 2 grid berjalan bersamaan.
```

```wrong Apa yang bisa salah
Tombolnya berbunyi Tutup posisi BTC atau Batalkan order BTC | Grid dimulai di pasar tanpa posisi dan tanpa order milik Anda. Tekan tombol itu untuk mengosongkan pasar, atau pilih pasar lain.
Panel menyebut setiap pasangan akan membayar biaya lebih besar dari selisih yang dihasilkannya | Garisnya terlalu rapat: pakai lebih sedikit garis atau rentang yang lebih lebar.
Baris merah menyebut likuidasi di suatu harga, sebelum stop | Leverage Anda membuat likuidasi datang sebelum stop grid: turunkan sampai baris itu hilang.
```

Hasilnya menghitung pasangan yang tertutup, posisi terbuka pada harga mark, funding, dan setiap biaya. Tren yang menembus rentang membuat grid memegang posisi yang rugi, dan hasil masa lalu tidak menjanjikan apa pun.

## Dari mana angkanya

[Dokumentasi RXN: grid](https://rxn.gg/docs/tools#grid) dan [Dokumentasi RXN: grid mengikuti harga](https://rxn.gg/docs/tools#grid-follow). Pelajaran ini menjelaskan cara kerja RXN; ini bukan saran untuk trading.
