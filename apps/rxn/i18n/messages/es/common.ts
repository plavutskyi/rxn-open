import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'Página no encontrada | RXN',
    heading: 'Página no encontrada',
    line: 'Esta dirección no existe en rxn.gg. Prueba con una de estas.',
    terminal: 'Abrir el terminal',
    markets: 'Mercados',
    docs: 'Documentación',
    home: 'Inicio',
  },
  wallet: {
    declined: 'Rechazaste la solicitud en tu billetera.',
    silent: 'Tu billetera no respondió.',
  },
} satisfies Messages['common'];

export default common;
