import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Modo de trading',
  live: 'Real',
  demo: 'Demo',
  title: 'Opera con precios en vivo y {amount} de dinero de práctica',
  elsewhere: 'El modo demo está abierto en otra pestaña. Pulsa para usarlo aquí',
  details: 'Detalles de la cuenta',
  guardNone: 'Guard <b>innecesario</b>',
} satisfies Messages['demo'];

export default demo;
