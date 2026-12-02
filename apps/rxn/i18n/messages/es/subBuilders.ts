import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Spanish: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'No enviada: las partes de la comisión de RXN para {who} suman {total} %, por encima del tope del {limit} % fijado en este sitio. Enviada sin ellas, esas partes se perderían sin que nadie lo viera. Cerrar la posición y vender lo que tienes sigue funcionando.',
    whole: 'No enviada: las partes de la comisión de RXN para {who} suman {total} %, más que toda la comisión. Enviada sin ellas, esas partes se perderían sin que nadie lo viera. Cerrar la posición y vender lo que tienes sigue funcionando.',
    split: 'Las órdenes que cierran se enviaron, sin las partes; las que abren quedaron retenidas. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'el autor',
    agent: 'el creador del agente',
    partner: 'el socio',
    order: 'esta orden',
    two: '{a} y {b}',
    three: '{a}, {b} y {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
