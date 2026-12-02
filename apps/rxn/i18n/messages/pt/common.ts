import type { Messages } from '../index.ts';

/** Words every page shares. */
const common = {
  notFound: {
    title: 'Página não encontrada | RXN',
    heading: 'Página não encontrada',
    line: 'Este endereço não existe no rxn.gg. Tente um destes.',
    terminal: 'Abrir o terminal',
    markets: 'Mercados',
    docs: 'Documentação',
    home: 'Início',
  },
  wallet: {
    declined: 'Você recusou na carteira.',
    silent: 'Sua carteira não respondeu.',
  },
} satisfies Messages['common'];

export default common;
