import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Orden',
    simple: 'Sencillo',
    pro: 'Avanzado',
  },
  terms: '1× · aislado',
  guard: '{on, select, yes {Guard activado} other {Guard desactivado}}',
  noLiquidation: 'sin liquidación',
  guardTurnOn: 'Activar',
  amount: 'Importe',
  free: 'Disponible {usd}',
  act: '{way, select, buy {Comprar {coin}} sell {Vender {coin}} long {Long {coin}} close {Cerrar {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Comprar {coin} por {usd}} sell {Vender {coin} por {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  close: 'Cerrar {coin} · {usd}',
  lines: {
    lose: 'Lo máximo que puedes perder ≈ {usd}',
    loseAbout: 'A 1× y en aislado puedes perder lo que pones y nada más: {usd} con la comisión de apertura.',
    noLiquidation: '{way, select, buy {Una compra} sell {Una venta} long {Un Long} other {Un Short}} a 1× no tiene precio de liquidación, así que no se coloca ningún stop automático.',
    guardAbout: '{way, select, buy {En una compra} sell {En una venta} long {En un Long} other {En un Short}}, Guard cierra la posición antes de la liquidación, pero un precio que salta —en una apertura, con una noticia— puede pasar de largo.',
    pay: 'Pagas ≈ {usd}',
    payAbout: 'Por abrir ahora, en el libro en vivo: la comisión de Hyperliquid, la de RXN y lo que añade la profundidad del libro para este tamaño. Cerrar cuesta más o menos lo mismo; mantener cuesta la financiación.',
    counting: 'Calculando con el libro en vivo…',
    open: 'Bolsa abierta hasta {time}',
    closed: 'Bolsa cerrada hasta {time}: el precio sigue al libro y el spread es más amplio',
    hoursAbout: 'Hyperliquid opera {coin} las 24 horas. Mientras su bolsa en EE. UU. está cerrada, el precio sigue solo al libro de Hyperliquid: el spread es más amplio y la apertura puede saltar un stop.',
  },
  held: 'Tienes {coin} a {leverage}× {mode, select, cross {cruzado} other {aislado}}: esta posición se opera en Avanzado.',
  passport: {
    about: 'Sobre {coin}',
    what: 'Qué es',
    future: '{stock, select, yes {Un futuro perpetuo, no una acción: sin propiedad ni dividendos} other {Un futuro perpetuo: no tienes la moneda en sí}}',
    listed: 'Lo lista',
    price: 'Precio de',
    oracleDeployer: 'El oráculo del desplegador',
    oracleHyperliquid: 'El oráculo de Hyperliquid: una mediana de grandes exchanges',
    growth: 'Modo crecimiento',
    growthYes: 'Activo: comisiones más bajas en este mercado',
    holding: 'Un día manteniendo {usd}',
    holdingPays: '{stock, select, yes {la compra paga ≈ {fee} y la venta lo cobra} other {el long paga ≈ {fee} y el short lo cobra}}',
    holdingGets: '{stock, select, yes {la compra cobra ≈ {fee} y la venta lo paga} other {el long cobra ≈ {fee} y el short lo paga}}',
  },
} satisfies Messages['simple'];

export default simple;
