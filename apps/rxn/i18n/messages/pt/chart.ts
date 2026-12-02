import type { Messages } from '../index.ts';

/** Words of chart, in Brazilian Portuguese. Indicator names and TP/SL stay as traders write them. */
const chart = {
  label: 'Gráfico de {market}',
  tickLine: 'Linha de ticks de {market}',

  intervals: {
    seconds: 'Segundos',
    minutes: 'Minutos',
    hours: 'Horas',
    days: 'Dias ou mais',
    trades: 'Por número de negócios',
    tick: 'Tick',
    tickLabel: 'Linha de ticks',
    all: 'Todos os intervalos',
    pin: 'Fixar {interval}',
    unpin: 'Desafixar {interval}',
  },

  settings: {
    label: 'Configurações do gráfico',
    volume: 'Barras de volume',
    funding: 'Financiamento',
    interest: 'Contratos em aberto',
    grid: 'Grade',
    spot: 'Nível do spot',
    candles: 'Velas',
    scale: 'Escala',
    colours: 'Cores',
    zone: 'Fuso horário',
    device: 'Este dispositivo',
    styles: {
      candles: 'Velas',
      hollow: 'Vazadas',
      bars: 'Barras',
      line: 'Linha',
    },
    scales: {
      linear: 'lin',
      log: 'log',
      percent: '%',
    },
    colors: {
      mint: 'Menta e laranja',
      classic: 'Verde-água e rosa',
      contrast: 'Azul e âmbar',
      mono: 'Branco e ardósia',
    },
    zones: {
      utc: 'UTC',
      newYork: 'Nova York',
      chicago: 'Chicago',
      london: 'Londres',
      kyiv: 'Kiev',
      dubai: 'Dubai',
      singapore: 'Singapura',
      hongKong: 'Hong Kong',
      tokyo: 'Tóquio',
      sydney: 'Sydney',
    },
  },

  layers: {
    label: 'Linhas no gráfico',
    labelHidden: 'Linhas no gráfico: {n} ocultas',
    head: 'O que da sua conta aparece sobre os candles. O que ocultar aqui continua em Posições e Ordens.',
    kinds: {
      position: 'Posição e PnL',
      orders: 'Ordens, TP e SL',
      liquidation: 'Liquidação',
      guard: 'Guard',
    },
    fills: 'Minhas compras e vendas',
    tags: 'Rótulos',
    tagStyles: { compact: 'Compactos', full: 'Completos' },
    showAll: 'Mostrar tudo',
    hideAll: 'Ocultar tudo',
  },

  menu: {
    label: 'Menu do gráfico',
    order: 'Ordem em {price}',
    notLive: 'Os dados do gráfico não estão ao vivo.',
    alert: 'Alerta em {price}',
    removeAlert: 'Remover alerta em {price}',
    blocked: 'As notificações estão bloqueadas neste navegador.',
    reading: 'Lendo o mercado…',
    copy: 'Copiar {price}',
    copied: 'Copiado',
    reset: 'Redefinir visualização',
  },

  alertAbove: 'Acima',
  alertBelow: 'Abaixo',

  tick: {
    lastPrice: 'Último preço de {market}',
    lastPriceAt: 'Último preço de {market}, {price}',
    entry: 'Entr.',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Liq.',
  },

  bigTrades: {
    label: 'Negócios grandes, de {threshold} para cima',
    title: 'Negócios grandes',
    from: '{threshold}+',
    seconds: '{n}s',
    minutes: '{n}min',
    hours: '{n}h',
  },
  draft: { buy: 'Compra', sell: 'Venda', shown: 'Rascunho da ordem', hide: 'Ocultar', guard: 'Guard ao enviar' },
} satisfies Messages['chart'];

export default chart;
