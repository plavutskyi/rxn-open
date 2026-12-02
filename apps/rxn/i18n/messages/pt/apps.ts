import type { Messages } from '../index.ts';

/** Words of rxn.gg/apps — «Get RXN», in Brazilian Portuguese. */
const apps = {
  title: 'Baixe a RXN',
  sub: 'O mesmo terminal e a mesma conta em todas as telas em que você opera.',
  ready: 'Disponível',
  web: {
    title: 'Atalho no celular ou Mac',
    line: 'Sem baixar instalador: adiciona o ícone rxn.gg à tela inicial do iPhone, iPad, Android ou ao Dock do Mac em uma janela própria.',
  },
  ships: {
    desktop: {
      line: 'O terminal numa janela própria, em todos os seus monitores. Sua carteira continua assinando no navegador. Ainda sem assinatura: o Windows pode pedir que você confirme.',
      action: 'Baixar para Windows',
    },
    android: {
      line: "Disponível na loja da Solana Seeker — app nativo do RXN em tela cheia para Solana Seeker e Android.",
      action: 'Baixar para Android',
    },
    bot: {
      line: 'Alertas de preço, financiamento e liquidação, suas posições com o comando /status e links de trade que abrem na RXN.',
      action: 'Abrir no Telegram',
      actionNamed: 'Abrir {bot}',
    },
  },
  more: 'Opera com um agente de IA? <docs>Agentes na documentação</docs> · ou simplesmente <terminal>abra o terminal</terminal>',
  install: {
    go: 'Adicionar atalho',
    installed: 'Instalado neste dispositivo. Abra a RXN pela tela inicial ou pela lista de apps.',
    share: 'Toque em <icon></icon> <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.',
    elsewhere: 'Chrome e Edge: Instalar, na barra de endereço ou no menu. Safari no Mac: Arquivo → Adicionar ao Dock.',
    apple: 'No iPhone ou iPad: Compartilhar e depois Adicionar à Tela de Início.',
  },
} satisfies Messages['apps'];

export default apps;
