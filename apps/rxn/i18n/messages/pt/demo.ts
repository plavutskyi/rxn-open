import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Modo de negociação',
  live: 'Real',
  demo: 'Simulado',
  title: 'Opere a preços ao vivo com {amount} em dinheiro fictício',
  elsewhere: 'O Simulado está aberto em outra aba. Toque para usá-lo aqui',
  details: 'Detalhes da conta',
  guardNone: 'Guard <b>desnecessário</b>',
} satisfies Messages['demo'];

export default demo;
