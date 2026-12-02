import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Spanish: the card of a HIP-3 position before an event that can jump past a stop, its
 * numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor the Guard
 * protects from a gap. No promise.
 */
const playbook = {
  name: 'Plan',
  about: 'Sobre este plan',
  head: '{event}',
  liquidates: 'A {leverage}×, un movimiento de {move} en tu contra la liquida',
  noLiquidation: 'Sin precio de liquidación con este margen',
  guard: 'Guard {price} · a {move}',
  guardOff: 'Guard desactivado',
  stop: 'Stop {price} · a {move}',
  gap: 'Ni el stop ni el Guard protegen de un gap: si el precio salta más allá de ellos, pueden ejecutarse lejos de donde estaban o no ejecutarse.',
  internal: '{from} – {until}: el precio propio de la acción está congelado, así que en XYZ {coin} solo se mueve con operaciones en Hyperliquid, y puede saltar cuando vuelva.',
  within: 'Su valor es {leverage}× su margen: dentro del ≤{cap}× que recomienda RXN para esto.',
  reduced: 'Ya reducida para esto. Sigue en {leverage}×: el margen bajó con el valor, así que cerrar más no lo bajará.',
  reduce: 'Reducir a {cap}×',
  moveStop: 'Acercar el stop',
  addStop: 'Poner un stop',
  keep: 'Dejar como está',
  kept: 'Se deja como está.',
  change: 'Cambiar',
  advice: 'Recomendación de RXN, no un pronóstico: como máximo {cap}× durante esto. La tarjeta nunca actúa sola: cada acción es una orden que revisas primero, y ninguna aumenta la posición.',
  sources: 'Fuente: <sources></sources>. Horas en tu zona horaria.',
  reduceReview: {
    title: '¿Reducir {coin} a {cap}×?',
    what: 'Cierra {size} {coin} a mercado. Solo reducir: solo puede hacer la posición más pequeña.',
    left: 'Quedan {size} {coin} por {value}: {leverage}× el margen de hoy, {margin}. Comisión de unos {fee}.',
    whole: 'Es toda la posición: quedaría menos de un lote. Comisión de unos {fee}.',
    act: 'Reducir',
  },
  stopReview: {
    title: 'Mover el stop de {coin}',
    field: 'Precio del stop',
    fires: 'Se activa con un movimiento de {move}. Ejecutado ahí: {result} con la comisión.',
    problem: {
      NO_PRICE: 'Escribe un precio.',
      SIDE: 'Está al otro lado del precio: se activaría al instante.',
      LOOSER: 'Más lejos que tu stop actual ({at}): aquí un stop solo se acerca.',
      PAST_LIQUIDATION: 'Más allá del precio de liquidación ({at}).',
    },
    note: 'En un gap puede ejecutarse lejos del stop o no ejecutarse.',
    act: 'Mover el stop',
  },
  after: '{kind, select, earnings {Tras los resultados} closed {Tras la reapertura} other {Tras {title}}}',
  afterOf: '{coin} · {kind, select, earnings {tras los resultados} closed {tras la reapertura} other {tras {title}}}',
  jump: '{gap, select, yes {Gap} other {Sin gap}}: {move} {span, select, report {en torno a los resultados} other {en 5 minutos}} ({from} → {to}).',
  jumpUnknown: 'Ahora no se puede leer el precio en torno a ese momento.',
  fired: {
    guard: 'El Guard cerró {size} {coin} a {price}{trigger, select, yes {; estaba en {at}} other {}}.',
    stop: 'Tu stop cerró {size} {coin} a {price}{trigger, select, yes {; estaba en {at}} other {}}.',
    liquidation: 'Liquidada: {size} {coin} a {price}.',
    close: 'Se cerraron {size} {coin} a {price}.',
    none: 'Nada cerró la posición.',
  },
  dismiss: 'Cerrar',
  dismissOf: 'Cerrar el plan de {coin}',
} satisfies Messages['playbook'];

export default playbook;
