import type { Messages } from '../index.ts';

/**
 * Palavras do limite diário da conta: um limite por dia para a conta inteira — a perda máxima, o volume máximo e
 * a alavancagem máxima —, guardado neste dispositivo e conferido antes de cada ordem que abre, pela boleta, por um
 * algoritmo, pelo grid ou por um agente. Um limite que segura, nunca uma promessa: nenhuma palavra aqui diz que ele protege
 * de toda perda (um gap pode custar mais) nem que vale fora da RXN.
 */
const limit = {
  title: 'Limite diário',
  off: 'Desligado',
  set: 'Definir',
  edit: 'Editar',
  reading: 'Lendo os trades de hoje…',
  unread: 'Trades de hoje ainda não lidos: ordens que abrem aguardam',
  left: {
    loss: 'Restam {usd} de perda para hoje',
    volume: 'Restam {usd} de volume para hoje',
    leverage: 'até {x}',
  },
  part: {
    loss: 'perder no máximo {usd} por dia',
    volume: 'operar no máximo {usd} por dia',
  },
  reached: {
    title: 'Limite diário atingido',
    loss: 'O resultado de hoje é {result}. Seu limite é uma perda de {limit}.',
    volume: 'Você operou {volume} hoje. Seu limite é {limit}.',
    tomorrow: 'À meia-noite, no seu horário, começa um novo dia e as ordens voltam a abrir. Até lá, fechar, cancelar e o Pânico continuam funcionando.',
    resting: 'Ordens já no livro e TWAPs em andamento não são cancelados: cancele você mesmo, se quiser.',
  },
  refused: {
    DAY_LOSS: 'Limite diário atingido: a perda de hoje chegou ao seu limite. Nada novo abre até a meia-noite; você ainda pode fechar.',
    DAY_VOLUME: 'Limite diário atingido: o volume de hoje chegou ao seu limite. Nada novo abre até a meia-noite; você ainda pode fechar.',
    DAY_VOLUME_ORDER: 'Esta ordem levaria o volume de hoje além do seu limite diário. Uma menor ainda pode passar.',
    DAY_LEVERAGE: 'Seu limite diário não permite tanta alavancagem. Reduza a alavancagem para abrir.',
    DAY_UNREAD: 'Não foi possível ler os trades de hoje, então seu limite diário não pode ser conferido. Tente de novo em instantes.',
  },
  form: {
    title: 'Limite diário desta conta',
    lead: 'Um limite para tudo o que a RXN envia deste dispositivo: a boleta, os algoritmos, o grid e o seu agente.',
    loss: 'Perda máxima por dia, $',
    volume: 'Volume máximo por dia, $',
    leverage: 'Alavancagem máxima, ×',
    empty: 'Sem limite',
    counts: 'Conta trades fechados, taxas e financiamento desde a meia-noite neste dispositivo. Uma posição aberta conta quando fecha.',
    only: 'Vale para ordens enviadas pela RXN, não pelo app da própria Hyperliquid.',
    later: 'Um limite mais rígido vale na hora; um mais folgado, ou nenhum, a partir de amanhã.',
    waiting: 'A partir de amanhã: {parts}',
    none: 'sem limite',
    agent: 'Para o seu agente (MCP), adicione à configuração dele:',
    copy: 'Copiar',
    copied: 'Copiado',
    save: 'Salvar',
    cancel: 'Cancelar',
    turnOff: 'Desligar',
  },
} satisfies Messages['limit'];

export default limit;
