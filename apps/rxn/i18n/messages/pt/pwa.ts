import type { Messages } from '../index.ts';

/** Words of RXN as an app and its service pages, in Brazilian Portuguese. */
const pwa = {
  install: {
    go: 'Instalar a RXN',
    share: 'Toque em <icon></icon> Compartilhar e depois em Adicionar à Tela de Início.',
  },
  alerts: {
    on: 'Alertas',
    blocked: 'Alertas bloqueados',
    allow: 'Permita notificações deste site nas configurações do navegador.',
    full: 'No momento não há vaga para alertas com o RXN fechado. Enquanto o RXN estiver aberto, eles chegam.',
    account: 'Esta conta já tem o máximo de dispositivos desta rede para alertas com o RXN fechado. Enquanto o RXN estiver aberto aqui, eles chegam.',
    busy: 'Dispositivos novos demais desta rede hoje. Enquanto o RXN estiver aberto, os alertas chegam.',
  },
  bell: {
    title: 'Alertas de preço · {coin}',
    field: 'Preço do alerta para {coin}',
    add: 'Adicionar',
    none: 'Nenhum alerta em {coin} ainda. Digite um preço: você é avisado quando o mercado cruzá-lo.',
    side: '{op, select, above {Acima de} other {Abaixo de}}',
    remove: 'Remover o alerta {op, select, above {acima de} other {abaixo de}} {price}',
  },
  window: {
    full: 'Tela cheia',
    exitFull: 'Sair da tela cheia',
    close: 'Fechar',
    openWindows: 'Blocos abertos',
    goOut: 'Abrir em outro monitor',
    backToDesk: 'Voltar à mesa',
    confirmInWallet: 'Confirme na sua carteira',
    outTray: 'Blocos em outro monitor',
    bringBack: 'Trazer {title} de volta',
    loading: 'Carregando',
    snap: 'Encaixar aqui',
  },
  offline: {
    title: 'Sem conexão',
    retry: 'Tentar de novo',
  },
  desktop: {
    title: 'RXN para desktop',
    soon: 'O trading abre em breve',
  },
  wayBack: {
    label: 'Sair desta página',
    terminal: 'Abrir o terminal',
    download: 'Baixar a RXN para Windows',
    home: 'Início',
  },
  aggCheck: {
    wait: 'Um momento: a AGG pede uma verificação rápida enquanto muita gente entra.',
    wrongWay: 'Abra isto pela boleta de previsões na RXN.',
    done: 'Pronto. Volte para a boleta.',
    failed: 'A verificação não carregou. Feche esta janela e tente de novo.',
  },
} satisfies Messages['pwa'];

export default pwa;
