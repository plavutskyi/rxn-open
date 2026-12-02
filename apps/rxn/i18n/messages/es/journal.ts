/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Operaciones',
  lead: 'Tus propias operaciones, cada una con el mercado en su entrada.',
  device: 'Tus notas se quedan en este dispositivo.',
  empty: 'No hay operaciones tuyas en los últimos 30 días.',
  more: 'Ver más',
  open: 'Abierta',
  capped: 'Hyperliquid entrega las últimas 2.000 ejecuciones: las operaciones más antiguas no están aquí.',
  partial: 'Algunos datos del mercado no cargaron: esas entradas dicen «Sin leer».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'sin financiación',
  noFunding: 'Parte de la financiación no cargó: esas operaciones son tras comisiones, sin financiación. Se carga en tu próxima visita.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Cargando la financiación: hasta entonces, resultados tras comisiones.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Algunos mercados de otras plataformas: tras comisiones, sin financiación — Hyperliquid no la entrega entera.',
  entry: 'Precio de entrada',
  funding: 'Financiación',
  fundingRate: '{rate} por hora',
  trend: 'Tendencia',
  frames: {
    h1: '1 h',
    h4: '4 h',
    d1: '1 d',
  },
  way: {
    up: 'Sube',
    down: 'Baja',
    flat: 'Lateral',
    unread: 'Sin leer',
  },
  align: {
    with: 'A favor de la tendencia',
    against: 'Contra la tendencia',
    mixed: 'Mixta',
    unread: 'Sin leer',
  },
  checks: {
    AGAINST_TREND: 'Contra la tendencia',
    REENTRY_AFTER_GUARD: 'Reentrada tras Guard',
    TOPUP_AFTER_LIMIT: 'Depósito tras el límite diario',
    OVERNIGHT: 'Abierta de noche',
  },
  plan: 'Plan',
  noPlan: 'Sin plan',
  why: {
    trend: 'Tendencia',
    level: 'Nivel',
    news: 'Noticia',
    other: 'Otro',
  },
  planLine: '{why} · stop {stop} · riesgo {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Resultado',
  resultLine: {
    funded: 'PnL {pnl} · comisiones {fees} · financiación {funding}',
    reading: 'PnL {pnl} · comisiones {fees} · financiación cargándose',
    unread: 'PnL {pnl} · comisiones {fees} · financiación no cargada',
    hip3: 'PnL {pnl} · comisiones {fees} · Hyperliquid no entrega entera la financiación de este mercado',
  },
  news: 'Noticias de esa hora',
  noNews: 'Sin titulares esa hora',
  note: 'Mi nota',
  add: 'Añadir una nota',
  edit: 'Editar',
  save: 'Guardar',
  cancel: 'Cancelar',
  placeholder: 'Por qué entré, qué vi',
  notSaved: 'Este navegador no guarda nada: la nota dura esta visita.',
  mirror: {
    title: 'Esta semana',
    with: 'A favor de la tendencia',
    against: 'Contra la tendencia',
    afterGuard: 'Tras Guard',
    kept: 'Plan cumplido',
    broken: 'Plan roto',
    mixed: 'Mixta',
    unread: 'Sin leer',
    closed: 'Cerradas',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} sin financiación',
    reading: 'cargando financiación',
    planPending: 'al cargar la financiación',
    open: 'Abiertas',
    none: 'No hay operaciones cerradas esta semana.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Sin contar: {count} cerradas esta semana que se abrieron hace más de 30 días o antes de la ejecución más antigua leída.',
    before: 'Hyperliquid entrega las últimas 2.000 ejecuciones: esta semana antes del {date} no se cuenta.',
    about: 'Cómo se cuenta la semana',
    about1: 'A favor de la tendencia: en la entrada, 1 h, 4 h y 1 d iban en la dirección de la operación. En contra: los tres al revés. Mixta: el resto.',
    about2: 'Tras Guard: abierta después de que Guard cerrara dos veces en 6 horas el mismo mercado y lado.',
    about3: 'Operaciones cerradas esta semana, de lunes a domingo según el reloj de este dispositivo, y su resultado tras comisiones y financiación.',
    about3Fees: 'Operaciones cerradas esta semana, de lunes a domingo según el reloj de este dispositivo, y su resultado tras comisiones; la financiación solo donde cargó.',
    about4: 'Una tendencia es lo que hizo el precio, no un pronóstico.',
    // {times}: «1.5».
    about5: 'Plan roto: una operación abierta con plan superó el tamaño del plan o perdió más de {times}× el riesgo del plan.',
  },
};

export default journal;
