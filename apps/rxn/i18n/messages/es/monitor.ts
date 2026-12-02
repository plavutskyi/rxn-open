import type { Messages } from '../index.ts';

/** «Connect Telegram» del Monitor en rxn.gg/portfolio: la billetera firma un mensaje una vez y el bot vincula el chat. */
const monitor = {
  title: 'Alertas en Telegram',
  line: 'Guard, riesgo de liquidación y financiación en contra de tus posiciones, en un chat, incluso con RXN cerrado.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Sobre las alertas en Telegram',
  connect: 'Conectar Telegram',
  with: 'Firmar con {name}',
  signs: 'Tu billetera firma un mensaje una sola vez: sin transacción ni comisión.',
  quiet: 'Silencio de 23:00 a 07:00 ({zone}); Guard y la liquidación siempre suenan.',
  busy: 'Confirma en tu billetera…',
  open: 'Abrir Telegram',
  linked: 'Listo para {address}. Abre el bot e inícialo para terminar.',
  plain: 'Conectar sin firma',
  plainNote: 'No hay billetera en este navegador: el chat solo recibe alertas y no puede pausar tus bots.',
  revoke: 'Revocar chats firmados',
  revoked: 'Chats firmados revocados: {count}. Siguen recibiendo alertas y ya no pueden pausar tus bots.',
  revokedNone: 'Ningún chat está vinculado a esta dirección con firma.',
  errors: {
    declined: 'Lo rechazaste en tu billetera.',
    silent: 'Tu billetera no respondió. Inténtalo de nuevo.',
    noAnswer: 'El bot no respondió. Inténtalo en un minuto.',
    busy: 'Demasiados intentos. Inténtalo en unos minutos.',
    stale: 'La firma caducó. Inténtalo de nuevo.',
    signature: 'Esa firma no es de esta dirección.',
    off: 'Las alertas en Telegram aún no están activas aquí.',
  },
} satisfies Messages['monitor'];

export default monitor;
