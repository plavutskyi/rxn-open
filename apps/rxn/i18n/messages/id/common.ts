import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'Halaman tidak ditemukan | RXN',
    heading: 'Halaman tidak ditemukan',
    line: 'Alamat ini tidak ada di rxn.gg. Coba salah satu dari ini.',
    terminal: 'Buka terminal',
    markets: 'Pasar',
    docs: 'Dokumentasi',
    home: 'Beranda',
  },
  wallet: {
    declined: 'Anda menolak di wallet.',
    silent: 'Wallet Anda tidak merespons.',
  },
} satisfies Messages['common'];

export default common;
