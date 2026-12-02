import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Solo aislado',
    reduceOnly: 'Solo reducir',
    notPermitted: 'Sin acceso',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'No sigue un precio externo: el oráculo es la media de 8 horas de su propio precio de marca, así que la financiación puede ir con fuerza contra el lado más cargado.',
    hyperpTerms: 'Solo margen aislado, hasta {lev}.',
    isolated: 'En este mercado Hyperliquid solo acepta margen aislado.',
    strict: 'Solo margen aislado, y no se puede retirar hasta cerrar la posición.',
    reduceOnly: 'En {dex} esta cuenta solo puede reducir posiciones: las demás órdenes no pasan.',
    removed: '{dex} solo acepta órdenes de cuentas aprobadas por su desplegador, y a esta cuenta se le retiró la aprobación.',
    notApproved: '{dex} solo acepta órdenes de cuentas aprobadas por su desplegador, y esta cuenta no está en su lista.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'El margen cruzado no está disponible en este mercado: aquí Hyperliquid solo acepta aislado.',
    marginStays: 'No se puede retirar margen de esta posición: vuelve a medida que la posición se cierra.',
  },
  send: {
    reduceOnly: 'Se envía como «Solo reducir»: en {dex} esta cuenta solo puede reducir, así que la orden no abre más allá de la posición.',
    rest: 'Se envía como «Solo reducir»: cierra lo que hay abierto, y la parte que pasa de la posición no se abre.',
    unread: 'Se envía como «Solo reducir»: la posición no se leyó, así que la orden solo cierra lo que hay abierto.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'La orden que abre {coin} no se envió porque en {dex} esta cuenta solo puede reducir; el resto de la acción se envió.',
    notApproved: 'La orden que abre {coin} no se envió porque {dex} no aprobó esta cuenta; el resto de la acción se envió.',
    removed: 'La orden que abre {coin} no se envió porque {dex} retiró la aprobación de esta cuenta; el resto de la acción se envió.',
    cross: 'La orden que abre {coin} no se envió porque Hyperliquid solo acepta margen aislado en este mercado; el resto de la acción se envió.',
    other: 'La orden que abre {coin} no se envió porque las reglas de Hyperliquid no la aceptan ahí; el resto de la acción se envió.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Margen',
    cross: 'Cruzado en todos los mercados',
    isolated: 'Solo aislado',
    mixed: 'Cruzado en {cross} de {n} mercados',
    rest: 'solo aislado en el resto',
    about: 'En una plataforma HIP-3 el desplegador habilita el margen cruzado mercado por mercado.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Detenido en su límite de precio',
    heldNote: 'Más allá del límite sus órdenes no se ejecutan; sigue cuando el precio vuelve.',
    waiting: 'Esperando su disparo',
  },
} satisfies Messages['venueRules'];

export default venueRules;
