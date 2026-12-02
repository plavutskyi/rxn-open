import type { Messages } from '../index.ts';

/**
 * Textos del seguro en español; el original es `en/safety.ts`. Un límite contiene, no promete.
 */
const safety = {
  group: 'Seguro',
  strict: {
    label: 'Modo estricto',
    hint: 'Un límite roto frena una operación nueva',
  },
  trades: {
    label: 'Operaciones al día',
    hint: 'Máximo de operaciones nuevas desde la medianoche',
    empty: 'Sin límite',
  },
  streak: {
    label: 'Pérdidas seguidas',
    hint: 'Luego una pausa sin operaciones nuevas',
    off: 'No',
    pause: 'Pausa',
    hours: '{h} h',
  },
  honest: 'Un límite no topa la pérdida en sí: el deslizamiento y una liquidación pueden llevarse más que el stop. Solo frena órdenes enviadas a través de RXN.',
  warns: 'Siempre avisa: una operación mayor tras una pérdida y sumar a una posición en pérdida.',
  glance: {
    strict: 'estricto',
    trades: '{n, plural, one {# operación} many {# operaciones} other {# operaciones}} al día',
    streak: 'pausa tras {n, plural, one {# pérdida} many {# pérdidas} other {# pérdidas}}',
  },
  find: {
    RISK_OVER: 'Riesgo {risk}: más que tus {limit} por operación',
    RISK_OVER_MARGIN: 'Sin stop: {risk} de margen en riesgo, más que tus {limit} por operación',
    RISK_OVER_ACCOUNT: 'Sin stop: toda la cuenta en riesgo; tu límite es {limit} por operación',
    TRADES_DAY: 'Operaciones hoy: {n} de {limit}; nuevas desde {when}',
    LOSS_STREAK: '{n, plural, one {# pérdida} many {# pérdidas} other {# pérdidas}} seguidas: pausa hasta {when}',
    SIZE_UP: 'Mayor que la operación que acaba de perder: {usd} frente a {last}',
    ADD_TO_LOSER: 'Sumas a un {side, select, long {long} other {short}} en pérdida: {usd} ahora',
    UNREAD: 'Leyendo las operaciones de hoy…',
    UNREAD_POSITION: 'Leyendo la posición…',
    UNREAD_PRICE: 'Calculando el precio de la orden…',
  },
  held: 'Modo estricto: {say}. Cerrar sigue funcionando.',
  open: 'Mis reglas',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Racha más larga de pérdidas: {n, plural, one {# operación} many {# operaciones} other {# operaciones}} seguidas, {usd}',
    make: 'Convertir en regla',
  },
} satisfies Messages['safety'];

export default safety;
