import type { Messages } from '../index.ts';

/** Words every page shares. */
const common = {
  notFound: {
    title: 'Sayfa bulunamadı | RXN',
    heading: 'Sayfa bulunamadı',
    line: 'Bu adres rxn.gg’de yok. Şunlardan birini deneyin.',
    terminal: 'Terminali aç',
    markets: 'Piyasalar',
    docs: 'Belgeler',
    home: 'Ana sayfa',
  },
  /** A wallet's answer on the account pages. */
  wallet: {
    declined: 'Cüzdanınızda reddettiniz.',
    silent: 'Cüzdanınız yanıt vermedi.',
  },
} satisfies Messages['common'];

export default common;
