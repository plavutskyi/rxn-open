import type { Messages } from '../index.ts';

/** «Connect Telegram» dari Monitor di rxn.gg/portfolio: wallet menandatangani sekali, bot menautkan chat. */
const monitor = {
  title: 'Alert di Telegram',
  line: 'Guard, risiko likuidasi, dan funding yang merugikan posisi Anda, di chat, bahkan saat RXN ditutup.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Tentang peringatan Telegram',
  connect: 'Hubungkan Telegram',
  with: 'Tanda tangani dengan {name}',
  signs: 'Wallet Anda menandatangani pesan sekali saja: tanpa transaksi, tanpa biaya.',
  quiet: 'Senyap pukul 23.00–07.00 ({zone}); Guard dan likuidasi tetap berbunyi.',
  busy: 'Konfirmasi di wallet Anda…',
  open: 'Buka Telegram',
  linked: 'Siap untuk {address}. Buka bot dan mulai untuk menyelesaikan.',
  plain: 'Hubungkan tanpa tanda tangan',
  plainNote: 'Tidak ada wallet di browser ini: chat hanya menerima alert dan tidak bisa menjeda bot Anda.',
  revoke: 'Cabut chat yang ditandatangani',
  revoked: 'Chat bertanda tangan dicabut: {count}. Chat tersebut tetap menerima alert, tetapi tidak bisa lagi menjeda bot Anda.',
  revokedNone: 'Tidak ada chat yang terhubung ke alamat ini dengan tanda tangan.',
  errors: {
    declined: 'Anda menolak di wallet.',
    silent: 'Wallet tidak merespons. Coba lagi.',
    noAnswer: 'Bot tidak merespons. Coba lagi dalam satu menit.',
    busy: 'Terlalu banyak percobaan. Coba lagi dalam beberapa menit.',
    stale: 'Tanda tangan sudah kedaluwarsa. Coba lagi.',
    signature: 'Tanda tangan itu bukan dari alamat ini.',
    off: 'Alert Telegram belum aktif di sini.',
  },
} satisfies Messages['monitor'];

export default monitor;
