import type { Messages } from '../index.ts';

/** Monitor'ün «Connect Telegram» düğmesi, rxn.gg/portfolio: cüzdan bir kez imzalar, bot sohbeti bağlar. */
const monitor = {
  title: 'Telegram\'da alarmlar',
  line: 'Guard, likidasyon riski ve pozisyonunuzun aleyhine fonlama; RXN kapalıyken bile bir sohbette.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Telegram uyarıları hakkında',
  connect: 'Telegram\'ı bağla',
  with: '{name} ile imzala',
  signs: 'Cüzdanınız bir mesajı bir kez imzalar: işlem yok, ücret yok.',
  quiet: '23:00–07:00 arası sessiz ({zone}); Guard ve likidasyon yine de çalar.',
  busy: 'Cüzdanınızda onaylayın…',
  open: 'Telegram\'ı aç',
  linked: '{address} için hazır. Bitirmek için botu açıp başlatın.',
  plain: 'İmzasız bağla',
  plainNote: 'Bu tarayıcıda cüzdan yok: sohbet yalnızca alarm alır ve botlarınızı duraklatamaz.',
  revoke: 'İmzalı sohbetleri iptal et',
  revoked: 'İptal edilen imzalı sohbet: {count}. Alarmlar sürüyor; bu sohbetler artık botlarınızı duraklatamaz.',
  revokedNone: 'Bu adrese imzayla bağlı sohbet yok.',
  errors: {
    declined: 'Cüzdanınızda reddettiniz.',
    silent: 'Cüzdanınız yanıt vermedi. Tekrar deneyin.',
    noAnswer: 'Bot yanıt vermedi. Bir dakika sonra deneyin.',
    busy: 'Çok fazla deneme. Birkaç dakika sonra deneyin.',
    stale: 'İmzanın süresi doldu. Tekrar deneyin.',
    signature: 'Bu imza bu adrese ait değil.',
    off: 'Telegram alarmları burada henüz açık değil.',
  },
} satisfies Messages['monitor'];

export default monitor;
