import type { Messages } from '../index.ts';

/** Contador de comisiones en rxn.gg/portfolio: los últimos 30 días y el resumen de la semana. Solo hechos: sin juicios ni «opera más». */
const meter = {
  month: 'Últimos 30 días',
  week: 'Últimos 7 días',
  since: 'Desde el {day}',
  volume: 'Volumen',
  fees: 'Comisiones',
  funding: 'Financiación',
  net: 'Resultado neto',
  netNote: '{funding, select, part {operaciones cerradas, tras comisiones; financiación parcial} other {operaciones cerradas, tras comisiones y financiación}}',
  share: 'Comisiones = {pct} del valor medio de la cuenta ({value})',
  perDay: 'Operaciones al día',
  closed: '{n, plural, one {# operación cerrada} many {# operaciones cerradas} other {# operaciones cerradas}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'parte del volumen',
  guard: 'Guard se activó',
  times: '{n, plural, one {# vez} many {# veces} other {# veces}}',
  noneMonth: 'Sin operaciones en los últimos 30 días.',
  noneWeek: 'Sin operaciones en los últimos 7 días.',
  about: 'Cómo se calculan estas cifras',
  about1: 'Con tus ejecuciones y tu financiación en Hyperliquid: las mismas cifras que tu tarjeta de Resultados. Solo posiciones cerradas.',
  about2: 'Comisiones: todas las de perpetuos, de Hyperliquid y de RXN. Volumen: la cifra de Hyperliquid, perpetuos y spot.',
  about3: 'Maker: tu orden esperó en el libro de órdenes. Taker: se ejecutó al instante contra el libro.',
  about4: 'Guard: el stop de RXN antes de la liquidación. Se activó: cerró una posición.',
  about5: 'Cada cifra se redondea hacia el lado menos favorable para ti.',
  about6: 'El Resultado neto cuenta solo operaciones cerradas; el PnL de arriba incluye también las posiciones abiertas.',
} satisfies Messages['meter'];

export default meter;
