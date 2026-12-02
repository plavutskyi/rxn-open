import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Cómo se ejecuta',
  passive: 'Pasiva',
  balanced: 'Balanceada',
  urgent: 'Urgente',
  risk: { mayNot: 'Puede no ejecutarse', after: 'Mercado tras {s} s', now: 'Se ejecuta ya' },
  line: '{risk} · comisión de RXN {usd}',
  sum: { thin: 'Libro fino', pastCap: 'Diferencial amplio' },
  thin: 'Libro demasiado fino',
  pastCap: 'Diferencial mayor que {cap}',
  noExits: 'Balanceada no lleva TP/SL ni tamaño por riesgo',
  about: 'Sobre las tres formas',
  aboutText: 'La misma orden, tres formas de ejecutarla, cada una calculada para tu tamaño con el libro de ahora: el precio de ejecución, la comisión de Hyperliquid y la de RXN, todo incluido desde el precio medio. Pasiva: una orden post-only al mejor bid (al mejor ask si vendes) — comisión maker de Hyperliquid; espera y puede no ejecutarse nunca si el precio se aleja. Balanceada: un chase — post-only al mejor precio, siguiéndolo hasta un {cap} de distancia, mientras esta página esté abierta; tras {s} segundos lo que quede va a mercado, nunca más allá de ese precio. Urgente: una orden a mercado ahora, dentro del {slip} del precio medio. Es una comparación, no un consejo: el libro se mueve. Tu elección se guarda en este dispositivo.',
  button: {
    way: '{way, select, reduce {Reducir} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Balanceada: sin TP/SL',
  },
  allIn: 'Todo incluido {price}',
  press: {
    STALE: 'El libro no se actualiza: no hay precio donde dejar la orden. Pulsa de nuevo cuando se actualice.',
    MOVED: 'El mejor precio se movió desde que se dibujó la línea. Revísalo y pulsa de nuevo.',
    NO_PRICE: 'Aún no hay mejor precio donde dejar la orden. Pulsa de nuevo en un momento.',
  },
} satisfies Messages['smart'];

export default smart;
