/**
 * Today, rxn.gg/today, in Spanish: every key of `en/today.ts`, the same values in braces. Plain words a newcomer
 * reads at a glance; never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Hoy: qué mirar en el mercado',
  metaDescription: 'El mercado en una línea, los eventos de hoy y de mañana y los mercados que vale la pena mirar. Elige de uno a tres para tu día.',
  title: 'Hoy',
  lead: 'El mercado en una línea, los eventos del día y los mercados que vale la pena mirar. Elige de uno a tres para tu día.',
  // {time}: «09:14».
  readAt: 'Leído a las {time}',
  readAgain: 'Volver a leer',
  reading: 'Leyendo el mercado…',
  offline: 'Sin conexión con Hyperliquid: las cifras volverán con ella.',
  fullScreener: 'Escáner completo',
  mood: {
    label: 'El mercado',
    up: 'La mayoría de los mercados sube',
    down: 'La mayoría de los mercados baja',
    mixed: 'No hay una dirección común',
    selective: 'sé selectivo hoy',
    // {pct}: «62%».
    breadth: '{pct} de los mercados al alza',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Más apuestas al alza: {market}, los longs pagan {rate} por hora',
    fundingShorts: 'Más apuestas a la baja: {market}, los shorts pagan {rate} por hora',
  },
  events: {
    label: 'Eventos',
    none: 'No hay publicaciones ni informes programados para hoy ni para mañana',
    failed: 'No se pudieron leer los eventos del día.',
    retry: 'Reintentar',
    cpi: 'Inflación de EE. UU. (CPI)',
    jobs: 'Informe de empleo de EE. UU.',
    fomc: 'Decisión de tipos de la Fed',
    eia: 'Inventarios de crudo de EE. UU.',
    opec: 'Reunión de la OPEP',
    // {market}: «NVDA».
    earnings: 'Resultados de {market}',
    // {n}: «2».
    more: '+{n} más',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'hoy',
    tomorrow: 'mañana',
    // {time}: «16:30».
    todayAt: 'hoy a las {time}',
    tomorrowAt: 'mañana a las {time}',
    pre: 'antes de la apertura en EE. UU.',
    post: 'tras el cierre en EE. UU.',
    todayPre: 'hoy antes de la apertura en EE. UU.',
    todayPost: 'hoy tras el cierre en EE. UU.',
    tomorrowPre: 'mañana antes de la apertura en EE. UU.',
    tomorrowPost: 'mañana tras el cierre en EE. UU.',
  },
  picks: {
    title: 'Para mirar hoy',
    note: 'Ordenados por actividad: volumen, movimiento, financiación y niveles. No es una señal para comprar ni vender.',
    empty: 'El mercado está tranquilo: ahora mismo nada destaca. Ser selectivo también es un plan.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Publica resultados {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Cotiza {pct} por encima de un nivel tocado {n, plural, one {# vez} many {# veces} other {# veces}}',
      levelAbove: 'Cotiza {pct} por debajo de un nivel tocado {n, plural, one {# vez} many {# veces} other {# veces}}',
      levelAt: 'Cotiza justo en un nivel tocado {n, plural, one {# vez} many {# veces} other {# veces}}',
      // {rate}: «0.031%».
      crowdedShort: 'Muchos apuestan a la baja: los shorts pagan {rate} por hora',
      crowdedLong: 'Muchos apuestan al alza: los longs pagan {rate} por hora',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'Sube {pct} en 24 horas con {volume} negociados',
      moveDown: 'Baja {pct} en 24 horas con {volume} negociados',
      // {pct}: «5.2%».
      ownUp: 'Va por su cuenta: {pct} por delante de BTC hoy',
      ownDown: 'Va por su cuenta: {pct} por detrás de BTC hoy',
      // {x}: «3.1».
      burst: 'Volumen a {x} veces su ritmo habitual ahora mismo',
      // {volume}: «$310M».
      busy: 'Uno de los mercados más activos hoy: {volume} negociados',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'La subida se rompe por debajo de {price}',
      fall: 'La caída se rompe por encima de {price}',
      support: 'El nivel cede por debajo de {price}',
      resistance: 'El nivel cede por encima de {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: 'Últimas 4 horas: {low} – {high}',
    },
    edgeWhy: {
      rise: 'el precio más bajo de las últimas 4 horas',
      fall: 'el precio más alto de las últimas 4 horas',
      support: 'el borde inferior del nivel',
      resistance: 'el borde superior del nivel',
    },
    edgeWait: 'Leyendo las velas…',
    edgeNone: 'Aún no hay un límite claro',
    add: 'Añadir a mi día',
    added: 'En la lista de hoy',
    // {max}: «3».
    full: 'Lista llena ({max})',
    details: 'Detalles',
    figures: {
      volume: 'Volumen 24 h',
      funding: 'Financiación por hora',
      oi: 'Interés abierto',
      activity: 'Índice de actividad',
      range: 'Rango del día',
    },
    open: 'Abrir en el terminal',
    // {market}: «NVDA».
    chart: '{market}: precio de las últimas 24 horas',
  },
  list: {
    title: 'Lista de hoy',
    // {n}: «2»; {max}: «3».
    count: '{n} de {max}',
    empty: 'Añade de uno a tres mercados de la lectura. En este dispositivo quedan fijados con ★ en el terminal y en el escritorio de scalping.',
    pinned: 'Fijados con ★ en el terminal y en el escritorio de scalping, en este dispositivo.',
    // {n}: «5».
    many: 'Tu lista tiene {n}: el día va mejor con uno a tres.',
    // {market}: «NVDA».
    remove: 'Quitar {market}',
    start: 'Empezar en el terminal',
    desk: 'Abrir el escritorio de scalping',
  },
  rules: {
    title: 'Mis reglas de hoy',
    connect: 'Conecta una billetera para ver tus reglas: se guardan por billetera en este dispositivo.',
  },
  disclaimer: 'Las cifras son datos en vivo de Hyperliquid, calculados por el motor de RXN. No es un consejo para comprar ni vender; no se promete ningún resultado.',
};

export default today;
