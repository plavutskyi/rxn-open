import type { Messages } from '../index.ts';

/**
 * Palabras del spot en el ticket: comprar y vender el par spot de un perpetuo en Hyperliquid (UBTC/USDC junto a BTC) con la misma clave de RXN. El spot compra el propio token: sin apalancamiento ni liquidación, dicho con claridad, sin promesas. La comisión de RXN solo se aplica a las ventas.
 */
const spotTicket = {
  market: { label: 'Perpetuo o spot', perp: 'Perpetuo', spot: 'Spot' },
  head: { about: 'Sobre {pair}' },
  about: 'Spot: compras el propio {base} y lo pagas por completo con tus {quote} de spot. Sin apalancamiento, sin liquidación, sin financiación. Para vender necesitas el {base} que tienes. Hyperliquid cobra su comisión de spot de lo que recibes; la comisión de RXN solo se aplica a las ventas.',
  side: { label: 'Comprar o vender', buy: 'Comprar', sell: 'Vender' },
  unit: { label: 'Importe en', coins: '{base}', usd: 'USD' },
  amount: 'Importe',
  held: 'En spot: {coins} {base} · {usd} {quote}',
  reading: 'Leyendo tu saldo de spot…',
  lines: { pay: 'Pagas', get: 'Recibes', hyperliquid: 'Comisión de Hyperliquid', hyperliquidUpTo: 'Comisión de Hyperliquid, hasta', rxn: 'Comisión de RXN', rxnNone: 'ninguna en una compra', slippage: 'Deslizamiento', total: 'Precio total', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} en {base}', worst: 'Se ejecuta a no peor de {price}' },
  linesAbout: 'Lo que cuesta esta orden',
  linesAboutText: 'Hyperliquid cobra su comisión de spot de lo que recibe la orden: {base} en una compra, {quote} en una venta. La comisión de RXN es {rate} en una venta que puede tomar liquidez, 0 en Post only y ninguna en una compra. El deslizamiento es el recorrido por el libro en pantalla frente a su precio medio. Una orden de mercado se ejecuta ahora a no peor del precio mostrado, o no se ejecuta.',
  act: { buy: 'Comprar {base}', sell: 'Vender {base}', buyFor: 'Comprar {base} por {usd}', sellFor: 'Vender {usd} de {base}' },
  simple: { cost: 'Comisiones y deslizamiento hasta {usd}', none: 'No tienes {base} para vender' },
  problem: { NO_AMOUNT: 'Escribe un importe', NO_PRICE: 'Aún no hay precio de {pair}', NO_TOKEN: 'No tienes {base} para vender', NOT_ENOUGH_TOKEN: 'Tienes menos {base} que esta venta', NOT_ENOUGH: 'No hay suficientes {quote} en spot para esta compra', BELOW_MINIMUM: 'Hyperliquid acepta órdenes desde $10', POST_ONLY_CROSSES: 'A este precio, Post only tomaría liquidez: la orden se cancelaría', DEPTH: 'El libro tiene ahora menos que este tamaño', NOT_ENABLED: 'La compraventa de spot no está activada en esta versión', NO_BOOK: 'Ahora no hay un libro en vivo de {pair}: no se envió nada', STALE: 'El libro de {pair} no se actualiza desde hace unos segundos: no se envió nada' },
  move: { needed: 'Tu spot tiene menos {quote} que esta compra. Mueve primero {usd} desde perpetuos.', act: 'Mover {usd} a spot', confirm: 'Confirma en tu billetera', after: 'Movido. El saldo se actualiza en un momento.' },
  done: { bought: 'Compraste {size} {base} a {price}', sold: 'Vendiste {size} {base} a {price}', boughtSize: 'Compraste {size} {base}', soldSize: 'Vendiste {size} {base}', resting: 'Tu orden espera a {price}', unmatched: 'No se ejecutó nada: el libro no tenía contrapartida dentro del precio', silent: 'Hyperliquid aún no responde. Revisa tu saldo de spot antes de volver a intentarlo', expired: 'Hyperliquid la rechazó por llegar tarde. No se operó nada', cancelled: 'Orden cancelada' },
  orders: { title: 'Órdenes de spot abiertas', cancel: 'Cancelar', cancelLabel: 'Cancelar la orden: {side} {size} a {price}', side: { buy: 'Compra', sell: 'Venta' } },
  confirm: { title: '¿{act}?', send: 'Enviar' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: 'Spot',
    sub: 'Compra y mantén tokens en Hyperliquid. Sin apalancamiento, sin liquidación.',
    metaTitle: 'Spot: compra y vende tokens en Hyperliquid | RXN',
    metaDescription: 'Compra y vende tokens en el spot de Hyperliquid desde tu propia billetera. Sin apalancamiento, sin liquidación, y ves la comisión antes de confirmar.',
    pairs: 'Pares',
    noLeverage: 'Sin apalancamiento',
    available: 'Disponible {amount}',
    shares: 'Parte de lo que tienes',
    unit: 'Importe en {unit}. Cambiar',
    youGet: 'Recibes',
    fee: 'Comisión',
    details: 'Detalles',
    hide: 'Ocultar',
    go: '{side, select, buy {Comprar} other {Vender}} {base} · {amount}',
    reading: 'Leyendo los pares spot de Hyperliquid…',
    none: 'Ahora no hay pares spot para mostrar. Inténtalo de nuevo en un minuto.',
    perp: 'Operar {coin} con apalancamiento →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
