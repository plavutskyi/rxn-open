import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Diskon referal Hyperliquid',
    title: 'Diskon referal milik Hyperliquid',
    line: 'Pasang kode {code} untuk ikut program referal Hyperliquid: menurut ketentuan Hyperliquid, potongan {discount} pada biaya trading bursa itu sendiri untuk {upTo} volume pertamamu. Biaya RXN tetap sama.',
    sees: 'Dompetmu tidak akan terbuka: kunci trading yang kamu setujui di browser ini yang menandatanganinya, sama seperti ia menandatangani order-mu. Kunci itu hanya bisa memasang kode ini, bukan kode lain.',
    whatLabel: 'Apa yang dilakukan pemasangan kode',
    what: 'Ini program referal Hyperliquid, bukan milik RXN. Satu aksi Hyperliquid memasang kode {code} di akunmu. Sebagian besar dompet tidak bisa menandatangani aksi Hyperliquid jenis ini, jadi kunci trading yang kamu setujui di browser ini yang menandatanganinya: hanya dengan kode {code}, dan hanya saat kamu menekan tombolnya. Aksi ini tidak memindahkan uang dan tidak bisa diubah nanti. Order mana yang mendapat potongan ditentukan aturan Hyperliquid, bukan RXN; menurut ketentuannya, Hyperliquid memberikan sebagian biayanya sendiri kepada pemilik kode, yaitu RXN. Biaya RXN pada setiap order tidak berubah.',
    set: 'Pasang kode',
    later: 'Nanti saja',
    busy: 'Memasang kode…',
    done: 'Kode {code} terpasang di akun Hyperliquid-mu.',
    errors: {
      KEY: 'Kunci trading di browser ini tidak menandatangani. Tidak ada yang berubah: aktifkan trading, lalu coba lagi.',
      REFUSED: 'Hyperliquid menolak: {detail}',
      SILENT: 'Hyperliquid tidak menjawab. Coba lagi dalam satu menit.',
    },
  },
  fund: {
    title: 'Dana hadiah',
    line: 'Sebagian biaya Hyperliquid sendiri dari trading {traders, plural, other {# trader}} yang memasang kode {code}, dari program referal Hyperliquid. Biaya RXN tidak termasuk.',
    in: 'Masuk',
    paid: 'Dibayarkan',
    left: 'Sisa',
    atLeast: 'setidaknya {amount}',
    fine: 'Dibaca dari Hyperliquid setiap beberapa menit. Setiap pembayaran adalah transfer yang dilakukan RXN, dan semuanya tercantum dalam daftar.',
    pageFine: 'Hadiah di atas berasal dari biaya RXN sendiri; dana hadiah berasal dari sebagian biaya Hyperliquid sendiri, lewat program referalnya. Tidak ada di sini yang merupakan janji keuntungan.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
