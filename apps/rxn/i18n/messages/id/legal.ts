import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Legal',
  titles: { legal: 'Legal', terms: 'Ketentuan Penggunaan', privacy: 'Kebijakan Privasi', risk: 'Pengungkapan Risiko', cookies: 'Kebijakan Cookie', restricted: 'Yurisdiksi Terbatas', disclaimer: 'Penafian', contact: 'Kontak' },
  desc: {
    legal: 'Ketentuan rxn.gg, cara rxn.gg memperlakukan data Anda, risiko trading melaluinya, dan cara menghubungi tim.',
    terms: 'Ketentuan penggunaan rxn.gg, antarmuka non-kustodian untuk Hyperliquid dan platform lain. Dana Anda tetap di akun Anda sendiri.',
    privacy: 'Apa yang dikumpulkan rxn.gg dan apa yang tidak: tanpa analitik pihak ketiga, hitungan kunjungan tanpa cookie, alamat dompet publik.',
    risk: 'Risiko perpetual, leverage, likuidasi, funding, pasar HIP-3, prediksi, bridge, agen, dan kontrak pintar.',
    cookies: 'Beberapa cookie dan penyimpanan browser yang digunakan rxn.gg, fungsi masing-masing, dan cara menghapusnya.',
    restricted: 'Tempat rxn.gg tidak boleh digunakan: wilayah yang dikenai sanksi dan yurisdiksi yang dibatasi oleh Hyperliquid dan platform lain.',
    disclaimer: 'Tidak ada isi rxn.gg yang merupakan nasihat keuangan, investasi, hukum, atau pajak. Baca ini sebelum mengandalkan apa pun.',
    contact: 'Hubungi tim RXN: email, Telegram, dan X — dukungan, mitra, pers, keamanan, dan permintaan privasi.',
  },
  hubLead: 'Ketentuan rxn.gg, cara rxn.gg memperlakukan data Anda, risiko dari apa yang bisa Anda lakukan dengannya, dan cara menghubungi kami.',
  contents: 'Isi',
  points: 'Poin penting',
  updated: 'Terakhir diperbarui {date}',
  translated: 'Terjemahan untuk kemudahan. Versi bahasa Inggris yang mengikat: <en>baca dalam bahasa Inggris</en>.',
  englishOnly: 'Dokumen ini dalam bahasa Inggris, versi yang mengikat. <en>Buka halaman bahasa Inggris</en>.',
  others: 'Dokumen lain',
  email: 'E-mail',
} satisfies Messages['legal'];

export default legal;
