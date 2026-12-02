import type { Messages } from '../index.ts';

/**
 * Palabras de la mejor plataforma: en la pestaña Mercado del ticket, para un mercado en varias plataformas, una
 * línea dice dónde entrar a mercado con este tamaño cuesta menos en total, con el funding debajo, y la comparación a un
 * toque. Solo se compara la entrada. Una comparación, nunca un consejo ni una promesa.
 */
const venue = {
  line: {
    cheaper: 'Entrar en {venue} cuesta {bps} menos',
    here: 'Aquí la entrada más barata para este tamaño',
    hereOf: 'Aquí la entrada más barata: {n} de {m} plataformas comparadas',
    thinHere: 'Libro demasiado fino aquí; {venue} cubre este tamaño',
    thinAll: 'Libro demasiado fino en todas las plataformas para este tamaño',
    reading: 'Comparando plataformas…',
    noRate: 'Comisiones de aquí aún sin leer: sin comparación',
    alone: 'Ninguna otra plataforma en las mismas condiciones',
    staleAll: 'Los libros de las otras plataformas no se actualizan: nada que comparar',
    funding: 'Funding ahora: {there} allí, {here} aquí',
    fundingHere: 'Funding ahora: {here}',
  },
  why: {
    price: 'mejor precio',
    book: 'libro más profundo',
    fees: 'comisiones más bajas',
    growth: 'modo de crecimiento',
  },
  fund: {
    pays: 'pagas {bps}/h',
    gets: 'recibes {bps}/h',
    zero: 'cero',
    unknown: 'aún sin leer',
  },
  compare: 'Comparar',
  hide: 'Ocultar',
  region: 'Plataformas comparadas para este tamaño',
  head: 'Para {usd} a mercado ahora, frente al precio de referencia',
  headSize: 'Para tu tamaño',
  about: 'Cómo se comparan las plataformas',
  aboutText: 'Cada plataforma se calcula para los mismos dólares, entrando a mercado ahora, desde un único precio: el oráculo de la plataforma de tu ticket. Su precio total es el spread y la profundidad de su libro (el deslizamiento desde su precio medio), la comisión de Hyperliquid allí —con la parte de la plataforma HIP-3 y el modo de crecimiento— y la de RXN, más lo lejos que está su precio de ese oráculo. Un precio a más de un {apart} es otro contrato, y una plataforma cuyo margen está en otro token dejaría el tuyo sin usar: ninguna de las dos se llama más barata. La forma que elegiste se muestra como referencia; se compara la orden a mercado. El funding es la tasa de esta hora en cada plataforma y cambia cada hora. La profundidad es lo que hay del lado que toma tu orden, dentro de un {slip} del precio medio. Una comparación, no un consejo: los libros, las comisiones y el funding cambian. RXN nunca mueve tu orden: cambiar de plataforma cambia el mercado, y revisas la orden como siempre.',
  aboutSign: 'Cada cifra es la entrada frente al precio de referencia: por debajo de cero, el precio de la plataforma mejora la referencia en más que sus costes. Sus comisiones se pagan igual, y la línea de abajo dice cuánto.',
  tag: {
    here: 'Aquí',
    cheapest: 'Más barato',
    margin: 'Margen en {token}',
    marginUnknown: 'Token de margen aún sin leer',
    apart: 'Otro contrato · {pct} de diferencia',
  },
  anotherToken: 'otro token',
  fees: 'Comisiones {price}',
  slip: 'Spread y profundidad {bps} · {gap}',
  slipOnly: 'Spread y profundidad {bps}',
  thin: 'Libro demasiado fino',
  reading: 'Leyendo el libro…',
  stale: 'Libro sin actualizar',
  noRate: 'Comisiones aún sin leer',
  gap: {
    same: 'precio igual a la referencia',
    dearer: 'precio {bps} más caro',
    better: 'precio {bps} mejor',
  },
  wayRef: '{way}, como referencia: {price}',
  funding: {
    pays: 'Funding ahora: pagas {bps} · {usd} por hora',
    gets: 'Funding ahora: recibes {bps} · {usd} por hora',
    zero: 'Funding ahora: cero',
    unknown: 'Funding aún sin leer',
  },
  depth: {
    usd: 'Profundidad {usd}',
    none: 'Profundidad —',
  },
  switch: 'Cambiar',
  switchTo: 'Operar en {venue}',
} satisfies Messages['venue'];

export default venue;
