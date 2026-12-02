import type { Messages } from '../index.ts';

/** El modo de la cuenta en Hyperliquid, dicho claro: una tarjeta en rxn.gg/portfolio y una línea bajo el ticket. Solo hechos de la documentación de Hyperliquid: sin consejos de cambiar ni juicios sobre qué modo es mejor. */
const mode = {
  title: 'Modo de cuenta',
  name: {
    standard: 'Estándar',
    unified: 'Cuenta unificada',
    portfolio: 'Margen de portafolio',
  },
  means: {
    standard: 'Cada plataforma de perpetuos tiene su propio saldo, aparte del spot: una posición toma margen solo del saldo de su plataforma.',
    unified: 'Un saldo por token, en spot: su USDC es el margen de los perpetuos de Hyperliquid y de cada plataforma que liquida en USDC.',
    portfolio: 'Spot y perpetuos comparten margen como un solo portafolio: tokens como HYPE y BTC cuentan como margen, por parte de su valor.',
    other: 'Hyperliquid llama a este modo «{name}». RXN cuenta su margen como el de una cuenta estándar, plataforma por plataforma.',
  },
  fact: {
    venues: 'HIP-3 y predicciones',
    venuesApart: 'Cada plataforma HIP-3 tiene su propio saldo; las predicciones se compran desde spot.',
    venuesShared: 'Las plataformas y predicciones en USDC comparten el único saldo de USDC; las de otro token usan ese token.',
    liquidation: 'Liquidación',
    byVenue: 'Las posiciones cruzadas de una plataforma comparten su saldo y se liquidan juntas; una posición aislada se sostiene con su propio margen.',
    byAccount: 'Por partes, al superar un ratio de margen del {ratio}',
    actions: 'Acciones al día',
    upTo: 'Hasta {n}',
    noCap: 'Sin tope diario',
    limits: 'Límites',
    capped: 'Cuando se alcanzan los topes de Hyperliquid, la cuenta vuelve a calcular el margen sin margen de portafolio.',
  },
  others: 'En qué se diferencian los modos',
  this: 'esta cuenta',
  change: {
    money: {
      venue: 'Cada plataforma de perpetuos tiene su propio saldo, aparte del spot.',
      token: 'Un saldo por token, en spot, para cada plataforma en ese token.',
      portfolio: 'Spot y perpetuos comparten margen como un solo portafolio.',
    },
    collateral: {
      none: 'Solo el token propio de una plataforma cuenta como su margen.',
      some: 'Tokens como HYPE y BTC cuentan como margen, por parte de su valor.',
    },
    liquidation: {
      venue: 'Las posiciones cruzadas de una plataforma comparten su saldo y se liquidan juntas; una posición aislada se sostiene con su propio margen.',
      account: 'Al superar un ratio de margen del {ratio}, la cuenta puede liquidarse por partes.',
    },
    actions: {
      none: 'Sin tope diario de acciones.',
      limit: 'Hasta {n} acciones al día.',
    },
  },
  set: 'Es un ajuste de la cuenta en Hyperliquid; aquí solo se muestra. Las claves de RXN nunca lo cambian.',
  docs: 'Documentación de Hyperliquid',
  about: 'Qué significa este modo',
  more: 'Tu modo en Portafolio',
} satisfies Messages['mode'];

export default mode;
