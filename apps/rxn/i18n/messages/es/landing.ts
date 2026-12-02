import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: 'Principal',
    brand: 'RXN, inicio de la página',
    x: 'RXN en X',
    menu: 'Menú',
    leaderboard: 'Clasificación',
  },
  cta: {
    open: 'Abrir terminal',
    start: 'Empezar a operar',
    demo: 'Probar el modo demo',
    openFull: 'Abrir el terminal',
    practice: 'Practica con precios en vivo',
    more: 'Ver más',
  },
  invite: {
    line: 'Invitación de {code}. Prueba primero el modo demo: Bitcoin a precios en vivo, sin billetera.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {un sábado} sun {un domingo} other {a toda hora}}.</line> <line>Sin descanso.</line>',
    titlePlain: 'NVDA a toda hora. Sin descanso.',
    rotate: 'NVDA · Oro · Tesla · Petróleo · S&P 500',
    sub: 'Todos los mercados de Hyperliquid en un terminal. Guard antes de la liquidación; todo el costo, antes del clic.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {abierta} other {cerrada}}',
    newYork: 'Nueva York {time}',
    timeFallback: 'lun 9:30',
    rxn: 'RXN abierto',
  },
  ticker: {
    label: 'Mercados, en vivo desde Hyperliquid',
  },
  safety: {
    title: 'Terminal, sí.\nCustodio, no.',
    link: 'Cómo funciona la clave de trading',
    wallet: {
      tag: 'Tu billetera',
      title: 'Tú lo firmas todo',
      line: 'Los depósitos y retiros ocurren solo en Hyperliquid, firmados por ti. Una sola firma activa una clave de trading.',
    },
    terminal: {
      tag: 'Terminal de RXN',
      title: 'Opera, nunca retira',
      line: 'Gráficos, libro, ticket y Guard. Usa una clave que solo puede operar y dura de {min} a {max} días; luego firmas de nuevo.',
    },
    account: {
      tag: 'Cuenta de Hyperliquid',
      title: 'Tu dinero se queda aquí',
      line: 'Tu margen y tus posiciones están en tu propia cuenta de Hyperliquid, a tu nombre. La ejecución y la liquidación de las operaciones ocurren allí.',
    },
    signs: 'Firma la clave',
    sends: 'Envía órdenes',
    fine: 'Operar tiene riesgo: en un mercado rápido, Guard puede ejecutarse a un precio peor.',
    can: {
      title: 'La clave de RXN puede',
      orders: 'Colocar y cancelar tus órdenes',
      guard: 'Poner un stop Guard',
      close: 'Cerrar posiciones',
    },
    never: {
      title: 'Nunca puede',
      withdraw: 'Retirar fondos',
      transfer: 'Transferir fondos',
      outlive: 'Durar más de {max, plural, one {# día} many {# días} other {# días}}',
    },
  },
  markets: {
    title: 'Todos los mercados.\nUn solo screener.',
    shares: 'Aquí las acciones y los índices son perpetuos que siguen el precio, no títulos reales.',
    seeAll: 'Ver todos los mercados',
    live: 'En vivo desde Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, one {mercado} many {mercados} other {mercados}}',
      stocks: '{n, plural, one {acción} many {acciones} other {acciones}} de EE. UU., 24/7',
      crypto: '{n, plural, one {perpetuo} many {perpetuos} other {perpetuos}} de cripto',
      other: '{n, plural, one {índices, materias primas, divisas y más} many {índices, materias primas, divisas y más} other {índices, materias primas, divisas y más}}',
    },
    label: 'Mercados, en vivo desde Hyperliquid',
    kinds: 'Tipo de mercado',
    tabs: { all: 'Todos', crypto: 'Cripto', stocks: 'Acciones', indices: 'Índices', commodities: 'Materias primas', fx: 'Divisas' },
    kind: { crypto: 'Cripto', stocks: 'Acción', indices: 'Índice', commodities: 'Materia prima', fx: 'Divisa', preipo: 'Pre-IPO', rates: 'Tasa' },
    market: 'Mercado',
    price: 'Precio',
    change: '24 h',
    volume: 'Volumen',
    funding: 'Financ. / h',
    loading: 'Leyendo los mercados…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Oro', sp500: 'S&P 500', eth: 'Ether', oil: 'Petróleo WTI', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Abierto\nsábado y domingo.',
    hours: 'horas desde el cierre del viernes hasta la campana del lunes. Acciones, oro y petróleo siguen cotizando.',
  },
  clock: {
    dayShort: '{day, select, fri {vie} sat {sáb} sun {dom} other {lun}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24/7',
      title: 'Wall Street cierra. RXN no.',
      line: 'Acciones, oro y petróleo siguen cotizando toda la noche y el fin de semana. El ticket te dice cuándo vuelve a abrir la sesión de EE. UU.',
    },
    scalp: {
      tag: 'Scalping',
      title: 'Velas de un segundo a las 3 a. m.',
      line: 'Gráficos de ticks y de un segundo, el libro y la cinta, en vivo mientras la ciudad duerme.',
    },
    guard: {
      tag: 'Guard',
      title: 'Tu stop hace guardia.',
      line: 'Allí donde una posición pueda liquidarse, Guard la acompaña entre tu entrada y la liquidación. Activado por defecto.',
    },
    practice: {
      tag: 'Modo demo',
      title: 'Ensaya con dinero de práctica.',
      line: 'Los perpetuos propios de Hyperliquid a precios en vivo, con el ticket del terminal y sus comisiones, antes de poner tu propio dinero.',
    },
    bell: {
      tag: 'Tu cuenta',
      title: 'Suena la campana. Ya estás dentro.',
      line: 'El mismo gráfico, el mismo libro, la misma cuenta, desde el cierre del viernes hasta la apertura del lunes.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'hasta {n}×',
    days: '{n, plural, one {# día} many {# días} other {# días}}',
    daysShort: '{n} d',
  },
  tools: {
    title: 'Hecho para\nel próximo tick.',
    scalp: {
      tag: 'Vista Scalping',
      title: 'Velas de un segundo. Operaciones en cada precio.',
      alt: 'La vista Scalp de RXN: el libro de órdenes con el paso del propio exchange y las operaciones en cada precio',
    },
    risk: {
      tag: 'Tamaño según el riesgo',
      title: 'Elige tu riesgo. El ticket calcula el tamaño.',
      result: '= {size}',
      stop: 'stop {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Un stop al {share} del camino hacia la liquidación.',
      line: 'Colocado en el propio Hyperliquid, en cada posición que pueda liquidarse. Activado por defecto.',
      entry: 'Entrada',
      liq: 'Liq.',
    },
    chase: {
      tag: 'Chase y escalonadas',
      title: 'Órdenes post only que siguen al precio.',
      alt: 'Chase en «Más opciones» del ticket de RXN: una orden post-only que sigue al precio hasta un límite',
    },
    desk: {
      tag: 'Tu escritorio',
      title: 'Organízalo una vez. Se queda así.',
      alt: 'El terminal de RXN en un ordenador: gráfico, libro de órdenes, operaciones y ticket en una pantalla',
    },
  },
  predictions: {
    eyebrow: 'Predicciones',
    title: 'Opera también el evento.',
    open: 'Abrir Predicciones',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'En vivo',
    loading: 'Leyendo los mercados…',
    none: 'Ahora mismo no hay un precio en vivo que mostrar. La lista completa está a un toque.',
  },
  cost: {
    title: 'Todo el costo,\nantes del clic.',
    cap: 'La comisión de RXN se suma a la propia de Hyperliquid. Las órdenes TWAP no pagan comisión de RXN.',
    more: 'Cómo funciona la comisión',
  },
  fees: {
    what: {
      standard: 'cripto y mercados estándar',
      growth: 'mercados en modo de crecimiento, entre ellos la mayoría de las acciones',
      postOnly: 'órdenes límite post only que colocas',
      algo: 'órdenes post only de un chase o de una orden escalonada',
    },
  },
  calc: {
    title: '¿Cuánto cobraría RXN?',
    size: 'Tamaño de la posición',
    kind: 'Tipo de orden',
    kinds: { standard: 'Mercado estándar', growth: 'Modo de crecimiento', algo: 'Chase / escalonada', postOnly: 'Tu límite post only' },
    fee: 'Comisión de RXN',
    of: '{rate} de {size}',
  },
  agents: {
    eyebrow: 'Agentes',
    early: 'Acceso anticipado',
    readOnly: 'Por ahora, solo lectura',
    title: 'Dale un presupuesto.\nNo tus claves.',
    figures: {
      tools: 'herramientas para leer mercados',
      days: 'mandato más largo',
      withdraw: 'formas de retirar',
    },
    mandate: {
      label: 'Un ejemplo de los límites que firmas para un agente',
      head: 'Límites del agente',
      tag: 'Ejemplo',
      loss: 'Límite de pérdida',
      size: 'Posiciones de hasta',
      guard: 'Guard',
      guardValue: 'Antes de cualquier liquidación',
      note: 'Lo firma tu billetera una vez. Cerrar siempre se permite.',
    },
    board: {
      title: 'O elige uno de la clasificación',
      ranked: 'Clasificados tras {n} ejecuciones reales',
      fresh: 'Nuevo',
      'funding-harvest': 'Cualquier mercado',
      'trend-rider': 'BTC y ETH',
      'earnings-guard': 'Perpetuos de acciones de EE. UU.',
      'weekend-index': 'Perpetuo del S&P 500',
    },
    link: 'Ver agentes',
  },
  practice: {
    eyebrow: 'Modo demo',
    title: 'Practica antes de operar en real.',
    line: '{balance} de práctica en los perpetuos propios de Hyperliquid. Sin billetera.',
    figures: {
      balance: 'saldo de práctica',
      replay: 'velocidad máxima de repetición del mercado de ayer',
    },
  },
  partners: {
    title: 'Trae traders.\nGana el {share} de la comisión.',
    line: 'de la comisión de RXN que pagan tus traders, durante {months, plural, one {# mes} many {# meses} other {# meses}} desde su primera operación.',
    fine: 'Solo cuentan traders nuevos. Tus propias billeteras no.',
    steps: {
      share: { title: 'Comparte tu enlace' },
      trade: { title: 'Operan en RXN' },
      paid: { title: 'Recibes USDC' },
    },
    go: 'Abrir Referidos',
    creators: {
      tag: 'Creadores de agentes',
      line: 'de la comisión de RXN que pagan las operaciones de tu agente, se gane o se pierda. Clasificado por ejecuciones reales.',
      go: 'Crear un agente',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Los mercados en números.',
    all: 'Todas las publicaciones',
    english: 'En inglés',
    day: '{day} {month} {year}',
  },
  start: {
    title: 'Cuatro pasos para tu primera operación.',
    connect: { title: 'Conecta', line: 'La billetera EVM que ya usas: Rabby, MetaMask o cualquier otra.' },
    fund: { title: 'Añade dinero', line: 'Desde cualquier red, en un minuto aproximadamente. El dinero queda en tu propia cuenta de Hyperliquid.' },
    enable: { title: 'Activa el trading', line: 'Una firma. Una clave que puede operar y no puede retirar.' },
    trade: { title: 'Opera', line: 'Tamaño según el riesgo que eliges. Guard antes de la liquidación, por defecto.' },
    paused: 'El trading abre pronto',
    pausedLine: 'Todos los mercados ya están en vivo en el terminal. No necesitas billetera para mirar.',
  },
  faq: {
    title: 'Preguntas',
    docs: 'Leer la documentación',
    money: {
      q: '¿Dónde está mi dinero?',
      a: 'En tu propia cuenta de Hyperliquid, a tu nombre. RXN nunca lo custodia. Los depósitos y retiros ocurren solo en Hyperliquid, firmados por tu billetera.',
    },
    key: {
      q: '¿La clave de RXN puede retirar?',
      a: 'No. Puede operar; no puede retirar ni transferir, y dura de {min} a {max} días. Aun así, las operaciones que coloca pueden perder margen.',
    },
    wallet: {
      q: '¿Necesito una billetera para mirar?',
      a: 'No. Todos los mercados, el gráfico y el libro se abren sin ella, y el modo demo te da {balance} con precios en vivo. Conecta una billetera solo cuando quieras operar en real.',
    },
    cost: {
      q: '¿Cuánto cuesta?',
      a: 'La comisión de Hyperliquid más la de RXN: {standard} en cripto y mercados estándar, {growth} en mercados en modo de crecimiento, entre ellos la mayoría de las acciones, {algo} en órdenes post only de un chase o de una orden escalonada y {postOnly} en órdenes límite post only que colocas. El ticket muestra el total antes de que firmes.',
    },
    stocks: {
      q: '¿Son acciones reales?',
      a: 'No. Son contratos perpetuos que siguen el precio: sin propiedad, dividendos ni derecho a voto.',
    },
    sunday: {
      q: '¿Cómo se operan acciones un domingo?',
      a: 'Los perpetuos de acciones en exchanges construidos sobre Hyperliquid cotizan las 24 horas. Fuera del horario de EE. UU. el precio sale de sus propios libros de órdenes, así que los movimientos y los spreads pueden ser más amplios. El ticket te dice cuándo vuelve a abrir la sesión de EE. UU.',
    },
    guard: {
      q: '¿Guard es una salida segura?',
      a: 'No. Guard es un stop en Hyperliquid, al {share} del camino entre la entrada y la liquidación. En un mercado rápido, un stop puede ejecutarse a un precio peor.',
    },
    independent: {
      q: '¿RXN es parte de Hyperliquid?',
      a: 'No. RXN es un terminal independiente construido sobre la API pública de Hyperliquid. Las órdenes van a Hyperliquid y se liquidan allí.',
    },
  },
  final: {
    closed: 'Bolsa cerrada.\nRXN abierto.',
    open: 'Bolsa abierta.\nRXN también.',
  },
} satisfies Messages['landing'];

export default landing;
