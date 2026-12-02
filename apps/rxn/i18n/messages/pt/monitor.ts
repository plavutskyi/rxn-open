import type { Messages } from '../index.ts';

/** «Connect Telegram» do Monitor em rxn.gg/portfolio: a carteira assina uma mensagem uma vez e o bot vincula o chat. */
const monitor = {
  title: 'Alertas no Telegram',
  line: 'Guard, risco de liquidação e financiamento contra as suas posições, num chat, mesmo com o RXN fechado.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Sobre os alertas no Telegram',
  connect: 'Conectar Telegram',
  with: 'Assinar com {name}',
  signs: 'Sua carteira assina uma mensagem uma única vez: sem transação, sem taxa.',
  quiet: 'Silêncio das 23:00 às 07:00 ({zone}); Guard e liquidação sempre tocam.',
  busy: 'Confirme na sua carteira…',
  open: 'Abrir Telegram',
  linked: 'Pronto para {address}. Abra o bot e inicie-o para concluir.',
  plain: 'Conectar sem assinatura',
  plainNote: 'Não há carteira neste navegador: o chat recebe só alertas e não pode pausar seus bots.',
  revoke: 'Revogar chats assinados',
  revoked: 'Chats assinados revogados: {count}. Eles continuam recebendo alertas e não podem mais pausar seus bots.',
  revokedNone: 'Nenhum chat está vinculado a este endereço com assinatura.',
  errors: {
    declined: 'Você recusou na carteira.',
    silent: 'Sua carteira não respondeu. Tente de novo.',
    noAnswer: 'O bot não respondeu. Tente em um minuto.',
    busy: 'Tentativas demais. Tente em alguns minutos.',
    stale: 'A assinatura expirou. Tente de novo.',
    signature: 'Essa assinatura não é deste endereço.',
    off: 'Os alertas no Telegram ainda não estão ativos aqui.',
  },
} satisfies Messages['monitor'];

export default monitor;
