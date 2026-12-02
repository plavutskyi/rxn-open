import type { Messages } from '../index.ts';

/** Niveles en el gráfico de la terminal: donde el precio giró, el rango del día, líneas de tendencia y órdenes grandes del libro. */
const levels = {
  label: 'Niveles',
  show: 'Niveles en el gráfico',
  head: 'Dónde el precio ya giró, el rango del día, líneas de tendencia y órdenes grandes en el libro. Lo que hizo el precio, no un pronóstico.',
  kinds: {
    levels: 'Niveles',
    day: 'Máximo y mínimo del día',
    lines: 'Líneas de tendencia',
    big: 'Órdenes grandes',
  },
  hints: {
    levels: 'Precios donde giró al menos dos veces, en velas de 1h, 4h y 1d: los dos más cercanos arriba y abajo.',
    day: 'Hoy desde las 00:00 UTC, como cuenta el día Hyperliquid.',
    lines: 'Una línea inclinada por tres giros. El gráfico muestra dónde está ahora.',
    big: 'Un nivel del libro varias veces mayor que el resto, a menos de {pct} del precio.',
  },
  line: {
    level: 'Nivel · {n, plural, one {# toque} many {# toques} other {# toques}}',
    dayHigh: 'Máximo del día',
    dayLow: 'Mínimo del día',
    support: 'Soporte de tendencia {arrow}',
    resistance: 'Resistencia de tendencia {arrow}',
    bid: 'Orden grande de compra {usd} · {pct} · {age}',
    ask: 'Orden grande de venta {usd} · {pct} · {age}',
    bidCard: 'Orden grande de compra {usd}',
    askCard: 'Orden grande de venta {usd}',
  },
  age: {
    under: '<1 min',
    m: '{m} min',
    hm: '{h} h {m} min',
  },
  touches: '{n, plural, one {# toque} many {# toques} other {# toques}}',
  stands: 'lleva {age}',
  eats: '≈{age} de operativa habitual',
  now: 'Ahora en el gráfico',
  pick: 'Qué mostrar',
  states: {
    off: 'Actívalo para ver los niveles de este mercado.',
    reading: 'Leyendo velas…',
    waiting: 'Primero las operaciones: niveles en un momento.',
    thin: 'Este mercado tiene muy pocas operaciones para niveles.',
    few: 'Este mercado aún tiene poco historial para niveles.',
    failed: 'Hyperliquid no respondió. Lo intentamos de nuevo.',
    none: 'No hay niveles cerca del precio.',
    noBig: 'Ahora no hay ninguna orden grande cerca del precio.',
    noBook: 'Abre el libro de órdenes de este mercado para ver las órdenes grandes.',
  },
  frames: {
    h1: '1h',
    h4: '4h',
    d1: '1d',
  },
} satisfies Messages['levels'];

export default levels;
