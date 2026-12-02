import type { Messages } from '../index.ts';

const chart = {
  label: 'Gráfico de {market}',
  tickLine: 'Línea de ticks de {market}',

  intervals: {
    seconds: 'Segundos',
    minutes: 'Minutos',
    hours: 'Horas',
    days: 'Días y más',
    trades: 'Por número de operaciones',
    tick: 'Tick',
    tickLabel: 'Línea de ticks',
    all: 'Todos los intervalos',
    pin: 'Fijar {interval}',
    unpin: 'Quitar {interval} de fijados',
  },

  settings: {
    label: 'Configuración del gráfico',
    volume: 'Volumen',
    funding: 'Financiación',
    interest: 'Interés abierto',
    grid: 'Cuadrícula',
    spot: 'Nivel spot',
    candles: 'Velas',
    scale: 'Escala',
    colours: 'Colores',
    zone: 'Zona horaria',
    device: 'Este dispositivo',
    styles: {
      candles: 'Velas',
      hollow: 'Huecas',
      bars: 'Barras',
      line: 'Línea',
    },
    scales: {
      linear: 'Lin.',
      log: 'Log.',
      percent: '%',
    },
    colors: {
      mint: 'Menta y fuego',
      classic: 'Turquesa y rosa',
      contrast: 'Azul y ámbar',
      mono: 'Blanco y pizarra',
    },
    zones: {
      utc: 'UTC',
      newYork: 'Nueva York',
      chicago: 'Chicago',
      london: 'Londres',
      kyiv: 'Kyiv',
      dubai: 'Dubái',
      singapore: 'Singapur',
      hongKong: 'Hong Kong',
      tokyo: 'Tokio',
      sydney: 'Sídney',
    },
  },

  layers: {
    label: 'Líneas en el gráfico',
    labelHidden: 'Líneas en el gráfico: {n} ocultas',
    head: 'Lo de tu cuenta que se dibuja sobre las velas. Lo que ocultes aquí sigue en Posiciones y Órdenes.',
    kinds: {
      position: 'Posición y PnL',
      orders: 'Órdenes, TP y SL',
      liquidation: 'Liquidación',
      guard: 'Guard',
    },
    fills: 'Mis compras y ventas',
    tags: 'Etiquetas',
    tagStyles: { compact: 'Compactas', full: 'Completas' },
    showAll: 'Mostrar todo',
    hideAll: 'Ocultar todo',
  },

  menu: {
    label: 'Menú del gráfico',
    order: 'Orden a {price}',
    notLive: 'Los datos del gráfico no están en vivo.',
    alert: 'Alerta a {price}',
    removeAlert: 'Quitar alerta a {price}',
    blocked: 'Las notificaciones están bloqueadas en este navegador.',
    reading: 'Leyendo el mercado…',
    copy: 'Copiar {price}',
    copied: 'Copiado',
    reset: 'Restablecer vista',
  },

  alertAbove: 'Por encima',
  alertBelow: 'Por debajo',

  tick: {
    lastPrice: 'Último precio de {market}',
    lastPriceAt: 'Último precio de {market}, {price}',
    entry: 'Ent.',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Liq.',
  },

  bigTrades: {
    label: 'Operaciones grandes, de {threshold} o más',
    title: 'Operaciones grandes',
    from: '{threshold}+',
    seconds: '{n}s',
    minutes: '{n}m',
    hours: '{n}h',
  },
  draft: { buy: 'Compra', sell: 'Venta', shown: 'Borrador de la orden', hide: 'Ocultar', guard: 'Guard al enviar' },
} satisfies Messages['chart'];

export default chart;
